import asyncio
import hashlib
import http.client
import os
import socket
import ssl
import stat
import threading
import time
from urllib.parse import parse_qs, urlsplit

import pytest

from _format import run

from app.engine import device_tokens, devices, lan_cert
from app.engine.commands import dispatch

PAGE = "<!doctype html><title>t</title><p id=x>artifact body</p>"


def _directives(csp):
    return {d.split(" ", 1)[0]: d.split(" ", 1)[1] if " " in d else "" for d in (p.strip() for p in csp.split(";")) if d}


@pytest.fixture
def artifact(client):
    cid = run(client, "conversation.create", {"title": "artifacts"})["id"]
    a = run(client, "artifact.publish", {"conversationId": cid, "title": "Page", "html": PAGE})
    return a.get("id") or a["artifact"]["id"]


def test_an_artifact_is_served_sandboxed_and_never_same_origin(client, artifact):
    r = client.get(f"/api/artifacts/{artifact}/v/1")
    assert r.status_code == 200
    assert "artifact body" in r.text
    csp = _directives(r.headers["content-security-policy"])
    assert csp["sandbox"].split() == ["allow-scripts", "allow-popups", "allow-modals", "allow-downloads"]
    assert "allow-same-origin" not in r.headers["content-security-policy"]
    assert csp["default-src"] == "'none'"
    assert csp["connect-src"] == "'none'"
    assert csp["form-action"] == "'none'" and csp["base-uri"] == "'none'"
    assert r.headers["x-content-type-options"] == "nosniff"


def test_network_for_artifacts_opens_only_https_when_turned_on(client, artifact):
    dispatch("settings.set", {"key": "artifactNetwork", "value": True})
    try:
        csp = _directives(client.get(f"/api/artifacts/{artifact}/v/1").headers["content-security-policy"])
        assert csp["connect-src"] == "https:"
        assert "allow-same-origin" not in csp["sandbox"]
    finally:
        dispatch("settings.set", {"key": "artifactNetwork", "value": False})


def test_a_share_link_opens_with_its_token_and_nothing_else(client, artifact):
    shared = run(client, "artifact.share", {"id": artifact})
    token = shared["token"]
    r = client.get(f"/s/{token}")
    assert r.status_code == 200 and "artifact body" in r.text
    csp = _directives(r.headers["content-security-policy"])
    assert csp["frame-ancestors"] == "'none'"
    assert "allow-same-origin" not in r.headers["content-security-policy"]
    for wrong in (token[:-1], token + "x", "", "a" * len(token)):
        assert client.get(f"/s/{wrong}").status_code in (404, 410), wrong
    run(client, "artifact.unshare", {"id": artifact})
    assert client.get(f"/s/{token}").status_code == 410


class _Recorder:
    def __init__(self):
        self.called = False

    async def __call__(self, scope, receive, send):
        self.called = True
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b"inside"})


PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1"


def _through_gate(path, cookie=None, query=b"", kind="http", scheme=None, agent=PHONE):
    api = _Recorder()
    gate = devices.Gate(api, None)
    sent = []
    headers = [(b"cookie", cookie.encode())] if cookie else []
    headers.append((b"user-agent", agent.encode()))

    async def receive():
        return {"type": "http.request" if kind == "http" else "websocket.connect"}

    async def send(message):
        sent.append(message)

    scheme = scheme or ("https" if kind == "http" else "wss")
    asyncio.run(gate({"type": kind, "scheme": scheme, "path": path, "query_string": query, "headers": headers}, receive, send))
    return api.called, sent


def _cookies_set(message):
    return [v.decode() for k, v in message["headers"] if k == b"set-cookie"]


def _ask(agent=PHONE):
    lan_cert.ensure(["192.0.2.10"])
    query = f"code={devices._code()}&fp={lan_cert.fingerprint()}".encode()
    called, sent = _through_gate("/pair", query=query, agent=agent)
    assert not called and sent[0]["status"] == 303, sent
    assert dict(sent[0]["headers"])[b"location"] == b"/pair/wait"
    (cookie,) = _cookies_set(sent[0])
    assert not cookie.startswith(f"{devices.COOKIE}=")
    return cookie.split(";", 1)[0]


def _poll(wait):
    called, sent = _through_gate("/pair/wait", wait)
    assert not called
    return sent


