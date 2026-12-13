from app.engine import formapps, store
from app.engine.commands import CommandError, command

ID = {"type": "string", "required": True, "description": "an app id from apps.list"}


def _do(fn, *args):
    try:
        return fn(*args)
    except formapps.AppError as exc:
        raise CommandError(str(exc), 409) from None


@command("apps.list", "Form apps", mutates=False,
         description="The Form family apps FormAT can show beside the chat (FormCite, FormSubstrate and any added), whether each is listening, started by FormAT, and the address of its live window.")
def list_() -> dict:
    return {"apps": formapps.listing()}


@command("apps.set", "Set up a Form app", {"id": ID | {"description": "an app id, or a new one to add an app"}, "name": {"type": "string"}, "folder": {"type": "string", "description": "the folder its start command runs in"},
                                           "command": {"type": "string", "description": "the command that starts it without a window, such as ./formcite serve"},
                                           "port": {"type": "integer", "description": "the port its window listens on"}},
         description="Adds an app or sets an app's folder, start command and port. Its window shows live beside the chat once started.")
def set_(id: str, name: str | None = None, folder: str | None = None, command: str | None = None, port: int | None = None) -> dict:
    return _do(formapps.set_entry, {"id": id, "name": name or None, "folder": folder, "command": command, "port": port})


@command("apps.remove", "Remove a Form app", {"id": ID},
         description="Stops an app FormAT started and removes an added app; a built-in app forgets its folder.")
def remove(id: str) -> dict:
    _do(formapps.remove, id)
    return {"removed": id}


@command("apps.start", "Start a Form app", {"id": ID},
         description="Starts an app headless from its folder and answers the address of its live window (the one-time address it prints, with its launch code, when it has one).")
def start(id: str) -> dict:
    return _do(formapps.start, id)


@command("apps.openChat", "Open a chat's folder in Substrate", {"conversationId": {"type": "string", "required": True}},
         description="Starts FormSubstrate on the chat's own folder (restarting it when FormAT already started it on another), so you can edit what Claude made in a full editor. With Substrate's Claude Code IDE link on, the chat's Claude Code turns then see Substrate's open file, selection and problems.")
def open_chat(conversationId: str) -> dict:
    from app.engine import tools
    if store.row("SELECT id FROM conversations WHERE id = ?", (conversationId,)) is None:
        raise CommandError(f"apps.openChat: no chat {conversationId}", 404)
    return _do(formapps.start, "formsubstrate", str(tools.workspace(conversationId)))


@command("apps.stop", "Stop a Form app", {"id": ID}, description="Stops an app FormAT started.")
def stop(id: str) -> dict:
    return {"stopped": formapps.stop(id)}
