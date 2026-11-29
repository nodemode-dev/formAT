import pytest

from app.engine import agent_lookup

NPM_SHIM = '@ECHO off\r\nSETLOCAL\r\nCALL :find_dp0\r\nendLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\node_modules\\@pkg\\agent\\cli.js" %*\r\n'
EXE_SHIM = '@ECHO off\r\n"%~dp0\\node_modules\\@pkg\\agent\\bin\\agent.exe" %*\r\n'


def _shim(tmp_path, text, target):
    shim = tmp_path / "agent.cmd"
    shim.write_text(text, encoding="utf-8")
    script = tmp_path.joinpath("node_modules", "@pkg", "agent", *target)
    script.parent.mkdir(parents=True)
    script.write_text("", encoding="utf-8")
    return shim, script


def test_a_node_shim_runs_its_script_with_node_and_no_command_interpreter(tmp_path):
    shim, script = _shim(tmp_path, NPM_SHIM, ["cli.js"])
    (tmp_path / "node.exe").write_text("", encoding="utf-8")
    argv = agent_lookup.start_argv([str(shim), "-p", "line one\nline two & more"], {"PATH": ""}, "win32")
    assert argv == [str(tmp_path / "node.exe"), str(script), "-p", "line one\nline two & more"]


def test_a_node_shim_finds_node_on_path(tmp_path):
    shim, script = _shim(tmp_path, NPM_SHIM, ["cli.js"])
    elsewhere = tmp_path / "nodejs"
    elsewhere.mkdir()
    (elsewhere / "node.exe").write_text("", encoding="utf-8")
    assert agent_lookup.start_argv([str(shim), "--version"], {"PATH": f"C:\\none;{elsewhere}"}, "win32")[:2] == [str(elsewhere / "node.exe"), str(script)]


def test_a_shim_that_names_an_exe_runs_the_exe(tmp_path):
    shim, exe = _shim(tmp_path, EXE_SHIM, ["bin", "agent.exe"])
    assert agent_lookup.start_argv([str(shim), "--version"], {"PATH": ""}, "win32") == [str(exe), "--version"]


@pytest.mark.parametrize("word", ["a\nb", "tab\x7f", "100%", "%PATH%", 'say "hi"', "x&calc", "a|b", "a>b", "a^b", "(a)", "hey!"])
def test_an_unknown_shim_refuses_words_the_command_interpreter_would_read(tmp_path, word):
    shim = tmp_path / "other.cmd"
    shim.write_text("@echo off\r\nrun-something %*\r\n", encoding="utf-8")
    with pytest.raises(OSError):
        agent_lookup.start_argv([str(shim), word], {"PATH": ""}, "win32")


def test_an_unknown_shim_still_starts_plain_and_quoted_words(tmp_path):
    shim = tmp_path / "other.cmd"
    shim.write_text("@echo off\r\nrun-something %*\r\n", encoding="utf-8")
    argv = agent_lookup.start_argv([str(shim), "--model", "a-b.c", "two words & more", ""], {"COMSPEC": "cmd.exe", "PATH": ""}, "win32")
    assert argv == ["cmd.exe", "/d", "/c", str(shim), "--model", "a-b.c", "two words & more", ""]


def test_an_exe_starts_directly_on_windows(tmp_path):
    assert agent_lookup.start_argv(["C:\\agent.exe", "a&b"], {}, "win32") == ["C:\\agent.exe", "a&b"]
