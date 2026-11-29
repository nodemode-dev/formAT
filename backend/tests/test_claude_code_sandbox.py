import json
from pathlib import Path

import pytest

from app.engine import claude_code, claude_code_sandbox as box
from app.engine.commands import CommandError, dispatch


def which_of(*present):
    return lambda name: f"/usr/bin/{name}" if name in present else None


PLATFORMS = [
    ("darwin", ("sandbox-exec",), "24.0.0", True),
    ("darwin", (), "24.0.0", False),
    ("linux", ("bwrap", "socat"), "6.8.0-generic", True),
    ("linux", ("bwrap",), "6.8.0-generic", False),
    ("linux", ("bwrap", "socat"), "5.15.167.4-microsoft-standard-WSL2", True),
    ("linux", ("bwrap", "socat"), "4.4.0-19041-Microsoft", False),
    ("win32", ("bwrap", "socat", "sandbox-exec"), "10", False),
    ("freebsd14", ("bwrap", "socat"), "14.1", False),
]


@pytest.mark.parametrize("plat,present,release,expected", PLATFORMS)
def test_the_sandbox_is_offered_only_where_claude_code_can_run_one(plat, present, release, expected):
    assert box.support(plat, which_of(*present), release)["available"] is expected


@pytest.mark.parametrize("plat,present,release,expected", PLATFORMS)
def test_launch_settings_turn_the_sandbox_on_for_the_workspace_only(tmp_path, plat, present, release, expected):
    found = box.support(plat, which_of(*present), release)
    work, uploads = tmp_path / "chat", tmp_path / "uploads"
    out = box.settings_for(work, ["example.com"], [uploads], found, [tmp_path], windows=False)
    assert out["permissions"]["disableBypassPermissionsMode"] == "disable"
    assert len(out["permissions"]["deny"]) == 1 and out["permissions"]["deny"][0].startswith("Edit(//")
    if not expected:
        assert "sandbox" not in out
        return
    sb = out["sandbox"]
    assert sb["enabled"] is True and sb["failIfUnavailable"] is True
    assert sb["allowUnsandboxedCommands"] is False and sb["autoAllowBashIfSandboxed"] is False and sb["excludedCommands"] == []
    assert sb["network"] == {"allowedDomains": ["example.com"], "strictAllowlist": True}
    assert sb["filesystem"] == {"allowWrite": [str(work)], "denyWrite": [str(uploads)], "denyRead": [str(tmp_path)], "allowRead": [str(work), str(uploads)]}


@pytest.mark.parametrize("path,windows,rule", [
    ("/data/skills", False, "Edit(//data/skills/**)"),
    ("/Users/a b/data/uploads", False, "Edit(//Users/a b/data/uploads/**)"),
    ("C:\\Users\\a\\FormAT\\skills", True, "Edit(//c/Users/a/FormAT/skills/**)"),
    ("d:\\data\\uploads", True, "Edit(//d/data/uploads/**)"),
])
def test_claude_code_file_tools_cannot_change_the_read_only_folders(path, windows, rule):
    assert box.edit_rule(path, windows) == rule
    assert box.settings_for(Path("/w"), [], [Path(path)], {"available": False}, windows=windows)["permissions"]["deny"] == [rule]


@pytest.mark.parametrize("plat,present,release,expected", PLATFORMS)
def test_the_panel_says_plainly_whether_claude_code_is_sandboxed(plat, present, release, expected):
    said = box.status({"claudeCodeDomains": []}, box.support(plat, which_of(*present), release))
    assert said["sandboxed"] is expected
    assert ("runs sandboxed" in said["note"]) is expected
    assert ("not sandboxed" in said["note"]) is (not expected)


def test_no_allowed_addresses_means_no_network_for_commands():
    found = box.support("darwin", which_of("sandbox-exec"), "24.0.0")
    assert box.settings_for(Path("/w"), [], [], found)["sandbox"]["network"] == {"allowedDomains": [], "strictAllowlist": True}
    assert "no network" in box.status({}, found)["note"]


@pytest.mark.parametrize("mode", ["ask", "auto", "plan"])
def test_launch_arguments_carry_the_settings_file_and_never_bypass(tmp_path, mode):
    launch = tmp_path / "launch.json"
    args = claude_code.launch_args("claude", "m", {"permissionMode": mode}, "system", launch, {}, [], None)
    assert args[args.index("--settings") + 1] == str(launch)
    assert args[args.index("--setting-sources") + 1] == "user"
    assert args[args.index("--permission-mode") + 1] != "bypassPermissions"
    assert not set(args) & set(box.FORBIDDEN_FLAGS)


@pytest.mark.parametrize("bad", [["--dangerously-skip-permissions"], ["--allow-dangerously-skip-permissions"], ["--permission-mode", "bypassPermissions"],
                                 ["--permission-mode=bypassPermissions"], ["--dangerously-skip-permissions=true"]])
def test_a_bypass_launch_is_refused(bad):
    with pytest.raises(box.LaunchRefused):
        box.check_args(["claude", "-p", *bad])


def test_a_bypass_mode_in_the_mode_table_is_refused(tmp_path, monkeypatch):
    monkeypatch.setitem(claude_code.MODES, "auto", "bypassPermissions")
    with pytest.raises(box.LaunchRefused):
        claude_code.launch_args("claude", "m", {"permissionMode": "auto"}, "s", tmp_path / "l.json", {}, [], None)


def test_the_launch_file_is_private_and_holds_the_settings():
    path = box.write_launch({"sandbox": {"enabled": True}})
    try:
        assert json.loads(path.read_text(encoding="utf-8")) == {"sandbox": {"enabled": True}}
        assert path.stat().st_mode & 0o077 == 0
    finally:
        path.unlink()


def test_allowed_addresses_are_checked_when_saved(app):
    try:
        got = dispatch("settings.set", {"key": "claudeCodeDomains", "value": [" Example.com ", "*.pypi.org", "example.com"]})
        assert got["claudeCodeDomains"] == ["example.com", "*.pypi.org"]
        for bad in (["http://example.com"], ["exa mple.com"], "example.com", ["*"], [""]):
            with pytest.raises(CommandError):
                dispatch("settings.set", {"key": "claudeCodeDomains", "value": bad})
    finally:
        dispatch("settings.set", {"key": "claudeCodeDomains", "value": []})


def test_claude_code_status_reports_the_sandbox(app):
    said = dispatch("sandbox.status", {})["claudeCode"]
    assert set(said) >= {"sandboxed", "note", "domains"}
