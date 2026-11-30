import asyncio
import contextlib
import hashlib
import hmac
import html
import json
import logging
import os
import re
import secrets
import socket
import threading
import time
from http.cookies import SimpleCookie
from pathlib import Path
from urllib.parse import parse_qs

from fastapi import APIRouter
from fastapi.responses import Response

from app.core import config
from app.engine import artifacts, device_tokens, events, lan_cert, store
from app.engine.commands import CommandError, command

LAN_PORT = int(os.environ.get("FORMAT_LAN_PORT") or 8492)
COOKIE = device_tokens.COOKIE
WAIT_COOKIE = "format_pair_wait"
SECURE = ("https", "wss")
CODE_LIFE = 300.0
REQUEST_LIFE = 300.0
WAIT_REFRESH = 2
_code_lock = threading.Lock()
_requests: dict[str, dict] = {}
_server = None
_task = None
_loop: asyncio.AbstractEventLoop | None = None
_SECRET_IN_URL = re.compile(r"(/pair\?)[^\s\"]*|([?&]code=)[^&\s\"]*|(/s/)[^\s/?\"]+")


def _blank(value: object) -> object:
    if not isinstance(value, str):
        return value
    return _SECRET_IN_URL.sub(lambda m: (m.group(1) or m.group(2) or m.group(3)) + "<redacted>", value)


