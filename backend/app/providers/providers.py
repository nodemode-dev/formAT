import json
import re
import threading
from dataclasses import dataclass

from app.core import secrets

STORE_KEY = "providers"
LEGACY_KEY = "providers.custom"
LEGACY_SECRET = "custom:"
ANTHROPIC = "anthropic"
PLAIN_ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,30}$")
ADDRESS = re.compile(r"^https?://[^\s]+$")
_lock = threading.RLock()


@dataclass(frozen=True)
class Preset:
    id: str
    name: str
    base_url: str
    local: bool


PRESETS = (
    Preset("opencode-zen", "OpenCode", "https://opencode.ai/inference/openai/v1", False),
    Preset("opencode-go", "OpenCode Go", "https://opencode.ai/zen/go/v1", False),
    Preset("anthropic", "Anthropic", "https://api.anthropic.com/v1", False),
    Preset("openai", "OpenAI", "https://api.openai.com/v1", False),
    Preset("xai", "xAI", "https://api.x.ai/v1", False),
    Preset("google", "Google", "https://generativelanguage.googleapis.com/v1beta/openai", False),
    Preset("openrouter", "OpenRouter", "https://openrouter.ai/api/v1", False),
    Preset("ollama", "Ollama", "http://127.0.0.1:11434/v1", True),
    Preset("lmstudio", "LM Studio", "http://127.0.0.1:1234/v1", True),
)


class SettingError(ValueError):
    pass


def preset(pid: str) -> Preset | None:
    return next((p for p in PRESETS if p.id == pid), None)


def key_ref(pid: str) -> str:
    return f"provider:{pid}"


def secret_name(entry: dict) -> str:
    return ANTHROPIC if entry.get("id") == ANTHROPIC else str(entry.get("key_ref") or key_ref(str(entry.get("id"))))


def is_local(entry: dict) -> bool:
    known = preset(str(entry.get("id")))
    return entry.get("kind") == "custom" or bool(known and known.local)


def needs_key(entry: dict) -> bool:
    known = preset(str(entry.get("id")))
    return bool(known and not known.local)


def _fresh(p: Preset) -> dict:
    return {"id": p.id, "kind": "preset", "name": p.name, "base_url": p.base_url, "model": "", "key_ref": key_ref(p.id), "models": [], "tools": True}


def _names(value: object) -> list[str]:
    return [str(m).strip()[:200] for m in value if str(m).strip()][:200] if isinstance(value, list) else []


def normalised(raw: object) -> dict:
    data = raw if isinstance(raw, dict) else {}
    seen: set[str] = set()
    out: list[dict] = []
    for item in data.get("list") or []:
        if not isinstance(item, dict):
            continue
        pid = str(item.get("id") or "")
        known = preset(pid)
        if not PLAIN_ID.match(pid) or pid in seen or (item.get("kind") != "custom" and not known):
            continue
        seen.add(pid)
        row = {"id": pid, "kind": "custom", "name": str(item.get("name") or "").strip()[:40] or "My provider",
               "base_url": str(item.get("base_url") or "").strip().rstrip("/"), "model": str(item.get("model") or "").strip()[:200],
               "key_ref": key_ref(pid), "models": _names(item.get("models")), "tools": item.get("tools") is not False}
        if known:
            row["kind"], row["name"] = "preset", known.name
            if not known.local or not row["base_url"]:
                row["base_url"] = known.base_url
        out.append(row)
    out.extend(_fresh(p) for p in PRESETS if p.id not in seen)
    order = {p.id: i for i, p in enumerate(PRESETS)}
    out.sort(key=lambda e: (e["kind"] != "preset", order.get(e["id"], 0)))
    active = str(data.get("active") or ANTHROPIC)
    return {"active": active if any(e["id"] == active for e in out) else ANTHROPIC, "list": out}


def _meta(key: str):
    from app.engine import store
    row = store.row("SELECT value FROM meta WHERE key = ?", (key,))
    try:
        return json.loads(row["value"]) if row else None
    except ValueError:
        return None


def _write(data: dict) -> None:
    from app.engine import store
    store.run("INSERT INTO meta(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", (STORE_KEY, json.dumps(data)))


def new_custom_id(data: dict) -> str:
    n = 1
    while any(e["id"] == f"custom-{n}" for e in data["list"]):
        n += 1
    return f"custom-{n}"


def _move_key(old_id: str, new_id: str) -> None:
    key = secrets.api_key(LEGACY_SECRET + old_id)
    if key and not secrets.api_key(key_ref(new_id)):
        secrets.save(key_ref(new_id), key)
    if key:
        secrets.clear(LEGACY_SECRET + old_id)


def _migrate(old: list) -> dict:
    data = normalised({})
    for item in old if isinstance(old, list) else []:
        if not isinstance(item, dict) or not item.get("id"):
            continue
        oid = str(item["id"])
        base = str(item.get("baseUrl") or "").strip().rstrip("/")
        models = _names(item.get("models"))
        known = preset(oid)
        if known and (known.local or base in ("", known.base_url)):
            row = next(e for e in data["list"] if e["id"] == oid)
            if known.local and base:
                row["base_url"] = base
        else:
            nid = oid if PLAIN_ID.match(oid) and not known else new_custom_id(data)
            row = {"id": nid, "kind": "custom", "name": str(item.get("name") or oid)[:40], "base_url": base, "model": "", "key_ref": key_ref(nid)}
            data["list"].append(row)
        row |= {"models": models, "tools": item.get("tools") is not False, "model": models[0] if len(models) == 1 else row.get("model", "")}
        _move_key(oid, row["id"])
    setting = _meta("setting.model")
    head = setting.split("/", 1)[0] if isinstance(setting, str) and "/" in setting else ""
    data["active"] = head if any(e["id"] == head for e in data["list"]) else ANTHROPIC
    return normalised(data)


def load() -> dict:
    with _lock:
        stored = _meta(STORE_KEY)
        if isinstance(stored, dict):
            return normalised(stored)
        data = _migrate(_meta(LEGACY_KEY) or [])
        _write(data)
        from app.engine import store
        store.run("DELETE FROM meta WHERE key = ?", (LEGACY_KEY,))
        return data


def save(data: dict) -> dict:
    data = normalised(data)
    for e in data["list"]:
        if not e["base_url"]:
            continue
        if not ADDRESS.match(e["base_url"]):
            raise SettingError(f"{e['name']}'s address is an http:// or https:// address")
        if e["base_url"].startswith("http://") and not is_local(e):
            raise SettingError(f"{e['name']}'s address starts with https://")
    with _lock:
        _write(data)
    return data


def find(data: dict, pid: str) -> dict | None:
    return next((e for e in data["list"] if e["id"] == pid), None)


def set_active(pid: str) -> None:
    with _lock:
        data = load()
        if data["active"] != pid and find(data, pid):
            data["active"] = pid
            _write(data)
