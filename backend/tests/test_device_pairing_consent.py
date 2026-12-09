import json
import threading
from types import SimpleNamespace

import pytest
from conftest import set_policy
from fastapi.testclient import TestClient
from test_artifacts_and_devices import PHONE, _ask, _cookies_set, _pair, _poll, _through_gate

from _format import run
from app.engine import device_tokens, devices, lan_cert, store
from app.engine.commands import dispatch

WINDOW_ONLY = ("devices.start", "devices.revoke", "devices.forget", "devices.answer")
ORIGIN = f"https://192.0.2.10:{devices.LAN_PORT}"


@pytest.fixture
def clean(client, monkeypatch):
    monkeypatch.setattr(devices, "running", lambda: True)
    monkeypatch.setattr(devices, "lan_addresses", lambda: ["192.0.2.10"])
    monkeypatch.setattr(devices, "_start", lambda: None)
    lan_cert.ensure(["192.0.2.10"])
    run(client, "devices.forget")
    yield
    run(client, "devices.forget")
    set_policy("ask")


def _phone(app, cookie):
    return TestClient(devices.Gate(app, None), base_url=ORIGIN, headers={"cookie": cookie, "origin": ORIGIN})


def _params(cid):
    return {"devices.revoke": {"id": "x"}, "devices.answer": {"id": "x", "allow": True}}.get(cid, {})


def test_a_paired_device_gets_no_pairing_link_code_or_waiting_devices(app, client, clean):
    _, pair = _pair()
    _ask("Mozilla/5.0 (Linux; Android 15) Chrome/140.0 Mobile Safari/537.36")
    code = devices._code()
    r = _phone(app, pair).post("/api/commands/devices.status", json={})
    assert r.status_code == 200, r.text
    got = r.json()["result"]
    assert got["on"] is True and got["fingerprint"] and got["devices"]
    assert got["pairUrl"] is None and got["qr"] is None and got["pending"] == []
    assert "pairExpiresIn" not in got
    assert code not in r.text
    own = run(client, "devices.status")
    assert code in own["pairUrl"] and own["qr"] and len(own["pending"]) == 1


@pytest.mark.parametrize("cid", WINDOW_ONLY)
def test_a_paired_device_cannot_pair_unpair_forget_or_start(app, client, clean, cid):
    _, pair = _pair()
    before = run(client, "devices.list")["devices"]
    r = _phone(app, pair).post(f"/api/commands/{cid}", json=_params(cid))
    assert r.status_code == 403, r.text
    assert "Only the FormAT window" in r.json()["error"]
    assert run(client, "devices.list")["devices"] == before


@pytest.mark.parametrize("cid", WINDOW_ONLY)
def test_an_outside_agent_cannot_pair_unpair_forget_or_start(client, bare, clean, cid):
    from test_f3_mcp import call, session

    set_policy("allowed")
    r = client.post(f"/api/commands/{cid}", json=_params(cid), headers={"x-format-agent": "some agent"})
    assert r.status_code == 403 and "Only the FormAT window" in r.json()["error"]
    r = bare.post(f"/api/commands/{cid}", json=_params(cid))
    assert r.status_code == 403
    got = call(client, "run_command", {"id": cid, "params": _params(cid)}, session(client))
    assert got.get("isError") and "Only the FormAT window" in json.dumps(got)


def test_the_window_still_runs_the_window_only_commands(client, clean):
    _, pair = _pair()
    did = run(client, "devices.list")["devices"][0]["id"]
    assert run(client, "devices.revoke", {"id": did})["devices"] == []
    assert run(client, "devices.start")["pairUrl"]


def test_a_pairing_code_runs_out_after_a_few_minutes(client, clean, monkeypatch):
    clock = {"now": 1_000_000.0}
    monkeypatch.setattr(devices, "time", SimpleNamespace(time=lambda: clock["now"]))
    code = devices._code(rotate=True)
    left = run(client, "devices.status")["pairExpiresIn"]
    assert 0 < left <= devices.CODE_LIFE <= 600
    clock["now"] += devices.CODE_LIFE + 1
    called, sent = _through_gate("/pair", query=f"code={code}&fp={lan_cert.fingerprint()}".encode())
    assert not called and sent[0]["status"] == 401
    assert devices.pending() == []
    fresh = run(client, "devices.status")
    assert code not in fresh["pairUrl"] and fresh["pairExpiresIn"] == devices.CODE_LIFE