class _Redact(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        record.msg = _blank(record.msg)
        if isinstance(record.args, tuple):
            record.args = tuple(_blank(a) for a in record.args)
        return True


def redact_logs() -> None:
    for name in ("uvicorn.access", "uvicorn.error"):
        target = logging.getLogger(name)
        if not any(isinstance(f, _Redact) for f in target.filters):
            target.addFilter(_Redact())


redact_logs()


def bind(loop: asyncio.AbstractEventLoop) -> None:
    global _loop
    _loop = loop


def _code_path() -> Path:
    return config.data_dir() / "pairing.json"


def _read_code() -> dict | None:
    try:
        held = json.loads(_code_path().read_text())
        code, made = str(held["code"]), float(held["made"])
    except (OSError, ValueError, KeyError, TypeError):
        return None
    return {"code": code, "made": made} if 0 <= time.time() - made < CODE_LIFE else None


def _new_code() -> dict:
    held = {"code": secrets.token_urlsafe(24), "made": time.time()}
    lan_cert.write_private(_code_path(), json.dumps(held).encode("utf-8"))
    return held


def _current_code(rotate: bool = False) -> dict:
    with _code_lock:
        held = None if rotate else _read_code()
        return held or _new_code()


def _code(rotate: bool = False) -> str:
    return _current_code(rotate)["code"]


def _spend(code: str) -> bool:
    with _code_lock:
        held = _read_code()
        if held is None or not (code and hmac.compare_digest(code.encode("utf-8"), held["code"].encode("utf-8"))):
            return False
        _new_code()
        return True


def _hash(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _prune(now: float) -> None:
    for rid in [rid for rid, r in _requests.items() if now - r["created"] >= REQUEST_LIFE]:
        _requests.pop(rid, None)


def _ask(name: str) -> str:
    secret = secrets.token_urlsafe(32)
    now = time.time()
    with _code_lock:
        _prune(now)
        rid = store.new_id()
        _requests[rid] = {"id": rid, "name": name, "created": now, "check": f"{secrets.randbelow(10 ** 6):06d}",
                          "secret": _hash(secret), "state": "waiting"}
    return secret


def _request_of(secret: str) -> dict | None:
    if not secret:
        return None
    want = _hash(secret)
    with _code_lock:
        _prune(time.time())
        found = next((r for r in _requests.values() if hmac.compare_digest(r["secret"], want)), None)
        return dict(found) if found else None


def _settle(rid: str) -> bool:
    with _code_lock:
        return _requests.pop(rid, None) is not None


def _collect(rid: str) -> str | None:
    with _code_lock:
        found = _requests.pop(rid, None)
        if found is None or found["state"] != "allowed":
            return None
        return device_tokens.issue(found["name"])[1]


def pending() -> list[dict]:
    with _code_lock:
        _prune(time.time())
        return [{"id": r["id"], "name": r["name"], "check": r["check"], "created": r["created"]}
                for r in sorted(_requests.values(), key=lambda r: r["created"]) if r["state"] == "waiting"]


def answer(rid: str, allow: bool) -> bool:
    with _code_lock:
        _prune(time.time())
        found = _requests.get(rid)
        if found is None or found["state"] != "waiting":
            return False
        _requests[rid] = found | {"state": "allowed" if allow else "denied"}
        return True


def _forget_requests(unpair: bool = False) -> None:
    with _code_lock:
        _requests.clear()
        if unpair:
            device_tokens.revoke_all()


def lan_addresses() -> list[str]:
    found: list[str] = []
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("10.255.255.255", 1))
        found.append(s.getsockname()[0])
        s.close()
    except OSError:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if ip not in found and not ip.startswith("127."):
                found.append(ip)
    except OSError:
        pass
    return found or ["127.0.0.1"]


def running() -> bool:
    return _server is not None and not getattr(_server, "should_exit", True)


def base_url() -> str:
    return f"https://{lan_addresses()[0]}:{LAN_PORT}" if running() else f"http://127.0.0.1:{config.PORT}"


def _header(scope: dict, name: bytes) -> str:
    return next((v.decode("latin-1") for k, v in scope.get("headers") or [] if k.lower() == name), "")


def _cookies(scope: dict, name: str) -> list[str]:
    found: list[str] = []
    for k, v in scope.get("headers") or []:
        if k.lower() == b"cookie":
            c = SimpleCookie()
            try:
                c.load(v.decode("latin-1"))
            except Exception:
                continue
            if name in c:
                found.append(c[name].value)
    return found


def _device_of(scope: dict) -> tuple[str, str] | None:
    for token in _cookies(scope, COOKIE):
        found = device_tokens.check(token)
        if found:
            return found, token
    return None


_PAGE = "<!doctype html>{}<meta name=viewport content='width=device-width'><body style='font:16px system-ui;background:#111;color:#eee;padding:24px'><h1>FormAT</h1><p>{}</p>"
NOT_PAIRED = "This device is not paired. On the computer running FormAT, open Settings, Other devices, and scan the code or open its link here."
STALE_LINK = "This pairing link has been used or is out of date. On the computer running FormAT, open Settings, Other devices, and scan the code shown there now."
TURNED_DOWN = "FormAT's window turned this device down. To try again, scan the code shown in Settings, Other devices, on the computer running FormAT."
WAITING = ("Waiting for FormAT's window. On the computer running FormAT, Settings, Other devices shows a request from <b>{name}</b> "
           "with the check number <b>{check}</b>. Choose Allow there if it is this device; this page moves on by itself.</p>"
           "<p>Certificate fingerprint (SHA-256), the same one this browser shows for this site's certificate and FormAT's window shows:"
           "<br><code style='overflow-wrap:anywhere'>{fp}</code>")
_CLEAR_WAIT = f"{WAIT_COOKIE}=; Path=/pair; HttpOnly; Secure; SameSite=Lax; Max-Age=0".encode()


async def _page(send, status: int, text: str, headers: list | None = None, head: str = "") -> None:
    await send({"type": "http.response.start", "status": status, "headers": [(b"content-type", b"text/html; charset=utf-8"), (b"cache-control", b"no-store"), *(headers or [])]})
    await send({"type": "http.response.body", "body": _PAGE.format(head, text).encode("utf-8")})


async def _redirect(send, where: bytes, cookies: list[bytes]) -> None:
    await send({"type": "http.response.start", "status": 303, "headers": [
        (b"location", where), (b"cache-control", b"no-store"), *((b"set-cookie", c) for c in cookies)]})
    await send({"type": "http.response.body", "body": b""})


async def _refuse(scope, send) -> None:
    if scope["type"] == "websocket":
        await send({"type": "websocket.close", "code": 4401})
        return
    await _page(send, 401, NOT_PAIRED)


class Gate:
    def __init__(self, api, static):
        self.api = api
        self.static = static

    async def inner(self, scope, receive, send, device: str | None = None):
        path = scope.get("path") or "/"
        target = self.api if path.startswith(("/api", "/mcp", "/s/")) or self.static is None else self.static
        return await target(dict(scope) | {"format.paired": True, "format.device": device}, receive, send)

    async def _held(self, scope, receive, send, device: str, token: str):
        gone = device_tokens.watch(device)
        if device_tokens.check(token) != device:
            device_tokens.unwatch(device, gone)
            return await _refuse(scope, send)
        started = {"yes": False}

        async def tracked(message):
            if message["type"] in ("http.response.start", "websocket.accept"):
                started["yes"] = True
            await send(message)

        work = asyncio.ensure_future(self.inner(scope, receive, tracked, device))
        cut = asyncio.ensure_future(gone.wait())
        try:
            done, _ = await asyncio.wait({work, cut}, return_when=asyncio.FIRST_COMPLETED)
            if work in done:
                return work.result()
            work.cancel()
            with contextlib.suppress(BaseException):
                await work
            with contextlib.suppress(Exception):
                if scope["type"] == "websocket":
                    await send({"type": "websocket.close", "code": 4401})
                elif not started["yes"]:
                    await _page(send, 401, NOT_PAIRED)
        finally:
            cut.cancel()
            device_tokens.unwatch(device, gone)

    async def _pair(self, scope, send):
        q = parse_qs((scope.get("query_string") or b"").decode("latin-1"))
        fp = (q.get("fp") or [""])[0].lower().replace(":", "")
        own = lan_cert.fingerprint()
        if own is None or not hmac.compare_digest(fp.encode("utf-8"), own.encode("utf-8")) or not _spend((q.get("code") or [""])[0]):
            return await _page(send, 401, STALE_LINK)
        secret = _ask(device_tokens.label(_header(scope, b"user-agent")))
        _changed()
        await _redirect(send, b"/pair/wait", [f"{WAIT_COOKIE}={secret}; Path=/pair; HttpOnly; Secure; SameSite=Lax; Max-Age={int(REQUEST_LIFE)}".encode()])

    async def _wait(self, scope, send):
        secret = next(iter(_cookies(scope, WAIT_COOKIE)), "")
        found = _request_of(secret)
        if found is None:
            return await _page(send, 401, STALE_LINK, [(b"set-cookie", _CLEAR_WAIT)])
        if found["state"] == "denied":
            _settle(found["id"])
            return await _page(send, 403, TURNED_DOWN, [(b"set-cookie", _CLEAR_WAIT)])
        if found["state"] == "waiting":
            text = WAITING.format(name=html.escape(found["name"]), check=f"{found['check'][:3]} {found['check'][3:]}",
                                  fp=html.escape(lan_cert.spaced(lan_cert.fingerprint()) or ""))
            return await _page(send, 200, text, head=f"<meta http-equiv=refresh content='{WAIT_REFRESH}'>")
        token = _collect(found["id"])
        if token is None:
            return await _page(send, 401, STALE_LINK, [(b"set-cookie", _CLEAR_WAIT)])
        _changed()
        await _redirect(send, b"/", [_CLEAR_WAIT, f"{COOKIE}={token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000".encode()])

    async def __call__(self, scope, receive, send):
        if scope["type"] not in ("http", "websocket"):
            return await self.api(scope, receive, send)
        if scope.get("scheme") not in SECURE:
            if scope["type"] == "websocket":
                await send({"type": "websocket.close", "code": 4426})
                return
            return await _page(send, 426, "FormAT answers other devices over https only.")
        path = scope.get("path") or "/"
        if (path.startswith("/s/") and "/" not in path[3:]) or path in ("/favicon.svg", "/favicon.png"):
            return await self.inner(scope, receive, send)
        if scope["type"] == "http" and path == "/pair":
            return await self._pair(scope, send)
        if scope["type"] == "http" and path == "/pair/wait":
            return await self._wait(scope, send)
        device = _device_of(scope)
        if device:
            return await self._held(scope, receive, send, *device)
        await _refuse(scope, send)


def _dist() -> Path:
    return config.frontend_dist()


def listener_config(asgi, port: int, host: str = "0.0.0.0"):
    import uvicorn
    cert, key = lan_cert.ensure(lan_addresses())
    return uvicorn.Config(asgi, host=host, port=port, lifespan="off", log_config=None, log_level=None,
                          ssl_certfile=str(cert), ssl_keyfile=str(key))


async def _serve() -> None:
    global _server
    import uvicorn
    from starlette.staticfiles import StaticFiles

    from app.main import app
    redact_logs()
    cfg = listener_config(Gate(app, StaticFiles(directory=str(_dist()), html=True)), LAN_PORT)
    _server = uvicorn.Server(cfg)
    _server.capture_signals = contextlib.nullcontext
    await _server.serve()


def _start() -> None:
    global _task
    if running():
        return
    if _loop is None:
        raise CommandError("The engine is still starting; try again", 503)
    if not (_dist() / "index.html").is_file():
        raise CommandError("Build the window first with ./format build, so other devices can load it", 409)
    try:
        lan_cert.ensure(lan_addresses())
    except (OSError, ValueError) as exc:
        raise CommandError(f"Could not make the certificate for other devices: {exc}", 500) from exc
    fut = asyncio.run_coroutine_threadsafe(_launch(), _loop)
    fut.result(10)


async def _launch() -> None:
    global _task
    _task = asyncio.create_task(_serve())
    for _ in range(50):
        if _server is not None and getattr(_server, "started", False):
            return
        if _task.done():
            exc = _task.exception()
            raise CommandError(f"Could not listen on port {LAN_PORT}: {exc}", 500)
        await asyncio.sleep(0.1)


def stop_server() -> None:
    global _server
    _forget_requests()
    if _server is not None:
        _server.should_exit = True
        _server = None


def _qr(url: str) -> str:
    import segno
    svg = segno.make(url, error="m").svg_inline(scale=5, dark="#f7f7f7", light="#111111", border=2)
    return svg


def status() -> dict:
    on = running()
    urls = [f"https://{ip}:{LAN_PORT}" for ip in lan_addresses()] if on else []
    fp = lan_cert.fingerprint()
    out = {"on": on, "port": LAN_PORT, "urls": urls, "pairUrl": None, "qr": None, "pairExpiresIn": None,
           "fingerprint": lan_cert.spaced(fp), "devices": device_tokens.listing(), "pending": pending() if on else []}
    if on and urls and fp:
        held = _current_code()
        out["pairUrl"] = f"{urls[0]}/pair?code={held['code']}&fp={fp}"
        out["qr"] = _qr(out["pairUrl"])
        out["pairExpiresIn"] = max(0, round(held["made"] + CODE_LIFE - time.time()))
    return out


def _changed() -> None:
    events.publish("devices.changed", devices={"on": running(), "paired": len(device_tokens.listing()), "waiting": len(pending())})


@command("devices.status", "Other devices", mutates=False,
         description="Whether Format is reachable from other devices on this network (a phone or another computer), its https addresses, the listener certificate's SHA-256 fingerprint and the paired devices. Only FormAT's window also gets the pairing link, its QR code as SVG, how many seconds the code has left, and the devices waiting to be allowed.")
def devices_status() -> dict:
    return status()


@command("devices.answer", "Allow or turn down a device",
         {"id": {"type": "string", "required": True, "description": "request id from devices.status pending"},
          "allow": {"type": "boolean", "required": True, "description": "true pairs the device, false turns it down"}},
         description="Answers a device that opened the pairing link and is waiting: allow pairs it, otherwise it is turned down. Only FormAT's window can run this.", window_only=True)
def devices_answer(id: str, allow: bool) -> dict:
    if not answer(id, allow):
        raise CommandError("That device is no longer waiting; it may have given up or its request ran out of time", 404)
    _changed()
    return status()


@command("devices.start", "Open to other devices", window_only=True,
         description="Starts Format's https network listener (port 8492; the first start makes this install's own certificate) so a paired phone or computer on the same network can use Format, and shared links can be opened. Only paired devices reach chats; shared artifact links are read-only. Only FormAT's window can run this; it gets the pairing link and QR code back.")
def devices_start() -> dict:
    _start()
    _changed()
    return status()


@command("devices.stop", "Close to other devices", description="Stops the network listener; paired devices and shared links stop working until it starts again. Paired devices stay paired.")
def devices_stop() -> dict:
    stop_server()
    _changed()
    return {"on": False}


@command("devices.list", "Paired devices", mutates=False,
         description="The devices paired with Format: id, a name read from the device's browser, when it paired and when it was last seen.")
def devices_list() -> dict:
    return {"devices": device_tokens.listing()}


@command("devices.revoke", "Unpair a device", {"id": {"type": "string", "required": True, "description": "device id from devices.list"}}, window_only=True,
         description="Unpairs one device: its sign-in stops working at once, open connections from it close, and it has to pair again with a new code. Only FormAT's window can run this.")
def devices_revoke(id: str) -> dict:
    if not device_tokens.revoke(id):
        raise CommandError(f"No paired device {id}; devices.list gives the ids", 404)
    _changed()
    return status()


@command("devices.forget", "Forget paired devices", window_only=True,
         description="Unpairs every device at once, turns down any device still waiting and changes the pairing code, so each one has to pair again. Only FormAT's window can run this.")
def devices_forget() -> dict:
    _forget_requests(unpair=True)
    _code(rotate=True)
    _changed()
    return status()


router = APIRouter(tags=["share"])


@router.get("/s/{token}")
def shared_page(token: str) -> Response:
    from app.engine import documents
    from app.engine.cmd_settings import current
    from app.routers.files import artifact_csp
    row = store.row("SELECT * FROM shares WHERE token = ?", (token,))
    a = artifacts.get(row["artifact_id"]) if row else None
    v = artifacts.version(row["artifact_id"], row["version"]) if row else None
    if a is None or v is None:
        return Response("<!doctype html><meta name=viewport content='width=device-width'><body style='font:16px system-ui;background:#111;color:#eee;padding:24px'><p>This link is no longer shared.</p>",
                        status_code=410, media_type="text/html; charset=utf-8")
    page = v["content"] if a["kind"] == "html" else documents.standalone_html(a["kind"], v["content"], a["title"])
    return Response(page, media_type="text/html; charset=utf-8", headers={
        "content-security-policy": artifact_csp(bool(current().get("artifactNetwork", False))).replace("frame-ancestors 'self'", "frame-ancestors 'none'"),
        "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": "no-store", "x-robots-tag": "noindex"})


def share_url(token: str) -> str:
    return f"{base_url()}/s/{token}"


def shares_of(artifact_id: str) -> list[dict]:
    return [{"token": r["token"], "version": r["version"], "created": r["created"], "url": share_url(r["token"])}
            for r in store.rows("SELECT * FROM shares WHERE artifact_id = ? ORDER BY created", (artifact_id,))]


@command("artifact.share", "Share an artifact",
         {"id": {"type": "string", "required": True, "description": "artifact id"}, "version": {"type": "integer", "description": "pin one version; default follows the latest"}},
         description="Makes a read-only link to an artifact (the latest version, or one pinned version). Anyone who can reach this computer's network listener can open it; start it with devices.start to share beyond this computer. Returns the link.")
def share(id: str, version: int | None = None) -> dict:
    a = artifacts.get(id)
    if a is None:
        raise CommandError(f"No artifact {id}; artifact.list gives the ids", 404)
    existing = store.row("SELECT token FROM shares WHERE artifact_id = ? AND version IS ?", (id, version))
    token = existing["token"] if existing else secrets.token_urlsafe(16)
    if not existing:
        store.run("INSERT INTO shares(token, artifact_id, version, created) VALUES (?, ?, ?, ?)", (token, id, version, store.now()))
    events.publish("artifact.shared", id=id, shares=shares_of(id))
    return {"id": id, "token": token, "url": share_url(token), "lan": running(), "shares": shares_of(id)}


@command("artifact.unshare", "Stop sharing an artifact", {"id": {"type": "string", "required": True}},
         description="Revokes every link to the artifact at once; opening an old link shows that it is no longer shared.")
def unshare(id: str) -> dict:
    n = store.run("DELETE FROM shares WHERE artifact_id = ?", (id,))
    events.publish("artifact.shared", id=id, shares=[])
    return {"id": id, "revoked": n}


@command("artifact.shares", "Links to an artifact", {"id": {"type": "string", "required": True}}, mutates=False,
         description="The artifact's share links, if any.")
def shares(id: str) -> dict:
    return {"id": id, "shares": shares_of(id), "lan": running()}
