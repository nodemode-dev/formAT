from app.engine import events, projects, store
from app.engine.commands import CommandError, command

PID = {"type": "string", "required": True, "description": "project id"}


def _do(fn, *args, **kwargs):
    try:
        return fn(*args, **kwargs)
    except projects.ProjectError as exc:
        raise CommandError(str(exc), exc.status) from None


@command("project.list", "Projects", mutates=False, description="Projects, most recently active first, with their chat and file counts and instructions.")
def list_() -> dict:
    return {"projects": projects.list_()}


@command("project.get", "Open a project", {"id": PID}, mutates=False,
         description="One project with its instructions, its knowledge files (fileList) and its chats (chatList).")
def get(id: str) -> dict:
    return _do(projects.get, id)


@command("project.create", "New project", {"name": {"type": "string", "required": True}, "description": {"type": "string"}},
         description="Creates a project. Chats started in it share its instructions and knowledge files.")
def create(name: str, description: str | None = None) -> dict:
    return _do(projects.create, name, description or "")


@command("project.update", "Change a project", {"id": PID, "name": {"type": "string"}, "description": {"type": "string"}, "instructions": {"type": "string"}},
         description="Renames a project or changes its description or its instructions (sent with every chat in it, up to 20,000 characters). Omitted fields stay.")
def update(id: str, name: str | None = None, description: str | None = None, instructions: str | None = None) -> dict:
    return _do(projects.update, id, name, description, instructions)


@command("project.delete", "Delete a project", {"id": PID},
         description="Deletes a project, its list of knowledge files and its memory. Its chats are kept and move out of the project.")
def delete(id: str) -> dict:
    moved = _do(projects.delete, id)
    for cid in moved:
        conv = store.row("SELECT * FROM conversations WHERE id = ?", (cid,))
        if conv:
            conv["pinned"] = bool(conv["pinned"])
            events.publish("conversation.updated", conversation=conv)
    return {"deleted": id, "chatsMoved": len(moved)}


@command("project.addFile", "Add a knowledge file", {"id": PID, "uploadId": {"type": "string", "required": True, "description": "a file id from POST /api/uploads"}},
         description="Adds an uploaded file to the project's knowledge, which every chat in the project receives (text inline, images and PDFs as blocks). At most 50 files.")
def add_file(id: str, uploadId: str) -> dict:
    return _do(projects.add_file, id, uploadId)


@command("project.settings", "Project settings", {"id": PID, "model": {"type": "string", "description": "a model id for every chat in the project; empty for the chat's own"},
                                                  "effort": {"type": "string", "description": "low, medium, high, xhigh or max; empty for the chat's own"},
                                                  "memory": {"type": "boolean", "description": "false turns memory off in the project's chats"},
                                                  "connectorsOff": {"type": "array", "items": {"type": "string"}, "description": "connector names off in the project's chats"},
                                                  "citeCollection": {"type": "string", "description": "a FormCite collection id that is the project's research library; empty for none"},
                                                  "accountMemory": {"type": "boolean", "description": "false keeps what Claude remembers from chats outside projects out of this project's chats (on by default)"}},
         description="Sets a project's own model, effort, memory, account memory, connectors and FormCite research library. Omitted fields stay; an empty value goes back to the chat's own.")
def settings(id: str, model: str | None = None, effort: str | None = None, memory: bool | None = None, connectorsOff: list | None = None, citeCollection: str | None = None, accountMemory: bool | None = None) -> dict:
    given = {k: v for k, v in {"model": model, "effort": effort, "memory": memory, "connectorsOff": connectorsOff, "citeCollection": citeCollection, "accountMemory": accountMemory}.items() if v is not None}
    return _do(projects.set_settings, id, given)


@command("project.library", "Project library", {"id": PID}, mutates=False,
         description="Everything in a project: its knowledge files, and what its chats made (artifacts and the files in each chat's folder), newest first.")
def library(id: str) -> dict:
    return _do(projects.library, id)


@command("project.addArtifact", "Add an artifact to the project's knowledge", {"id": PID, "artifactId": {"type": "string", "required": True}},
         description="Saves the latest version of an artifact as a knowledge file of the project (a page as .html, a document or deck as .md, a spreadsheet as .csv).")
def add_artifact(id: str, artifactId: str) -> dict:
    return _do(projects.add_artifact, id, artifactId)


@command("project.addChatFile", "Add a chat's file to the project's knowledge", {"id": PID, "conversationId": {"type": "string", "required": True}, "path": {"type": "string", "required": True}},
         description="Copies a file from a chat's folder into the project's knowledge.")
def add_chat_file(id: str, conversationId: str, path: str) -> dict:
    return _do(projects.add_chat_file, id, conversationId, path)


@command("project.removeFile", "Remove a knowledge file", {"id": PID, "uploadId": {"type": "string", "required": True}},
         description="Removes a file from the project's knowledge.")
def remove_file(id: str, uploadId: str) -> dict:
    return _do(projects.remove_file, id, uploadId)


@command("conversation.move", "Move a chat to a project", {"id": {"type": "string", "required": True}, "projectId": {"type": "string", "description": "omit or empty to take the chat out of its project"}},
         description="Puts a chat in a project, or takes it out; its next reply uses the project's instructions and files.")
def move(id: str, projectId: str | None = None) -> dict:
    old = store.row("SELECT project_id FROM conversations WHERE id = ?", (id,))
    if old is None:
        raise CommandError(f"No conversation {id}; conversation.list gives the ids", 404)
    if projectId:
        _do(projects.get, projectId)
    store.run("UPDATE conversations SET project_id = ? WHERE id = ?", (projectId or None, id))
    from app.engine.cmd_conversation import _get
    conv = _get(id)
    events.publish("conversation.updated", conversation=conv)
    for pid in {old["project_id"], projectId} - {None, ""}:
        p = store.row("SELECT * FROM projects WHERE id = ?", (pid,))
        if p:
            events.publish("project.changed", project=projects.summary(p))
    return conv
