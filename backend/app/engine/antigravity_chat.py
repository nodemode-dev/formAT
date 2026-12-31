import base64
import logging
import shutil
import threading
from pathlib import Path

from app import providers
from app.core import config
from app.engine import agent_lookup, claude_code
from app.engine.agent_reply import CHAT_SERVER, PLAN_NOTE, Reply, Rpc, RpcError, images_of, servers_for, tool_named
from app.harness import prompt

log = logging.getLogger("format.antigravity_chat")
TITLE = "Antigravity"
VIA = "antigravity"
AUTH_NEEDED = -32000
IMAGE_CAP = 20 * 1024 * 1024
MAX_CARRY_ON = 12
SIGN_IN = "Antigravity is not signed in: open Terminal, Antigravity, sign in there once, then send again"
CLIENT = {"protocolVersion": 1, "clientInfo": {"name": "format", "title": "FormAT", "version": config.VERSION},
          "clientCapabilities": {"elicitation": {"form": {}}, "fs": {"readTextFile": False, "writeTextFile": False}, "terminal": False}}
WRITERS = {"write_file": "write", "edit_file": "edit"}
STEP_STATE = {"done": "completed", "skipped": "completed", "failed": "pending"}
EFFORTS = ("none", "low", "medium", "high", "xhigh", "max")


def previous(path: list[dict]) -> str | None:
    for m in reversed(path[:-1]):
        if m["role"] == "assistant":
            return ((m.get("meta") or {}).get(VIA) or {}).get("session")
    return None


def opened(cancel: threading.Event, on_message, cwd: str, boxed: bool) -> Rpc:
    found = claude_code.located("antigravity")
    if found.state != "runs":
        raise providers.ProviderError(agent_lookup.sentence(found, agent_lookup.install("antigravity"), "set FORMAT_ANTIGRAVITY_BIN to its path"), 400)
    rpc = Rpc(TITLE, [found.path, "acp", *(["--sandbox"] if boxed else [])], cwd, claude_code.child_env(found.path), cancel, on_message, True)
    try:
        rpc.call("initialize", CLIENT, 60)
    except BaseException:
        rpc.close()
        raise
    return rpc


def session_call(rpc: Rpc, method: str, params: dict) -> dict:
    try:
        return rpc.call(method, params, 90)
    except RpcError as exc:
        if exc.code == AUTH_NEEDED:
            raise providers.ProviderError(SIGN_IN) from None
        raise


def mcp_servers(servers: dict, env: dict) -> list[dict]:
    out = []
    for name, entry in servers.items():
        if "command" in entry:
            program = shutil.which(entry["command"], path=env.get("PATH"))
            if program:
                out.append({"name": name, "command": program, "args": entry.get("args") or [], "env": [{"name": k, "value": str(v)} for k, v in (entry.get("env") or {}).items()]})
        elif entry.get("type") != "sse":
            out.append({"type": "http", "name": name, "url": entry["url"], "headers": [{"name": k, "value": v} for k, v in (entry.get("headers") or {}).items()]})
    return out


def options_of(session: dict) -> dict[str, dict]:
    return {o.get("category") or o.get("id"): o for o in session.get("configOptions") or []}


def models_from(session: dict) -> list[dict]:
    picker = options_of(session).get("model") or {}
    known = [str(m.get("modelId") or "") for m in (session.get("models") or {}).get("availableModels") or []]
    out = []
    for o in picker.get("options") or []:
        value = str(o.get("value") or "")
        levels = [e for e in EFFORTS if f"{value}-{e}" in known]
        if value == picker.get("currentValue"):
            told = [str(x.get("value")) for x in (options_of(session).get("thought_level") or {}).get("options") or []]
            levels = [e for e in EFFORTS if e in told] or levels
        out.append({"id": f"{VIA}/{value}", "display_name": str(o.get("name") or value), "description": o.get("description") or "", "efforts": [{"id": e, "note": ""} for e in levels],
                    "default_effort": (options_of(session).get("thought_level") or {}).get("currentValue") if value == picker.get("currentValue") else None, "default": value == picker.get("currentValue")})
    return out


