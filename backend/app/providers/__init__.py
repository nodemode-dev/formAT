from app.providers.base import Provider, ProviderError, StreamEvent
from app.providers.anthropic_provider import AnthropicProvider
from app.providers.openai_compatible import OpenAICompatibleProvider

PROVIDERS: dict[str, Provider] = {"anthropic": AnthropicProvider()}
STORE_KEY = "providers.custom"
OLLAMA = {"id": "ollama", "name": "Ollama", "baseUrl": "http://127.0.0.1:11434/v1", "needsKey": False, "builtIn": True, "models": [], "tools": True}
_custom: dict[str, OpenAICompatibleProvider] = {}


def entries() -> list[dict]:
    import json

    from app.engine import store
    row = store.row("SELECT value FROM meta WHERE key = ?", (STORE_KEY,))
    saved = json.loads(row["value"]) if row else []
    ours = [e for e in saved if isinstance(e, dict) and e.get("id")]
    ollama = next((e for e in ours if e["id"] == "ollama"), None)
    return ([] if ollama else [dict(OLLAMA)]) + ours


def save_entries(items: list[dict]) -> None:
    import json

    from app.engine import store
    store.run("INSERT INTO meta(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", (STORE_KEY, json.dumps(items)))
    _custom.clear()


def custom() -> list[OpenAICompatibleProvider]:
    out = []
    for e in entries():
        known = _custom.get(e["id"])
        if known is None or known.entry != e:
            known = _custom[e["id"]] = OpenAICompatibleProvider(e)
        out.append(known)
    return out


def get(name: str = "anthropic") -> Provider:
    if name in PROVIDERS:
        return PROVIDERS[name]
    for p in custom():
        if p.name == name:
            return p
    raise ProviderError(f"No provider {name}; Format has {', '.join([*PROVIDERS, *(p.name for p in custom())])}")


def provider_of(model_id: str) -> str:
    head = model_id.split("/", 1)[0] if "/" in model_id else ""
    return head if head and any(p.name == head for p in custom()) else "anthropic"


__all__ = ["Provider", "ProviderError", "StreamEvent", "PROVIDERS", "get", "custom", "entries", "save_entries", "provider_of"]
