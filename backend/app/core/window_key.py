import hashlib
import hmac
import json
import os
import secrets
import time
from pathlib import Path

HEADER = "x-format-window-key"
AGENT_HEADER = "x-format-agent-key"
AGENT_ENV = "FORMAT_AGENT_KEY"
AGENT_FILE = "agent.key"
STDOUT_ENV = "FORMAT_WINDOW_KEY_STDOUT"
CLAIM_ENV = "FORMAT_WINDOW_CLAIM"
LINE = "format-window-key: "
REFUSED = "Only the FormAT window can do this"
NO_AGENT_KEY = "Outside agents reach FormAT through ./format mcp, which sends the agent key FormAT writes to its data folder at start; this call had no valid key"
TICKET_LIFE = 30.0
READS = ("GET", "HEAD", "OPTIONS")
OPEN = ("/api/window/key",)
MCP = "/mcp"
CHAT_MCP = "/mcp/chat"
AGENT_PREFIXES = ("/api/commands/",)
PRIVATE_READS = ("/api/browser/frame", "/api/agents/consent")
KEY = secrets.token_urlsafe(32)
AGENT_KEY = secrets.token_urlsafe(32)
STATE = {"claimed": False, "secondClaim": False}
TICKETS: dict[str, float] = {}


def stdout_mode() -> bool:
    return os.environ.get(STDOUT_ENV) == "1"


def _same(value, key: str) -> bool:
    return isinstance(value, str) and bool(value) and hmac.compare_digest(value.encode("utf-8"), key.encode("utf-8"))


def valid(value) -> bool:
    return _same(value, KEY)


def agent_valid(value) -> bool:
    return _same(value, AGENT_KEY)


def paired(scope) -> bool:
    return scope.get("format.paired") is True


def header_of(scope, name: str = HEADER) -> str | None:
    return next((v.decode("latin-1") for k, v in scope.get("headers", []) if k.decode("latin-1").lower() == name), None)


def is_agent(scope) -> bool:
    return agent_valid(header_of(scope, AGENT_HEADER))


def agent_key_path(data: Path) -> Path:
    return data / AGENT_FILE


def write_agent_key(data: Path) -> Path:
    path = agent_key_path(data)
    data.mkdir(parents=True, exist_ok=True)
    temp = path.with_name(f".{AGENT_FILE}.{secrets.token_hex(6)}")
    fd = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_NOFOLLOW", 0), 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as handle:
        handle.write(AGENT_KEY)
    os.replace(temp, path)
    return path


def read_agent_key(data: Path) -> str:
    given = os.environ.get(AGENT_ENV, "").strip()
    if given:
        return given
    try:
        return agent_key_path(data).read_text(encoding="utf-8").strip()
    except OSError:
        return ""


def is_window(scope) -> bool:
    return paired(scope) or valid(header_of(scope))


def own_window(scope) -> bool:
    return not paired(scope) and valid(header_of(scope))


def _digest(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


CLAIM_DIGEST = _digest(os.environ[CLAIM_ENV]) if os.environ.get(CLAIM_ENV) else ""
os.environ.pop(CLAIM_ENV, None)


def claim_open() -> bool:
    return bool(CLAIM_DIGEST) and not stdout_mode()


def claim_code_ok(code) -> bool:
    return claim_open() and isinstance(code, str) and bool(code) and hmac.compare_digest(_digest(code), CLAIM_DIGEST)


def claim() -> str | None:
    if STATE["claimed"]:
        STATE["secondClaim"] = True
        return None
    STATE["claimed"] = True
    return KEY


def ticket() -> str:
    now = time.monotonic()
    for old in [t for t, at in TICKETS.items() if now - at > TICKET_LIFE]:
        TICKETS.pop(old, None)
    value = secrets.token_urlsafe(24)
    TICKETS[value] = now
    return value


def spend(value) -> bool:
    if not isinstance(value, str) or not value:
        return False
    at = TICKETS.pop(value, None)
    return at is not None and time.monotonic() - at <= TICKET_LIFE


def agent_path(method, path: str) -> bool:
    return path == MCP or (method == "POST" and path.startswith(AGENT_PREFIXES))


def needs_key(method, path: str) -> bool:
    if path == MCP:
        return True
    if method in READS:
        return path in PRIVATE_READS
    return path not in OPEN


def admitted(scope) -> bool:
    method, path = scope.get("method"), str(scope.get("path", ""))
    if path == CHAT_MCP:
        from app import chat_mcp
        return chat_mcp.valid(header_of(scope, chat_mcp.HEADER))
    if not needs_key(method, path) or is_window(scope):
        return True
    return agent_path(method, path) and is_agent(scope)


class WindowKeyGuard:
    def __init__(self, app) -> None:
        self.app = app

    async def __call__(self, scope, receive, send) -> None:
        if scope["type"] != "http" or admitted(scope):
            await self.app(scope, receive, send)
            return
        path = str(scope.get("path", ""))
        body = json.dumps({"detail": NO_AGENT_KEY if agent_path(scope.get("method"), path) else REFUSED}).encode("utf-8")
        await send({"type": "http.response.start", "status": 403, "headers": [(b"content-type", b"application/json"), (b"content-length", str(len(body)).encode())]})
        await send({"type": "http.response.body", "body": body})