def user_input(path: list[dict], resumed: bool) -> list[dict]:
    out = []
    for part in claude_code._prompt(path, resumed):
        if part["type"] == "text":
            out.append({"type": "text", "text": part["text"]})
        elif part["type"] == "image" and (part.get("source") or {}).get("type") == "base64":
            out.append({"type": "image", "data": part["source"]["data"], "mimeType": part["source"]["media_type"]})
    for u in images_of(path[-1]):
        if u["size"] <= IMAGE_CAP:
            out.append({"type": "image", "data": base64.b64encode(Path(u["path"]).read_bytes()).decode("ascii"), "mimeType": u["mime"]})
    return out


def view(call: dict) -> tuple[str, dict]:
    name, inp = str(call.get("name") or call.get("kind") or "tool"), call.get("rawInput") or call.get("args") or {}
    inp = inp if isinstance(inp, dict) else {}
    if name == "run_command":
        return "bash", {"command": inp.get("CommandLine") or ""} | ({"description": "Asks to run outside the sandbox"} if inp.get("BypassSandbox") else {})
    if name == "write_file":
        return "write", {"path": inp.get("Path") or "", "content": inp.get("Content") or ""}
    if name == "edit_file":
        return "edit", {"path": inp.get("Path") or "", "old_string": inp.get("Target") or "", "new_string": inp.get("Replacement") or ""}
    if name == "read_file":
        return "read", {"path": inp.get("Path") or ""}
    if name == "search_web":
        return "web_search", {"query": inp.get("query") or ""}
    if call.get("kind") == "fetch":
        return "web_fetch", {"url": next((v for k, v in inp.items() if k.lower() == "url"), "")}
    if name == "call_mcp_tool":
        given = inp.get("Arguments")
        return tool_named(str(inp.get("ServerName") or ""), str(inp.get("ToolName") or "")), given if isinstance(given, dict) else {}
    if name == "update_steps":
        steps = next((v for v in inp.values() if isinstance(v, list)), [])
        return "task_list", {"tasks": [{"title": s.get("title") or s.get("Title") or s.get("step") or "", "status": STEP_STATE.get(str(s.get("status") or s.get("Status")), str(s.get("status") or s.get("Status") or "pending"))}
                                       for s in steps if isinstance(s, dict)]}
    if name == "invoke_subagent":
        first = next((v[0] for v in inp.values() if isinstance(v, list) and v and isinstance(v[0], dict)), inp)
        return "spawn_agent", {"title": first.get("Role") or first.get("TypeName") or "", "task": first.get("Prompt") or ""}
    if name == "ask_question":
        first = (inp.get("questions") or [{}])[0]
        return "ask_user", {"question": first.get("question") or "", "options": [{"label": str(o), "description": ""} for o in first.get("options") or []], "multiSelect": bool(first.get("is_multi_select"))}
    return name, inp


def text_of(call: dict) -> str:
    parts = [str((c.get("content") or {}).get("text") or "") for c in call.get("content") or [] if c.get("type") == "content"]
    raw = call.get("rawOutput")
    if any(parts):
        return "\n".join(p for p in parts if p)
    if isinstance(raw, dict):
        return str(raw.get("output") or raw.get("error") or "")
    return str(raw or "")


