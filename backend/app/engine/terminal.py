import asyncio
import os
import re
import shutil
import threading
import uuid
from collections import deque

from app.core import config, window_key
from app.core.secrets import PROVIDERS
from app.engine import events

if os.name == "nt":
    from winpty import PtyProcess
else:
    from ptyprocess import PtyProcessUnicode as PtyProcess

SCROLLBACK = 256 * 1024


class Session:
    def __init__(self, sid: str, title: str, cwd: str, proc) -> None:
        self.id = sid
        self.title = title
        self.cwd = cwd
        self.proc = proc
        self.chunks: deque[str] = deque()
        self.size = 0
        self.alive = True
        self.subscribers: set[asyncio.Queue] = set()
        self.lock = threading.Lock()
        self.gen = 0
        self.cols = 100
        self.rows = 30
        self.kind = "shell"
        self.conversation_id: str | None = None
        self.argv: list[str] | None = None
        self.env: dict | None = None
        self.shown = ""
        self.on_close: list = []

    def describe(self) -> dict:
        return {"id": self.id, "title": self.title, "cwd": self.cwd, "alive": self.alive, "kind": self.kind, "conversationId": self.conversation_id}

    def keep(self, text: str) -> None:
        with self.lock:
            self.chunks.append(text)
            self.size += len(text)
            while self.size > SCROLLBACK and len(self.chunks) > 1:
                self.size -= len(self.chunks.popleft())

    def scrollback(self) -> str:
        with self.lock:
            return "".join(self.chunks)


SESSIONS: dict[str, Session] = {}
_loop: asyncio.AbstractEventLoop | None = None


def bind(loop: asyncio.AbstractEventLoop) -> None:
    global _loop
    _loop = loop


def _shell() -> list[str]:
    if os.name == "nt":
        return [os.environ.get("COMSPEC", "cmd.exe")]
    shell = os.environ.get("SHELL") or shutil.which("bash") or "/bin/sh"
    return [shell, "-l"]


SECRET_NAME = re.compile(r"API_?KEY|ACCESS_?KEY|AUTH_?KEY|PRIVATE_?KEY|WINDOW_?KEY|SECRET|TOKEN|PASSW(OR)?D|PASSPHRASE|CREDENTIAL|COOKIE", re.I)


def engine_own_names() -> set[str]:
    names = set(PROVIDERS.values()) | set(config.ENV_FILE_KEYS) | {window_key.STDOUT_ENV}
    names |= {k for k in os.environ if k.upper().startswith("FORMAT_")}
    return {n.upper() for n in names}


def _env() -> dict:
    own = engine_own_names()
    env = {k: v for k, v in os.environ.items() if k.upper() not in own and not SECRET_NAME.search(k)}
    env["TERM"] = "xterm-256color"
    env["COLORTERM"] = "truecolor"
    env["FORMAT_TERMINAL"] = "1"
    env["FORMAT_ENGINE_URL"] = f"http://127.0.0.1:{config.PORT}"
    if os.name != "nt":
        env["PATH"] = str(config.REPO_DIR) + os.pathsep + env.get("PATH", "")
    return env


def _deliver(session: Session, text: str | None) -> None:
    for q in list(session.subscribers):
        if q.qsize() < 4000:
            q.put_nowait(text)


def _pump(session: Session, proc=None, gen: int = 0) -> None:
    proc = proc or session.proc
    while True:
        try:
            text = proc.read(65536)
        except EOFError:
            break
        except OSError:
            break
        if not text:
            continue
        if session.gen != gen:
            return
        session.keep(text)
        if _loop is not None and not _loop.is_closed():
            _loop.call_soon_threadsafe(_deliver, session, text)
    if session.gen != gen:
        return
    session.alive = False
    if _loop is not None and not _loop.is_closed():
        _loop.call_soon_threadsafe(_deliver, session, None)
    events.publish("terminal.exited", terminal=session.describe())


