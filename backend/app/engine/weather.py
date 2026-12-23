import json
import logging
import math
import os
import re
import threading
import time
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from urllib.parse import urlsplit

import httpx

from app.core import config
from app.engine import store, towns

log = logging.getLogger("format.weather")

FORECAST_URL = "https://api.met.no/weatherapi/locationforecast/2.0/compact"
AGENT = f"{config.APP_NAME}/{config.VERSION} (+https://format.formai.tools/)"
TIMEOUT = httpx.Timeout(10, connect=6)
DEADLINE = 20
ANSWER_CAP = 2_000_000
HOPS = 3
HOUR = 3600
KEEP = 6 * HOUR
STEPS_KEPT = 18
FRESH_DEFAULT = HOUR
FRESH_MOST = 24 * HOUR
WAIT_FIRST = 5 * 60
WAIT_MOST = 2 * HOUR
WAIT_SLOW = 30 * 60
WAIT_REFUSED = 6 * HOUR
PLACE_KEY = "weather.place"
FORECAST_KEY = "weather.forecast"
NAME_CAP = 120

NOTHING = {"weather": "off", "level": "steady", "words": ""}
DRY = {"clearsky": "clear sky", "fair": "mostly clear sky", "partlycloudy": "some clouds", "cloudy": "cloudy"}
SYMBOL = re.compile(r"^([a-z]{3,50})(?:_(day|night|polartwilight))?$")
FALLING = re.compile(r"^(light|heavy)?s?(rain|sleet|snow)(showers)?(andthunder)?$")
COORDINATES = re.compile(r"^([-+]?\d{1,2}(?:\.\d+)?)\s*[,;]\s*([-+]?\d{1,3}(?:\.\d+)?)$")
NUMBERS = re.compile(r"^[-+\d][-+\d.,; ]*$")
LEVELS = {"light": "light", None: "steady", "heavy": "heavy"}

_forecast_lock = threading.Lock()
_held: dict = {}


class WeatherError(Exception):
    pass


class Unanswered(Exception):
    pass


def _saved(key: str) -> dict | None:
    row = store.row("SELECT value FROM meta WHERE key = ?", (key,))
    try:
        got = json.loads(row["value"]) if row else None
    except ValueError:
        return None
    return got if isinstance(got, dict) else None


def _save(key: str, value: dict) -> None:
    store.run("INSERT INTO meta(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", (key, json.dumps(value)))


def _forget(key: str) -> None:
    store.run("DELETE FROM meta WHERE key = ?", (key,))


def _same_site(host: str, start: str) -> bool:
    return host == start or (not start.replace(".", "").isdigit() and host.endswith("." + ".".join(start.split(".")[-2:])))


def _get(url: str, params: dict, headers: dict | None = None) -> tuple[int, httpx.Headers, bytes]:
    start, until = urlsplit(url), time.monotonic() + DEADLINE
    asked: dict | None = params
    try:
        with httpx.Client(timeout=TIMEOUT, headers={"user-agent": AGENT, "accept": "application/json"} | (headers or {})) as http:
            for _ in range(HOPS + 1):
                with http.stream("GET", url, params=asked) as res:
                    if res.status_code in (301, 302, 303, 307, 308):
                        to = res.url.join(res.headers.get("location", ""))
                        if to.scheme != start.scheme or not _same_site(to.host, start.hostname or ""):
                            raise Unanswered("sent the question to another address")
                        url, asked = str(to), None
                        continue
                    data = bytearray()
                    for chunk in res.iter_bytes():
                        data.extend(chunk)
                        if len(data) > ANSWER_CAP or time.monotonic() > until:
                            raise Unanswered("answered too much or too slowly")
                    return res.status_code, res.headers, bytes(data)
    except (httpx.HTTPError, httpx.InvalidURL) as exc:
        log.info("%s: %s", start.hostname, type(exc).__name__)
        raise Unanswered("did not answer") from None
    raise Unanswered("sent the question round in circles")


def _number(value: object) -> float | None:
    return float(value) if isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value) else None