class Turn:
    def __init__(self, reply: Reply, boxed: bool) -> None:
        self.reply, self.boxed = reply, boxed
        self.rpc: Rpc | None = None
        self.session = ""
        self.ready = False
        self.part = 0
        self.refused: list[str] = []

    def heard(self, message: dict) -> None:
        method, params = message["method"], message.get("params") or {}
        if "id" in message:
            threading.Thread(target=self.asked, args=(message["id"], method, params), daemon=True).start()
            return
        if method != "session/update" or not self.ready or params.get("sessionId") != self.session:
            return
        r, update = self.reply, params.get("update") or {}
        kind = update.get("sessionUpdate")
        if kind in ("agent_message_chunk", "agent_thought_chunk"):
            content = update.get("content") or {}
            thought = kind == "agent_thought_chunk"
            if content.get("type") == "text" and (not thought or r.settings.get("thinking", True)):
                r.text(f"{'t' if thought else 'm'}-{update.get('messageId') or 0}-{self.part}", "thinking" if thought else "text", content.get("text") or "")
        elif kind in ("tool_call", "tool_call_update"):
            self.part += 1
            self.tool(update)
        elif kind == "usage_update":
            r.meta["usage"] = {"input_tokens": int(update.get("used") or 0)}
            if update.get("size"):
                r.meta["contextWindow"] = update["size"]

    def tool(self, call: dict) -> None:
        r, tid = self.reply, str(call.get("toolCallId") or "")
        name, inp = view(call)
        if name == "ask_user" and (r.meta.get("answers") or {}).get(tid):
            inp = r.named(tid).get("input") or inp
        r.call(tid, name, inp)
        state = call.get("status")
        if state in ("completed", "failed"):
            code = (call.get("rawOutput") or {}).get("exit_code") if isinstance(call.get("rawOutput"), dict) else None
            r.result(tid, text_of(call) or ("Done." if state == "completed" else "Not allowed in FormAT, so it did not run." if r.status_now(tid) == "denied" else ""), state == "failed" or bool(code))
        elif state == "in_progress" and name != "ask_user" and r.status_now(tid) != "denied":
            r.status(tid, "running")

    def allowed(self, call: dict) -> tuple[bool, str]:
        r, tid = self.reply, str(call.get("toolCallId") or "")
        name, inp = view(call)
        r.call(tid, name, inp)
        raw = call.get("rawInput") or {}
        if call.get("name") == "run_command":
            return r.permitted(tid, "bash", inp, must_ask=self.boxed and bool(raw.get("BypassSandbox")))
        if call.get("name") in WRITERS or call.get("kind") in ("edit", "delete", "move"):
            where = [str(x.get("path")) for x in call.get("locations") or [] if x.get("path")] or [str(inp.get("path") or "")]
            notes = Path.home() / ".gemini" / "antigravity-cli" / "brain" / self.session
            if all(Path(p).resolve().is_relative_to(notes.resolve()) for p in where):
                r.status(tid, "running")
                return True, ""
            places = {r.place(p) for p in where}
            if places & {"hidden", "shared"} or not all(where):
                r.status(tid, "denied")
                return False, f"FormAT does not let this chat change {', '.join(where)}. Write in the chat's own folder instead."
            return r.permitted(tid, name if name in ("write", "edit") else "edit", inp, must_ask="outside" in places)
        if call.get("kind") == "read" or name == "read":
            place = r.place(next((str(x["path"]) for x in call.get("locations") or [] if x.get("path")), str(inp.get("path") or "")) or None)
            if place == "hidden":
                r.status(tid, "denied")
                return False, f"FormAT keeps {inp.get('path')} private: the person's home folder and FormAT's own data are not open to this chat."
            return r.permitted(tid, "read" if place in ("chat", "shared") else "read_outside", inp)
        return r.permitted(tid, name, inp)

    def asked(self, request_id, method: str, params: dict) -> None:
        try:
            if method == "session/request_permission":
                yes, why = self.allowed(params.get("toolCall") or {})
                if self.reply.cancel.is_set():
                    return self.rpc.reply(request_id, {"outcome": {"outcome": "cancelled"}})
                if not yes:
                    self.refused.append(why)
                wanted = "allow_once" if yes else "reject_once"
                option = next((o["optionId"] for o in params.get("options") or [] if o.get("kind") == wanted), None)
                self.rpc.reply(request_id, {"outcome": {"outcome": "selected", "optionId": option} if option else {"outcome": "cancelled"}})
            elif method == "elicitation/create":
                self.rpc.reply(request_id, self.form(request_id, params))
            else:
                self.rpc.refuse(request_id, f"FormAT does not offer {method}")
        except Exception:
            log.exception("could not answer Antigravity's %s", method)
            self.rpc.refuse(request_id, "FormAT could not answer this")

    def form(self, request_id, params: dict) -> dict:
        fields = (params.get("requestedSchema") or {}).get("properties") or {}
        if params.get("mode", "form") != "form" or not params.get("toolCallId"):
            return {"action": "decline"}
        content: dict = {}
        for key, field in fields.items():
            if key.endswith("_other") and key.removesuffix("_other") in fields:
                continue
            several = field.get("type") == "array"
            source = (field.get("items") or {}) if several else field
            rows = source.get("oneOf") or source.get("anyOf") or [{"const": v, "title": v} for v in source.get("enum") or []]
            labels = {str(row.get("title") or row.get("const")): row.get("const") for row in rows}
            chosen = self.reply.question(str(params["toolCallId"]), str(field.get("title") or params.get("message") or ""), [{"label": label, "description": ""} for label in labels], several)
            if chosen is None:
                return {"action": "cancel"}
            picked = [labels[c] for c in chosen if c in labels]
            own = "; ".join(c for c in chosen if c not in labels)
            if picked:
                content[key] = picked if several else picked[0]
            if own and f"{key}_other" in fields:
                content[f"{key}_other"] = own
            elif own and not labels:
                content[key] = own
        return {"action": "accept", "content": content}


