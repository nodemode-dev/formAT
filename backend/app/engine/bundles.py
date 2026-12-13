import json
import re
import shlex
import shutil
import sys
import zipfile
from pathlib import Path

from app.core import config
from app.engine import uploads

MAX_BYTES = 200_000_000


class BundleError(Exception):
    pass


def root() -> Path:
    p = config.data_dir() / "extensions"
    p.mkdir(parents=True, exist_ok=True)
    return p


def _expand(value: str, folder: Path, user: dict) -> list[str]:
    home = Path.home()
    subs = {"__dirname": str(folder), "HOME": str(home), "DESKTOP": str(home / "Desktop"), "DOCUMENTS": str(home / "Documents"),
            "DOWNLOADS": str(home / "Downloads"), "pathSeparator": "/", "/": "/"}
    whole = re.fullmatch(r"\$\{user_config\.([A-Za-z0-9_]+)\}", value)
    if whole and isinstance(user.get(whole.group(1)), list):
        return [str(v) for v in user[whole.group(1)]]

    def one(m: re.Match) -> str:
        key = m.group(1)
        if key.startswith("user_config."):
            got = user.get(key[12:], "")
            return ",".join(map(str, got)) if isinstance(got, list) else str(got)
        return subs.get(key, m.group(0))
    return [re.sub(r"\$\{([^}]+)\}", one, value)]


def inspect(upload_id: str) -> dict:
    meta = uploads.get(upload_id)
    if not meta:
        raise BundleError(f"no uploaded file {upload_id}")
    try:
        with zipfile.ZipFile(meta["path"]) as z:
            manifest = json.loads(z.read("manifest.json").decode("utf-8"))
    except (KeyError, zipfile.BadZipFile, ValueError):
        raise BundleError("this is not an MCP bundle (.mcpb): it has no readable manifest.json") from None
    server = manifest.get("server") or {}
    return {"name": manifest.get("name"), "displayName": manifest.get("display_name") or manifest.get("name"), "version": manifest.get("version"),
            "description": manifest.get("description") or "", "type": server.get("type"), "userConfig": manifest.get("user_config") or {}}


def install(upload_id: str, user: dict | None = None) -> dict:
    from app.engine import connectors
    meta = uploads.get(upload_id)
    if not meta:
        raise BundleError(f"no uploaded file {upload_id}")
    if int(meta.get("size") or 0) > MAX_BYTES:
        raise BundleError("the bundle is larger than 200 MB")
    info = inspect(upload_id)
    name = re.sub(r"[^a-z0-9_-]+", "-", str(info["name"] or "").lower()).strip("-")[:40]
    if not name:
        raise BundleError("the bundle's manifest has no name")
    user = dict(user or {})
    for key, spec in (info["userConfig"] or {}).items():
        if key not in user and isinstance(spec, dict) and "default" in spec:
            d = spec["default"]
            user[key] = [_expand(str(x), Path("."), {})[0] for x in d] if isinstance(d, list) else _expand(str(d), Path("."), {})[0] if isinstance(d, str) else d
        if isinstance(spec, dict) and spec.get("required") and user.get(key) in (None, "", []):
            raise BundleError(f"the bundle needs {spec.get('title') or key}")
    folder = root() / name
    shutil.rmtree(folder, ignore_errors=True)
    folder.mkdir(parents=True)
    with zipfile.ZipFile(meta["path"]) as z:
        for item in z.infolist():
            target = (folder / item.filename).resolve()
            if folder.resolve() not in target.parents and target != folder.resolve():
                raise BundleError("the bundle has a path outside its folder")
        z.extractall(folder)
    manifest = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
    server = manifest.get("server") or {}
    cfg = dict(server.get("mcp_config") or {})
    over = (cfg.get("platform_overrides") or {}).get(sys.platform if sys.platform != "linux" else "linux") or {}
    cfg |= {k: v for k, v in over.items() if k in ("command", "args", "env")}
    if not cfg.get("command"):
        raise BundleError(f"the bundle's server type {server.get('type')} needs a command this FormAT does not run")
    words = _expand(str(cfg["command"]), folder, user)
    for a in cfg.get("args") or []:
        words += _expand(str(a), folder, user)
    env = {k: " ".join(_expand(str(v), folder, user)) for k, v in (cfg.get("env") or {}).items()}
    try:
        got = connectors.add(name, command=shlex.join(words), env=env)
    except connectors.ConnectorError as exc:
        raise BundleError(str(exc)) from None
    return {"connector": got, "bundle": info | {"folder": str(folder)}}
