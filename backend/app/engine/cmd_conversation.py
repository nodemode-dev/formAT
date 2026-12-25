import json
import logging
import shutil
import threading
from pathlib import Path

from app.core import config
from app.engine import events, store
from app.engine.commands import CommandError, command

log = logging.getLogger("format.conversation")
ID ={"type": "string", "required": True, "description": "conversation id"}


def _get(cid: str) -> dict:
    found = store.row("SELECT * FROM conversations WHERE id = ?", (cid,))
    if found is None:
        raise CommandError(f"No conversation {cid}; conversation.list gives the ids", 404)
    found["pinned"] = bool(found["pinned"])
    found["allow_all"] = bool(found.get("allow_all"))
    found["connectors_off"] = json.loads(found.get("connectors_off") or "[]")
    found["memory_off"] = bool(found.get("memory_off"))
    found["incognito"] = bool(found.get("incognito"))
    return found


@command("conversation.create", "New chat", {"title": {"type": "string"}, "projectId": {"type": "string"},
                                            "incognito": {"type": "boolean", "description": "an incognito chat: not listed, not searched, no memory, deleted when closed or at the next start"}},
         description="Creates an empty conversation and returns it with its id.")
def create(title: str | None = None, projectId: str | None = None, incognito: bool | None = None) -> dict:
    if projectId and store.row("SELECT id FROM projects WHERE id = ?", (projectId,)) is None:
        raise CommandError(f"No project {projectId}; project.list gives the ids", 404)
    if incognito and projectId:
        raise CommandError("conversation.create: an incognito chat cannot be in a project")
    cid, t = store.new_id(), store.now()
    store.run("INSERT INTO conversations(id, title, project_id, created, updated, incognito, memory_off) VALUES (?, ?, ?, ?, ?, ?, ?)",
              (cid, (title or ("Incognito chat" if incognito else "New chat")).strip() or "New chat", projectId or None, t, t, 1 if incognito else 0, 1 if incognito else 0))
    conv = _get(cid)
    events.publish("conversation.created", conversation=conv)
    return conv


@command("conversation.list", "Chats", {"query": {"type": "string"}, "limit": {"type": "integer"}}, mutates=False,
         description="Lists conversations, pinned first, then most recently updated; query matches the title or the text of any message.")
def list_(query: str | None = None, limit: int | None = None) -> dict:
    sql, args = "SELECT * FROM conversations WHERE incognito = 0", ()
    if query:
        like = "%" + query.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        sql += " AND (title LIKE ? ESCAPE '\\' OR id IN (SELECT conversation_id FROM messages WHERE content LIKE ? ESCAPE '\\'))"
        args = (like, like)
    sql += " ORDER BY pinned DESC, updated DESC LIMIT ?"
    items = store.rows(sql, args + (max(1, min(int(limit or 200), 1000)),))
    if not query and limit is None:
        have = {c["id"] for c in items}
        items += [c for c in store.rows("SELECT * FROM conversations WHERE demo IS NOT NULL ORDER BY updated DESC") if c["id"] not in have]
    from app.engine import chat, tools
    waiting = {w["conversationId"] for w in tools.pending()}
    for c in items:
        c["pinned"] = bool(c["pinned"])
        c["allow_all"] = bool(c.get("allow_all"))
        c["connectors_off"] = json.loads(c.get("connectors_off") or "[]")
        c["memory_off"] = bool(c.get("memory_off"))
        c["incognito"] = bool(c.get("incognito"))
        c["activity"] = "waiting" if c["id"] in waiting else "running" if chat.running(c["id"]) else None
    return {"conversations": items, "count": len(items)}


@command("conversation.get", "Open chat", {"id": ID}, mutates=False, description="One conversation and its messages in order.")
def get(id: str) -> dict:
    conv = _get(id)
    from app.engine.cmd_message import messages_of
    conv["messages"] = messages_of(id)
    return conv


@command("conversation.rename", "Rename chat", {"id": ID, "title": {"type": "string", "required": True}})
def rename(id: str, title: str) -> dict:
    _get(id)
    if not title.strip():
        raise CommandError("conversation.rename: title is empty")
    store.run("UPDATE conversations SET title = ?, updated = ? WHERE id = ?", (title.strip(), store.now(), id))
    conv = _get(id)
    events.publish("conversation.updated", conversation=conv)
    return conv


