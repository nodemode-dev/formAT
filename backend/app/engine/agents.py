import json
import re
import secrets
import threading
import time
from pathlib import Path
from urllib.parse import urlsplit

from app.engine import events
from app.engine.commands import CommandError, command, validate

WAIT_SECONDS = 90
MAX_WAITING = 4
OFFERS = ("deny", "once", "always")
ARGS_CAP = 20_000
EXEMPT: frozenset[str] = frozenset()
ALWAYS_ASK_PREFIXES = ("terminal.",)
CODE_GROUPS = frozenset({"connector", "plugin", "marketplace", "skill", "schedule"})
ALWAYS_ASK = frozenset({
    "keys.set", "keys.clear", "tool.approve", "tool.answer", "conversation.allowAll", "conversation.setConnector", "settings.set", "browser.install",
    "providers.add", "providers.set", "providers.use", "providers.remove", "formcite.pair", "formcite.poll", "formcite.forget",
    "apps.set", "apps.start", "apps.openChat", "connector.installBundle", "weather.now", "weather.setPlace", "weather.clearPlace",
})
NOT_CODE = frozenset({"chat.send"})
SECRET_ARGS = {"keys.set": {"key"}, "providers.add": {"key"}, "providers.set": {"key"}, "marketplace.add": {"token"}, "connector.add": {"token", "clientSecret"}, "connector.update": {"token"}}
MAP_ARGS = {"connector.add": {"env", "headers"}}
URL_ARGS = {"connector.add": {"url"}, "marketplace.add": {"source"}}
_URL = re.compile(r"^(https?|ssh|git)://", re.I)
SECRET_NAME = re.compile(r"(?i)token|key|secret|password|passwd|authorization|cookie|credential")
_INVISIBLE = re.compile(r"[\u0000-\u0008\u000b-\u001f\u007f​-‏‪-‮⁠-⁩﻿]")
_REF_SHORT = re.compile(r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+(?:[@#].+)?$")
_REMOTE = re.compile(r"^(https?|ssh|git)://|^git@")
_DRIVE = re.compile(r"^[A-Za-z]:[\\/]")
BLOCKED = "The person has turned off outside agents in Format's Settings, so this call was refused. Do not retry unless they ask you to."
NO_WINDOW = "FormAT's window is not open, so nobody can approve this call. Ask the person to open FormAT, then retry."
NO_ANSWER = "Nobody answered the permission question in FormAT's window within 90 seconds. Ask the person to answer it there, then retry."
DECLINED = "The person declined this call in FormAT's window. Do not retry unless they ask you to."
PATH_REFUSED = "Outside agents cannot name a folder or file on this computer for {cid} ({arg}); ask the person to do it in FormAT's window."
TOO_LONG = ("The arguments to {cid} are {size} characters, more than the {cap} FormAT shows the person when it asks; send a shorter call, "
            "or ask the person to allow outside agents in Settings first.")
TOO_MANY ="FormAT's window already has several questions from outside agents waiting; wait for the person to answer them, then retry."
CHOICE_REFUSED ="Only the person, in FormAT's window, can change whether outside agents may use FormAT."
_seen: dict[str, dict] = {}
_waiting: dict[str, dict] = {}
_always: set[str] = set()
_lock = threading.Lock()


def _setting() -> str:
    from app.engine.cmd_settings import current
    return current().get("outsideAgents", "ask")


def _label(client: str) -> str:
    return (client or "an outside agent").strip()[:80] or "an outside agent"


def note(client: str, channel: str) -> None:
    with _lock:
        entry = _seen.setdefault(client, {"name": client, "channel": channel, "first": time.time(), "calls": 0})
        entry["last"] = time.time()
        entry["channel"] = channel
        entry["calls"] += 1


def _mutates(cid: str) -> bool:
    from app.engine.commands import REGISTRY
    spec = REGISTRY.get(cid)
    return spec is None or spec.mutates


def always_asks(cid: str) -> bool:
    if cid in ALWAYS_ASK or cid.startswith(ALWAYS_ASK_PREFIXES):
        return True
    return cid.split(".")[0] in CODE_GROUPS and _mutates(cid)


def _mask_query(query: str) -> str:
    parts = []
    for part in query.split("&"):
        name, eq, _ = part.partition("=")
        parts.append(f"{name}=(hidden)" if eq and SECRET_NAME.search(name) else part)
    return "&".join(parts)


def _mask_url(text: str) -> str:
    if not _URL.match(text) or any(ch.isspace() or ch == "\\" for ch in text):
        return text
    authority = text.split("://", 1)[1].split("/", 1)[0]
    if "@" in authority and any(ch in authority.rsplit("@", 1)[0] for ch in "#?"):
        return text
    try:
        parts = urlsplit(text)
        parts.port
    except ValueError:
        return text
    host = parts.netloc.rsplit("@", 1)[-1]
    user = ""
    if "@" in parts.netloc:
        name, colon, _ = parts.netloc.rsplit("@", 1)[0].partition(":")
        user = f"{name}:(hidden)@" if colon else "(hidden)@"
    query = f"?{_mask_query(parts.query)}" if parts.query else ""
    fragment = f"#{parts.fragment}" if parts.fragment else ""
    return f"{parts.scheme}://{user}{host}{parts.path}{query}{fragment}"


def _shown(cid: str, name: str, value):
    if name in SECRET_ARGS.get(cid, ()) and value not in (None, "", {}, []):
        return "(hidden)"
    if name in MAP_ARGS.get(cid, ()) and isinstance(value, dict):
        return {k: "(hidden)" if SECRET_NAME.search(str(k)) else v for k, v in value.items()}
    if name in URL_ARGS.get(cid, ()) and isinstance(value, str):
        return _mask_url(value)
    return value


def describe_args(cid: str, params: dict) -> str:
    shown = {k: _shown(cid, k, v) for k, v in params.items()}
    text = _INVISIBLE.sub(lambda m: f"\\u{ord(m.group(0)):04x}", json.dumps(shown, ensure_ascii=False, default=str))
    if len(text) > ARGS_CAP:
        raise CommandError(TOO_LONG.format(cid=cid, size=len(text), cap=ARGS_CAP), 413)
    return text


def _local_folder(cid: str, value) -> bool:
    if value is None or (isinstance(value, str) and not value.strip()):
        return False
    if cid == "plugin.add" or not isinstance(value, str):
        return True
    v = value.strip()
    if v.startswith(("/", "~", ".", "\\")) or _DRIVE.match(v) or "\\" in v or ".." in v.split("/"):
        return True
    if _REMOTE.match(v):
        return False
    if not _REF_SHORT.match(v):
        return True
    try:
        return Path(re.sub(r"[@#].*$", "", v)).expanduser().exists()
    except (OSError, ValueError):
        return True


def path_refusal(cid: str, params: dict) -> str | None:
    arg = {"plugin.add": "path", "marketplace.add": "source"}.get(cid)
    if arg and _local_folder(cid, params.get(arg)):
        return PATH_REFUSED.format(cid=cid, arg=arg)
    return None


def _tool(cid: str) -> str:
    from app.agent_guide import tool_name
    return tool_name(cid)


def ask(client: str, channel: str, cid: str, params: dict, always: bool) -> None:
    if events.own_watching() == 0:
        raise CommandError(NO_WINDOW, 403)
    rid = secrets.token_urlsafe(12)
    request = {"id": rid, "agent": client, "agentSelfReported": True, "channel": channel, "command": cid, "tool": _tool(cid),
               "args": describe_args(cid, params), "offers": list(OFFERS if always else OFFERS[:2]), "expires": int((time.time() + WAIT_SECONDS) * 1000)}
    held = {"request": request, "event": threading.Event(), "answer": None}
    with _lock:
        if len(_waiting) >= MAX_WAITING:
            raise CommandError(TOO_MANY, 429)
        _waiting[rid] = held
    events.publish_own("agents.consent", request=request)
    try:
        held["event"].wait(WAIT_SECONDS)
    finally:
        with _lock:
            _waiting.pop(rid, None)
        events.publish_own("agents.consent.done", id=rid)
    if held["answer"] is None:
        raise CommandError(NO_ANSWER, 403)
    if held["answer"] == "deny":
        raise CommandError(DECLINED, 403)


def answer(rid: str, reply: str) -> dict:
    with _lock:
        held = _waiting.get(rid)
        if held is None or time.time() * 1000 >= held["request"]["expires"]:
            raise CommandError("That request is no longer waiting.", 404)
        offers = held["request"]["offers"]
        if reply not in offers:
            raise CommandError(f"answer is one of {', '.join(offers)}", 400)
        held["answer"] = reply
        if reply == "always":
            _always.add(held["request"]["command"])
    held["event"].set()
    return {"id": rid, "answer": reply, "alwaysAllowed": sorted(_always)}


def pending() -> list[dict]:
    with _lock:
        return [dict(h["request"]) for h in _waiting.values()]


def forget_always() -> None:
    with _lock:
        _always.clear()


def require_outside(client: str, channel: str, cid: str, params: dict | None, generic: bool = False) -> None:
    if cid in EXEMPT:
        return
    client = _label(client)
    note(client, channel)
    params = params if isinstance(params, dict) else {}
    state = _setting()
    if state == "blocked":
        raise CommandError(BLOCKED, 403)
    if cid == "settings.set" and params.get("key") == "outsideAgents":
        raise CommandError(CHOICE_REFUSED, 403)
    refused = path_refusal(cid, params)
    if refused:
        raise CommandError(refused, 403)
    validate(cid, params)
    if always_asks(cid):
        ask(client, channel, cid, params, always=False)
    else:
        with _lock:
            granted = cid in _always
        if state == "allowed" or granted:
            return
        ask(client, channel, cid, params, always=not generic)
    refused = path_refusal(cid, params)
    if refused:
        raise CommandError(refused, 403)


WINDOW_ONLY = "Only the FormAT window on this computer can do this."
_PAIRING_KEYS = ("pairUrl", "qr", "pairExpiresIn", "pending")


def refuse_window_only(cid: str, params: dict | None = None) -> None:
    from app.engine.commands import window_only
    if window_only(cid):
        raise CommandError(WINDOW_ONLY, 403)
    if cid == "settings.set" and isinstance(params, dict) and params.get("key") == "outsideAgents":
        raise CommandError(CHOICE_REFUSED, 403)


def outside_result(cid: str, result):
    if cid.startswith("devices.") and isinstance(result, dict) and any(k in result for k in _PAIRING_KEYS):
        kept = {k: v for k, v in result.items() if k not in _PAIRING_KEYS}
        return kept | {"pairUrl": None, "qr": None, "pending": [], "pairing": "Only FormAT's window shows the pairing link"}
    return result


@command("agents.status", "Outside agents", mutates=False,
         description="Whether outside agents (coding agents over MCP) may use Format (outsideAgents: ask, allowed or blocked), which ones have called since the engine started (names as each agent reported them), and which tools the person allowed always for this run.")
def status() -> dict:
    with _lock:
        clients = sorted((dict(v) for v in _seen.values()), key=lambda c: -c.get("last", 0))
        always = sorted(_always)
    return {"outsideAgents": _setting(), "clients": clients, "alwaysAllowed": always}
