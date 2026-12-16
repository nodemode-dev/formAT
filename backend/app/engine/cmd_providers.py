from app import providers
from app.core import secrets
from app.engine import events
from app.engine.commands import CommandError, command
from app.providers import providers as setting


def _row(e: dict, active: str) -> dict:
    name = setting.secret_name(e)
    p = providers.get(e["id"]) if e["id"] in providers.PROVIDERS else None
    configured = p.configured() if p else (bool(e["base_url"]) and (not setting.needs_key(e) or bool(secrets.api_key(name))))
    return {"id": e["id"], "kind": e["kind"], "name": e["name"], "baseUrl": e["base_url"], "model": e["model"], "models": list(e.get("models") or []),
            "tools": e.get("tools") is not False, "needsKey": setting.needs_key(e), "local": setting.is_local(e), "keySet": bool(secrets.api_key(name)),
            "keyHint": secrets.hint(name), "configured": configured, "active": e["id"] == active, "native": e["id"] in providers.PROVIDERS}


def _changed(data: dict, pid: str | None = None) -> dict:
    events.publish("providers.changed")
    rows = [_row(e, data["active"]) for e in data["list"]]
    return {"provider": next(r for r in rows if r["id"] == pid)} if pid else {"active": data["active"], "providers": rows}


def _key(pid: str, entry: dict, key: str | None) -> None:
    if key is None or not key.strip():
        return
    value = key.strip()
    if any(c.isspace() for c in value) or len(value) > 4096:
        raise CommandError("That does not look like an API key")
    secrets.save(setting.secret_name(entry), value)


def _apply(entry: dict, baseUrl: str | None, name: str | None, model: str | None, models: list | None, tools: bool | None) -> None:
    if baseUrl is not None:
        if not setting.is_local(entry):
            raise CommandError(f"{entry['name']}'s address is fixed")
        entry["base_url"] = baseUrl.strip().rstrip("/")
    if name is not None and entry["kind"] == "custom":
        entry["name"] = name.strip()[:40] or entry["name"]
    if model is not None:
        entry["model"] = model.strip()[:200]
    if models is not None:
        entry["models"] = [str(m).strip() for m in models if str(m).strip()][:200]
    if tools is not None:
        entry["tools"] = bool(tools)


def _save(data: dict) -> dict:
    try:
        return setting.save(data)
    except setting.SettingError as exc:
        raise CommandError(f"providers: {exc}") from None


@command("providers.list", "Providers", mutates=False,
         description="Every model provider: the presets (OpenCode, OpenCode Go, Anthropic, OpenAI, xAI, Google, OpenRouter, Ollama, LM Studio) and the person's own OpenAI-compatible providers, with which one is in use, each one's address, chosen model and whether its key is set.")
def list_() -> dict:
    data = setting.load()
    return {"active": data["active"], "providers": [_row(e, data["active"]) for e in data["list"]]}


@command("providers.add", "Add a provider",
         {"name": {"type": "string", "required": True, "description": "the name shown in the model menu"},
          "baseUrl": {"type": "string", "required": True, "description": "the API's base address, ending before /chat/completions, such as https://example.com/v1"},
          "key": {"type": "string", "description": "the API key, kept in FormAT's key file; omit for a server without one"},
          "model": {"type": "string", "description": "the model to use, typed or picked from the provider's /models"},
          "models": {"type": "array", "items": {"type": "string"}, "description": "model names to offer; omit to read them from the provider's /models"},
          "tools": {"type": "boolean", "description": "false when its models cannot call tools"}},
         description="Adds the person's own provider that speaks the OpenAI chat completions format. Its models appear in the model menu as <id>/<model>; the answer gives the new id.")
def add(name: str, baseUrl: str, key: str | None = None, model: str | None = None, models: list | None = None, tools: bool | None = None) -> dict:
    data = setting.load()
    entry = {"id": setting.new_custom_id(data), "kind": "custom", "name": "", "base_url": "", "model": "", "key_ref": "", "models": [], "tools": True}
    entry["key_ref"] = setting.key_ref(entry["id"])
    _apply(entry, baseUrl, name, model, models, tools)
    if not entry["base_url"]:
        raise CommandError("providers.add: baseUrl is an http or https address")
    data["list"].append(entry)
    data = _save(data)
    _key(entry["id"], entry, key)
    return _changed(data, entry["id"])


