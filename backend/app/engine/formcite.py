import json
import os
import threading
from pathlib import Path

import httpx

from app.core import secrets

KEY = "formcite"
SCOPE_KEY = "formcite-scope"
HOST, NAME = "format", "FormAT"
_pair: dict = {}
_lock = threading.Lock()

TOOLS = [
    {"name": "cite_search", "description": "Search the person's FormCite library (their saved references, notes and tags) for sources. Use it for research before the web when the topic may already be in their library, and to find items to cite. Returns ids, titles, authors, years and the matching snippet.",
     "input_schema": {"type": "object", "properties": {"query": {"type": "string"}, "collection": {"type": "string", "description": "a FormCite collection id to stay inside, such as the project's library"},
                                                       "limit": {"type": "integer", "description": "default 10, at most 25"}}, "required": ["query"]}},
    {"name": "cite_item", "description": "Read one FormCite item in full: its record, abstract, tags, collections and attachment list.",
     "input_schema": {"type": "object", "properties": {"id": {"type": "string"}}, "required": ["id"]}},
    {"name": "cite_format", "description": "Format FormCite items as an in-text citation or a bibliography in a citation style (apa, mla, chicago-author-date, ieee, harvard-cite-them-right, vancouver, or any style FormCite lists). Put the result in your answer or document exactly as returned.",
     "input_schema": {"type": "object", "properties": {"ids": {"type": "array", "items": {"type": "string"}}, "style": {"type": "string", "description": "default apa"},
                                                       "kind": {"type": "string", "enum": ["citation", "bibliography"], "description": "default bibliography"}}, "required": ["ids"]}},
]
WRITE_TOOLS = [
    {"name": "cite_add", "description": "Add a source to the person's FormCite library by DOI, arXiv id, ISBN or PubMed id; FormCite looks it up under the person's own network switches. A duplicate is not added twice. Returns the item's id.",
     "input_schema": {"type": "object", "properties": {"identifier": {"type": "string"}}, "required": ["identifier"]}},
    {"name": "cite_collect", "description": "Put FormCite items into a collection, making the collection when it does not exist yet. Use it to gather a research topic's sources, such as into the project's library collection.",
     "input_schema": {"type": "object", "properties": {"collection": {"type": "string", "description": "a collection id, or the name of a new or existing collection"},
                                                       "ids": {"type": "array", "items": {"type": "string"}}}, "required": ["collection", "ids"]}},
]


class CiteError(Exception):
    pass


def data_dir() -> Path:
    return Path(os.environ.get("FORMCITE_DATA_DIR") or Path.home() / "FormCite")


def base() -> str:
    port = os.environ.get("FORMCITE_ENGINE_PORT") or ""
    try:
        port = str(int(json.loads((data_dir() / "engine.json").read_text(encoding="utf-8")).get("port"))) or port
    except (OSError, ValueError, TypeError):
        pass
    return f"http://127.0.0.1:{port or 8330}"


def token() -> str | None:
    return secrets.api_key(KEY)


def scope() -> str:
    return secrets.api_key(SCOPE_KEY) or "read"


def _call(method: str, path: str, body: dict | None = None, params: dict | None = None, timeout: float = 20):
    t = token()
    if not t:
        raise CiteError("FormAT is not paired with FormCite yet: Settings, FormCite, Pair")
    try:
        r = httpx.request(method, f"{base()}{path}", json=body, params=params, headers={"authorization": f"Bearer {t}"}, timeout=timeout)
    except httpx.HTTPError:
        raise CiteError(f"FormCite is not running at {base()}; open FormCite and try again") from None
    try:
        data = r.json()
    except ValueError:
        data = {}
    if r.status_code >= 400:
        raise CiteError(str((data or {}).get("detail") or f"FormCite answered {r.status_code}"))
    return data


def status() -> dict:
    out = {"paired": bool(token()), "scope": scope() if token() else None, "address": base(), "running": False, "pending": bool(_pair.get("id"))}
    try:
        r = httpx.get(f"{base()}/api/cite/v1/status", headers={"authorization": f"Bearer {token()}"} if token() else {}, timeout=3)
        out["running"] = True
        if r.status_code == 200:
            got = r.json()
            out |= {"version": got.get("version"), "library": (got.get("library") or {}).get("name"), "items": ((got.get("library") or {}).get("counts") or {}).get("active")}
        elif token() and r.status_code == 403:
            out["refused"] = (r.json() or {}).get("detail")
    except (httpx.HTTPError, ValueError):
        pass
    return out


