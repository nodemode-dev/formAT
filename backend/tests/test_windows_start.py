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


SPECIAL = ["a\nb", "tab\x7f", "nul\x00", "esc\x1b", "100%", "%PATH%", 'say "hi"', "x&calc", "a|b", "a>b", "a<b", "a^b", "(a)", "a)", "hey!"]


def _other(tmp_path, name="other.cmd"):
    shim = tmp_path / name
    shim.write_text("@echo off\r\nrun-something %*\r\n", encoding="utf-8")
    return shim


@pytest.mark.parametrize("word", SPECIAL + ["two words " + w for w in SPECIAL])
def test_an_unknown_shim_refuses_special_characters_with_or_without_spaces(tmp_path, word):
    with pytest.raises(OSError) as refused:
        agent_lookup.start_argv([str(_other(tmp_path)), word], {"PATH": ""}, "win32")
    assert "stdin or a file" in str(refused.value)


def test_an_unknown_shim_starts_plain_words_and_words_with_spaces(tmp_path):
    shim = _other(tmp_path)
    argv = agent_lookup.start_argv([str(shim), "--model", "a-b.c", "two plain words", ""], {"COMSPEC": "cmd.exe", "PATH": ""}, "win32")
    assert argv == ["cmd.exe", "/d", "/c", str(shim), "--model", "a-b.c", "two plain words", ""]


def test_an_unknown_shim_on_a_path_with_special_characters_is_refused(tmp_path):
    folder = tmp_path / "Tools (x86)"
    folder.mkdir()
    with pytest.raises(OSError):
        agent_lookup.start_argv([str(_other(folder)), "--version"], {"PATH": ""}, "win32")


@pytest.mark.parametrize("ending", [".CMD", ".bat", ".cmd.", ".cmd ", ".Bat. "])
def test_a_shim_ending_in_any_case_or_with_trailing_dots_and_spaces_is_still_a_shim(tmp_path, ending):
    shim = _other(tmp_path, "other" + ending.rstrip(" ."))
    with pytest.raises(OSError):
        agent_lookup.start_argv([str(shim) + ending[len(ending.rstrip(" .")):], "a&b"], {"PATH": ""}, "win32")


def test_a_node_shim_passes_special_characters_straight_to_node(tmp_path):
    shim, script = _shim(tmp_path, NPM_SHIM, ["cli.js"])
    (tmp_path / "node.exe").write_text("", encoding="utf-8")
    words = SPECIAL + ['{"a": "b"}']
    assert agent_lookup.start_argv([str(shim), *words], {"PATH": ""}, "win32") == [str(tmp_path / "node.exe"), str(script), *words]


def test_a_node_shim_without_node_falls_back_to_the_strict_rule(tmp_path):
    shim, _script = _shim(tmp_path, NPM_SHIM, ["cli.js"])
    with pytest.raises(OSError):
        agent_lookup.start_argv([str(shim), "a&b"], {"PATH": ""}, "win32")
    assert agent_lookup.start_argv([str(shim), "--version"], {"COMSPEC": "cmd.exe", "PATH": ""}, "win32") == ["cmd.exe", "/d", "/c", str(shim), "--version"]


def test_an_exe_starts_directly_on_windows(tmp_path):
    assert agent_lookup.start_argv(["C:\\agent.exe", "a&b"], {}, "win32") == ["C:\\agent.exe", "a&b"]
