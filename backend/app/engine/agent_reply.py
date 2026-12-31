import json
import logging
import queue
import subprocess
import threading
import time
from collections.abc import Callable
from pathlib import Path

from app import providers
from app.engine import agent_lookup, claude_code_sandbox, connectors, events, skills, tools, uploads
from app.engine.cmd_message import messages_of, update
from app.engine.cmd_settings import TOOL_NAMES, current
from app.engine.cmd_settings import set_ as set_setting

log = logging.getLogger("format.agent_reply")
FLUSH_SECONDS = 0.04
RESULT_CAP = 30_000
CHAT_SERVER = "format_chat"
CONNECTOR = "fc_"
CHAT_TOOLS = frozenset({"publish_artifact", "write_document", "search_chats", "cite_search", "cite_item", "cite_format"})
ARTIFACT_TOOLS = frozenset({"publish_artifact", "write_document"})
FILE_TOOLS = frozenset({"bash", "write", "edit"})
PLAN_NOTE = "Plan mode is on in FormAT: change nothing and run nothing that changes anything. Describe the plan; the person switches modes to carry it out."


class Rpc:
    def __init__(self, title: str, words: list[str], cwd: str, env: dict, cancel: threading.Event, on_message: Callable[[dict], None], versioned: bool) -> None:
        self.title, self.cancel, self.on_message, self.versioned = title, cancel, on_message, versioned
        self._ids = 0
        self._write = threading.Lock()
        self._inbox: queue.Queue = queue.Queue()
        self.errors: list[str] = []
        self.proc = subprocess.Popen(agent_lookup.start_argv(words, env), cwd=cwd, env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                     text=True, encoding="utf-8", errors="replace", bufsize=1)
        threading.Thread(target=self._read, daemon=True).start()
        threading.Thread(target=self._drain, daemon=True).start()

    def _read(self) -> None:
        for line in self.proc.stdout:
            try:
                got = json.loads(line)
            except ValueError:
                continue
            if isinstance(got, dict):
                self._inbox.put(got)
        self._inbox.put(None)

    def _drain(self) -> None:
        for line in self.proc.stderr:
            self.errors.append(line.rstrip())
            del self.errors[:-20]

    def send(self, message: dict) -> None:
        with self._write:
            try:
                self.proc.stdin.write(json.dumps(({"jsonrpc": "2.0"} if self.versioned else {}) | message) + "\n")
                self.proc.stdin.flush()
            except (OSError, ValueError):
                pass

    def notify(self, method: str, params: dict) -> None:
        self.send({"method": method, "params": params})

    def reply(self, request_id, result: dict) -> None:
        self.send({"id": request_id, "result": result})

    def refuse(self, request_id, message: str) -> None:
        self.send({"id": request_id, "error": {"code": -32601, "message": message}})

    def ask(self, method: str, params: dict) -> int:
        self._ids += 1
        self.send({"id": self._ids, "method": method, "params": params})
        return self._ids

    def pump(self, done: Callable[[dict], bool], limit: float | None = None, stoppable: bool = True) -> dict | None:
        until = time.monotonic() + limit if limit else None
        while True:
            if stoppable and self.cancel.is_set():
                return None
            if until and time.monotonic() > until:
                raise providers.ProviderError(f"{self.title} did not answer in {int(limit)} seconds")
            try:
                got = self._inbox.get(timeout=0.25)
            except queue.Empty:
                continue
            if got is None:
                tail = " ".join(self.errors[-3:]).strip()
                raise providers.ProviderError(f"{self.title} stopped without a reply{': ' + tail[-600:] if tail else ''}")
            if "method" in got:
                self.on_message(got)
            if done(got):
                return got

    def call(self, method: str, params: dict, limit: float = 60) -> dict:
        wanted = self.ask(method, params)
        got = self.pump(lambda m: m.get("id") == wanted and "method" not in m, limit)
        if got is None:
            return {}
        if got.get("error"):
            raise RpcError(str(got["error"].get("message") or "error"), got["error"].get("code"))
        return got.get("result") or {}

    def close(self) -> None:
        try:
            self.proc.stdin.close()
        except (OSError, ValueError):
            pass
        for stop in (lambda: None, self.proc.terminate, self.proc.kill):
            stop()
            try:
                self.proc.wait(timeout=5)
                return
            except subprocess.TimeoutExpired:
                continue


