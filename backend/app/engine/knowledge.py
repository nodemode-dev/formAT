import math
import re
import threading
from pathlib import Path

from app.engine import uploads

SEARCH_FROM_CHARS = 150_000
SEARCH_FROM_FILES = 12
CHUNK = 1_800
WORD = re.compile(r"[A-Za-z0-9][A-Za-z0-9_'-]+")
_cache: dict[str, tuple[tuple, list[dict]]] = {}
_lock = threading.Lock()

SEARCH_TOOL = {"name": "project_search", "description": "Search this project's knowledge files for the passages that answer a question. The project holds more than fits in one reply, so its files are not all in front of you: search before answering anything about them, and search again with other words when the first results miss. Returns the best passages with their file names.",
               "input_schema": {"type": "object", "properties": {"query": {"type": "string", "description": "What to look for, in a few words"},
                                                                 "limit": {"type": "integer", "description": "How many passages, default 6, at most 12"}},
                                "required": ["query"]}}


def _text(meta: dict) -> str:
    if meta.get("kind") != "text":
        return ""
    try:
        return Path(meta["path"]).read_text(encoding="utf-8", errors="replace")
    except OSError:
        return ""


def size(file_ids: list[str]) -> tuple[int, int]:
    total = 0
    for fid in file_ids:
        meta = uploads.get(fid) or {}
        total += int(meta.get("size") or 0)
    return total, len(file_ids)


def searching(file_ids: list[str]) -> bool:
    total, count = size(file_ids)
    return total > SEARCH_FROM_CHARS or count > SEARCH_FROM_FILES


def _chunks(project_id: str, file_ids: list[str]) -> list[dict]:
    stamp = tuple(sorted(file_ids))
    with _lock:
        hit = _cache.get(project_id)
        if hit and hit[0] == stamp:
            return hit[1]
    out: list[dict] = []
    for fid in file_ids:
        meta = uploads.get(fid) or {}
        text = _text(meta)
        for start in range(0, len(text), CHUNK):
            piece = text[max(0, start - 200): start + CHUNK]
            words = [w.lower() for w in WORD.findall(piece)]
            if words:
                counts: dict[str, int] = {}
                for w in words:
                    counts[w] = counts.get(w, 0) + 1
                out.append({"file": meta.get("name") or fid, "text": piece.strip(), "counts": counts, "length": len(words)})
    with _lock:
        _cache[project_id] = (stamp, out)
    return out


def search(project_id: str, file_ids: list[str], query: str, limit: int = 6) -> str:
    chunks = _chunks(project_id, file_ids)
    terms = [w.lower() for w in WORD.findall(query or "")]
    if not terms:
        return "Give a few words to search for."
    if not chunks:
        return "This project's knowledge has no text files to search; PDFs and images are attached to the first message instead."
    n = len(chunks)
    avg = sum(c["length"] for c in chunks) / n
    df = {t: sum(1 for c in chunks if t in c["counts"]) for t in set(terms)}
    scored = []
    for c in chunks:
        s = 0.0
        for t in terms:
            f = c["counts"].get(t, 0)
            if f:
                idf = math.log(1 + (n - df[t] + 0.5) / (df[t] + 0.5))
                s += idf * f * 2.2 / (f + 1.2 * (0.25 + 0.75 * c["length"] / avg))
        if s > 0:
            scored.append((s, c))
    scored.sort(key=lambda x: -x[0])
    picked = scored[: max(1, min(int(limit or 6), 12))]
    if not picked:
        return f"No passage in the project's files matches {query!r}; try other words."
    return "\n\n".join(f"[{c['file']}]\n{c['text']}" for _, c in picked)


def attached(file_ids: list[str]) -> list[str]:
    if not searching(file_ids):
        return file_ids
    return [fid for fid in file_ids if (uploads.get(fid) or {}).get("kind") in ("pdf", "image")]
