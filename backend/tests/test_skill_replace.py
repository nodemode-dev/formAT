import shutil

import pytest

from app.engine import skills


def make(folder, body):
    folder.mkdir(parents=True)
    (folder / "SKILL.md").write_text(f"---\nname: replace-check\ndescription: test skill\n---\n{body}\n", encoding="utf-8")
    return folder


@pytest.fixture
def installed(tmp_path):
    skills._install(make(tmp_path / "first", "first body"), "replace-check")
    yield skills.root() / "replace-check"
    shutil.rmtree(skills.root() / "replace-check", ignore_errors=True)


def test_a_failed_copy_leaves_the_existing_skill_in_place(tmp_path, installed, monkeypatch):
    def broken(src, dst, **kw):
        dst.mkdir()
        raise OSError("disk full")
    monkeypatch.setattr(skills.shutil, "copytree", broken)
    with pytest.raises(skills.SkillError):
        skills._install(make(tmp_path / "second", "second body"), "replace-check", overwrite=True)
    assert "first body" in (installed / "SKILL.md").read_text(encoding="utf-8")
    assert not [p for p in skills.root().iterdir() if p.name.startswith(".replace-check")]


def test_installing_again_replaces_the_skill_and_leaves_nothing_behind(tmp_path, installed):
    skills._install(make(tmp_path / "second", "second body"), "replace-check", overwrite=True)
    assert "second body" in (installed / "SKILL.md").read_text(encoding="utf-8")
    assert not [p for p in skills.root().iterdir() if p.name.startswith(".replace-check")]


def test_saving_a_skill_from_its_own_folder_keeps_it(installed):
    skills._install(installed, "replace-check")
    assert "first body" in (installed / "SKILL.md").read_text(encoding="utf-8")
