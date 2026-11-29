import asyncio
import contextlib
import hmac
import json
import logging
import os
import re
import secrets
import socket
import threading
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
SECURE = ("https", "wss")
_code_lock = threading.Lock()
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


def _code(rotate: bool = False) -> str:
    with _code_lock:
        p = _code_path()
        if not rotate and p.is_file():
            try:
                return json.loads(p.read_text())["code"]
            except (OSError, ValueError, KeyError, TypeError):
                pass
        s = secrets.token_urlsafe(24)
        lan_cert.write_private(p, json.dumps({"code": s}).encode("utf-8"))
        return s


def _spend(code: str) -> bool:
    with _code_lock:
        try:
            held = json.loads(_code_path().read_text())["code"]
        except (OSError, ValueError, KeyError, TypeError):
            return False
        if not (code and hmac.compare_digest(code.encode("utf-8"), str(held).encode("utf-8"))):
            return False
        lan_cert.write_private(_code_path(), json.dumps({"code": secrets.token_urlsafe(24)}).encode("utf-8"))
        return True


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


def _device_of(scope: dict) -> str | None:
    for k, v in scope.get("headers") or []:
        if k.lower() == b"cookie":
            c = SimpleCookie()
            try:
                c.load(v.decode("latin-1"))
            except Exception:
                continue
            if COOKIE in c:
                found = device_tokens.check(c[COOKIE].value)
                if found:
                    return found
    return None


_PAGE = "<!doctype html><meta name=viewport content='width=device-width'><body style='font:16px system-ui;background:#111;color:#eee;padding:24px'><h1>FormAT</h1><p>{}</p>"
NOT_PAIRED = "This device is not paired. On the computer running FormAT, open Settings, Other devices, and scan the code or open its link here."
STALE_LINK = "This pairing link has been used or is out of date. On the computer running FormAT, open Settings, Other devices, and scan the code shown there now."


async def _page(send, status: int, text: str) -> None:
    await send({"type": "http.response.start", "status": status, "headers": [(b"content-type", b"text/html; charset=utf-8"), (b"cache-control", b"no-store")]})
    await send({"type": "http.response.body", "body": _PAGE.format(text).encode("utf-8")})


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

    async def _held(self, scope, receive, send, device: str):
        gone = device_tokens.watch(device)
        if not device_tokens.alive(device):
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
        _, token = device_tokens.issue(device_tokens.label(_header(scope, b"user-agent")))
        _changed()
        await send({"type": "http.response.start", "status": 303, "headers": [
            (b"location", b"/"), (b"cache-control", b"no-store"),
            (b"set-cookie", f"{COOKIE}={token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000".encode())]})
        await send({"type": "http.response.body", "body": b""})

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
        device = _device_of(scope)
        if device:
            return await self._held(scope, receive, send, device)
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
    out = {"on": on, "port": LAN_PORT, "urls": urls, "pairUrl": None, "qr": None,
           "fingerprint": lan_cert.spaced(fp), "devices": device_tokens.listing()}
    if on and urls and fp:
        out["pairUrl"] = f"{urls[0]}/pair?code={_code()}&fp={fp}"
        out["qr"] = _qr(out["pairUrl"])
    return out


def _changed() -> None:
    events.publish("devices.changed", devices={"on": running(), "paired": len(device_tokens.listing())})


@command("devices.status", "Other devices", mutates=False,
         description="Whether Format is reachable from other devices on this network (a phone or another computer), its https addresses, the listener certificate's SHA-256 fingerprint, the paired devices, and, when on, the one-time pairing link and its QR code as SVG.")
def devices_status() -> dict:
    return status()


@command("devices.start", "Open to other devices",
         description="Starts Format's https network listener (port 8492; the first start makes this install's own certificate) so a paired phone or computer on the same network can use Format, and shared links can be opened. Only paired devices reach chats; shared artifact links are read-only. Returns the pairing link and QR code.")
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


@command("devices.revoke", "Unpair a device", {"id": {"type": "string", "required": True, "description": "device id from devices.list"}},
         description="Unpairs one device: its sign-in stops working at once, open connections from it close, and it has to pair again with a new code.")
def devices_revoke(id: str) -> dict:
    if not device_tokens.revoke(id):
        raise CommandError(f"No paired device {id}; devices.list gives the ids", 404)
    _changed()
    return status()


@command("devices.forget", "Forget paired devices", description="Unpairs every device at once and changes the pairing code, so each one has to pair again.")
def devices_forget() -> dict:
    device_tokens.revoke_all()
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
