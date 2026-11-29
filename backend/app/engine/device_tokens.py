import asyncio
import hashlib
import re
import secrets
import threading

from app.engine import store

COOKIE = "format_device"
SEEN_EVERY = 60.0
_live_lock = threading.Lock()
_live: dict[str, set[tuple[asyncio.AbstractEventLoop, asyncio.Event]]] = {}
_PLATFORMS = (("iPhone", "iPhone"), ("iPad", "iPad"), ("Android", "Android"), ("CrOS", "ChromeOS"), ("Windows", "Windows"), ("Macintosh", "Mac"), ("Linux", "Linux"))
_BROWSERS = (("Edg/", "Edge"), ("Firefox/", "Firefox"), ("FxiOS", "Firefox"), ("CriOS", "Chrome"), ("Chrome/", "Chrome"), ("Safari/", "Safari"))


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def label(user_agent: str) -> str:
    ua = user_agent or ""
    platform = next((name for mark, name in _PLATFORMS if mark in ua), "")
    browser = next((name for mark, name in _BROWSERS if mark in ua), "")
    text = ", ".join(p for p in (platform, browser) if p) or "A browser"
    return re.sub(r"[^\w ,.-]", "", text)[:60]


def issue(name: str) -> tuple[str, str]:
    token = secrets.token_urlsafe(32)
    did = store.new_id()
    now = store.now()
    store.run("INSERT INTO paired_devices(id, name, token_hash, created, seen) VALUES (?, ?, ?, ?, ?)", (did, name, _hash(token), now, now))
    return did, token


def check(token: str | None) -> str | None:
    if not token:
        return None
    found = store.row("SELECT id, seen FROM paired_devices WHERE token_hash = ?", (_hash(token),))
    if found is None:
        return None
    now = store.now()
    if now - found["seen"] > SEEN_EVERY:
        store.run("UPDATE paired_devices SET seen = ? WHERE id = ?", (now, found["id"]))
    return found["id"]


def alive(did: str) -> bool:
    return store.row("SELECT 1 AS one FROM paired_devices WHERE id = ?", (did,)) is not None


def listing() -> list[dict]:
    return store.rows("SELECT id, name, created, seen FROM paired_devices ORDER BY created")


def revoke(did: str) -> int:
    n = store.run("DELETE FROM paired_devices WHERE id = ?", (did,))
    _cut([did])
    return n


def revoke_all() -> int:
    ids = [r["id"] for r in listing()]
    n = store.run("DELETE FROM paired_devices")
    _cut(ids + list(_live))
    return n


def watch(did: str) -> asyncio.Event:
    gone = asyncio.Event()
    with _live_lock:
        _live.setdefault(did, set()).add((asyncio.get_running_loop(), gone))
    return gone


def unwatch(did: str, gone: asyncio.Event) -> None:
    with _live_lock:
        held = _live.get(did)
        if held is None:
            return
        held.difference_update({pair for pair in held if pair[1] is gone})
        if not held:
            _live.pop(did, None)


def _cut(ids: list[str]) -> None:
    with _live_lock:
        targets = [pair for did in ids for pair in _live.get(did, ())]
    for loop, gone in targets:
        try:
            loop.call_soon_threadsafe(gone.set)
        except RuntimeError:
            pass
