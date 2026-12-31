import logging
import re
import shlex
import threading
import time
from pathlib import Path

from app import providers
from app.core import config
from app.engine import agent_lookup, claude_code, claude_code_sandbox, tools
from app.engine.agent_reply import CHAT_SERVER, CHAT_TOOLS, PLAN_NOTE, Reply, Rpc, RpcError, blocked_in, images_of, servers_for, tool_named
from app.harness import prompt

log = logging.getLogger("format.codex_chat")
TITLE = "Codex"
VIA = "codex"
PROFILE = "format"
PATTERN = re.compile(r"[*?\[\]{}]")
SIGN_IN = "Codex is not signed in: open Terminal, Codex, sign in there once, then send again"
GIVE_UP = 60
CLIENT = {"clientInfo": {"name": "format", "title": "FormAT", "version": config.VERSION}, "capabilities": {"experimentalApi": True}}


def previous(path: list[dict]) -> str | None:
    for m in reversed(path[:-1]):
        if m["role"] == "assistant":
            return ((m.get("meta") or {}).get(VIA) or {}).get("session")
    return None


def opened(cancel: threading.Event, on_message, cwd: str) -> Rpc:
    found = claude_code.located("codex")
    if found.state != "runs":
        raise providers.ProviderError(agent_lookup.sentence(found, agent_lookup.install("codex"), "set FORMAT_CODEX_BIN to its path"), 400)
    rpc = Rpc(TITLE, [found.path, "app-server"], cwd, claude_code.child_env(found.path), cancel, on_message, False)
    try:
        rpc.call("initialize", CLIENT, 30)
        rpc.notify("initialized", {})
    except BaseException:
        rpc.close()
        raise
    return rpc


def signed_in(rpc: Rpc) -> bool:
    got = rpc.call("account/read", {"refreshToken": False}, 30)
    return bool(got.get("account")) or not got.get("requiresOpenaiAuth", True)


def free(conversation_id: str, settings: dict) -> bool:
    told = {name: tools.decision_for(name, settings, conversation_id) for name in ("bash", "write", "edit")}
    return told["bash"] == "allow" and "deny" not in told.values()


def hidden(shared: list[Path]) -> list[str]:
    found = [p for root in claude_code_sandbox.hidden_paths() for p, _ in claude_code_sandbox._denied_within(root.resolve(), shared) if not p.is_symlink()]
    out = []
    for p in dict.fromkeys([*found, claude_code_sandbox.launch_dir().resolve()]):
        plain = PATTERN.sub("?", str(p))
        out.append(plain if plain == str(p) or not p.is_dir() else f"{plain}/**")
    return out


def permissions(settings: dict, workspace: Path, shared: list[Path]) -> dict:
    domains = list(settings.get("claudeCodeDomains") or [])
    network = {"enabled": True, "domains": dict.fromkeys(domains, "allow")} if domains else {"enabled": False}
    return {PROFILE: {"extends": ":workspace", "filesystem": dict.fromkeys(hidden(shared), "deny") | {str(workspace): "write"}, "network": network}}


def mcp_config(servers: dict, blocked: list[str], never: bool) -> dict:
    out = {}
    for name, entry in servers.items():
        if entry.get("type") == "sse":
            continue
        made = {"command": entry["command"], "args": entry.get("args") or [], "env": entry.get("env") or {}} if "command" in entry else {"url": entry["url"], "http_headers": entry.get("headers") or {}}
        made["default_tools_approval_mode"] = "approve" if never else "prompt"
        off = blocked_in(name, blocked)
        if off:
            made["disabled_tools"] = off
        out[name] = made
    return out


def effort_for(model: dict, wanted: str | None) -> str | None:
    from app.engine.cmd_settings import nearest_effort
    return nearest_effort(model.get("efforts") or [], wanted)


def user_input(path: list[dict], resumed: bool) -> list[dict]:
    out = []
    for part in claude_code._prompt(path, resumed):
        if part["type"] == "text":
            out.append({"type": "text", "text": part["text"]})
        elif part["type"] == "image" and (part.get("source") or {}).get("type") == "base64":
            out.append({"type": "image", "url": f"data:{part['source']['media_type']};base64,{part['source']['data']}"})
    return out + [{"type": "localImage", "path": u["path"]} for u in images_of(path[-1])]


def shown_command(raw: str) -> str:
    try:
        words = shlex.split(raw)
    except ValueError:
        return raw
    return words[2] if len(words) == 3 and words[1] in ("-lc", "-c") else raw