def _pair(agent=PHONE):
    wait = _ask(agent)
    rid = devices.pending()[-1]["id"]
    dispatch("devices.answer", {"id": rid, "allow": True})
    sent = _poll(wait)
    assert sent[0]["status"] == 303, sent
    cookie = next(c for c in _cookies_set(sent[0]) if c.startswith(f"{devices.COOKIE}="))
    return cookie, cookie.split(";", 1)[0]


@pytest.fixture
def no_devices(client):
    run(client, "devices.forget")
    yield
    run(client, "devices.forget")


def test_the_devices_server_refuses_a_request_without_a_device_token(client, no_devices):
    code = devices._code()
    for cookie in (None, f"{devices.COOKIE}=wrong", f"other={code}", f"{devices.COOKIE}=", f"{devices.COOKIE}={code}", f"format_pair={code}"):
        called, sent = _through_gate("/api/commands", cookie)
        assert not called, cookie
        assert sent[0]["status"] == 401
    called, sent = _through_gate("/api/commands", None, kind="websocket")
    assert not called and sent[0] == {"type": "websocket.close", "code": 4401}


def test_pairing_issues_a_token_for_this_device_only_and_spends_the_code(client, no_devices):
    code = devices._code()
    cookie, pair = _pair()
    token = pair.split("=", 1)[1]
    assert token != code and len(token) >= 40
    assert "HttpOnly" in cookie and "Secure" in cookie and "SameSite=Lax" in cookie
    assert devices._code() != code
    called, sent = _through_gate("/pair", query=f"code={code}&fp={lan_cert.fingerprint()}".encode())
    assert not called and sent[0]["status"] == 401
    called, _ = _through_gate("/api/commands", pair)
    assert called
    listed = run(client, "devices.list")["devices"]
    assert [d["name"] for d in listed] == ["iPhone, Safari"]
    assert token not in str(listed) and "token_hash" not in listed[0]


def test_pairing_needs_this_install_s_certificate_fingerprint(client, no_devices):
    lan_cert.ensure(["192.0.2.10"])
    code = devices._code()
    for query in (f"code={code}", f"code={code}&fp={'0' * 64}", f"code=guess&fp={lan_cert.fingerprint()}"):
        called, sent = _through_gate("/pair", query=query.encode())
        assert not called and sent[0]["status"] == 401, query
    assert devices._code() == code
    assert run(client, "devices.list")["devices"] == []


def test_the_devices_server_refuses_plain_http_even_with_a_token(client, no_devices):
    _, pair = _pair()
    called, sent = _through_gate("/api/commands", pair, scheme="http")
    assert not called and sent[0]["status"] == 426
    called, sent = _through_gate("/s/anything", scheme="http")
    assert not called and sent[0]["status"] == 426
    called, sent = _through_gate("/api/events", pair, kind="websocket", scheme="ws")
    assert not called and sent[0]["type"] == "websocket.close"


def test_share_links_pass_the_gate_without_pairing(client):
    called, _ = _through_gate("/s/anything")
    assert called


def test_unpairing_one_device_leaves_the_others_paired(client, no_devices):
    _, phone = _pair()
    _, laptop = _pair("Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15")
    listed = run(client, "devices.list")["devices"]
    assert [d["name"] for d in listed] == ["iPhone, Safari", "Mac, Safari"]
    after = run(client, "devices.revoke", {"id": listed[0]["id"]})
    assert [d["name"] for d in after["devices"]] == ["Mac, Safari"]
    assert not _through_gate("/api/commands", phone)[0]
    assert _through_gate("/api/commands", laptop)[0]


def test_forgetting_devices_unpairs_every_device_and_changes_the_code(client, no_devices):
    _, pair = _pair()
    before = devices._code()
    run(client, "devices.forget")
    assert devices._code() != before
    assert run(client, "devices.list")["devices"] == []
    assert not _through_gate("/api/commands", pair)[0]


def test_a_device_unpaired_while_its_request_is_being_admitted_is_refused(client, no_devices, monkeypatch):
    _, pair = _pair()
    did = run(client, "devices.list")["devices"][0]["id"]
    real_watch = device_tokens.watch

    def unpair_then_watch(device):
        device_tokens.revoke(did)
        return real_watch(device)

    monkeypatch.setattr(device_tokens, "watch", unpair_then_watch)
    called, sent = _through_gate("/api/commands", pair)
    assert not called and sent[0]["status"] == 401
    _, pair = _pair()
    did = run(client, "devices.list")["devices"][0]["id"]
    called, sent = _through_gate("/api/events", pair, kind="websocket")
    assert not called and sent[0] == {"type": "websocket.close", "code": 4401}
    assert device_tokens._live == {}


