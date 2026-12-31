import json

from app import providers
from app.core import seal
from app.engine import events, store
from app.engine.commands import CommandError, command
from app.harness.request import EFFORT_ORDER, efforts_for

LINE_NOTE = {"opus": "For complex work and everyday tasks", "sonnet": "Fast and capable for most tasks", "haiku": "Fastest for quick answers",
             "fable": "The Mythos tier, with extra safeguards", "mythos": "The Mythos tier"}
EFFORTS = EFFORT_ORDER
ENGINES = {"codex": "Codex", "antigravity": "Antigravity"}
ALL_EFFORTS = ["none", "minimal", *EFFORT_ORDER, "ultra", "persistent"]
DEFAULTS = {"model": "claude-opus-5-6", "effort": "medium", "thinking": True, "permissionMode": "ask", "autoCompact": True, "compactAt": 0.75,
            "webTools": True, "workspaceTools": True, "toolAllow": [], "toolDeny": [], "agentModel": "", "agentLimit": 4, "artifactNetwork": False, "memory": True, "chatSearch": True, "outsideAgents": "ask",
            "sandbox": True, "sandboxNetwork": False, "browserTools": True, "chatEngine": "auto", "claudeCodeDomains": []}
TOOL_NAMES = ["bash", "write", "edit", "browser", "add_plugin", "save_skill"]
CHOICES = {"effort": ALL_EFFORTS, "permissionMode": ["ask", "auto", "plan"], "outsideAgents": ["ask", "allowed", "blocked"], "chatEngine": ["auto", "api", "claude-code", *ENGINES]}


def engine_of(model_id: str) -> str | None:
    head = model_id.split("/", 1)[0] if "/" in model_id else ""
    return head if head in ENGINES else None


def nearest_effort(levels: list[str], wanted: str | None) -> str | None:
    if not levels or wanted in levels:
        return wanted if levels else None
    at = ALL_EFFORTS.index(wanted) if wanted in ALL_EFFORTS else -1
    below = [e for e in ALL_EFFORTS[: at + 1] if e in levels]
    return below[-1] if below else levels[0]


def _engine_shape(m: dict, engine: str) -> dict:
    return {"id": m["id"], "name": m["display_name"], "displayName": m["display_name"], "provider": engine, "providerName": ENGINES[engine], "line": None, "description": m.get("description") or "",
            "efforts": [e["id"] for e in m.get("efforts") or []], "effortNotes": {e["id"]: e["note"] for e in m.get("efforts") or [] if e.get("note")}, "defaultEffort": m.get("default_effort"),
            "isDefault": bool(m.get("default")), "maxTokens": None, "contextWindow": None, "raw": m}


def _engine_model(model_id: str, engine: str) -> dict:
    from app.engine import live_models
    rows = [_engine_shape(m, engine) for m in live_models.kept_agent_models(engine)]
    if model_id == f"{engine}/default":
        chosen = next((m for m in rows if m["isDefault"]), None)
        return (chosen or _engine_shape({"id": model_id, "display_name": f"{ENGINES[engine]} default"}, engine)) | {"id": model_id}
    return next((m for m in rows if m["id"] == model_id), None) or _engine_shape({"id": model_id, "display_name": model_id.split("/", 1)[1]}, engine)


def _write(key: str, value: object) -> None:
    store.run("INSERT INTO meta(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", (key, json.dumps(value)))


def _remember(settings: dict) -> None:
    model = str(settings["model"])
    engine = engine_of(model) or ("claude" if providers.provider_of(model) == "anthropic" else None)
    if engine:
        _write(f"engine.{engine}", {"model": model, "effort": settings["effort"]})


def _recalled(engine: str | None) -> dict:
    row = store.row("SELECT value FROM meta WHERE key = ?", (f"engine.{engine or 'claude'}",))
    if row:
        return json.loads(row["value"])
    if engine is None:
        return {"model": DEFAULTS["model"], "effort": DEFAULTS["effort"]}
    from app.engine import live_models
    first = next((m for m in live_models.kept_agent_models(engine) if m.get("default")), None)
    return {"model": first["id"] if first else f"{engine}/default", "effort": (first or {}).get("default_effort") or DEFAULTS["effort"]}


