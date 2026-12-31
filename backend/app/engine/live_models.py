import json
import subprocess
import tempfile
import threading
import time

from app import providers
from app.engine import store
from app.providers.anthropic_provider import FALLBACK_MODELS

FRESH_FOR = 600
RETRY_AFTER = 60
ANSWERS_IN = 20
ASK = {"type": "control_request", "request_id": "format-models", "request": {"subtype": "initialize", "hooks": None}}
EFFORT_KEYS = ("low", "medium", "high", "xhigh", "max")

_lock = threading.Lock()
_told: dict = {"key": None, "items": None, "at": 0.0, "error": None}


def _name(row: dict) -> str:
    first = str(row.get("description") or "").split(" \u00b7 ")[0].strip()
    said = first if first and any(c.isdigit() for c in first) and len(first) < 40 else str(row.get("displayName") or row["value"])
    return said if said.startswith("Claude ") else f"Claude {said}"


def _row(row: dict) -> dict:
    value = str(row["value"])
    levels = [e for e in EFFORT_KEYS if e in (row.get("supportedEffortLevels") or [])]
    caps = {"effort": {"supported": bool(row.get("supportsEffort", levels)), **{e: {"supported": e in levels} for e in EFFORT_KEYS}}} if "supportsEffort" in row or levels else {}
    line = value.split("[")[0]
    return {"id": str(row.get("resolvedModel") or value), "display_name": _name(row), "line": line if line in ("opus", "sonnet", "haiku", "fable", "mythos") else None, "capabilities": caps}


def _ask(program: str, env: dict) -> list[dict]:
    from app.engine import agent_lookup
    words = agent_lookup.start_argv([program, "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose",
                                     "--permission-prompt-tool", "stdio", "--setting-sources", "user", "--strict-mcp-config"], env)
    proc = subprocess.Popen(words, cwd=tempfile.gettempdir(), env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, bufsize=1)
    stop = threading.Timer(ANSWERS_IN, proc.kill)
    stop.start()
    try:
        proc.stdin.write(json.dumps(ASK) + "\n")
        proc.stdin.flush()
        for line in proc.stdout:
            try:
                said = json.loads(line)
            except ValueError:
                continue
            if isinstance(said, dict) and said.get("type") == "control_response":
                rows = ((said.get("response") or {}).get("response") or {}).get("models") or []
                return [r for r in rows if isinstance(r, dict) and r.get("value")]
        return []
    except OSError:
        return []
    finally:
        stop.cancel()
        proc.kill()
        proc.wait()
        proc.stdin.close()
        proc.stdout.close()


def claude_code(fresh: bool = False, any_age: bool = False) -> list[dict]:
    from app.engine import claude_code as route
    found = route.info(fresh)
    if not found.get("installed") or not found.get("path"):
        raise providers.ProviderError(found.get("said") or "Claude Code is not installed")
    key = f"{found['path']} {found.get('version')}"
    with _lock:
        age = time.time() - _told["at"]
        if _told["key"] == key and not fresh and (any_age or age < (FRESH_FOR if _told["items"] else RETRY_AFTER)):
            if _told["items"]:
                return _told["items"]
            raise providers.ProviderError(_told["error"])
        rows = _ask(found["path"], route.child_env(found["path"]))
        items: list[dict] = []
        for row in sorted(rows, key=lambda r: r.get("value") == "default"):
            made = _row(row)
            if made["id"] != "default" and made["id"] not in {i["id"] for i in items}:
                items.append(made)
        _told.update(key=key, items=items or None, at=time.time(), error="Claude Code did not say which models it offers; update it with `claude update`")
        if not items:
            raise providers.ProviderError(_told["error"])
        return items


def _keep(source: str, tag: str | None, items: list[dict]) -> None:
    kept = _kept(source, tag)
    if kept and kept["items"] == items and time.time() - kept["at"] < 3600:
        return
    store.run("INSERT INTO meta(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
              (f"models.{source}", json.dumps({"tag": tag, "at": time.time(), "items": items})))


def _kept(source: str, tag: str | None) -> dict | None:
    rows = store.rows("SELECT value FROM meta WHERE key = ?", (f"models.{source}",))
    try:
        kept = json.loads(rows[0]["value"]) if rows else None
    except ValueError:
        return None
    return kept if isinstance(kept, dict) and kept.get("tag") == tag and kept.get("items") else None


_agents: dict[str, dict] = {}
_agent_locks = {"codex": threading.Lock(), "antigravity": threading.Lock()}


def kept_agent_models(engine: str) -> list[dict]:
    kept = _kept(engine, None)
    return kept["items"] if kept else []


def agent(engine: str, fresh: bool = False, any_age: bool = False) -> dict:
    from app.engine import antigravity_chat, codex_chat
    with _agent_locks[engine]:
        told = _agents.get(engine)
        if told and not fresh and (any_age or time.time() - told["at"] < (RETRY_AFTER if told["error"] else FRESH_FOR)):
            return told
        source = codex_chat if engine == "codex" else antigravity_chat
        told = {"items": [], "signedIn": None, "error": None, "at": time.time()}
        try:
            got = source.probe()
            told |= {"items": got["models"], "signedIn": got["signedIn"], "error": None if got["signedIn"] else source.SIGN_IN}
        except (providers.ProviderError, OSError) as exc:
            told["error"] = str(exc)
        if told["items"]:
            _keep(engine, None, told["items"])
        _agents[engine] = told
        return told


def _agent_listed(engine: str, fresh: bool, any_age: bool) -> dict:
    told = agent(engine, fresh, any_age)
    kept = None if told["items"] else _kept(engine, None)
    return {"items": told["items"] or (kept or {}).get("items") or [], "source": engine, "error": told["error"], "at": kept["at"] if kept else told["at"]}


def listed(settings: dict, fresh: bool = False, any_age: bool = False) -> dict:
    if settings.get("chatEngine") in _agent_locks:
        return _agent_listed(settings["chatEngine"], fresh, any_age)
    api = providers.get("anthropic")
    if fresh:
        api.forget_models()
    choice = settings.get("chatEngine", "auto")
    source = "anthropic"
    if choice == "claude-code" or (choice == "auto" and not api.configured()):
        from app.engine import claude_code as route
        if choice == "claude-code" or route.info()["installed"]:
            source = "claude-code"
    tag = api.key_tag() if source == "anthropic" else None
    try:
        items = api.list_models() if source == "anthropic" else claude_code(fresh, any_age)
    except providers.ProviderError as exc:
        kept = _kept(source, tag) if source != "anthropic" or tag else None
        if kept:
            return {"items": kept["items"], "source": source, "error": str(exc), "at": kept["at"]}
        return {"items": FALLBACK_MODELS, "source": "fallback", "error": str(exc), "at": None}
    _keep(source, tag, items)
    return {"items": items, "source": source, "error": None, "at": api.models_at() if source == "anthropic" else _told["at"]}
