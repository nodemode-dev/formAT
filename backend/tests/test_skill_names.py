import shutil
import threading

import pytest

from app.engine import plugins, skills, tools
from app.engine.commands import CommandError, dispatch

NAME = "clash-check"


def folder_with(path, name, body):
    path.mkdir(parents=True)
    (path / "SKILL.md").write_text(f"---\nname: {name}\ndescription: test skill\n---\n{body}\n", encoding="utf-8")
    return path


def body_of(name):
    return (skills.root() / name / "SKILL.md").read_text(encoding="utf-8")


@pytest.fixture
def existing(tmp_path):
    skills._install(folder_with(tmp_path / "first", NAME, "first body"), NAME)
    yield NAME
    for p in skills.root().iterdir():
        if p.name.startswith(NAME) or p.name.startswith("clashplug"):
            shutil.rmtree(p, ignore_errors=True)
    shutil.rmtree(plugins.root() / "clashplug", ignore_errors=True)


def test_adding_a_skill_with_a_taken_name_is_refused_and_changes_nothing(tmp_path, existing):
    with pytest.raises(skills.SkillExists) as got:
        skills._install(folder_with(tmp_path / "second", NAME, "second body"), NAME)
    assert got.value.status == 409 and got.value.suggested == f"{NAME}-2"
    assert "first body" in body_of(NAME)


def test_overwrite_replaces_the_skill(tmp_path, existing):
    skills._install(folder_with(tmp_path / "second", NAME, "second body"), NAME, overwrite=True)
    assert "second body" in body_of(NAME)


def test_keep_both_installs_under_the_new_name_and_renames_its_front_matter(tmp_path, existing):
    got = skills._install(folder_with(tmp_path / "second", NAME, "second body"), NAME, rename=f"{NAME}-2")
    assert got["name"] == f"{NAME}-2"
    assert "first body" in body_of(NAME)
    assert skills.parse(body_of(f"{NAME}-2"))[0]["name"] == f"{NAME}-2"
    assert skills.clash(NAME)["suggested"] == f"{NAME}-3"


def test_the_create_command_refuses_a_taken_name_with_the_clash_details(app, existing):
    with pytest.raises(CommandError) as got:
        dispatch("skill.create", {"name": NAME, "description": "d", "instructions": "new body"})
    assert got.value.status == 409 and got.value.data == {"clash": {"name": NAME, "suggested": f"{NAME}-2"}}
    assert "overwrite" in str(got.value)
    assert "first body" in body_of(NAME)
    dispatch("skill.create", {"name": NAME, "description": "d", "instructions": "new body", "overwrite": True})
    assert "new body" in body_of(NAME)


def test_the_window_hears_the_clash_over_rest(client, existing):
    r = client.post("/api/commands/skill.create", json={"name": NAME, "description": "d", "instructions": "x"})
    assert r.status_code == 409
    assert r.json()["data"]["clash"]["suggested"] == f"{NAME}-2"
    assert client.post("/api/commands/skill.clash", json={"name": NAME}).json()["result"]["exists"] is True


def test_claude_saving_a_skill_needs_an_explicit_overwrite(tmp_path, existing, monkeypatch):
    work = tmp_path / "work"
    folder_with(work / "draft", NAME, "from the chat")
    monkeypatch.setattr(tools, "workspace", lambda cid: work)
    text, failed = tools.run("save_skill", {"folder": "draft"}, "clash-chat", lambda s: None, threading.Event())
    assert failed and "already exists" in text
    assert "first body" in body_of(NAME)
    text, failed = tools.run("save_skill", {"folder": "draft", "overwrite": True}, "clash-chat", lambda s: None, threading.Event())
    assert not failed and "from the chat" in body_of(NAME)


def test_a_plugin_does_not_replace_a_skill_it_did_not_bring(tmp_path, existing):
    skills._install(folder_with(tmp_path / "own", "clashplug-tool", "mine"), "clashplug-tool")
    plug = tmp_path / "plug"
    (plug / ".claude-plugin").mkdir(parents=True)
    (plug / ".claude-plugin" / "plugin.json").write_text('{"name": "clashplug", "description": "test plugin"}', encoding="utf-8")
    folder_with(plug / "skills" / "tool", "tool", "from the plugin")
    with pytest.raises(CommandError) as got:
        plugins.install(plug)
    assert got.value.status == 409 and "clashplug-tool" in str(got.value)
    assert "mine" in body_of("clashplug-tool")
    shutil.rmtree(skills.root() / "clashplug-tool")
    plugins.install(plug)
    plugins.install(plug)
    assert "from the plugin" in body_of("clashplug-tool")