@command("conversation.pin", "Pin chat", {"id": ID, "pinned": {"type": "boolean", "required": True}})
def pin(id: str, pinned: bool) -> dict:
    _get(id)
    store.run("UPDATE conversations SET pinned = ? WHERE id = ?", (1 if pinned else 0, id))
    conv = _get(id)
    events.publish("conversation.updated", conversation=conv)
    return conv


@command("conversation.memory", "Memory in this chat", {"id": ID, "on": {"type": "boolean", "required": True}},
         description="Turns memory on or off for one chat: off, Claude neither reads nor writes memory and does not search past chats here. The global switch is the memory setting. An incognito chat stays off.")
def memory_in(id: str, on: bool) -> dict:
    conv = _get(id)
    if conv["incognito"] and on:
        raise CommandError("conversation.memory: an incognito chat keeps memory off")
    store.run("UPDATE conversations SET memory_off = ? WHERE id = ?", (0 if on else 1, id))
    conv = _get(id)
    events.publish("conversation.updated", conversation=conv)
    return conv


@command("conversation.allowAll", "Allow everything in this chat", {"id": ID, "on": {"type": "boolean", "required": True}},
         description="Turns Allow for this chat on or off. While on, every tool Claude uses in this conversation runs without an approval card, on the API and through Claude Code; Plan mode and the deny list still apply, and other chats keep the permission mode. Turning it on also allows the approvals already waiting in the chat.")
def allow_all(id: str, on: bool) -> dict:
    _get(id)
    store.run("UPDATE conversations SET allow_all = ? WHERE id = ?", (1 if on else 0, id))
    conv = _get(id)
    events.publish("conversation.updated", conversation=conv)
    if on:
        from app.engine import tools
        tools.allow_waiting(id)
    return conv


@command("conversation.setConnector", "Turn a connector on or off in this chat",
         {"id": ID, "connector": {"type": "string", "required": True, "description": "the connector's id or name"}, "on": {"type": "boolean", "required": True}},
         description="Turns one connector on or off for this conversation only, like the toggles under + then Connectors. Off, Claude gets none of its tools in this chat; it stays connected and on in other chats. Returns the conversation with connectors_off, the ids turned off here.")
def set_connector(id: str, connector: str, on: bool) -> dict:
    _get(id)
    from app.engine import connectors
    try:
        cid = connectors._row(connector)["id"]
    except connectors.ConnectorError as exc:
        raise CommandError(str(exc), exc.status) from None
    off = [x for x in connectors.chat_off(id) if x != cid] + ([] if on else [cid])
    store.run("UPDATE conversations SET connectors_off = ? WHERE id = ?", (json.dumps(sorted(off)), id))
    conv = _get(id)
    events.publish("conversation.updated", conversation=conv)
    return conv


@command("conversation.delete", "Delete chat", {"id": ID},
         description="Deletes a conversation with its messages, its artifacts and its own folder of files, and removes its attachments from the Anthropic Files API where they were uploaded. A reply still running in it is stopped. Not undoable.")
def delete(id: str) -> dict:
    _get(id)
    from app.engine import chat
    chat.stop(id)
    fids = set()
    for r in store.rows("SELECT meta FROM messages WHERE conversation_id = ?", (id,)):
        try:
            fids.update((json.loads(r["meta"] or "{}") or {}).get("attachments") or [])
        except (TypeError, ValueError):
            continue
    store.run("DELETE FROM conversations WHERE id = ?", (id,))
    store.run("DELETE FROM meta WHERE key IN (?, ?)", (f"outputs.{id}", f"tasks.{id}"))
    shutil.rmtree(config.workspace_dir() / "chats" / Path(id).name, ignore_errors=True)
    events.publish("conversation.deleted", id=id)
    if fids:
        threading.Thread(target=_forget_remote, args=(sorted(fids),), name="files-cleanup", daemon=True).start()
    return {"deleted": id}


def _forget_remote(fids: list[str]) -> None:
    from app import providers
    from app.engine import uploads
    provider = providers.get("anthropic")
    for fid in fids:
        meta = uploads.get(fid)
        remote = (meta or {}).get("remote") or {}
        if not remote.get("id") or remote.get("key") != provider.key_tag():
            continue
        try:
            provider.delete_file(remote["id"])
            uploads.remember_remote(fid, None)
        except providers.ProviderError as exc:
            log.warning("could not delete remote file %s: %s", remote["id"], exc)
