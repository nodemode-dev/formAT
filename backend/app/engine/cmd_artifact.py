from app.engine import artifacts
from app.engine.commands import CommandError, command


@command("artifact.list", "Artifacts", {"conversationId": {"type": "string", "description": "omit for every chat"}}, mutates=False,
         description="Artifacts Claude published, newest first, in one chat or all chats, with their title, chat, version count and latest version.")
def list_(conversationId: str | None = None) -> dict:
    return {"artifacts": artifacts.list_(conversationId)}


@command("artifact.get", "Open an artifact", {"id": {"type": "string", "required": True}, "version": {"type": "integer", "description": "omit for the latest"}}, mutates=False,
         description="One artifact with its versions and the source of one version (the latest unless version is given), plus the URL the window shows it from.")
def get(id: str, version: int | None = None) -> dict:
    a = artifacts.get(id)
    if a is None:
        raise CommandError(f"No artifact {id}; artifact.list gives the ids", 404)
    v = artifacts.version(id, version)
    if v is None:
        raise CommandError(f"Artifact {id} has no version {version}", 404)
    return a | {"version": v["version"], "messageId": v["message_id"], "content": v["content"], "versionsList": artifacts.versions(id),
                "url": f"/api/artifacts/{id}/v/{v['version']}"}


@command("artifact.publish", "Publish an artifact",
         {"conversationId": {"type": "string", "required": True, "description": "the chat the artifact belongs to"},
          "title": {"type": "string", "description": "required for a new artifact"},
          "html": {"type": "string", "required": True, "description": "one self-contained HTML document"},
          "artifactId": {"type": "string", "description": "an artifact of this chat to add a version to"}},
         description="Publishes an HTML page as an artifact of a chat, or a new version of one, the way Claude's publish_artifact tool does; it appears in the window's Artifacts page and, when that artifact is open, in its panel. For outside agents and scripts.")
def publish(conversationId: str, html: str, title: str | None = None, artifactId: str | None = None) -> dict:
    from app.engine import store
    if store.row("SELECT id FROM conversations WHERE id = ?", (conversationId,)) is None:
        raise CommandError(f"No conversation {conversationId}; conversation.list gives the ids", 404)
    try:
        a = artifacts.publish(conversationId, None, title or "", html, artifactId)
    except artifacts.ArtifactError as exc:
        raise CommandError(f"artifact.publish: {exc}") from None
    _show_in_chat(conversationId, a)
    return a | {"url": f"/api/artifacts/{a['id']}/v/{a['version']}"}


def _show_in_chat(conversation_id: str, a: dict) -> None:
    from app.engine import chat, events, store
    from app.engine.cmd_message import update
    if chat.running(conversation_id):
        return
    leaf = store.row("SELECT m.id, m.role, m.content, m.meta FROM messages m JOIN conversations c ON c.leaf_id = m.id WHERE c.id = ?", (conversation_id,))
    if not leaf or leaf["role"] != "assistant":
        return
    import json
    meta = json.loads(leaf["meta"] or "{}")
    key = f"outside-{a['id']}"
    info = {"id": a["id"], "version": a["version"], "title": a["title"], "kind": a.get("kind") or "html"}
    meta.setdefault("artifacts", {})[key] = info
    update(leaf["id"], json.loads(leaf["content"] or "[]"), meta)
    events.publish("message.artifact", id=leaf["id"], conversationId=conversation_id, toolUseId=key, artifact=info)


@command("artifact.storage", "An artifact's storage", {"id": {"type": "string", "required": True}, "op": {"type": "string", "required": True, "enum": ["get", "set", "delete", "list"]},
                                                       "key": {"type": "string"}, "value": {"description": "any JSON value, for set"}},
         description="Reads and writes the data an artifact page keeps between visits (window.formatStorage in the page): get, set, delete one key, or list the keys with the bytes used. 20 MB per artifact.")
def storage(id: str, op: str, key: str | None = None, value=None) -> dict:
    try:
        return artifacts.storage(id, op, key, value)
    except artifacts.ArtifactError as exc:
        raise CommandError(f"artifact.storage: {exc}") from None


@command("artifact.delete", "Delete an artifact", {"id": {"type": "string", "required": True}},
         description="Deletes an artifact and all its versions. Not undoable.")
def delete(id: str) -> dict:
    if not artifacts.delete(id):
        raise CommandError(f"No artifact {id}", 404)
    return {"deleted": id}
