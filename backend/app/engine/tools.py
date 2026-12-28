import fnmatch
import json
import mimetypes
import os
import re
import shutil
import subprocess
import threading
import time
from pathlib import Path

from app.core import config
from app.engine import events

READ_ONLY = {"read", "glob", "grep", "task_list", "send_file", "ask_user", "spawn_agent", "publish_artifact", "write_document", "memory", "skill", "search_chats", "project_search", "cite_search", "cite_item", "cite_format"}
AGENT_EXCLUDED = {"spawn_agent", "ask_user", "send_file", "task_list", "publish_artifact", "write_document", "memory", "browser"}
MEMORY = {"type": "memory_20250818", "name": "memory"}
SEARCH_CHATS = {"name": "search_chats", "description": "Search the person's past chats in FormAT for words they used before: a topic, a name, a project term. Use it when the person refers to something from an earlier chat (\"the plan we made\", \"what did you suggest\") that is not in this chat. Inside a project it searches that project's chats only; outside, chats outside projects. Returns matching chats with their titles, dates and the lines that matched.",
                "input_schema": {"type": "object", "properties": {"query": {"type": "string", "description": "A few distinctive words that appeared in the earlier chat"},
                                                                  "limit": {"type": "integer", "description": "How many chats, default 5, at most 10"}},
                                 "required": ["query"]}}


HISTORY = ".format-history"
HISTORY_KEEP = 20


def _history_dir(root: Path, path: Path) -> Path:
    rel = path.resolve().relative_to(root.resolve())
    return root / HISTORY / Path(*rel.parts[:-1]) / (rel.name + ".d")


def _snaps(folder: Path) -> list[Path]:
    return sorted((f for f in folder.iterdir() if f.name.removesuffix(".missing").isdigit()), key=lambda f: int(f.name.removesuffix(".missing")))


def keep_before(root: Path, path: Path) -> None:
    if path.is_file() and path.stat().st_size > 5_000_000:
        return
    if not path.is_file():
        folder = _history_dir(root, path)
        folder.mkdir(parents=True, exist_ok=True)
        (folder / f"{time.time_ns()}.missing").write_text("", encoding="utf-8")
        return
    folder = _history_dir(root, path)
    folder.mkdir(parents=True, exist_ok=True)
    (folder / f"{time.time_ns()}").write_bytes(path.read_bytes())
    for old in _snaps(folder)[:-HISTORY_KEEP]:
        old.unlink(missing_ok=True)


def history(root: Path, path: Path) -> list[dict]:
    folder = _history_dir(root, path)
    if not folder.is_dir():
        return []
    out = []
    for f in reversed(_snaps(folder)):
        at = int(f.name.removesuffix(".missing")) / 1e9
        out.append({"at": at, "missing": f.name.endswith(".missing"), "size": f.stat().st_size, "name": f.name})
    return out


def revert(root: Path, path: Path) -> dict:
    folder = _history_dir(root, path)
    snaps = _snaps(folder) if folder.is_dir() else []
    if not snaps:
        raise ToolError("Claude has not changed this file, so there is nothing to undo")
    last = snaps[-1]
    if last.name.endswith(".missing"):
        path.unlink(missing_ok=True)
    else:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(last.read_bytes())
    last.unlink()
    return {"restored": not last.name.endswith(".missing"), "removed": last.name.endswith(".missing"), "left": len(snaps) - 1}


