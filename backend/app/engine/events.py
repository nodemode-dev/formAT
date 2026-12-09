import asyncio
import json
import threading
from typing import Any

_loop: asyncio.AbstractEventLoop | None = None
_subscribers: set[asyncio.Queue] = set()
_own: set[asyncio.Queue] = set()
_lock = threading.Lock()
_seq = 0


def bind(loop: asyncio.AbstractEventLoop) -> None:
    global _loop
    _loop = loop


def _deliver(message: str) -> None:
    for q in list(_subscribers):
        if q.qsize() < 2000:
            q.put_nowait(message)


def publish(kind: str, /, **payload: Any) -> None:
    global _seq
    with _lock:
        _seq += 1
        message = json.dumps({"seq": _seq, "type": kind, **payload}, default=str)
    loop = _loop
    if loop is None or loop.is_closed():
        return
    try:
        running = asyncio.get_running_loop()
    except RuntimeError:
        running = None
    if running is loop:
        _deliver(message)
    else:
        loop.call_soon_threadsafe(_deliver, message)


def subscribe(own: bool = False) -> asyncio.Queue:
    q: asyncio.Queue = asyncio.Queue()
    _subscribers.add(q)
    if own:
        _own.add(q)
    return q


def unsubscribe(q: asyncio.Queue) -> None:
    _subscribers.discard(q)
    _own.discard(q)


def own_watching() -> int:
    return len(_own)


def _deliver_own(message: str) -> None:
    for q in list(_own):
        if q.qsize() < 2000:
            q.put_nowait(message)


def publish_own(kind: str, /, **payload: Any) -> None:
    global _seq
    with _lock:
        _seq += 1
        message = json.dumps({"seq": _seq, "type": kind, **payload}, default=str)
    loop = _loop
    if loop is None or loop.is_closed():
        return
    loop.call_soon_threadsafe(_deliver_own, message)