def test_a_scan_waits_for_the_window_and_issues_no_token_before_it_allows(client, clean):
    wait = _ask()
    assert run(client, "devices.list")["devices"] == []
    (asked,) = run(client, "devices.status")["pending"]
    assert asked["name"] == "iPhone, Safari" and len(asked["check"]) == 6
    assert "secret" not in asked and "state" not in asked
    sent = _poll(wait)
    assert sent[0]["status"] == 200
    assert not any(c.startswith(f"{devices.COOKIE}=") for c in _cookies_set(sent[0]))
    page = sent[1]["body"].decode()
    assert "http-equiv=refresh" in page and "iPhone, Safari" in page
    assert f"{asked['check'][:3]} {asked['check'][3:]}" in page
    assert lan_cert.spaced(lan_cert.fingerprint()) in page
    called, sent = _through_gate("/api/commands", wait)
    assert not called and sent[0]["status"] == 401
    run(client, "devices.answer", {"id": asked["id"], "allow": True})
    sent = _poll(wait)
    assert sent[0]["status"] == 303 and dict(sent[0]["headers"])[b"location"] == b"/"
    token = next(c for c in _cookies_set(sent[0]) if c.startswith(f"{devices.COOKIE}=")).split(";", 1)[0]
    assert _through_gate("/api/commands", token)[0]
    assert [d["name"] for d in run(client, "devices.list")["devices"]] == ["iPhone, Safari"]
    assert run(client, "devices.status")["pending"] == []
    assert _poll(wait)[0]["status"] == 401


def test_a_device_turned_down_in_the_window_is_not_paired(client, clean):
    wait = _ask()
    rid = run(client, "devices.status")["pending"][0]["id"]
    run(client, "devices.answer", {"id": rid, "allow": False})
    sent = _poll(wait)
    assert sent[0]["status"] == 403
    assert not any(c.startswith(f"{devices.COOKIE}=") for c in _cookies_set(sent[0]))
    assert run(client, "devices.list")["devices"] == []
    assert _poll(wait)[0]["status"] == 401
    r = client.post("/api/commands/devices.answer", json={"id": rid, "allow": True})
    assert r.status_code == 404


def test_a_waiting_device_runs_out_of_time_and_a_made_up_wait_cookie_is_refused(client, clean, monkeypatch):
    clock = {"now": 2_000_000.0}
    monkeypatch.setattr(devices, "time", SimpleNamespace(time=lambda: clock["now"]))
    wait = _ask()
    rid = devices.pending()[0]["id"]
    assert _poll(f"{devices.WAIT_COOKIE}=made-up")[0]["status"] == 401
    clock["now"] += devices.REQUEST_LIFE + 1
    assert devices.pending() == []
    assert client.post("/api/commands/devices.answer", json={"id": rid, "allow": True}).status_code == 404
    assert _poll(wait)[0]["status"] == 401
    assert run(client, "devices.list")["devices"] == []


def test_closing_or_forgetting_drops_waiting_devices(client, clean):
    wait = _ask()
    run(client, "devices.forget")
    assert devices.pending() == [] and _poll(wait)[0]["status"] == 401
    wait = _ask()
    devices.stop_server()
    assert devices.pending() == [] and _poll(wait)[0]["status"] == 401


def test_a_device_whose_token_changes_while_it_is_being_admitted_is_refused(client, clean, monkeypatch):
    _, pair = _pair()
    did = run(client, "devices.list")["devices"][0]["id"]
    real_watch = device_tokens.watch

    def swap_then_watch(device):
        store.run("UPDATE paired_devices SET token_hash = ? WHERE id = ?", ("0" * 64, did))
        return real_watch(device)

    monkeypatch.setattr(device_tokens, "watch", swap_then_watch)
    called, sent = _through_gate("/api/commands", pair, agent=PHONE)
    assert not called and sent[0]["status"] == 401
    assert device_tokens._live == {}


def test_forgetting_devices_while_an_allowed_device_collects_its_token_leaves_it_unpaired(client, clean, monkeypatch):
    wait = _ask()
    run(client, "devices.answer", {"id": devices.pending()[0]["id"], "allow": True})
    real_issue = device_tokens.issue
    forgets: list[threading.Thread] = []

    def forget_meanwhile(name):
        forgets.append(threading.Thread(target=dispatch, args=("devices.forget", {})))
        forgets[-1].start()
        forgets[-1].join(0.5)
        return real_issue(name)

    monkeypatch.setattr(device_tokens, "issue", forget_meanwhile)
    sent = _poll(wait)
    for t in forgets:
        t.join(5)
    assert len(forgets) == 1 and not forgets[0].is_alive()
    assert run(client, "devices.list")["devices"] == []
    token = next((c for c in _cookies_set(sent[0]) if c.startswith(f"{devices.COOKIE}=")), "").split(";", 1)[0]
    assert not _through_gate("/api/commands", token or None)[0]


def test_a_paired_device_cannot_change_or_answer_for_outside_agents(app, client, clean):
    _, pair = _pair()
    phone = _phone(app, pair)
    r = phone.post("/api/commands/settings.set", json={"key": "outsideAgents", "value": "allowed"})
    assert r.status_code == 403, r.text
    assert run(client, "settings.get")["outsideAgents"] == "ask"
    assert phone.get("/api/agents/consent").status_code == 403
    assert phone.post("/api/agents/consent/x", json={"answer": "always"}).status_code == 403
