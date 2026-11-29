import os
import threading
import time

import pytest

from app.engine import tools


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
