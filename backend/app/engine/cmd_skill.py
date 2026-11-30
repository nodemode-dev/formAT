from app.engine import skills
from app.engine.commands import CommandError, command

NAME = {"type": "string", "required": True, "description": "the skill's name"}
OVERWRITE = {"type": "boolean", "description": "true to replace a skill of the same name; without it a name already in use is refused with 409"}
SAVE_AS = {"type": "string", "description": "install under this name instead, to keep both skills (skill.clash suggests a free one)"}


def _do(fn, *args):
    try:
        return fn(*args)
    except skills.SkillExists as exc:
        raise CommandError(str(exc), 409, {"clash": {"name": exc.name, "suggested": exc.suggested}}) from None
    except skills.SkillError as exc:
        raise CommandError(str(exc), exc.status) from None


@command("skill.clash", "Check a skill name", {"name": NAME}, mutates=False,
         description="Whether a skill name is already in use: exists, suggested (a free name to keep both under) and plugin (the plugin it came with, if any).")
def clash(name: str) -> dict:
    return skills.clash(name)


@command("skill.list", "Skills", mutates=False, description="The skills installed in Format, with their description, whether they are on, and their file count.")
def list_() -> dict:
    return {"skills": skills.list_()}


@command("skill.get", "Open a skill", {"name": NAME}, mutates=False, description="One skill: its SKILL.md and the list of its files.")
def get(name: str) -> dict:
    return _do(skills.get, name)


@command("skill.read", "Read a skill file", {"name": NAME, "path": {"type": "string", "required": True, "description": "a path inside the skill's folder, as skill.get lists it"}}, mutates=False,
         description="One file of an installed skill as text (up to 400 KB; a binary file is named, not shown).")
def read(name: str, path: str) -> dict:
    return _do(skills.read_file, name, path)


@command("skill.add", "Add a skill", {"uploadId": {"type": "string", "required": True, "description": "a .zip of a skill folder, or a SKILL.md, from POST /api/uploads"},
                                      "overwrite": OVERWRITE, "name": SAVE_AS},
         description="Installs a skill from an uploaded .zip (its folder with SKILL.md) or SKILL.md file. If a skill with the same name exists, nothing changes and it answers 409 with data.clash (name, suggested), unless overwrite is true (replace it) or name gives a new name (keep both).")
def add(uploadId: str, overwrite: bool | None = None, name: str | None = None) -> dict:
    return _do(skills.add_upload, uploadId, bool(overwrite), (name or "").strip().lower() or None)


@command("skill.create", "Write a skill", {"name": NAME, "description": {"type": "string", "required": True}, "instructions": {"type": "string", "required": True}, "overwrite": OVERWRITE},
         description="Creates a skill from a name, a description (when Claude should use it) and its instructions, written as its SKILL.md. A name already in use is refused with 409 unless overwrite is true.")
def create(name: str, description: str, instructions: str, overwrite: bool | None = None) -> dict:
    return _do(skills.create, name.strip().lower(), description, instructions, bool(overwrite))


@command("skill.enable", "Turn a skill on or off", {"name": NAME, "enabled": {"type": "boolean", "required": True}},
         description="A skill that is off is not offered to Claude.")
def enable(name: str, enabled: bool) -> dict:
    return _do(skills.set_enabled, name, bool(enabled))


@command("skill.delete", "Delete a skill", {"name": NAME}, description="Removes a skill's folder. Not undoable.")
def delete(name: str) -> dict:
    _do(skills.delete, name)
    return {"deleted": name}
