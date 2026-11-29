import shutil
import subprocess
import sys

import pytest

from app.engine import sandbox


def test_the_macos_profile_keeps_commands_from_starting_apps(tmp_path, monkeypatch):
    monkeypatch.setattr(sandbox, "kind", lambda: "sandbox-exec")
    profile = sandbox.wrap(["true"], tmp_path, False)[2]
    assert "(deny lsopen)" in profile and "(deny appleevent-send)" in profile
    assert "com.apple.coreservices.launchservicesd" in profile


@pytest.mark.skipif(sys.platform != "darwin" or shutil.which("sandbox-exec") is None, reason="sandbox-exec runs only on macOS")
def test_a_sandboxed_command_cannot_hand_work_to_an_app(tmp_path):
    assert subprocess.run(sandbox.wrap(["/usr/bin/true"], tmp_path, False)).returncode == 0
    opened = subprocess.run(sandbox.wrap(["/usr/bin/open", "-g", "-a", "Finder"], tmp_path, False), capture_output=True)
    assert opened.returncode != 0
