import pytest

from app.engine import marketplaces
from app.engine.commands import CommandError


@pytest.fixture
def git_calls(monkeypatch):
    calls = []
    monkeypatch.setattr(marketplaces, "_git", lambda *args, **kw: calls.append(args) or "")
    return calls


@pytest.mark.parametrize("url, ref, sha", [("--upload-pack=true", "", ""), ("owner/name", "-b", ""), ("owner/name", "", "--orphan"), ("", "", "")])
def test_a_git_source_that_reads_as_an_option_is_refused(tmp_path, git_calls, url, ref, sha):
    with pytest.raises(CommandError):
        marketplaces._clone(url, tmp_path / "dest", ref, sha)
    assert git_calls == []


def test_a_git_source_is_passed_after_the_end_of_options(tmp_path, git_calls):
    marketplaces._clone("owner/name", tmp_path / "dest", "main")
    args = git_calls[0]
    assert args[args.index("--") + 1] == "https://github.com/owner/name.git"
    assert args[-1] == str(tmp_path / "dest")


def test_git_never_runs_a_command_transport(tmp_path, monkeypatch):
    import subprocess

    seen = []
    monkeypatch.setattr(marketplaces.shutil, "which", lambda name: "/usr/bin/git")
    monkeypatch.setattr(subprocess, "run", lambda argv, **kw: seen.append(argv) or subprocess.CompletedProcess(argv, 0, "", ""))
    marketplaces._clone("ext::sh -c true", tmp_path / "dest")
    assert seen[0][:3] == ["git", "-c", "protocol.ext.allow=never"]