@command("providers.set", "Change a provider",
         {"id": {"type": "string", "required": True, "description": "a provider id from providers.list"},
          "key": {"type": "string", "description": "a new API key; omit to keep the saved one"},
          "model": {"type": "string", "description": "the model to use with this provider"},
          "baseUrl": {"type": "string", "description": "a new address, for Ollama, LM Studio and the person's own providers only"},
          "name": {"type": "string", "description": "a new name, for the person's own providers only"},
          "models": {"type": "array", "items": {"type": "string"}, "description": "model names to offer; an empty list reads them from the provider"},
          "tools": {"type": "boolean", "description": "false when its models cannot call tools"}},
         description="Changes one provider: its key, its model, and for Ollama, LM Studio and the person's own providers its address.")
def set_(id: str, key: str | None = None, model: str | None = None, baseUrl: str | None = None, name: str | None = None, models: list | None = None,
         tools: bool | None = None) -> dict:
    data = setting.load()
    entry = setting.find(data, id)
    if entry is None:
        raise CommandError(f"No provider {id}; providers.list gives the ids", 404)
    _apply(entry, baseUrl, name, model, models, tools)
    data = _save(data)
    _key(id, entry, key)
    return _changed(data, id)


@command("providers.remove", "Remove a provider", {"id": {"type": "string", "required": True}},
         description="Removes one of the person's own providers and its saved key. For a preset it forgets the key, the model and a changed address instead.")
def remove(id: str) -> dict:
    data = setting.load()
    entry = setting.find(data, id)
    if entry is None:
        raise CommandError(f"No provider {id}; providers.list gives the ids", 404)
    if entry["kind"] == "custom":
        data["list"] = [e for e in data["list"] if e["id"] != id]
    else:
        known = setting.preset(id)
        entry |= {"base_url": known.base_url if known else entry["base_url"], "model": "", "models": [], "tools": True}
    if data["active"] == id:
        data["active"] = setting.ANTHROPIC
    data = _save(data)
    secrets.clear(setting.secret_name(entry))
    _changed(data)
    return {"removed": id}


@command("providers.test", "Test a provider", {"id": {"type": "string", "required": True}}, mutates=False,
         description="Reads the provider's model list now and says how many models it offers, with their names, or why it could not.")
def test(id: str) -> dict:
    try:
        p = providers.get(id)
    except providers.ProviderError as exc:
        raise CommandError(str(exc), 404) from None
    try:
        listed = p.list_models(fresh=True) if hasattr(p, "test") else p.list_models()
    except providers.ProviderError as exc:
        return {"ok": False, "error": str(exc)}
    names = [str(m.get("display_name") if hasattr(p, "test") else m.get("id")) for m in listed]
    return {"ok": True, "models": len(names), "modelIds": names[:200]}


@command("providers.use", "Use a provider", {"id": {"type": "string", "required": True}},
         description="Makes this provider the one new chats use: the chat model becomes its chosen model, or the first one it lists.")
def use(id: str) -> dict:
    from app.engine import cmd_settings
    data = setting.load()
    entry = setting.find(data, id)
    if entry is None:
        raise CommandError(f"No provider {id}; providers.list gives the ids", 404)
    if id == setting.ANTHROPIC:
        now = str(cmd_settings.current().get("model") or "")
        model = entry["model"] or (now if providers.provider_of(now) == setting.ANTHROPIC else cmd_settings.DEFAULTS["model"])
    else:
        model = entry["model"]
        if not model:
            got = test(id)
            if not got.get("ok") or not got.get("modelIds"):
                raise CommandError(f"Choose a model for {entry['name']} first: {got.get('error') or 'it lists none'}")
            model = got["modelIds"][0]
        model = f"{id}/{model}"
    cmd_settings.set_("model", model)
    setting.set_active(id)
    return _changed(setting.load(), id) | {"model": model}