def choose(rpc: Rpc, session_id: str, session: dict, model: dict, effort: str | None, plan: bool) -> dict:
    from app.engine.cmd_settings import nearest_effort
    name = model["id"].split("/", 1)[-1]
    state = session

    def put(category: str, value: str) -> None:
        nonlocal state
        option = options_of(state).get(category)
        if option and option.get("currentValue") != value and any(o.get("value") == value for o in option.get("options") or []):
            state = rpc.call("session/set_config_option", {"sessionId": session_id, "configId": option["id"], "value": value}) or state

    if name != "default":
        if not any(o.get("value") == name for o in (options_of(state).get("model") or {}).get("options") or []):
            raise providers.ProviderError(f"Antigravity does not offer {model.get('displayName') or name} to this account; pick another model", 400)
        put("model", name)
    levels = [str(o.get("value")) for o in (options_of(state).get("thought_level") or {}).get("options") or []]
    level = nearest_effort(levels, effort)
    if level:
        put("thought_level", level)
    put("mode", "plan" if plan else "default")
    if (options_of(state).get("mode") or {}).get("currentValue") != ("plan" if plan else "default"):
        raise providers.ProviderError("Antigravity did not take FormAT's permission mode, so the reply was not started; update Antigravity, then send again")
    return state


def ask_once(rpc: Rpc, turn: Turn, given: list[dict]) -> bool:
    reply = turn.reply
    wanted = rpc.ask("session/prompt", {"sessionId": turn.session, "prompt": given})

    def answered(m: dict) -> bool:
        return m.get("id") == wanted and "method" not in m

    got = rpc.pump(answered)
    if got is None:
        rpc.notify("session/cancel", {"sessionId": turn.session})
        try:
            rpc.pump(answered, 5, stoppable=False)
        except providers.ProviderError:
            pass
        return False
    if got.get("error"):
        raise RpcError(str(got["error"].get("message") or "error"), got["error"].get("code"))
    reply.meta["stopReason"] = (got.get("result") or {}).get("stopReason")
    last = next((b for b in reversed(reply.blocks) if b.get("type") == "text"), {}).get("text") or ""
    if last.lstrip().startswith("\u26a0 agent executor error"):
        raise providers.ProviderError(last.split("error:", 1)[-1].strip()[:600])
    if last.lstrip().startswith("\u26a0 There was a network issue"):
        raise providers.ProviderError("Antigravity cannot reach its server; check the network, then use Retry")
    return True