class RpcError(providers.ProviderError):
    def __init__(self, message: str, code: int | None = None) -> None:
        super().__init__(message)
        self.code = code


class Reply:
    def __init__(self, conversation_id: str, mid: str, model: dict, settings: dict, cancel: threading.Event, via: str, title: str) -> None:
        self.conversation_id, self.mid, self.settings, self.cancel, self.title = conversation_id, mid, settings, cancel, title
        self.blocks: list[dict] = []
        self.meta: dict = {"model": model["id"], "status": "streaming", "effort": settings.get("effort"), "via": via, "tools": {}} | ({"research": True} if settings.get("research") else {})
        self.folder = tools.workspace(conversation_id).resolve()
        self.shared = [uploads.root().resolve(), skills.root().resolve()]
        self._open: dict[str, int] = {}
        self._calls: dict[str, int] = {}
        self._pending: dict[int, str] = {}
        self._last = time.monotonic()
        self._lock = threading.RLock()

    def path(self) -> list[dict]:
        return [m for m in messages_of(self.conversation_id) if m["id"] != self.mid]

    def flush(self) -> None:
        with self._lock:
            for index, text in self._pending.items():
                events.publish("message.delta", id=self.mid, conversationId=self.conversation_id, index=index, kind=self.blocks[index]["type"], text=text)
            self._pending.clear()
            self._last = time.monotonic()

    def publish(self, index: int) -> None:
        from app.engine import chat
        events.publish("message.block", id=self.mid, conversationId=self.conversation_id, index=index, block=chat.tool_view(self.blocks[index], self.meta))

    def save(self) -> None:
        with self._lock:
            update(self.mid, self.blocks, self.meta)

    def status(self, tid: str, value: str) -> None:
        from app.engine import chat
        with self._lock:
            chat._set_status(self.conversation_id, self.mid, self.meta, tid, value)

    def status_now(self, tid: str) -> str | None:
        return (self.meta["tools"].get(tid) or {}).get("status")

    def text(self, key: str, kind: str, piece: str) -> None:
        if not piece:
            return
        with self._lock:
            index = self._open.get(key)
            if index is None:
                self.flush()
                self.blocks.append({"type": kind, kind: ""})
                index = self._open[key] = len(self.blocks) - 1
                self.publish(index)
            self.blocks[index][kind] += piece
            self._pending[index] = self._pending.get(index, "") + piece
            if time.monotonic() - self._last > FLUSH_SECONDS:
                self.flush()

    def said(self, key: str) -> str:
        index = self._open.get(key)
        return "" if index is None else self.blocks[index][self.blocks[index]["type"]]

    def call(self, tid: str, name: str, inp: dict) -> None:
        with self._lock:
            self.flush()
            if tid in self._calls:
                block = self.blocks[self._calls[tid]]
                if block["name"] == name and block["input"] == inp:
                    return
                block |= {"name": name, "input": inp}
            else:
                self.blocks.append({"type": "tool_use", "id": tid, "name": name, "input": inp})
                self._calls[tid] = len(self.blocks) - 1
            self.publish(self._calls[tid])

    def named(self, tid: str) -> dict:
        index = self._calls.get(tid)
        return self.blocks[index] if index is not None else {}

    def last_call(self, name: str) -> str | None:
        answered = {b.get("tool_use_id") for b in self.blocks if b.get("type") == "tool_result"}
        return next((b["id"] for b in reversed(self.blocks) if b.get("type") == "tool_use" and b["name"] == name and b["id"] not in answered), None)

    def output(self, tid: str, piece: str) -> None:
        if piece:
            events.publish("tool.output", id=self.mid, conversationId=self.conversation_id, toolUseId=tid, text=piece)

    def result(self, tid: str, text: str, is_error: bool) -> None:
        from app.engine import chat
        with self._lock:
            if any(b.get("type") == "tool_result" and b.get("tool_use_id") == tid for b in self.blocks):
                return
            self.flush()
            self.blocks.append({"type": "tool_result", "tool_use_id": tid, "content": text[:RESULT_CAP], "is_error": is_error})
            if self.status_now(tid) != "denied":
                self.status(tid, "error" if is_error else "done")
            self.publish(len(self.blocks) - 1)
            name = self.named(tid).get("name")
            if name in FILE_TOOLS:
                events.publish("files.changed", conversationId=self.conversation_id)
            if name in ARTIFACT_TOOLS and not is_error:
                chat.link_artifact(self.conversation_id, self.mid, tid, self.meta)
            self.save()

    def place(self, path: str | None) -> str:
        if not path:
            return "chat"
        where = Path(path)
        where = (where if where.is_absolute() else self.folder / where).resolve()
        if where.is_relative_to(self.folder):
            return "chat"
        if any(where.is_relative_to(s) for s in self.shared):
            return "shared"
        return "hidden" if any(where.is_relative_to(h.resolve()) for h in claude_code_sandbox.hidden_paths()) else "outside"

    def decision(self, name: str) -> str:
        if name in CHAT_TOOLS:
            return "allow"
        now = current()
        if name == "web_search":
            return "allow" if now.get("webTools", True) or self.settings.get("research") else "deny"
        return tools.decision_for(name, now, self.conversation_id)

    def permitted(self, tid: str, name: str, inp: dict, must_ask: bool = False) -> tuple[bool, str]:
        decided = self.decision(name)
        if decided == "allow" and must_ask:
            decided = "ask"
        if decided == "plan":
            self.status(tid, "denied")
            return False, PLAN_NOTE
        if decided == "deny":
            self.status(tid, "denied")
            return False, f"The person does not allow {name} in FormAT."
        if decided == "allow":
            self.status(tid, "running")
            return True, ""
        self.status(tid, "waiting")
        self.save()
        answer = tools.wait_for_approval(self.conversation_id, self.mid, {"id": tid, "name": name, "input": inp}, self.cancel)
        if answer == "always" and not (name.startswith("mcp__") and connectors.allow_by_name(name)):
            kept = list(current().get("toolAllow") or [])
            if name not in kept and (name in TOOL_NAMES or name.startswith("mcp__")):
                set_setting("toolAllow", kept + [name])
        if answer in ("allow", "always"):
            self.status(tid, "running")
            return True, ""
        self.status(tid, "denied")
        return False, f"The person declined this {name} call. Do not retry it the same way; say what you would have done instead."

    def question(self, tid: str, text: str, options: list[dict], several: bool = False) -> list[str] | None:
        card = {"question": text, "options": options, "multiSelect": several}
        self.call(tid, "ask_user", card)
        self.status(tid, "asking")
        self.save()
        events.publish("tool.question", conversationId=self.conversation_id, messageId=self.mid, toolUseId=tid, input=card)
        got = tools.wait_for_answer(self.conversation_id, self.mid, {"id": tid, "name": "ask_user", "input": card}, self.cancel)
        if got is None:
            self.status(tid, "denied")
            return None
        chosen = [str(c) for c in (got if isinstance(got, list) else [got])]
        self.meta.setdefault("answers", {})[tid] = chosen
        self.status(tid, "running")
        return chosen

    def finish(self) -> None:
        from app.engine import chat
        with self._lock:
            self.flush()
            chat._close_open_calls(self.blocks, self.meta)
            message = update(self.mid, self.blocks, self.meta)
        chat.RUNS.pop(self.conversation_id, None)
        events.publish("message.completed", message={"conversation_id": self.conversation_id} | message)


def servers_for(settings: dict, run_key: str) -> tuple[dict, list[str]]:
    from app import chat_mcp
    from app.core import config
    found, blocked = connectors.claude_code_servers(settings.get("connectorsOff"))
    chat_entry = chat_mcp.config_entry(config.PORT, run_key)
    return {CHAT_SERVER: chat_entry} | {CONNECTOR + name: entry for name, entry in found.items()}, blocked


def tool_named(server: str, tool: str) -> str:
    if server == CHAT_SERVER:
        return tool
    return f"mcp__{server.removeprefix(CONNECTOR)}__{tool}"


def blocked_in(server: str, blocked: list[str]) -> list[str]:
    head = f"mcp__{server.removeprefix(CONNECTOR)}__"
    return sorted(b[len(head):] for b in blocked if b.startswith(head)) if server.startswith(CONNECTOR) else []


def images_of(message: dict) -> list[dict]:
    found = (uploads.get(fid) for fid in (message.get("meta") or {}).get("attachments", []))
    return [u for u in found if u and u["kind"] == "image"]