def _when(text: str | None) -> float | None:
    try:
        return parsedate_to_datetime(text or "").timestamp()
    except (TypeError, ValueError, OverflowError):
        return None


def _steps(body: bytes) -> list[dict]:
    out = []
    try:
        for step in json.loads(body)["properties"]["timeseries"]:
            data = step["data"]
            span = next((n for n in (1, 6, 12) if f"next_{n}_hours" in data), None)
            if span is None:
                continue
            ahead, here = data[f"next_{span}_hours"], data["instant"]["details"]
            symbol = ahead["summary"]["symbol_code"]
            if not SYMBOL.match(symbol):
                continue
            out.append({"at": datetime.fromisoformat(step["time"]).timestamp(), "span": span, "symbol": symbol, "mm": _number((ahead.get("details") or {}).get("precipitation_amount")),
                        "temp": _number(here.get("air_temperature")), "wind": _number(here.get("wind_speed"))})
            if len(out) == STEPS_KEPT:
                break
    except (ValueError, KeyError, TypeError, AttributeError, OverflowError, RecursionError):
        raise Unanswered("sent an answer FormAT could not read") from None
    if not out:
        raise Unanswered("sent a forecast with no hours in it")
    return out


def _summer(lat: float, at: float) -> bool:
    if abs(lat) < 23.5:
        return True
    return (datetime.fromtimestamp(at, timezone.utc).month in (5, 6, 7, 8, 9)) == (lat > 0)


def sky_of(step: dict, lat: float) -> dict:
    code, part = (SYMBOL.match(step["symbol"]) or SYMBOL.match("cloudy")).groups()
    temp, wind, mm = step["temp"], step["wind"] or 0, (step["mm"] or 0) / step["span"]
    if code == "fog":
        return {"weather": "fog", "level": "steady", "words": "fog"}
    if code in DRY:
        warm = part == "night" and code != "cloudy" and temp is not None and temp >= 15 and wind < 7 and _summer(lat, step["at"])
        return {"weather": "fireflies", "level": "steady" if code == "clearsky" else "light", "words": "warm, clear night"} if warm else NOTHING | {"words": DRY[code]}
    found = FALLING.match(code)
    if not found:
        return NOTHING | {"words": "weather FormAT has no picture for"}
    much, kind, showers, thunder = found.groups()
    level = LEVELS[much]
    words = " ".join(w for w in (much, kind, "showers" if showers else "", "and thunder" if thunder else "") if w)
    white = kind == "snow" or (kind == "sleet" and temp is not None and temp <= 1)
    if white:
        return {"weather": "snow", "level": "storm" if level != "light" and wind >= 14 else level, "words": words}
    return {"weather": "thunder" if thunder else "rain", "level": "storm" if mm >= 8 or (level == "heavy" and wind >= 17) else level, "words": words}


def _step_at(steps: list[dict], now: float) -> dict | None:
    past = [s for s in steps if s["at"] <= now]
    if not past:
        return steps[0] if steps and steps[0]["at"] - now < 2 * HOUR else None
    return past[-1] if now < past[-1]["at"] + past[-1]["span"] * HOUR else None


def place() -> dict | None:
    return _saved(PLACE_KEY)