def open_session(cwd: str | None = None, cols: int = 100, rows: int = 30, title: str | None = None, argv: list[str] | None = None,
                 env: dict | None = None, kind: str = "shell", shown: str = "") -> Session:
    where = cwd or str(config.workspace_dir())
    if not os.path.isdir(where):
        raise FileNotFoundError(f"No folder {where}")
    proc = PtyProcess.spawn(list(argv or _shell()), cwd=where, env=env or _env(), dimensions=(max(4, rows), max(10, cols)))
    sid = uuid.uuid4().hex[:12]
    session = Session(sid, title or f"Terminal {len(SESSIONS) + 1}", where, proc)
    session.cols, session.rows = max(10, cols), max(4, rows)
    session.argv, session.env, session.kind, session.shown = (list(argv) if argv else None), env, kind, shown
    if shown:
        session.keep(shown)
    SESSIONS[sid] = session
    threading.Thread(target=_pump, args=(session, proc, 0), name=f"pty-{sid}", daemon=True).start()
    events.publish("terminal.opened", terminal=session.describe())
    return session


def restart(sid: str) -> Session:
    session = get(sid)
    old = session.proc
    session.gen += 1
    gen = session.gen
    try:
        old.terminate(force=True)
    except Exception:
        pass
    proc = PtyProcess.spawn(list(session.argv or _shell()), cwd=session.cwd if os.path.isdir(session.cwd) else str(config.workspace_dir()), env=session.env or _env(),
                            dimensions=(session.rows, session.cols))
    with session.lock:
        session.chunks.clear()
        session.size = 0
    session.proc = proc
    session.alive = True
    if session.shown:
        session.keep(session.shown)
    if _loop is not None and not _loop.is_closed():
        _loop.call_soon_threadsafe(_deliver, session, "\x1bc" + session.shown)
    threading.Thread(target=_pump, args=(session, proc, gen), name=f"pty-{sid}-{gen}", daemon=True).start()
    events.publish("terminal.restarted", terminal=session.describe())
    return session


def agent_session(conversation_id: str, title: str, cwd: str) -> Session:
    session = next((s for s in SESSIONS.values() if s.kind == "agent"), None)
    if session is None:
        sid = uuid.uuid4().hex[:12]
        session = Session(sid, "Claude", cwd, None)
        session.kind = "agent"
        SESSIONS[sid] = session
        events.publish("terminal.opened", terminal=session.describe())
    if session.conversation_id != conversation_id:
        session.conversation_id = conversation_id
        session.cwd = cwd
        agent_write(session, f"{'' if session.size == 0 else chr(10)}\x1b[1m{title[:60]}\x1b[0m \x1b[2m{cwd}\x1b[0m\n")
    return session


def agent_write(session: Session, text: str) -> None:
    if SESSIONS.get(session.id) is not session:
        return
    text = text.replace("\r\n", "\n").replace("\n", "\r\n")
    session.keep(text)
    if _loop is not None and not _loop.is_closed():
        _loop.call_soon_threadsafe(_deliver, session, text)


def write(sid: str, data: str) -> None:
    session = get(sid)
    if session.proc is not None:
        session.proc.write(data)


def resize(sid: str, cols: int, rows: int) -> None:
    session = get(sid)
    session.cols, session.rows = max(10, cols), max(4, rows)
    if session.alive and session.proc is not None:
        session.proc.setwinsize(max(4, rows), max(10, cols))


def close(sid: str) -> None:
    session = SESSIONS.pop(sid, None)
    if session is None:
        return
    try:
        session.proc.terminate(force=True)
    except Exception:
        pass
    for done in session.on_close:
        try:
            done()
        except Exception:
            pass
    events.publish("terminal.closed", id=sid)


def get(sid: str) -> Session:
    session = SESSIONS.get(sid)
    if session is None:
        raise KeyError(sid)
    return session


def close_all() -> None:
    for sid in list(SESSIONS):
        close(sid)