def _follow_engine(before: dict, engine: str | None) -> None:
    if engine_of(str(before["model"])) == engine and (engine or providers.provider_of(str(before["model"])) == "anthropic"):
        return
    _remember(before)
    kept = _recalled(engine)
    _write("setting.model", kept["model"])
    _write("setting.effort", kept["effort"])
    providers.setting.set_active(providers.provider_of(kept["model"]))


def _follow_model(before: dict, model: str) -> None:
    engine = engine_of(model)
    if providers.provider_of(model) != "anthropic" or engine_of(str(before["model"])) == engine:
        return
    _remember(before)
    _write("setting.chatEngine", engine or "auto")
    _write("setting.effort", _recalled(engine)["effort"])


def _shape(m: dict) -> dict:
    name = m.get("display_name") or m["id"]
    short = name[7:] if name.startswith("Claude ") else name
    line = m.get("line") or next((known for known in LINE_NOTE if f"-{known}-" in m["id"]), None)
    return {"id": m["id"], "name": short, "displayName": name, "provider": "anthropic", "line": line,
            "description": LINE_NOTE.get(line or "", ""), "efforts": efforts_for(m),
            "maxTokens": m.get("max_tokens"), "contextWindow": m.get("max_input_tokens"), "released": m.get("created_at"), "deprecated": m.get("lifecycle") == "deprecated", "raw": m}


def _custom_shape(m: dict, provider_name: str) -> dict:
    return {"id": m["id"], "name": m["display_name"], "displayName": f"{m['display_name']} ({provider_name})", "provider": m["provider"], "providerName": provider_name,
            "line": None, "description": f"Through {provider_name}", "efforts": [], "maxTokens": None, "contextWindow": None, "tools": m.get("tools", True), "raw": m}


def custom_models(fresh: bool = False) -> list[dict]:
    out = []
    for p in providers.custom():
        if not p.configured():
            continue
        try:
            out += [_custom_shape(m, p.entry.get("name") or p.name) for m in p.list_models(fresh)]
        except providers.ProviderError:
            continue
    return out


def model_records(fresh: bool = False, any_age: bool = False) -> tuple[list[dict], dict]:
    from app.engine import live_models
    live = live_models.listed(current(), fresh, any_age)
    engine = live["source"] if live["source"] in ENGINES else None
    return [_engine_shape(m, engine) if engine else _shape(m) for m in live["items"]] + custom_models(fresh), live


def find_model(model_id: str) -> dict:
    if engine_of(model_id):
        return _engine_model(model_id, engine_of(model_id))
    models, _ = model_records(any_age=True)
    for m in models:
        if m["id"] == model_id:
            return m
    return _shape({"id": model_id, "display_name": model_id})


def current() -> dict:
    out = dict(DEFAULTS)
    for r in store.rows("SELECT key, value FROM meta WHERE key LIKE 'setting.%'"):
        out[r["key"][8:]] = json.loads(r["value"])
    return seal.effective(out)


@command("models.list", "Models", {"fresh": {"type": "boolean", "description": "Ask again now instead of using the answer of the last 10 minutes"}}, mutates=False,
         description="The models that can be used now, newest first, with the effort levels each supports, from whoever answers the chats: the Anthropic models endpoint (source anthropic) or the installed agent program that answers (source claude-code, codex or antigravity), then those of the other providers. Models of Codex and Antigravity are named codex/<model> and antigravity/<model>, with effortNotes (what each level does) and defaultEffort when the program says so. Kept 10 minutes; fresh true asks again. When the source does not answer, the last list it gave comes back with the reason in error, and only without one a built-in list marked source fallback. checkedAt is when the list was read.")
def models(fresh: bool = False) -> dict:
    items, live = model_records(fresh)
    for m in items:
        m.pop("raw", None)
    return {"models": items, "efforts": EFFORTS, "source": live["source"], "error": live["error"], "checkedAt": live["at"]}


@command("settings.get", "Settings", mutates=False, description="The chat settings: model, effort, thinking, permission mode, autoCompact and compactAt.")
def get() -> dict:
    return current()