def shown_change(changes: list[dict]) -> tuple[str, dict]:
    paths = ", ".join(str(c.get("path") or "") for c in changes)
    if len(changes) == 1 and (changes[0].get("kind") or {}).get("type") == "add":
        return "write", {"path": paths, "content": changes[0].get("diff") or ""}
    old, new = [], []
    for c in changes:
        kind, text = (c.get("kind") or {}).get("type"), str(c.get("diff") or "")
        if kind == "add":
            new += text.splitlines()
        elif kind == "delete":
            old += text.splitlines()
        else:
            for line in text.splitlines():
                if line.startswith(("--- ", "+++ ", "@@")):
                    continue
                if not line.startswith("+"):
                    old.append(line[1:])
                if not line.startswith("-"):
                    new.append(line[1:])
    return "edit", {"path": paths, "old_string": "\n".join(old), "new_string": "\n".join(new)}


def usage_of(last: dict) -> dict:
    cached = int(last.get("cachedInputTokens") or 0)
    return {"input_tokens": max(0, int(last.get("inputTokens") or 0) - cached), "cache_read_input_tokens": cached, "output_tokens": int(last.get("outputTokens") or 0)}


class Turn:
    def __init__(self, reply: Reply) -> None:
        self.reply = reply
        self.rpc: Rpc | None = None
        self.thread = ""
        self.changes: dict[str, list[dict]] = {}
        self.kids: dict[str, str] = {}
        self.printed: dict[str, str] = {}
        self.asking: list[threading.Thread] = []
        self.answers: list[str] = []
        self.error: dict | None = None
        self.waiting: float | None = None
        self.lost = False
        self.tasks = 0

    def heard(self, message: dict) -> None:
        method, params = message["method"], message.get("params") or {}
        if "id" in message:
            threading.Thread(target=self.asked, args=(message["id"], method, params), daemon=True).start()
            return
        where = params.get("threadId")
        if where and where != self.thread:
            if where in self.kids and method == "item/completed":
                self.kid(self.kids[where], params.get("item") or {})
            return
        r = self.reply
        if method == "item/agentMessage/delta":
            r.text(params["itemId"], "text", params.get("delta") or "")
        elif method in ("item/reasoning/summaryTextDelta", "item/reasoning/textDelta") and r.settings.get("thinking", True):
            part = params.get("summaryIndex", params.get("contentIndex", 0))
            r.text(f"{params['itemId']}", "thinking", ("\n\n" if part and not r.said(params["itemId"]).endswith("\n\n") and params.get("delta", "").startswith("**") else "") + (params.get("delta") or ""))
        elif method == "item/commandExecution/outputDelta":
            self.printed[params["itemId"]] = (self.printed.get(params["itemId"], "") + (params.get("delta") or ""))[-30_000:]
            r.output(params["itemId"], params.get("delta") or "")
        elif method == "item/started":
            self.item(params.get("item") or {}, False)
        elif method == "item/completed":
            self.item(params.get("item") or {}, True)
        elif method == "turn/plan/updated":
            self.plan(params.get("plan") or [])
        elif method == "thread/tokenUsage/updated":
            usage = params.get("tokenUsage") or {}
            r.meta["usage"] = usage_of(usage.get("last") or {})
            if usage.get("modelContextWindow"):
                r.meta["contextWindow"] = usage["modelContextWindow"]
        elif method == "error":
            self.error = params.get("error") or {}
            if params.get("willRetry"):
                self.waiting = self.waiting or time.monotonic()
                self.lost = time.monotonic() - self.waiting > GIVE_UP
        if method.startswith("item/"):
            self.waiting = None

    def plan(self, steps: list[dict]) -> None:
        names = {"inProgress": "in_progress"}
        self.tasks += 1
        tid = f"plan-{self.reply.mid[:8]}-{self.tasks}"
        self.reply.call(tid, "task_list", {"tasks": [{"title": s.get("step") or "", "status": names.get(s.get("status"), s.get("status") or "pending")} for s in steps]})
        self.reply.result(tid, "Updated.", False)

    def item(self, item: dict, done: bool) -> None:
        r, kind, tid = self.reply, item.get("type"), str(item.get("id") or "")
        if kind == "agentMessage":
            if done and item.get("questions"):
                worker = threading.Thread(target=self.questions, args=(tid, item["questions"]), daemon=True)
                self.asking.append(worker)
                worker.start()
            elif done:
                r.text(tid, "text", str(item.get("text") or "")[len(r.said(tid)):])
        elif kind == "commandExecution":
            r.call(tid, "bash", {"command": shown_command(str(item.get("command") or ""))})
            if not done:
                r.status(tid, "running")
            else:
                code = item.get("exitCode")
                text, printed = str(item.get("aggregatedOutput") or ""), self.printed.pop(tid, "")
                if printed and len(printed) > len(text):
                    text = printed + (f"\n[{text.strip()}]" if text.strip() and text.strip() not in printed else "")
                if item.get("status") == "declined":
                    text = text or "Declined in FormAT, so it did not run."
                r.result(tid, text + (f"\n[exit code {code}]" if code else ""), item.get("status") != "completed" or bool(code))
        elif kind == "fileChange":
            self.changes[tid] = item.get("changes") or []
            r.call(tid, *shown_change(self.changes[tid]))
            if done:
                ok = item.get("status") == "completed"
                r.result(tid, "Done." if ok else f"Not changed ({item.get('status')}).", not ok)
        elif kind == "mcpToolCall":
            name = tool_named(str(item.get("server") or ""), str(item.get("tool") or ""))
            given = item.get("arguments")
            r.call(tid, name, given if isinstance(given, dict) else {})
            if not done and name in CHAT_TOOLS:
                r.status(tid, "running")
            elif done:
                result, error = item.get("result") or {}, item.get("error") or {}
                text = "\n".join(str(c.get("text") or "") for c in result.get("content") or [] if isinstance(c, dict) and c.get("type") == "text")
                r.result(tid, text or str(error.get("message") or ""), item.get("status") != "completed" or bool(error))
        elif kind == "webSearch":
            action = item.get("action") or {}
            if done:
                opened_page = action.get("type") in ("openPage", "findInPage")
                r.call(tid, "web_fetch" if opened_page else "web_search", {"url": action.get("url") or ""} if opened_page else {"query": item.get("query") or ", ".join(action.get("queries") or [])})
                r.result(tid, "", False)
        elif kind == "subAgentActivity" and item.get("kind") == "started" and item.get("agentThreadId") not in self.kids:
            self.start_kid(tid, [str(item.get("agentThreadId"))], str(item.get("agentPath") or "").rsplit("/", 1)[-1], "", item.get("model"))
        elif kind == "collabAgentToolCall" and item.get("tool") == "spawnAgent" and tid not in self.kids.values():
            self.start_kid(tid, item.get("receiverThreadIds") or [], "", str(item.get("prompt") or ""), item.get("model"))
        elif kind == "contextCompaction" and done:
            r.meta["compacted"] = True

    def start_kid(self, tid: str, threads: list[str], title: str, task: str, model: str | None) -> None:
        self.reply.call(tid, "spawn_agent", {"title": title, "task": task})
        self.reply.status(tid, "running")
        self.reply.meta.setdefault("agents", {})[tid] = {"model": f"{VIA}/{model}" if model else self.reply.meta["model"], "title": title[:80], "blocks": []}
        self.kids |= dict.fromkeys(threads, tid)

    def kid(self, tid: str, item: dict) -> None:
        from app.engine import chat, events
        r, record = self.reply, self.reply.meta["agents"][tid]
        made: list[dict] = []
        if item.get("type") == "agentMessage" and item.get("text"):
            made = [{"type": "text", "text": item["text"]}]
        elif item.get("type") == "commandExecution":
            made = [{"type": "tool_use", "id": item["id"], "name": "bash", "input": {"command": shown_command(str(item.get("command") or ""))}},
                    {"type": "tool_result", "tool_use_id": item["id"], "content": str(item.get("aggregatedOutput") or "")[:20_000], "is_error": item.get("status") != "completed"}]
        for block in made:
            record["blocks"].append(block)
            events.publish("message.block", id=r.mid, conversationId=r.conversation_id, index=len(record["blocks"]) - 1, parent=tid, block=chat._agent_view(block, r.meta))

    def end_kids(self) -> None:
        for tid in dict.fromkeys(self.kids.values()):
            said = [b["text"] for b in self.reply.meta["agents"][tid]["blocks"] if b["type"] == "text"]
            self.reply.result(tid, said[-1] if said else "The sub-agent finished without writing a report.", False)

    def questions(self, tid: str, asked: list[dict]) -> None:
        for number, q in enumerate(asked):
            title = str(q.get("title") or q.get("question") or "")
            one = tid if number == 0 else f"{tid}-{number}"
            chosen = self.reply.question(one, title, [{"label": str(o), "description": ""} for o in q.get("options") or []])
            if chosen is None:
                return
            self.reply.result(one, "The person answered: " + "; ".join(chosen), False)
            self.answers.append(f"{title}\nMy answer: {'; '.join(chosen)}")

    def asked(self, request_id, method: str, params: dict) -> None:
        try:
            self.answer(request_id, method, params)
        except Exception:
            log.exception("could not answer Codex's %s", method)
            self.rpc.refuse(request_id, "FormAT could not answer this")

    def answer(self, request_id, method: str, params: dict) -> None:
        r, rpc = self.reply, self.rpc
        if method == "item/commandExecution/requestApproval":
            tid = str(params["itemId"])
            command = shown_command(str(params.get("command") or r.named(tid).get("input", {}).get("command") or ""))
            shown = {"command": command} | ({"description": str(params["reason"])} if params.get("reason") else {})
            r.call(tid, "bash", shown)
            allowed, _ = r.permitted(tid, "bash", shown, must_ask=True)
            rpc.reply(request_id, {"decision": "accept" if allowed else "cancel" if r.cancel.is_set() else "decline"})
        elif method == "item/fileChange/requestApproval":
            tid = str(params["itemId"])
            name, inp = shown_change(self.changes.get(tid) or [])
            places = {r.place(c.get("path")) for c in self.changes.get(tid) or [{}]} | {r.place(params.get("grantRoot"))}
            if places & {"hidden", "shared"}:
                r.status(tid, "denied")
                allowed = False
            else:
                allowed, _ = r.permitted(tid, name, inp, must_ask="outside" in places or not self.changes.get(tid))
            rpc.reply(request_id, {"decision": "accept" if allowed else "cancel" if r.cancel.is_set() else "decline"})
        elif method == "mcpServer/elicitation/request":
            about = params.get("_meta") or {}
            if about.get("codex_approval_kind") != "mcp_tool_call":
                return rpc.reply(request_id, {"action": "cancel", "content": None})
            server, tool = str(params.get("serverName") or ""), str(about.get("tool_name") or "")
            name, given = tool_named(server, tool), about.get("tool_params")
            inp = given if isinstance(given, dict) else {}
            tid = r.last_call(name) or f"{VIA}-{request_id}-{int(time.time() * 1000)}"
            r.call(tid, name, inp)
            allowed, _ = r.permitted(tid, name, inp)
            rpc.reply(request_id, {"action": "accept" if allowed else "decline", "content": {} if allowed else None})
        elif method == "item/tool/requestUserInput":
            answers = {}
            for number, q in enumerate(params.get("questions") or []):
                options = [{"label": str(o.get("label") or ""), "description": str(o.get("description") or "")} for o in q.get("options") or []]
                chosen = r.question(f"{params['itemId']}-{number}", str(q.get("question") or ""), options)
                if chosen is None:
                    break
                r.result(f"{params['itemId']}-{number}", "The person answered: " + "; ".join(chosen), False)
                answers[q.get("id")] = {"answers": chosen}
            rpc.reply(request_id, {"answers": answers})
        elif method == "item/permissions/requestApproval":
            rpc.reply(request_id, {"permissions": {}, "scope": "turn"})
        else:
            rpc.refuse(request_id, f"FormAT does not offer {method}")

    def ended(self, message: dict) -> bool:
        return self.lost or message.get("method") == "turn/completed" and (message.get("params") or {}).get("threadId") == self.thread