def _failed(had: dict, now: float, why: str, wait: float, everywhere: bool = False) -> dict:
    log.warning("MET Norway %s; asking again in %d min", why, wait // 60)
    said = {"why": why, "tries": had.get("tries", 0) + 1, "wait": now + wait}
    if everywhere:
        _held.update(said)
    return had | said


def _refresh(spot: dict, had: dict, now: float) -> dict:
    slower = min(WAIT_MOST, WAIT_FIRST * 2 ** min(had.get("tries", 0), 8))
    since = {"if-modified-since": had["modified"]} if had.get("steps") and had.get("modified") else {}
    try:
        status, headers, body = _get(os.environ.get("FORMAT_FORECAST_URL") or FORECAST_URL, {"lat": spot["lat"], "lon": spot["lon"]}, since)
        if status == 429:
            asked = headers.get("retry-after", "")
            return _failed(had, now, "asked FormAT to slow down", max(WAIT_SLOW, slower, min(int(asked), FRESH_MOST) if asked.isdigit() else 0), True)
        if status in (401, 403):
            return _failed(had, now, "turned the question down", WAIT_REFUSED, True)
        if status in (404, 422):
            return _failed(had, now, "has no forecast for this place", WAIT_REFUSED)
        if status not in (200, 203, 304) or (status == 304 and not had.get("steps")):
            return _failed(had, now, f"could not answer ({status})", slower)
        steps = had["steps"] if status == 304 else _steps(body)
    except Unanswered as exc:
        return _failed(had, now, str(exc), slower)
    if status == 203:
        log.warning("MET Norway marks this version of its forecast as beta or on its way out")
    until = _when(headers.get("expires"))
    return {"lat": spot["lat"], "lon": spot["lon"], "steps": steps, "checked": now, "modified": headers.get("last-modified") or (had.get("modified") if status == 304 else None),
            "expires": min(max(until, now + WAIT_FIRST), now + FRESH_MOST) if until else now + FRESH_DEFAULT}


def now() -> dict:
    spot = place()
    if spot is None:
        return NOTHING | {"place": None, "updated": None, "note": "", "again": None}
    with _forecast_lock:
        t = time.time()
        had = _saved(FORECAST_KEY) or {}
        if (had.get("lat"), had.get("lon")) != (spot["lat"], spot["lon"]):
            had = {"lat": spot["lat"], "lon": spot["lon"]} | (_held if t < _held.get("wait", 0) else {})
        if t >= had.get("expires", 0) and t >= had.get("wait", 0):
            had = _refresh(spot, had, t)
            if place() == spot:
                _save(FORECAST_KEY, had)
    checked = had.get("checked")
    step = _step_at(had.get("steps") or [], t) if checked and t - checked <= KEEP else None
    why = had.get("why")
    note = f"MET Norway {why}" if why else "" if step else "MET Norway's forecast does not cover this hour"
    return (sky_of(step, spot["lat"]) if step else dict(NOTHING)) | {"place": spot, "updated": checked, "note": note, "again": max(had.get("wait", 0), t + WAIT_FIRST) if why else t + HOUR}


def _clean(text: str) -> str:
    return " ".join("".join(ch if ch.isprintable() else " " for ch in text).split())


def _round(lat: float, lon: float) -> dict:
    return {"lat": round(lat, 1) + 0.0, "lon": round(lon, 1) + 0.0}


def _on_earth(lat: float, lon: float) -> bool:
    return math.isfinite(lat) and math.isfinite(lon) and abs(lat) <= 90 and abs(lon) <= 180


def find(text: str) -> dict:
    text = _clean(text)[:NAME_CAP]
    typed = COORDINATES.match(text)
    if typed:
        lat, lon = float(typed.group(1)), float(typed.group(2))
        if not _on_earth(lat, lon):
            return {"matches": [], "note": "A latitude goes from -90 to 90 and a longitude from -180 to 180, such as 60.4, 5.3"}
        at = _round(lat, lon)
        return {"matches": [{"name": f"{at['lat']}, {at['lon']}"} | at], "note": ""}
    if NUMBERS.match(text):
        return {"matches": [], "note": "Type a latitude and a longitude, such as 60.4, 5.3"}
    if len(text) < 2:
        return {"matches": [], "note": ""}
    matches, narrowed = towns.search(text)
    if not matches:
        return {"matches": [], "note": "No such town in the list. Try the nearest larger town, or type coordinates such as 60.4, 5.3"}
    return {"matches": matches, "note": "" if narrowed else f"Not found in {text.partition(',')[2].strip()}, but here"}


def set_place(name: str, lat: float, lon: float) -> dict:
    name = _clean(name)[:NAME_CAP]
    if not name or not _on_earth(lat, lon):
        raise WeatherError("A place needs a name, a latitude from -90 to 90 and a longitude from -180 to 180")
    spot = {"name": name} | _round(lat, lon)
    _save(PLACE_KEY, spot)
    return spot


def clear_place() -> None:
    _forget(PLACE_KEY)
    _forget(FORECAST_KEY)