@command("settings.set", "Change a setting", {"key": {"type": "string", "required": True, "enum": list(DEFAULTS)}, "value": {"required": True}},
         description="Sets one chat setting: model takes a model id from models.list, effort one of the levels models.list gives for the model (none, minimal, low, medium, high, xhigh, max, ultra, persistent; a level the model does not have becomes the nearest one below), permissionMode ask, auto or plan, thinking (show Claude's thinking) true or false, autoCompact (summarize long chats) true or false, compactAt the share of the context window that triggers it, 0.05 to 0.95, webTools (web search and fetch) and workspaceTools (bash and files in the chat's folder) true or false, toolAllow and toolDeny lists of bash, write, edit, browser, add_plugin, save_skill, agentModel the sub-agents' model id (empty for the chat's model), agentLimit the most sub-agents in one reply, 0 to 10, artifactNetwork (let artifact pages load images and data from the internet) true or false, memory (Claude keeps notes across chats with the memory tool; on unless turned off, and off per chat with conversation.memory) true or false, chatSearch (Claude can search past chats with search_chats) true or false, outsideAgents (coding agents using Format over MCP) ask, allowed or blocked, sandbox (Claude's bash runs sandboxed: only the chat's folder writable, the home folder hidden) true or false, sandboxNetwork (let sandboxed commands reach the network) true or false, browserTools (Claude can use the built-in browser) true or false, chatEngine (who answers: auto uses the API key when set and otherwise the person's Claude Code sign-in, api, claude-code, codex, or antigravity, each through the installed program and the person's own sign-in there; every engine keeps its own model and effort, and choosing a model of another engine chooses that engine) auto, api, claude-code, codex or antigravity, claudeCodeDomains (the only host names the sandboxed commands of Claude Code and Codex may reach, such as example.com or *.example.com; empty for no network) a list.")
def set_(key: str, value: object) -> dict:
    if key == "claudeCodeDomains":
        from app.engine import claude_code_sandbox
        try:
            value = claude_code_sandbox.clean_domains(value)
        except ValueError as exc:
            raise CommandError(f"settings.set: claudeCodeDomains {exc}") from None
    if key in ("thinking", "autoCompact", "webTools", "workspaceTools", "artifactNetwork", "memory", "chatSearch", "sandbox", "sandboxNetwork", "browserTools") and not isinstance(value, bool):
        raise CommandError(f"settings.set: {key} takes true or false")
    if key == "agentModel" and not isinstance(value, str):
        raise CommandError("settings.set: agentModel takes a model id from models.list, or an empty string for the chat's model")
    if key == "agentLimit" and (isinstance(value, bool) or not isinstance(value, int) or not 0 <= value <= 10):
        raise CommandError("settings.set: agentLimit takes a whole number from 0 (no sub-agents) to 10")
    if key in ("toolAllow", "toolDeny") and (not isinstance(value, list) or any(not isinstance(v, str) or (v not in TOOL_NAMES and not v.startswith("mcp__")) for v in value)):
        raise CommandError(f"settings.set: {key} takes a list of tool names from {', '.join(TOOL_NAMES)}, or connector tools named mcp__<connector>__<tool>")
    if key == "compactAt" and (isinstance(value, bool) or not isinstance(value, (int, float)) or not 0.05 <= float(value) <= 0.95):
        raise CommandError("settings.set: compactAt takes a number from 0.05 to 0.95")
    if key == "model" and (not isinstance(value, str) or not value.strip()):
        raise CommandError("settings.set: model takes a model id from models.list")
    if key in CHOICES and value not in CHOICES[key]:
        raise CommandError(f"settings.set: {key} must be one of {', '.join(CHOICES[key])}")
    before = current()
    store.run("INSERT INTO meta(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", (f"setting.{key}", json.dumps(value)))
    if key in seal.SEALED:
        stamp = seal.mark({**current(), key: value})
        if stamp is None:
            store.run("DELETE FROM meta WHERE key = ?", (f"setting.{seal.FIELD}",))
        else:
            store.run("INSERT INTO meta(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", (f"setting.{seal.FIELD}", json.dumps(stamp)))
    if key == "outsideAgents":
        from app.engine import agents
        agents.forget_always()
    if key == "model":
        providers.setting.set_active(providers.provider_of(str(value)))
        _follow_model(before, str(value))
    if key == "chatEngine":
        _follow_engine(before, value if value in ENGINES else None)
    settings = current()
    events.publish("settings.changed", settings=settings)
    if key == "permissionMode" and value == "auto":
        from app.engine import tools
        tools.allow_waiting()
    return settings