def failure(error: dict) -> str:
    text = str(error.get("message") or "the reply failed")
    return f"{TITLE}: {text}" + (f". {SIGN_IN}" if error.get("codexErrorInfo") == "unauthorized" else "")


def run(conversation_id: str, mid: str, model: dict, settings: dict, cancel: threading.Event) -> None:
    from app import chat_mcp
    from app.engine import chat
    reply = Reply(conversation_id, mid, model, settings, cancel, VIA, TITLE)
    turn = Turn(reply)
    run_key = chat_mcp.open_run(conversation_id, mid, bool(settings.get("memory") and settings.get("chatSearch", True)) and not chat.memory_off(conversation_id))
    try:
        path = reply.path()
        turn.rpc = rpc = opened(cancel, turn.heard, str(reply.folder))
        if not signed_in(rpc):
            raise providers.ProviderError(SIGN_IN)
        plan = settings.get("permissionMode") == "plan"
        never = free(conversation_id, settings)
        servers, blocked = servers_for(settings, run_key)
        system = claude_code._system(conversation_id).replace("the format server's", f"the {CHAT_SERVER} server's")
        system += (f"\n\n{prompt.RESEARCH}" if settings.get("research") else "") + (f"\n\n{PLAN_NOTE}" if plan else "")
        name = model["id"].split("/", 1)[-1]
        asked: dict = {"cwd": str(reply.folder), "approvalPolicy": "never" if never else "untrusted", "approvalsReviewer": "user", "permissions": PROFILE, "developerInstructions": system,
                       "config": {"permissions": permissions(settings, reply.folder, reply.shared), "features": {"network_proxy": True}, "mcp_servers": mcp_config(servers, blocked, never),
                                  "web_search": "live" if settings.get("webTools", True) or settings.get("research") else "disabled"}}
        if name != "default":
            asked["model"] = name
        session, started = previous(path), None
        if session:
            try:
                started = rpc.call("thread/fork", asked | {"threadId": session, "excludeTurns": True}, 90)
            except RpcError:
                log.info("Codex could not continue thread %s; starting a new one", session, exc_info=True)
        resumed = bool(started)
        started = started or rpc.call("thread/start", asked, 90)
        turn.thread = (started.get("thread") or {}).get("id") or ""
        if not cancel.is_set() and (started.get("activePermissionProfile") or {}).get("id") != PROFILE:
            raise providers.ProviderError("Codex did not take FormAT's sandbox rules, so the reply was not started; update Codex, then send again")
        reply.meta[VIA] = {"session": turn.thread, "resumed": session if resumed else None, "model": started.get("model"), "version": claude_code.located("codex").version, "sandboxed": True}
        given = user_input(path, resumed)
        while not cancel.is_set():
            step: dict = {"threadId": turn.thread, "input": given, "summary": "auto" if settings.get("thinking", True) else "none"}
            effort = effort_for(model, settings.get("effort"))
            if effort:
                step["effort"] = effort
            began = rpc.call("turn/start", step)
            number = (began.get("turn") or {}).get("id")
            ended = rpc.pump(turn.ended)
            if ended is None:
                rpc.ask("turn/interrupt", {"threadId": turn.thread, "turnId": number})
                try:
                    rpc.pump(turn.ended, 5, stoppable=False)
                except providers.ProviderError:
                    pass
                break
            if turn.lost:
                raise providers.ProviderError("Codex cannot reach its server; check the network, then use Retry")
            state = ended["params"].get("turn") or {}
            if state.get("status") == "failed":
                raise providers.ProviderError(failure(state.get("error") or turn.error or {}))
            for worker in turn.asking:
                worker.join()
            turn.asking.clear()
            if not turn.answers:
                break
            given = [{"type": "text", "text": "\n\n".join(turn.answers)}]
            turn.answers.clear()
        turn.end_kids()
        if cancel.is_set():
            reply.meta["status"], reply.meta["stopReason"] = "stopped", "stopped_by_person"
        else:
            reply.meta["status"] = "done"
    except providers.ProviderError as exc:
        text = str(exc)
        reply.meta["status"], reply.meta["error"] = ("stopped", None) if cancel.is_set() else ("error", text if text.startswith(TITLE) else f"{TITLE}: {text}")
    except Exception as exc:
        log.exception("codex run failed")
        reply.meta["status"], reply.meta["error"] = "error", f"{type(exc).__name__}: {exc}"
    finally:
        if turn.rpc:
            turn.rpc.close()
        chat_mcp.close_run(run_key)
        reply.finish()


