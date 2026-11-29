import os
import threading
import time

import pytest

from app.engine import sandbox, tools


@pytest.fixture(autouse=True)
def no_sandbox(monkeypatch):
    monkeypatch.setattr(sandbox, "kind", lambda: None)


@pytest.mark.skipif(os.name == "nt", reason="uses a POSIX shell command")
def test_stopping_the_engine_ends_running_bash_tool_commands(tmp_path):
    got = {}
    worker = threading.Thread(target=lambda: got.update(out=tools._bash(tmp_path, {"command": "sleep 30 & sleep 30"}, lambda _: None, threading.Event())))
    worker.start()
    deadline = time.monotonic() + 10
    while not tools._procs and time.monotonic() < deadline:
        time.sleep(0.05)
    assert tools._procs
    started = time.monotonic()
    tools.stop_all()
    worker.join(10)
    assert not worker.is_alive() and time.monotonic() - started < 10
    assert not tools._procs


@pytest.mark.skipif(os.name == "nt", reason="uses a POSIX shell command")
def test_stopping_a_bash_tool_command_also_ends_a_child_that_ignores_the_first_signal(tmp_path):
    import signal

    pidfile = tmp_path / "child.pid"
    cancel = threading.Event()
    command = f"/bin/sh -c 'trap \"\" TERM; sleep 30' & echo $! > {pidfile}; wait"
    worker = threading.Thread(target=lambda: tools._bash(tmp_path, {"command": command}, lambda _: None, cancel))
    worker.start()
    deadline = time.monotonic() + 10
    while not (pidfile.exists() and pidfile.read_text().strip()) and time.monotonic() < deadline:
        time.sleep(0.05)
    child = int(pidfile.read_text())
    time.sleep(0.3)
    cancel.set()
    worker.join(15)
    assert not worker.is_alive()
    deadline = time.monotonic() + 3
    while time.monotonic() < deadline:
        try:
            os.kill(child, 0)
        except ProcessLookupError:
            return
        time.sleep(0.05)
    os.kill(child, signal.SIGKILL)
    pytest.fail("the child that ignored SIGTERM was still running")
