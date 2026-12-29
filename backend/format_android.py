import json
import logging
import os
import socket
import threading
import time
from pathlib import Path

START_LIMIT = 90.0
COOKIE = "format-window"
OPEN = ("/api/connectors/oauth/callback",)
_HELD: dict = {}


class OwnWindowOnly:
    """Every app on the device can reach 127.0.0.1, so what is under /api/ answers only the app's own window here:
    the window key comes in its header, or for a read in the cookie the shell sets before the page loads."""

    def __init__(self, app, window_key) -> None:
        from starlette.requests import cookie_parser

        self.app, self.window_key, self.cookies = app, window_key, cookie_parser

    def admits(self, scope) -> bool:
        path = "/" + str(scope.get("path", "")).lstrip("/")
        if not path.startswith("/api/") or path in OPEN or self.window_key.is_window(scope) or self.window_key.is_agent(scope):
            return True
        cookies = self.cookies(self.window_key.header_of(scope, "cookie") or "")
        return scope.get("method") in ("GET", "HEAD") and self.window_key.valid(cookies.get(COOKIE))

    async def __call__(self, scope, receive, send) -> None:
        if scope["type"] != "http" or self.admits(scope):
            await self.app(scope, receive, send)
            return
        body = json.dumps({"detail": self.window_key.REFUSED}).encode("utf-8")
        await send({"type": "http.response.start", "status": 403, "headers": [(b"content-type", b"application/json"), (b"content-length", str(len(body)).encode())]})
        await send({"type": "http.response.body", "body": body})


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
        probe.bind(("127.0.0.1", 0))
        return probe.getsockname()[1]


def _environment(home: str, dist: str, notices: str, port: int) -> Path:
    data = Path(home) / "Format"
    data.mkdir(parents=True, exist_ok=True)
    os.environ["HOME"] = home
    os.environ.setdefault("SHELL", "/system/bin/sh")
    os.environ["FORMAT_DATA_DIR"] = str(data)
    os.environ["FORMAT_PORT"] = str(port)
    os.environ["FORMAT_PLATFORM"] = "android"
    os.environ["FORMAT_SERVE_DIST"] = "1"
    if dist and os.path.isfile(os.path.join(dist, "index.html")):
        os.environ["FORMAT_DIST"] = dist
    if notices and os.path.isfile(notices):
        os.environ["FORMAT_NOTICES"] = notices
    return data


def _logging(data: Path) -> None:
    from logging.handlers import RotatingFileHandler
    folder = data / "Logs"
    folder.mkdir(parents=True, exist_ok=True)
    kept = RotatingFileHandler(folder / "format-engine.log", maxBytes=1_048_576, backupCount=2, encoding="utf-8")
    kept.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s"))
    log = logging.getLogger("format")
    log.addHandler(kept)
    log.setLevel(logging.INFO)


def start(home: str, dist: str, notices: str, secrets_key) -> str:
    if _HELD.get("address"):
        return _HELD["address"]
    here = Path(__file__).resolve().parent
    port = _free_port()
    data = _environment(home, dist or str(here / "format_dist"), notices or str(here / "THIRD-PARTY-NOTICES.txt"), port)
    try:
        _logging(data)
    except OSError:
        pass
    log = logging.getLogger("format")

    import uvicorn

    from app.core import secrets, window_key
    from app.main import app

    secrets.use_android_key(bytes(secrets_key))

    server = uvicorn.Server(uvicorn.Config(OwnWindowOnly(app, window_key), host="127.0.0.1", port=port, loop="asyncio", http="h11", ws="wsproto",
                                           lifespan="on", log_level="info", access_log=False))
    failure: list[BaseException] = []

    def serve() -> None:
        try:
            server.run()
        except BaseException as err:
            failure.append(err)
            log.exception("the engine stopped on an error")

    thread = threading.Thread(target=serve, name="format-engine", daemon=True)
    thread.start()
    deadline = time.monotonic() + START_LIMIT
    while not server.started:
        if failure or not thread.is_alive():
            raise RuntimeError(f"the engine stopped before it served: {failure[0] if failure else 'no reason given'}")
        if time.monotonic() > deadline:
            raise RuntimeError(f"the engine did not start within {int(START_LIMIT)} seconds")
        time.sleep(0.05)
    log.info("android engine serving on 127.0.0.1:%s with data in %s", port, data)
    _HELD.update(server=server, thread=thread, address=f"http://127.0.0.1:{port}\n{window_key.KEY}")
    return _HELD["address"]


def running() -> bool:
    thread = _HELD.get("thread")
    return bool(thread is not None and thread.is_alive())


def stop() -> None:
    server = _HELD.get("server")
    if server is not None:
        server.should_exit = True