def test_unpairing_closes_a_connection_the_device_holds_open(client, no_devices):
    _, pair = _pair()
    did = run(client, "devices.list")["devices"][0]["id"]
    sent = []

    async def held(scope, receive, send):
        await send({"type": "websocket.accept"})
        await asyncio.Event().wait()

    async def go():
        never = asyncio.Event()

        async def receive():
            await never.wait()

        async def send(message):
            sent.append(message)

        gate = devices.Gate(held, None)
        task = asyncio.create_task(gate({"type": "websocket", "scheme": "wss", "path": "/api/events", "query_string": b"",
                                         "headers": [(b"cookie", pair.encode())]}, receive, send))
        await asyncio.sleep(0.05)
        assert sent == [{"type": "websocket.accept"}]
        await asyncio.to_thread(device_tokens.revoke, did)
        await asyncio.wait_for(task, 2)

    asyncio.run(go())
    assert sent[-1] == {"type": "websocket.close", "code": 4401}


def test_the_certificate_is_made_once_with_a_private_key_only_the_owner_reads(client):
    cert, key = lan_cert.ensure(["192.0.2.10"])
    first = lan_cert.fingerprint()
    assert lan_cert.ensure(["192.0.2.99"]) == (cert, key) and lan_cert.fingerprint() == first
    assert len(first) == 64
    if os.name != "nt":
        assert stat.S_IMODE(key.stat().st_mode) == 0o600
        assert stat.S_IMODE(devices._code_path().stat().st_mode) == 0o600
    assert b"PRIVATE KEY" not in cert.read_bytes()


def test_the_pairing_link_carries_the_certificate_fingerprint(client, monkeypatch):
    monkeypatch.setattr(devices, "running", lambda: True)
    monkeypatch.setattr(devices, "lan_addresses", lambda: ["192.0.2.10"])
    lan_cert.ensure(["192.0.2.10"])
    got = run(client, "devices.status")
    link = urlsplit(got["pairUrl"])
    assert link.scheme == "https" and link.netloc == f"192.0.2.10:{devices.LAN_PORT}"
    assert parse_qs(link.query)["fp"] == [lan_cert.fingerprint()]
    assert got["fingerprint"].replace(":", "").lower() == lan_cert.fingerprint()
    assert got["urls"] == [f"https://192.0.2.10:{devices.LAN_PORT}"]


def test_a_paired_device_page_on_https_passes_the_engine_s_origin_check(app, client, no_devices):
    from fastapi.testclient import TestClient

    _, pair = _pair()
    origin = f"https://192.0.2.10:{devices.LAN_PORT}"
    phone = TestClient(devices.Gate(app, None), base_url=origin)
    r = phone.post("/api/commands/devices.list", json={}, headers={"cookie": pair, "origin": origin})
    assert r.status_code == 200, r.text
    assert r.json()["result"]["devices"][0]["name"] == "iPhone, Safari"


def _free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def test_the_listener_speaks_only_tls_with_the_pinned_certificate(client):
    import uvicorn

    async def hello(scope, receive, send):
        await send({"type": "http.response.start", "status": 200, "headers": [(b"content-type", b"text/plain")]})
        await send({"type": "http.response.body", "body": b"hello"})

    port = _free_port()
    server = uvicorn.Server(devices.listener_config(hello, port, host="127.0.0.1"))
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    try:
        deadline = time.time() + 10
        while not server.started and time.time() < deadline:
            time.sleep(0.05)
        assert server.started
        with socket.create_connection(("127.0.0.1", port), timeout=5) as plain:
            plain.sendall(b"GET / HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n")
            try:
                answer = plain.recv(64)
            except (ConnectionResetError, socket.timeout):
                answer = b""
        assert not answer.startswith(b"HTTP/")
        pinned = ssl.create_default_context(cafile=str(lan_cert.cert_path()))
        conn = http.client.HTTPSConnection("127.0.0.1", port, context=pinned, timeout=5)
        conn.request("GET", "/")
        r = conn.getresponse()
        assert r.status == 200 and r.read() == b"hello"
        assert hashlib.sha256(conn.sock.getpeercert(binary_form=True)).hexdigest() == lan_cert.fingerprint()
        conn.close()
    finally:
        server.should_exit = True
        thread.join(10)
