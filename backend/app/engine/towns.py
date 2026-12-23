import re
import unicodedata
from functools import lru_cache
from pathlib import Path

FILE = Path(__file__).resolve().parents[1] / "data" / "towns.tsv"
MATCHES = 8
LETTERS = str.maketrans({"ø": "o", "ł": "l", "đ": "d", "ß": "ss", "æ": "ae", "œ": "oe", "ı": "i", "þ": "th", "ð": "d"} | dict.fromkeys(".'’‘`ʻʼ", ""))
CALLED = {"usa": "us", "america": "us", "uk": "gb", "england": "gb", "scotland": "gb", "wales": "gb", "northern ireland": "gb", "great britain": "gb", "britain": "gb", "holland": "nl", "uae": "ae",
          "czech republic": "cz", "burma": "mm", "swaziland": "sz", "cote divoire": "ci", "turkiye": "tr"}


def fold(text: str) -> str:
    plain = "".join(ch for ch in unicodedata.normalize("NFKD", text.casefold().translate(LETTERS)) if not unicodedata.combining(ch))
    return " ".join(re.sub(r"[^\w]+", " ", plain.translate(LETTERS)).split())


@lru_cache(maxsize=1)
def _all() -> list[tuple]:
    out = []
    for line in FILE.read_text(encoding="utf-8").splitlines()[1:]:
        name, others, region, code, country, lat, lon, _ = line.split("\t")
        label = ", ".join(dict.fromkeys(p for p in (name, region, country) if p))
        out.append((tuple(dict.fromkeys(fold(n) for n in (name, *others.split("|")) if n)), (fold(region), fold(country)), set(code.lower().split("-")), {"name": label, "lat": float(lat), "lon": float(lon)}))
    return out


def _near(names: tuple, word: str) -> int:
    best = 9
    for i, name in enumerate(names):
        if name == word:
            best = min(best, 1 if i else 0)
        elif name.startswith(word):
            best = min(best, 3 if i and len(word) < 4 else 2)
        elif f" {word}" in name:
            best = min(best, 4)
        elif word in name:
            best = min(best, 5)
    return best


def _inside(where: tuple, codes: set, narrow: list[str]) -> bool:
    return all(any(f" {n}" in f" {w}" for w in where) or CALLED.get(n, n) in codes for n in narrow)


def _search(word: str, narrow: list[str]) -> list[dict]:
    found = []
    for rank, (names, where, codes, place) in enumerate(_all()):
        near = min(_near(names, word), 1 if word in where else 9)
        if near < 9 and _inside(where, codes, narrow):
            found.append((near, rank, place))
    return [dict(place) for _, _, place in sorted(found, key=lambda f: f[:2])[:MATCHES]]


def search(text: str) -> tuple[list[dict], bool]:
    word, *narrow = [f for f in (fold(p) for p in text.split(",")) if f] or [""]
    if len(word) < 2:
        return [], True
    found = _search(word, narrow)
    words = word.split()
    if not found and not narrow:
        for i in range(len(words) - 1, 0, -1):
            found = _search(" ".join(words[:i]), [" ".join(words[i:])])
            if found:
                break
    if found or not narrow:
        return found, True
    return _search(word, []), False