def run(conversation_id: str, mid: str, model: dict, settings: dict, cancel: threading.Event) -> None:
    from app import chat_mcp
    from app.engine import chat
    reply = Reply(conversation_id, mid, model, settings, cancel, VIA, TITLE)
    boxed = bool(settings.get("sandbox", True))
    turn = Turn(reply, boxed)
    run_key = chat_mcp.open_run(conversation_id, mid, bool(settings.get("memory") and settings.get("chatSearch", True)) and not chat.memory_off(conversation_id))
    try:
        path = reply.path()
        turn.rpc = rpc = opened(cancel, turn.heard, str(reply.folder), boxed)
        plan = settings.get("permissionMode") == "plan"
        servers, _blocked = servers_for(settings, run_key)
        system = claude_code._system(conversation_id).replace("the format server's", f"the {CHAT_SERVER} server's")
        system += (f"\n\n{prompt.RESEARCH}" if settings.get("research") else "") + (f"\n\n{PLAN_NOTE}" if plan else "")
        asked = {"cwd": str(reply.folder), "additionalDirectories": [str(p) for p in reply.shared], "mcpServers": mcp_servers(servers, claude_code.child_env(claude_code.located("antigravity").path)),
                 "_meta": {VIA: {"systemPrompt": {"append": system}}}}
        session, started = previous(path), None
        if session:
            try:
                started = session_call(rpc, "session/fork", asked | {"sessionId": session})
            except RpcError:
                log.info("Antigravity could not continue session %s; starting a new one", session, exc_info=True)
        resumed = bool(started)
        started = started or session_call(rpc, "session/new", asked)
        turn.session = started.get("sessionId") or ""
        reply.meta[VIA] = {"session": turn.session, "resumed": session if resumed else None, "version": claude_code.located("antigravity").version, "sandboxed": boxed}
        if not cancel.is_set():
            state = choose(rpc, turn.session, started, model, settings.get("effort"), plan)
            reply.meta[VIA]["model"] = (options_of(state).get("model") or {}).get("currentValue")
            turn.ready = True
            given = user_input(path, resumed)
            for _ in range(MAX_CARRY_ON):
                if not ask_once(rpc, turn, given) or not turn.refused or (reply.blocks and reply.blocks[-1].get("type") == "text"):
                    break
                given = [{"type": "text", "text": "\n".join(dict.fromkeys(turn.refused)) + "\nThis comes from FormAT, not from the person. Go on with the answer without that step."}]
                turn.refused.clear()
                turn.part += 1
        reply.meta["status"] = "stopped" if cancel.is_set() else "done"
        if cancel.is_set():
            reply.meta["stopReason"] = "stopped_by_person"
    except providers.ProviderError as exc:
        text = str(exc)
        reply.meta["status"], reply.meta["error"] = ("stopped", None) if cancel.is_set() else ("error", text if text.startswith(TITLE) else f"{TITLE}: {text}")
    except Exception as exc:
        log.exception("antigravity run failed")
        reply.meta["status"], reply.meta["error"] = "error", f"{type(exc).__name__}: {exc}"
    finally:
        if turn.rpc:
            turn.rpc.close()
        chat_mcp.close_run(run_key)
        reply.finish()


def sandbox_note(settings: dict) -> dict:
    boxed = bool(settings.get("sandbox", True))
    note = ("Antigravity runs its commands in its own sandbox, with no network. On Linux, Antigravity 1.6.6 also keeps them from changing the chat's folder; its file tools still write there. "
            "A command that asks to run outside the sandbox always shows a card.") if boxed else "Antigravity's commands are not sandboxed, because the sandbox is off above. In Ask mode each command still waits for your approval."
    return {"sandboxed": boxed, "domains": [], "note": note}


def probe() -> dict:
    rpc = opened(threading.Event(), lambda _m: None, str(config.data_dir()), False)
    try:
        session = rpc.call("session/new", {"cwd": str(config.data_dir()), "mcpServers": []}, 90)
        return {"signedIn": True, "models": models_from(session)}
    except RpcError as exc:
        if exc.code == AUTH_NEEDED:
            return {"signedIn": False, "models": []}
        raise
    finally:
        rpc.close()