def pair(want: str = "write") -> dict:
    try:
        r = httpx.post(f"{base()}/api/cite/v1/pair", json={"host": HOST, "name": NAME, "scope": want}, timeout=5)
    except httpx.HTTPError:
        raise CiteError(f"FormCite is not running at {base()}; open FormCite first") from None
    if r.status_code >= 400:
        raise CiteError(str((r.json() or {}).get("detail") or f"FormCite answered {r.status_code}"))
    got = r.json()
    with _lock:
        _pair.clear()
        _pair.update({"id": got["request_id"], "secret": got["secret"]})
    return {"requestId": got["request_id"], "status": got.get("status"), "expires": got.get("expires_at"),
            "say": "Approve FormAT in FormCite (Connections), then come back: FormAT collects its token by itself."}


def poll() -> dict:
    with _lock:
        rid, secret = _pair.get("id"), _pair.get("secret")
    if not rid:
        return {"status": "none"}
    try:
        r = httpx.get(f"{base()}/api/cite/v1/pair/{rid}", headers={"X-FormCite-Pair-Secret": secret}, timeout=5)
        got = r.json()
    except (httpx.HTTPError, ValueError):
        return {"status": "unreachable"}
    st = got.get("status")
    if st == "approved" and got.get("token"):
        secrets.save(KEY, got["token"])
        secrets.save(SCOPE_KEY, got.get("scope") or "read")
        with _lock:
            _pair.clear()
        return {"status": "paired", "scope": got.get("scope")}
    if st in ("denied", "expired", "delivered"):
        with _lock:
            _pair.clear()
    return {"status": st or "unknown"}


def forget() -> None:
    secrets.clear(KEY)
    secrets.clear(SCOPE_KEY)


def definitions() -> list[dict]:
    if not secrets.has(KEY):
        return []
    return [dict(t) for t in TOOLS] + ([dict(t) for t in WRITE_TOOLS] if scope() == "write" else [])


def names() -> set[str]:
    return {t["name"] for t in TOOLS + WRITE_TOOLS}


def _line(i: dict) -> str:
    bits = [i.get("creators") or "", str(i.get("year") or ""), i.get("container_title") or ""]
    tail = " · ".join(b for b in bits if b)
    snip = f"\n    {i['snippet']}" if i.get("snippet") else ""
    return f"- {i.get('title') or '(untitled)'} [{i['id']}]" + (f" · {tail}" if tail else "") + (f" · doi {i['doi']}" if i.get("doi") else "") + snip


def run(name: str, args: dict, default_collection: str | None = None) -> str:
    if name == "cite_search":
        coll = args.get("collection") or default_collection
        limit = max(1, min(int(args.get("limit") or 10), 25))
        if coll:
            got = _call("GET", "/api/cite/v1/items", params={"collection": coll, "limit": 100})
            words = [w.lower() for w in str(args.get("query") or "").split() if w]
            items = [i for i in got.get("items") or [] if all(w in json.dumps(i).lower() for w in words)][:limit]
            head = f"In the collection {coll}:"
        else:
            got = _call("GET", "/api/cite/v1/search", params={"q": args.get("query") or "", "limit": limit})
            items, head = got.get("items") or [], f"{got.get('total', 0)} items match:"
        return head + "\n" + "\n".join(_line(i) for i in items) if items else "No item in FormCite matches that."
    if name == "cite_item":
        got = _call("GET", f"/api/cite/v1/items/{args.get('id')}")
        keep = {k: got.get(k) for k in ("id", "type", "title", "container_title", "year", "doi", "isbn", "url", "abstract", "creators", "tags", "collections", "attachments")}
        return json.dumps(keep, ensure_ascii=False, indent=1)[:20_000]
    if name == "cite_format":
        kind = args.get("kind") or "bibliography"
        got = _call("POST", f"/api/cite/v1/{'cite' if kind == 'citation' else 'bibliography'}", {"ids": list(args.get("ids") or []), "style": args.get("style") or "apa"})
        return got.get("text") or json.dumps(got)[:4000]
    if name == "cite_add":
        got = _call("POST", "/api/cite/v1/items/from-identifier", {"text": str(args.get("identifier") or "")}, timeout=60)
        item = got.get("item") or {}
        return f"{'Added' if got.get('added') else 'Already in the library'}: {item.get('title') or ''} [{item.get('id')}]"
    if name == "cite_collect":
        target = str(args.get("collection") or default_collection or "")
        found = next((c for c in collections() if c.get("id") == target or c.get("name") == target), None)
        if found is None:
            found = _call("POST", "/api/library/collections", {"name": target})
            found = found.get("collection") or found
        _call("POST", f"/api/library/collections/{found['id']}/items", {"item_ids": list(args.get("ids") or [])})
        return f"Put {len(args.get('ids') or [])} items in the collection {found.get('name') or target} [{found['id']}]."
    raise CiteError(f"No FormCite tool {name}")


def collections() -> list[dict]:
    got = _call("GET", "/api/cite/v1/collections")
    return got if isinstance(got, list) else (got or {}).get("collections") or []
