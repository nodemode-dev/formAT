import json
import os
import re
import shlex
import signal
import subprocess
import threading
import time
from pathlib import Path

import httpx

from app.core import formportal_paths
from app.engine import events, store

KEY = "apps.list"
URL = re.compile(r"https?://(?:127\.0\.0\.1|localhost):\d{2,5}[^\s'\"<>]*")
BUILT_IN = [
    {"id": "formcite", "name": "FormCite", "port": 8330, "command": "./formcite serve", "folderHint": "the formcite repository"},
    {"id": "formsubstrate", "name": "FormSubstrate", "port": 5655, "command": "./formsubstrate", "folderHint": "the formsubstrate repository"},
]
_procs: dict[str, subprocess.Popen] = {}
_urls: dict[str, str] = {}
_lock = threading.Lock()


class AppError(Exception):
    pass


def entries() -> list[dict]:
    row = store.row("SELECT value FROM meta WHERE key = ?", (KEY,))
    saved = {e["id"]: e for e in (json.loads(row["value"]) if row else []) if isinstance(e, dict) and e.get("id")}
    out = [{**b, **saved.pop(b["id"], {}), "builtIn": True} for b in BUILT_IN]
    return out + list(saved.values())


def _save(items: list[dict]) -> None:
    keep = [{k: v for k, v in e.items() if k != "builtIn"} for e in items]
    store.run("INSERT INTO meta(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", (KEY, json.dumps(keep)))


def _alive(port: int) -> bool:
    if not port:
        return False
    try:
        httpx.get(f"http://127.0.0.1:{port}/", timeout=1.5)
        return True
    except httpx.HTTPError:
        return False


def portal_program(app_id: str) -> Path | None:
    found = formportal_paths.install_path(app_id)
    if found is None or not found.exists() or not formportal_paths.is_portal_install(app_id, found):
        return None
    if found.suffix == ".app" and found.is_dir():
        mac = found / "Contents" / "MacOS"
        named = mac / found.stem
        if named.is_file():
            return named
        return next((p for p in sorted(mac.iterdir()) if p.is_file() and os.access(p, os.X_OK)), None) if mac.is_dir() else None
    if found.is_dir():
        return next((p for p in sorted(found.iterdir()) if p.is_file() and p.stem.lower() == app_id and os.access(p, os.X_OK)), None)
    return found if os.access(found, os.X_OK) or found.suffix.lower() == ".exe" else None


def listing() -> list[dict]:
    out = []
    for e in entries():
        p = _procs.get(e["id"])
        running = bool(p and p.poll() is None)
        url = _urls.get(e["id"]) if running else None
        installed = None if e.get("folder") else portal_program(e["id"])
        out.append({**e, "started": running, "listening": running or _alive(int(e.get("port") or 0)), "url": url or (f"http://127.0.0.1:{e['port']}/" if e.get("port") else None),
                    "portal": str(installed) if installed else None})
    return out


def set_entry(entry: dict) -> dict:
    if not re.match(r"^[a-z0-9][a-z0-9-]{0,30}$", entry.get("id") or ""):
        raise AppError("an app id is 1 to 31 lowercase letters, digits or dashes")
    folder = entry.get("folder")
    if folder and not Path(folder).expanduser().is_dir():
        raise AppError(f"no folder {folder}")
    items = [e for e in entries() if e["id"] != entry["id"]]
    old = next((e for e in entries() if e["id"] == entry["id"]), {})
    merged = {**old, **{k: v for k, v in entry.items() if v is not None}}
    _save([e for e in items if not e.get("builtIn") or any(k in e for k in ("folder", "url"))] + [merged])
    events.publish("apps.changed")
    return merged


def remove(app_id: str) -> None:
    stop(app_id)
    _save([e for e in entries() if e["id"] != app_id and (not e.get("builtIn") or "folder" in e)])
    events.publish("apps.changed")


OPENS_FOLDER = {"formsubstrate": "FORMSUBSTRATE_OPEN"}


def running(app_id: str) -> bool:
    with _lock:
        p = _procs.get(app_id)
        return bool(p and p.poll() is None)


def start(app_id: str, open_folder: str | None = None) -> dict:
    e = next((x for x in entries() if x["id"] == app_id), None)
    if e is None:
        raise AppError(f"no app {app_id}; apps.list gives the ids")
    if open_folder and app_id not in OPENS_FOLDER:
        raise AppError(f"{e['name']} cannot be started on a folder")
    if open_folder and running(app_id):
        stop(app_id)
    with _lock:
        p = _procs.get(app_id)
        if p and p.poll() is None:
            return {"id": app_id, "url": _urls.get(app_id), "already": True}
    folder = Path(str(e.get("folder") or "")).expanduser()
    installed = None if e.get("folder") else portal_program(app_id)
    if installed is not None:
        folder, words = installed.parent, [str(installed)]
    elif not e.get("folder") or not folder.is_dir():
        raise AppError(f"set {e['name']}'s folder first ({e.get('folderHint') or 'where its launcher is'}) with apps.set, or install it with FormPortal")
    else:
        words = shlex.split(str(e.get("command") or ""))
    if not words:
        raise AppError(f"{e['name']} has no start command")
    env = {k: v for k, v in os.environ.items() if not k.startswith(("FORMAT_", "ANTHROPIC_"))}
    if open_folder:
        env[OPENS_FOLDER[app_id]] = str(Path(open_folder).resolve())
    proc = subprocess.Popen(words, cwd=str(folder), env=env | {"PYTHONUNBUFFERED": "1"}, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                            text=True, bufsize=1, start_new_session=True)
    with _lock:
        _procs[app_id] = proc
        _urls.pop(app_id, None)

    def read() -> None:
        for line in proc.stdout:
            m = URL.search(line)
            if m and app_id not in _urls:
                _urls[app_id] = m.group(0).rstrip(").,")
                events.publish("apps.changed")
    threading.Thread(target=read, daemon=True).start()
    deadline = time.monotonic() + 25
    while time.monotonic() < deadline and app_id not in _urls and proc.poll() is None:
        time.sleep(0.25)
        if not _urls.get(app_id) and _alive(int(e.get("port") or 0)):
            _urls.setdefault(app_id, f"http://127.0.0.1:{e['port']}/")
    if proc.poll() is not None and app_id not in _urls:
        raise AppError(f"{e['name']} stopped at start (exit {proc.returncode})")
    events.publish("apps.changed")
    return {"id": app_id, "url": _urls.get(app_id)}


def stop(app_id: str) -> bool:
    with _lock:
        p = _procs.pop(app_id, None)
        _urls.pop(app_id, None)
    if not p or p.poll() is not None:
        return False
    try:
        os.killpg(p.pid, signal.SIGTERM)
    except (OSError, AttributeError):
        p.terminate()
    events.publish("apps.changed")
    return True


def stop_all() -> None:
    for app_id in list(_procs):
        stop(app_id)