def search_chats(conversation_id: str, query: str, limit: int = 5) -> str:
    import json as _json

    from app.engine import store
    words = [w for w in str(query or "").split() if len(w) > 1][:6]
    if not words:
        raise ToolError("search_chats needs a few words to look for")
    here = store.row("SELECT project_id FROM conversations WHERE id = ?", (conversation_id,)) or {}
    scope = "c.project_id = ?" if here.get("project_id") else "c.project_id IS NULL"
    args: list = [here["project_id"]] if here.get("project_id") else []
    like = " AND ".join("m.content LIKE ? ESCAPE '\\'" for _ in words)
    rows = store.rows(f"SELECT c.id, c.title, c.updated, m.content FROM messages m JOIN conversations c ON c.id = m.conversation_id "
                      f"WHERE c.incognito = 0 AND c.memory_off = 0 AND c.demo IS NULL AND c.id != ? AND {scope} AND {like} ORDER BY c.updated DESC LIMIT 200",
                      tuple([conversation_id, *args, *("%" + w.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%" for w in words)]))
    found: dict[str, dict] = {}
    for r in rows:
        hit = found.setdefault(r["id"], {"title": r["title"], "updated": r["updated"], "lines": []})
        try:
            blocks = _json.loads(r["content"] or "[]")
        except ValueError:
            continue
        for b in blocks if isinstance(blocks, list) else []:
            text = b.get("text") if isinstance(b, dict) else None
            for line in str(text or "").splitlines():
                if all(w.lower() in line.lower() for w in words[:2]) and len(hit["lines"]) < 3:
                    hit["lines"].append(line.strip()[:300])
    picked = list(found.items())[: max(1, min(int(limit or 5), 10))]
    if not picked:
        return f"No past chat mentions {query!r}."
    out = []
    for cid, h in picked:
        when = time.strftime("%Y-%m-%d", time.localtime(h["updated"]))
        out.append(f"- {h['title']} ({when}, chat {cid})" + "".join(f"\n    {line}" for line in h["lines"]))
    return "Past chats that match:\n" + "\n".join(out)
SKILL = {"name": "skill", "description": "Load one of the person's skills: returns its SKILL.md instructions and the list of its files. Load a skill before doing a task its description matches, then follow it. Pass file to read one of the skill's other files.",
         "input_schema": {"type": "object", "properties": {"name": {"type": "string", "description": "The skill's name, from the list in your instructions"},
                                                            "file": {"type": "string", "description": "A path inside the skill, from the list SKILL.md came with"}},
                          "required": ["name"]}}
TASK_STATES = ("pending", "in_progress", "completed")
OUTPUT_CAP = 30_000
READ_CAP = 200_000
BASH_TIMEOUT = 120
BASH_TIMEOUT_MAX = 600
WEB_SEARCH = {"type": "web_search_20260318", "name": "web_search"}
WEB_FETCH = {"type": "web_fetch_20260318", "name": "web_fetch"}

DEFINITIONS = [
    {"name": "bash", "description": "Run a shell command in this chat's workspace folder and return its output (stdout and stderr together, the last 30,000 characters). Use it to run scripts, install packages for the project, or inspect the system. Each call is a fresh shell started in the workspace folder.",
     "input_schema": {"type": "object", "properties": {"command": {"type": "string", "description": "The command line to run"},
                                                        "timeout": {"type": "integer", "description": "Seconds before the command is stopped, default 120, at most 600"}},
                      "required": ["command"]}},
    {"name": "read", "description": "Read a text file in the workspace folder, with line numbers. Use offset and limit for long files.",
     "input_schema": {"type": "object", "properties": {"path": {"type": "string", "description": "Path relative to the workspace folder"},
                                                        "offset": {"type": "integer", "description": "First line to read, 1-based"},
                                                        "limit": {"type": "integer", "description": "Number of lines to read"}},
                      "required": ["path"]}},
    {"name": "write", "description": "Create a file in the workspace folder, or replace one entirely. Folders are created as needed.",
     "input_schema": {"type": "object", "properties": {"path": {"type": "string", "description": "Path relative to the workspace folder"},
                                                        "content": {"type": "string", "description": "The whole new content of the file"}},
                      "required": ["path", "content"]}},
    {"name": "edit", "description": "Replace one exact passage in a workspace file. old_string must occur exactly once in the file; include enough surrounding text to make it unique.",
     "input_schema": {"type": "object", "properties": {"path": {"type": "string"}, "old_string": {"type": "string"}, "new_string": {"type": "string"}},
                      "required": ["path", "old_string", "new_string"]}},
    {"name": "glob", "description": "List workspace files matching a glob pattern such as **/*.py, newest first, at most 500.",
     "input_schema": {"type": "object", "properties": {"pattern": {"type": "string"}}, "required": ["pattern"]}},
    {"name": "grep", "description": "Search workspace files for a regular expression and return matching lines as path:line: text, at most 300 matches.",
     "input_schema": {"type": "object", "properties": {"pattern": {"type": "string", "description": "A Python regular expression"},
                                                        "glob": {"type": "string", "description": "Only files matching this glob, for example *.ts"}},
                      "required": ["pattern"]}},
    {"name": "ask_user", "description": "Ask the person a multiple-choice question and wait for the answer. Use it when a choice is genuinely theirs and you cannot settle it from the conversation, not to confirm things you can decide. Give 2 to 4 short, distinct options; the person can also type their own answer.",
     "input_schema": {"type": "object", "properties": {"question": {"type": "string"},
                                                        "options": {"type": "array", "minItems": 2, "maxItems": 4, "items": {"type": "object", "properties": {"label": {"type": "string"}, "description": {"type": "string"}}, "required": ["label"]}},
                                                        "multiSelect": {"type": "boolean", "description": "Allow more than one option"}},
                      "required": ["question", "options"]}},
    {"name": "task_list", "description": "Show the person your plan as a task list and keep it current. Each call replaces the whole list. Use it for work with three or more steps: mark one task in_progress while you work on it and completed as soon as it is done.",
     "input_schema": {"type": "object", "properties": {"tasks": {"type": "array", "items": {"type": "object", "properties": {"title": {"type": "string"}, "status": {"type": "string", "enum": list(TASK_STATES)}}, "required": ["title", "status"]}}},
                      "required": ["tasks"]}},
    {"name": "spawn_agent", "description": "Hand a self-contained part of the work to a sub-agent: another Claude with the same workspace and tools (no questions to the person, no sub-agents of its own) that works through the task and returns a report. Use it for independent research or a separable piece of work; write the task so it stands alone, with every path and fact it needs. Its commands and file changes follow the same approval rules.",
     "input_schema": {"type": "object", "properties": {"task": {"type": "string", "description": "The complete task, standing alone"},
                                                        "title": {"type": "string", "description": "A few words naming the task, shown to the person"}},
                      "required": ["task"]}},
    {"name": "publish_artifact", "description": "Publish a self-contained HTML page (an app, a visualisation, a document, a small tool) that opens in a panel beside the chat for the person to use, copy or download. Put all CSS and JavaScript inline; scripts may load from cdnjs.cloudflare.com, cdn.jsdelivr.net or unpkg.com; the page has no network access otherwise. A page can keep data between visits with await window.formatStorage.set(key, value), .get(key), .delete(key) and .list() (JSON values, 20 MB per page), so trackers, journals and games remember their state. A page can show live data from the person's connectors with await window.formatTools.call('mcp__<connector>__<tool>', args), which answers the tool's text; the person allows each tool for that page once. To revise a page you published, pass its artifact_id: that adds a new version and keeps the earlier ones.",
     "input_schema": {"type": "object", "properties": {"title": {"type": "string", "description": "A short name for the page"},
                                                        "html": {"type": "string", "description": "The complete HTML document"},
                                                        "artifact_id": {"type": "string", "description": "The id of an artifact from this chat to add a version to"}},
                      "required": ["title", "html"]}},
    {"name": "write_document", "description": "Create or revise a document, spreadsheet or slide deck that opens beside the chat, where the person reads it, comments on sections and exports it (document: Markdown, Word, PDF; spreadsheet: CSV, Excel; slides: PowerPoint, PDF). kind doc takes Markdown with one ## heading per section; kind sheet takes CSV with a header row; kind deck takes Markdown slides separated by lines of ---, each starting with a # title and a few bullets. Build long documents section by section: first write the title and the outline (all ## headings with a line each), then call again with artifact_id and section set to a heading to write that section in full; each call is a new version the person watches arrive. For a deck, section is a slide number.",
     "input_schema": {"type": "object", "properties": {"kind": {"type": "string", "enum": ["doc", "sheet", "deck"], "description": "For a new artifact"},
                                                        "title": {"type": "string", "description": "A short name, for a new artifact"},
                                                        "content": {"type": "string", "description": "The whole artifact, or with section the one section or slide"},
                                                        "artifact_id": {"type": "string", "description": "An artifact from this chat to revise"},
                                                        "section": {"type": "string", "description": "With artifact_id: the ## heading or slide number to replace (appended when missing)"}},
                      "required": ["content"]}},
    {"name": "send_file", "description": "Give the person a file from the workspace folder: it appears in the conversation as a file card they can download, and in the Outputs panel. Use it for every file that is a deliverable, after writing it.",
     "input_schema": {"type": "object", "properties": {"path": {"type": "string", "description": "Path relative to the workspace folder"},
                                                        "caption": {"type": "string", "description": "One line of context, optional"}},
                      "required": ["path"]}},
]
ADD_PLUGIN = {"name": "add_plugin", "description": "Install a Claude plugin you wrote in this chat's workspace into Format (the person approves first). folder is the plugin's folder, the one holding .claude-plugin/plugin.json. Calling it again with the same plugin name replaces the installed copy and keeps the connectors already added.",
              "input_schema": {"type": "object", "properties": {"folder": {"type": "string", "description": "Path of the plugin folder, relative to the workspace folder"}}, "required": ["folder"]}}
SAVE_SKILL = {"name": "save_skill", "description": "Install a skill you wrote or edited in this chat's workspace into Format (the person approves first). folder holds its SKILL.md. If a skill with the same name exists it is refused; pass overwrite true only when the person wants that skill replaced, or give the new skill another name. Skills that came with a plugin cannot be replaced.",
              "input_schema": {"type": "object", "properties": {"folder": {"type": "string", "description": "Path of the skill folder, relative to the workspace folder"},
                                                                "overwrite": {"type": "boolean", "description": "true to replace the installed skill of the same name"}}, "required": ["folder"]}}
NAMES = {d["name"] for d in DEFINITIONS} | {"memory", "skill", "browser", "add_plugin", "save_skill"}
SKIP_DIRS = {".git", "node_modules", "__pycache__", ".venv", "venv", ".format-history"}

_waits: dict[str, dict] = {}
_waits_lock = threading.Lock()
_procs: set[subprocess.Popen] = set()
_procs_lock = threading.Lock()


def workspace(conversation_id: str) -> Path:
    p = config.workspace_dir() / "chats" / Path(conversation_id).name
    p.mkdir(parents=True, exist_ok=True)
    return p


def definitions(settings: dict, model: dict, agent: bool = False) -> list[dict]:
    caps = (model.get("capabilities") or {}).get("server_tools") or {}
    out: list[dict] = []
    if settings.get("workspaceTools", True):
        out.extend(d for d in DEFINITIONS if not (agent and d["name"] in AGENT_EXCLUDED) and not (d["name"] == "spawn_agent" and int(settings.get("agentLimit", 4)) <= 0))
        from app.engine import sandbox
        sb = sandbox.status(settings)
        if sb["on"]:
            note = " Commands run in a sandbox: only this folder is writable, the person's home folder is hidden, and " + ("the network is reachable." if sb["network"] else "there is no network (installs from the internet fail; say so instead of retrying).")
            out = [d | {"description": d["description"] + note} if d["name"] == "bash" else d for d in out]
    if settings.get("webTools", True):
        if (caps.get("web_search") or {}).get("supported", True):
            out.append(dict(WEB_SEARCH))
        if (caps.get("web_fetch") or {}).get("supported", True):
            out.append(dict(WEB_FETCH))
    if settings.get("browserTools", True) and not agent:
        from app.engine import browser
        if browser.available():
            out.append(dict(browser.DEFINITION))
    if settings.get("memory") and not agent:
        out.append(dict(MEMORY))
    if settings.get("chatSearch", True) and settings.get("memory") and not agent:
        out.append(dict(SEARCH_CHATS))
    if settings.get("projectSearch"):
        from app.engine import knowledge
        out.append(dict(knowledge.SEARCH_TOOL))
    if settings.get("citeTools", True) and not agent:
        from app.engine import formcite
        out.extend(formcite.definitions())
    if settings.get("output") == "plugin" and not agent:
        out.append(dict(ADD_PLUGIN))
    if settings.get("output") == "skill" and not agent:
        out.append(dict(SAVE_SKILL))
    from app.engine import connectors, skills
    if skills.enabled():
        out.append(dict(SKILL))
    _, toolsets, local = connectors.request_parts(settings.get("connectorsOff"))
    out.extend(local)
    if not agent:
        out.extend(toolsets)
    return out


def chat_allowed(conversation_id: str | None) -> bool:
    if not conversation_id:
        return False
    from app.engine import store
    found = store.row("SELECT allow_all FROM conversations WHERE id = ?", (conversation_id,))
    return bool(found and found.get("allow_all"))


def decision_for(name: str, settings: dict, conversation_id: str | None = None) -> str:
    mode = settings.get("permissionMode", "ask")
    if name in READ_ONLY:
        return "allow"
    if mode == "plan":
        return "plan"
    if name in (settings.get("toolDeny") or []):
        return "deny"
    if name.startswith("mcp__"):
        from app.engine import connectors
        perm = connectors.permission_for(name)
        if perm == "block":
            return "deny"
        if perm == "allow":
            return "allow"
    if mode == "auto" or name in (settings.get("toolAllow") or []) or chat_allowed(conversation_id):
        return "allow"
    return "ask"


def wait_for_approval(conversation_id: str, message_id: str, block: dict, cancel: threading.Event) -> str:
    key = block["id"]
    entry = {"event": threading.Event(), "answer": None, "conversationId": conversation_id, "messageId": message_id,
             "toolUseId": key, "name": block["name"], "input": block.get("input") or {}, "since": time.time()}
    with _waits_lock:
        _waits[key] = entry
    events.publish("tool.approval", conversationId=conversation_id, messageId=message_id, toolUseId=key, name=block["name"], input=entry["input"])
    try:
        while not entry["event"].wait(0.25):
            if cancel.is_set():
                return "deny"
        return entry["answer"] or "deny"
    finally:
        with _waits_lock:
            _waits.pop(key, None)
        events.publish("tool.approval.closed", conversationId=conversation_id, messageId=message_id, toolUseId=key)


def wait_for_answer(conversation_id: str, message_id: str, block: dict, cancel: threading.Event) -> object | None:
    key = block["id"]
    entry = {"event": threading.Event(), "answer": None, "conversationId": conversation_id, "messageId": message_id,
             "toolUseId": key, "name": block["name"], "input": block.get("input") or {}, "since": time.time(), "kind": "question"}
    with _waits_lock:
        _waits[key] = entry
    try:
        while not entry["event"].wait(0.25):
            if cancel.is_set():
                return None
        return entry["answer"]
    finally:
        with _waits_lock:
            _waits.pop(key, None)


def answer(tool_use_id: str, decision: object) -> dict | None:
    with _waits_lock:
        entry = _waits.get(tool_use_id)
    if entry is None:
        return None
    entry["answer"] = decision
    entry["event"].set()
    return entry


def pending(conversation_id: str | None = None) -> list[dict]:
    with _waits_lock:
        items = list(_waits.values())
    return [{k: e[k] for k in ("conversationId", "messageId", "toolUseId", "name", "input", "since")} | {"kind": e.get("kind", "approval")}
            for e in items if conversation_id is None or e["conversationId"] == conversation_id]


def allow_waiting(conversation_id: str | None = None) -> int:
    with _waits_lock:
        items = [e for e in _waits.values() if e.get("kind", "approval") == "approval" and e["answer"] is None
                 and (conversation_id is None or e["conversationId"] == conversation_id)]
    for e in items:
        e["answer"] = "allow"
        e["event"].set()
    return len(items)


def kind_of_wait(tool_use_id: str) -> str | None:
    with _waits_lock:
        e = _waits.get(tool_use_id)
    return e.get("kind", "approval") if e else None


def tasks_of(conversation_id: str) -> list[dict]:
    from app.engine import store
    row = store.row("SELECT value FROM meta WHERE key = ?", (f"tasks.{conversation_id}",))
    try:
        return json.loads(row["value"]) if row else []
    except (TypeError, ValueError):
        return []


def outputs_of(conversation_id: str) -> list[dict]:
    from app.engine import store
    row = store.row("SELECT value FROM meta WHERE key = ?", (f"outputs.{conversation_id}",))
    try:
        return json.loads(row["value"]) if row else []
    except (TypeError, ValueError):
        return []


def outputs_zip_name(conversation_id: str) -> str:
    from app.engine import store
    row = store.row("SELECT title FROM conversations WHERE id = ?", (conversation_id,))
    base = re.sub(r'[\\/:*?"<>|\x00-\x1f]+', " ", (row or {}).get("title") or "").strip(" .")[:80].strip(" .")
    return f"{base or 'Chat'} - all files.zip"


def _save(key: str, value: object) -> None:
    from app.engine import store
    store.run("INSERT INTO meta(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", (key, json.dumps(value)))


def output_path(conversation_id: str, rel: str) -> Path:
    return _inside(workspace(conversation_id), rel)


class ToolError(Exception):
    pass


def _inside(root: Path, rel: str) -> Path:
    if not isinstance(rel, str) or not rel.strip():
        raise ToolError("path is empty")
    target = (root / rel).resolve() if not os.path.isabs(rel) else Path(rel).resolve()
    base = root.resolve()
    if target != base and base not in target.parents:
        raise ToolError(f"{rel} is outside the workspace folder; use a path relative to it")
    return target


def _cap(text: str, cap: int = OUTPUT_CAP) -> str:
    if len(text) <= cap:
        return text
    return f"[first {len(text) - cap} characters cut]\n" + text[-cap:]


def _files(root: Path):
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        for f in filenames:
            yield Path(dirpath) / f


def run(name: str, args: dict, conversation_id: str, on_output, cancel: threading.Event, message_id: str | None = None) -> tuple[str, bool]:
    root = workspace(conversation_id)
    try:
        if name == "bash":
            return _bash(root, args, on_output, cancel)
        if name == "memory":
            from app.engine import memory
            return memory.handle(args, memory.root(memory.scope_of(conversation_id)))
        if name == "search_chats":
            return search_chats(conversation_id, str(args.get("query") or ""), int(args.get("limit") or 5)), False
        if name in ("cite_search", "cite_item", "cite_format", "cite_add", "cite_collect"):
            from app.engine import formcite, projects
            p = projects.context(conversation_id) or {}
            try:
                return formcite.run(name, args, (p.get("settings") or {}).get("citeCollection")), False
            except formcite.CiteError as exc:
                raise ToolError(str(exc)) from None
        if name == "project_search":
            from app.engine import knowledge, projects
            p = projects.context(conversation_id)
            if not p:
                raise ToolError("This chat is not in a project")
            return knowledge.search(p["id"], p["files"], str(args.get("query") or ""), int(args.get("limit") or 6)), False
        if name == "skill":
            from app.engine import skills
            return skills.load(args)
        if name == "browser":
            from app.engine import browser
            return browser.tool(args)
        if name.startswith("mcp__"):
            from app.engine import connectors
            return connectors.call(name, args, conversation_id)
        if name == "add_plugin":
            from app.engine import plugins
            from app.engine.commands import CommandError
            folder = _inside(root, str(args.get("folder") or ""))
            if not folder.is_dir():
                return f"No folder {args.get('folder')} in the workspace.", True
            try:
                got = plugins.install(folder, {"kind": "created", "conversation": conversation_id})
            except CommandError as exc:
                return f"The plugin was not installed: {exc}", True
            return (f"Installed the {got['name']} plugin in Format: {len(got['skills'])} skill(s) and command(s)"
                    + (f", and {len(got['servers'])} connector(s) the person can add from its page in Customize, Plugins" if got.get("servers") else "") + "."), False
        if name == "save_skill":
            from app.engine import plugins, skills
            folder = _inside(root, str(args.get("folder") or ""))
            if not (folder / "SKILL.md").is_file():
                return f"No SKILL.md in {args.get('folder')}.", True
            want = str(skills.parse((folder / "SKILL.md").read_text(encoding="utf-8", errors="replace"))[0].get("name") or folder.name).strip().lower()
            if plugins.owner_of_skill(want):
                return f"The {want} skill came with the {plugins.owner_of_skill(want)} plugin and is not replaced here; give the new skill another name.", True
            try:
                got = skills._install(folder, folder.name, args.get("overwrite") is True)
            except skills.SkillError as exc:
                return f"The skill was not saved: {exc}", True
            return f"Saved the {got['name']} skill in Format; it is on and Claude can use it in any chat.", False
        if name == "task_list":
            items = args.get("tasks")
            if not isinstance(items, list) or not items:
                raise ToolError("tasks must be a non-empty list")
            tasks = []
            for t in items[:50]:
                title = str((t or {}).get("title") or "").strip()
                status = (t or {}).get("status")
                if not title or status not in TASK_STATES:
                    raise ToolError("each task needs a title and a status of pending, in_progress or completed")
                tasks.append({"title": title[:200], "status": status})
            _save(f"tasks.{conversation_id}", tasks)
            events.publish("tasks.changed", conversationId=conversation_id, tasks=tasks)
            done = sum(1 for t in tasks if t["status"] == "completed")
            return f"Task list updated: {done} of {len(tasks)} done.", False
        if name == "publish_artifact":
            from app.engine import artifacts
            try:
                a = artifacts.publish(conversation_id, message_id, str(args.get("title") or ""), args.get("html"), args.get("artifact_id") or None)
            except artifacts.ArtifactError as exc:
                raise ToolError(f"Not published: {exc}") from None
            return f"Published \"{a['title']}\" as artifact {a['id']}, version {a['version']}. The person sees it as a card in your reply and opens it beside the chat from there; to revise it, call publish_artifact again with artifact_id {a['id']}.", False
        if name == "write_document":
            from app.engine import documents
            from app.engine.commands import CommandError
            try:
                a = documents.write(conversation_id, message_id, str(args.get("title") or ""), str(args.get("kind") or ""), str(args.get("content") or ""),
                                    args.get("artifact_id") or None, str(args.get("section") or "") or None)
            except CommandError as exc:
                raise ToolError(f"Not written: {exc}") from None
            label = documents.LABELS.get(a.get("kind", ""), "Artifact").lower()
            return f"Wrote the {label} \"{a['title']}\" (artifact {a['id']}, version {a['version']}); it shows beside the chat and updates as you write. Continue section by section with artifact_id {a['id']} and section.", False
        if name == "send_file":
            path = _inside(root, args.get("path", ""))
            if not path.is_file():
                raise ToolError(f"No file {args.get('path')} in the workspace; write it first")
            rel = str(path.relative_to(root.resolve()))
            item = {"path": rel, "name": path.name, "size": path.stat().st_size, "mime": mimetypes.guess_type(path.name)[0] or "application/octet-stream",
                    "caption": str(args.get("caption") or "")[:300], "messageId": message_id, "at": time.time()}
            outputs = [o for o in outputs_of(conversation_id) if o["path"] != rel] + [item]
            _save(f"outputs.{conversation_id}", outputs)
            events.publish("outputs.changed", conversationId=conversation_id, outputs=outputs)
            return f"Sent {rel} ({item['size']} bytes) to the person; it shows as a file card they can download.", False
        if name == "read":
            path = _inside(root, args.get("path", ""))
            if not path.is_file():
                raise ToolError(f"No file {args.get('path')} in the workspace")
            lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
            start = max(1, int(args.get("offset") or 1))
            count = int(args.get("limit") or 2000)
            chunk = lines[start - 1:start - 1 + count]
            body = "\n".join(f"{i:>6}\t{line}" for i, line in enumerate(chunk, start))
            more = f"\n[{len(lines) - (start - 1 + len(chunk))} more lines]" if start - 1 + len(chunk) < len(lines) else ""
            return _cap(body, READ_CAP) + more or "(empty file)", False
        if name == "write":
            path = _inside(root, args.get("path", ""))
            content = args.get("content")
            if not isinstance(content, str):
                raise ToolError("content must be a string")
            path.parent.mkdir(parents=True, exist_ok=True)
            existed = path.exists()
            keep_before(root, path)
            path.write_text(content, encoding="utf-8")
            return f"{'Replaced' if existed else 'Created'} {path.relative_to(root.resolve())} ({len(content.encode())} bytes)", False
        if name == "edit":
            path = _inside(root, args.get("path", ""))
            if not path.is_file():
                raise ToolError(f"No file {args.get('path')} in the workspace")
            old, new = args.get("old_string"), args.get("new_string")
            if not isinstance(old, str) or not old or not isinstance(new, str):
                raise ToolError("old_string must be non-empty text and new_string text")
            text = path.read_text(encoding="utf-8")
            hits = text.count(old)
            if hits != 1:
                raise ToolError(f"old_string occurs {hits} times in {args.get('path')}; it must occur exactly once")
            keep_before(root, path)
            path.write_text(text.replace(old, new, 1), encoding="utf-8")
            return f"Edited {path.relative_to(root.resolve())}: one passage replaced", False
        if name == "glob":
            pattern = str(args.get("pattern") or "*")
            found = [p for p in _files(root) if fnmatch.fnmatch(str(p.relative_to(root)), pattern) or fnmatch.fnmatch(p.name, pattern)]
            found.sort(key=lambda p: p.stat().st_mtime, reverse=True)
            return "\n".join(str(p.relative_to(root)) for p in found[:500]) or "No files match", False
        if name == "grep":
            try:
                rx = re.compile(str(args.get("pattern") or ""))
            except re.error as exc:
                raise ToolError(f"Not a valid regular expression: {exc}") from None
            only = args.get("glob")
            out: list[str] = []
            for p in _files(root):
                if only and not fnmatch.fnmatch(p.name, only):
                    continue
                try:
                    for i, line in enumerate(p.read_text(encoding="utf-8").splitlines(), 1):
                        if rx.search(line):
                            out.append(f"{p.relative_to(root)}:{i}: {line[:300]}")
                            if len(out) >= 300:
                                break
                except (UnicodeDecodeError, OSError):
                    continue
                if len(out) >= 300:
                    break
            return "\n".join(out) or "No matches", False
        raise ToolError(f"Unknown tool {name}")
    except ToolError as exc:
        return str(exc), True
    except OSError as exc:
        return f"{type(exc).__name__}: {exc}", True


BASH_ENV = ("PATH", "HOME", "USER", "LOGNAME", "SHELL", "LANG", "LANGUAGE", "TERM", "COLORTERM", "TZ", "TMPDIR")
BASH_ENV_WINDOWS = ("SYSTEMROOT", "SYSTEMDRIVE", "WINDIR", "COMSPEC", "PATHEXT", "TEMP", "TMP", "USERPROFILE", "USERNAME",
                    "USERDOMAIN", "COMPUTERNAME", "HOMEDRIVE", "HOMEPATH", "APPDATA", "LOCALAPPDATA", "PROGRAMDATA",
                    "PROGRAMFILES", "PROGRAMFILES(X86)", "PROGRAMW6432", "COMMONPROGRAMFILES", "COMMONPROGRAMFILES(X86)",
                    "COMMONPROGRAMW6432", "ALLUSERSPROFILE", "PUBLIC", "OS", "PROCESSOR_ARCHITECTURE",
                    "PROCESSOR_IDENTIFIER", "NUMBER_OF_PROCESSORS", "PSMODULEPATH")


def bash_env(root: Path) -> dict[str, str]:
    names = BASH_ENV + (BASH_ENV_WINDOWS if os.name == "nt" else ())
    env = {k: v for k, v in os.environ.items() if k.upper() in names or k.startswith("LC_")}
    env.setdefault("TERM", "dumb")
    env["PWD"] = str(root)
    env["FORMAT_WORKSPACE"] = str(root)
    return env


def _bash(root: Path, args: dict, on_output, cancel: threading.Event) -> tuple[str, bool]:
    command = args.get("command")
    if not isinstance(command, str) or not command.strip():
        raise ToolError("command is empty")
    timeout = max(1, min(BASH_TIMEOUT_MAX, int(args.get("timeout") or BASH_TIMEOUT)))
    shell = os.environ.get("SHELL") or shutil.which("bash") or "/bin/sh"
    argv = ["cmd.exe", "/c", command] if os.name == "nt" else [shell, "-lc", command]
    from app.engine import sandbox
    from app.engine.cmd_settings import current
    s = current()
    if sandbox.status(s)["on"]:
        argv = sandbox.wrap(argv, root, bool(s.get("sandboxNetwork")))
    env = bash_env(root)
    proc = subprocess.Popen(argv, cwd=root, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, env=env,
                            start_new_session=os.name != "nt")
    with _procs_lock:
        _procs.add(proc)
    try:
        return _watch(proc, on_output, cancel, timeout)
    finally:
        with _procs_lock:
            _procs.discard(proc)


def _watch(proc: subprocess.Popen, on_output, cancel: threading.Event, timeout: int) -> tuple[str, bool]:
    chunks: list[str] = []
    done = threading.Event()

    def pump() -> None:
        assert proc.stdout is not None
        for raw in iter(lambda: proc.stdout.read1(4096) if hasattr(proc.stdout, "read1") else proc.stdout.read(4096), b""):
            text = raw.decode("utf-8", errors="replace")
            chunks.append(text)
            on_output(text)
        done.set()

    threading.Thread(target=pump, daemon=True).start()
    started, reason = time.monotonic(), None
    while proc.poll() is None:
        if cancel.is_set():
            reason = "stopped"
        elif time.monotonic() - started > timeout:
            reason = f"timed out after {timeout} s"
        if reason:
            _kill(proc)
            break
        time.sleep(0.05)
    done.wait(2)
    output = _cap("".join(chunks))
    code = proc.wait()
    if reason:
        return f"{output}\n[command {reason}]".strip(), True
    return (output if output.strip() else "(no output)") + (f"\n[exit code {code}]" if code else ""), code != 0


def _group_alive(pgid: int) -> bool:
    try:
        os.killpg(pgid, 0)
    except ProcessLookupError:
        return False
    except OSError:
        return True
    return True


def _kill(proc: subprocess.Popen) -> None:
    if os.name == "nt":
        try:
            subprocess.run(["taskkill", "/PID", str(proc.pid), "/T", "/F"], capture_output=True, timeout=10,
                           creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
            proc.wait(3)
        except Exception:
            try:
                proc.kill()
            except Exception:
                pass
        return
    try:
        os.killpg(proc.pid, 15)
    except OSError:
        pass
    deadline = time.monotonic() + 3
    while time.monotonic() < deadline:
        proc.poll()
        if not _group_alive(proc.pid):
            break
        time.sleep(0.05)
    try:
        if _group_alive(proc.pid):
            os.killpg(proc.pid, 9)
    except OSError:
        pass
    try:
        proc.wait(3)
    except Exception:
        try:
            proc.kill()
        except Exception:
            pass


def stop_all() -> None:
    with _procs_lock:
        running = list(_procs)
    for proc in running:
        if proc.poll() is None:
            _kill(proc)
