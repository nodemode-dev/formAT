import re

from app import providers
from app.core import secrets
from app.engine import events
from app.engine.commands import CommandError, command
from app.providers.openai_compatible import key_name

ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,30}$")


def _row(p) -> dict:
    e = p.entry
    return {"id": p.name, "name": e.get("name") or p.name, "baseUrl": e.get("baseUrl"), "models": list(e.get("models") or []), "builtIn": bool(e.get("builtIn")),
            "needsKey": bool(e.get("needsKey", True)), "keySet": bool(secrets.api_key(key_name(p.name))), "keyHint": secrets.hint(key_name(p.name)),
            "tools": e.get("tools", True), "configured": p.configured()}


@command("providers.list", "Providers", mutates=False,
         description="Model providers besides Anthropic: Ollama on this computer and every endpoint the person added that speaks the OpenAI chat completions format, with whether each has its key.")
def list_() -> dict:
    return {"providers": [_row(p) for p in providers.custom()]}


@command("providers.add", "Add a provider",
         {"id": {"type": "string", "required": True, "description": "a short lowercase name, letters, digits and dashes, used in model ids as id/model"},
          "name": {"type": "string", "description": "the name shown in the model menu"},
          "baseUrl": {"type": "string", "required": True, "description": "the API's base address, ending before /chat/completions, such as https://openrouter.ai/api/v1"},
          "key": {"type": "string", "description": "the API key, kept in FormAT's key file; omit for an endpoint without one or to keep the saved key"},
          "models": {"type": "array", "items": {"type": "string"}, "description": "model names to offer; omit to read them from the endpoint's /models"},
          "tools": {"type": "boolean", "description": "false when its models cannot call tools"}},
         description="Adds or updates a provider that speaks the OpenAI chat completions format (OpenAI, OpenRouter, Groq, Mistral, Together, LM Studio, a server of your own). Its models appear in the model menu as id/model.")
def add(id: str, baseUrl: str, name: str | None = None, key: str | None = None, models: list | None = None, tools: bool | None = None) -> dict:
    if not ID.match(id or "") or id == "anthropic":
        raise CommandError("providers.add: id is 1 to 31 lowercase letters, digits or dashes, and not anthropic")
    if not re.match(r"^https?://[^\s]+$", baseUrl or ""):
        raise CommandError("providers.add: baseUrl is an http or https address")
    items = [e for e in providers.entries() if not e.get("builtIn") or e["id"] == id]
    old = next((e for e in items if e["id"] == id), {})
    entry = {**old, "id": id, "name": (name or old.get("name") or id).strip()[:40], "baseUrl": baseUrl.strip().rstrip("/"),
             "needsKey": bool(key) or bool(old.get("needsKey")) if id != "ollama" else False,
             "models": [str(m).strip() for m in (models if models is not None else old.get("models") or []) if str(m).strip()][:200],
             "tools": old.get("tools", True) if tools is None else bool(tools)}
    entry.pop("builtIn", None)
    providers.save_entries([e for e in items if e["id"] != id] + [entry])
    if key:
        secrets.save(key_name(id), key.strip())
    events.publish("providers.changed")
    return {"provider": _row(providers.get(id))}


@command("providers.remove", "Remove a provider", {"id": {"type": "string", "required": True}},
         description="Removes a provider the person added and its saved key. Ollama goes back to its default address instead.")
def remove(id: str) -> dict:
    items = providers.entries()
    if not any(e["id"] == id for e in items):
        raise CommandError(f"No provider {id}; providers.list gives the ids", 404)
    providers.save_entries([e for e in items if e["id"] != id and not e.get("builtIn")])
    secrets.clear(key_name(id))
    events.publish("providers.changed")
    return {"removed": id}


@command("providers.test", "Test a provider", {"id": {"type": "string", "required": True}}, mutates=False,
         description="Reads the provider's model list now and says how many models it offers, or why it could not.")
def test(id: str) -> dict:
    try:
        p = providers.get(id)
    except providers.ProviderError as exc:
        raise CommandError(str(exc), 404) from None
    try:
        got = p.test()
    except providers.ProviderError as exc:
        return {"ok": False, "error": str(exc)}
    return got | {"modelIds": [m["id"] for m in p.list_models()][:50]}