def models(rpc: Rpc) -> list[dict]:
    rows, cursor = [], None
    for _ in range(10):
        got = rpc.call("model/list", {"limit": 100} | ({"cursor": cursor} if cursor else {}), 30)
        rows += got.get("data") or []
        cursor = got.get("nextCursor")
        if not cursor:
            break
    return [{"id": f"{VIA}/{r['model']}", "display_name": str(r.get("displayName") or r["model"]), "description": r.get("description") or "",
             "efforts": [{"id": e["reasoningEffort"], "note": e.get("description") or ""} for e in r.get("supportedReasoningEfforts") or []],
             "default_effort": r.get("defaultReasoningEffort"), "default": bool(r.get("isDefault"))} for r in rows if r.get("model") and not r.get("hidden")]


def sandbox_note(settings: dict) -> dict:
    domains = list(settings.get("claudeCodeDomains") or [])
    reach = f"they reach only {', '.join(domains[:6])}{' and more' if len(domains) > 6 else ''}" if domains else "they have no network"
    return {"sandboxed": True, "domains": domains, "note": f"Codex runs sandboxed: its commands can change only the chat's folder, and {reach}. In Ask mode Codex may ask to run a command outside the sandbox; "
            "only your Allow on that card lets it. In Allow all it cannot leave the sandbox."}


def probe() -> dict:
    rpc = opened(threading.Event(), lambda _m: None, str(config.data_dir()))
    try:
        return {"signedIn": signed_in(rpc), "models": models(rpc)}
    finally:
        rpc.close()
