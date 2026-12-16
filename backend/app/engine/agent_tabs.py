import json
import secrets
import threading
from pathlib import Path

from app.core import config, window_key
from app.engine import agent_lookup, claude_code, lan_cert, terminal

ENTRY = "format_tab"
PROJECT_FILES = {"grok": ".mcp.json", "cursor": ".cursor/mcp.json", "antigravity": ".agents/mcp_config.json"}
TAB_NAME_ENV = "FORMAT_TAB_AGENT"
TAB_KEY_ENV = "FORMAT_TAB_AGENT_KEY"
HIDDEN = ".format"
_held: dict[Path, int] = {}
_lock = threading.Lock()


class TabError(Exception):
    def __init__(self, message: str, status: int = 400) -> None:
        super().__init__(message)
        self.status = status


def title(kind: str) -> str:
    return agent_lookup.PROGRAMS[kind]["title"]


def folder(kind: str) -> Path:
    path = config.workspace_dir() / "agents" / kind
    path.mkdir(parents=True, exist_ok=True)
    return path


def url() -> str:
    return f"http://127.0.0.1:{config.PORT}/mcp"


def headers(kind: str) -> dict:
    return {"x-format-agent": f"{title(kind)} in FormAT's terminal", window_key.AGENT_HEADER: window_key.read_agent_key(config.data_dir())}


def entry(kind: str) -> dict:
    if kind == "antigravity":
        return {"serverUrl": url(), "headers": headers(kind)}
    if kind == "cursor":
        return {"url": url(), "headers": headers(kind)}
    return {"type": "http", "url": url(), "headers": headers(kind)}


def codex_overrides(kind: str) -> tuple[list[str], dict]:
    table = f"mcp_servers.{ENTRY}"
    sent = headers(kind)
    words = ["-c", f"{table}.url={url()}",
             "-c", f"{table}.env_http_headers.x-format-agent={TAB_NAME_ENV}",
             "-c", f"{table}.env_http_headers.{window_key.AGENT_HEADER}={TAB_KEY_ENV}"]
    return words, {TAB_NAME_ENV: sent["x-format-agent"], TAB_KEY_ENV: sent[window_key.AGENT_HEADER]}


def _write(path: Path, data: dict) -> None:
    lan_cert.write_private(path, (json.dumps(data, indent=2) + "\n").encode("utf-8"))


def _read(path: Path) -> dict | None:
    try:
        data = json.loads(path.read_text(encoding="utf-8") or "{}") if path.exists() else {}
    except (OSError, ValueError):
        return None
    return data if isinstance(data, dict) and isinstance(data.get("mcpServers", {}), dict) else None


def project_entry(where: Path, kind: str):
    path = where / PROJECT_FILES[kind]
    value = entry(kind)
    with _lock:
        data = _read(path)
        if data is None:
            return lambda: None
        data.setdefault("mcpServers", {})[ENTRY] = value
        _write(path, data)
        _held[path] = _held.get(path, 0) + 1

    def undo() -> None:
        with _lock:
            _held[path] = _held.get(path, 1) - 1
            if _held[path] > 0:
                return
            _held.pop(path, None)
            now = _read(path)
            servers = (now or {}).get("mcpServers")
            if not isinstance(servers, dict) or servers.get(ENTRY) != value:
                return
            del servers[ENTRY]
            if not servers and set(now) == {"mcpServers"}:
                path.unlink(missing_ok=True)
            else:
                _write(path, now)
    return undo


def opencode_entry(where: Path, kind: str):
    path = where / "opencode.json"
    value = {"type": "remote", "url": url(), "enabled": True, "headers": headers(kind)}
    with _lock:
        try:
            data = json.loads(path.read_text(encoding="utf-8") or "{}") if path.exists() else {"$schema": "https://opencode.ai/config.json"}
        except (OSError, ValueError):
            return lambda: None
        if not isinstance(data, dict) or not isinstance(data.get("mcp", {}), dict):
            return lambda: None
        data.setdefault("mcp", {})[ENTRY] = value
        _write(path, data)

    def undo() -> None:
        with _lock:
            try:
                now = json.loads(path.read_text(encoding="utf-8"))
            except (OSError, ValueError):
                return
            servers = now.get("mcp") if isinstance(now, dict) else None
            if not isinstance(servers, dict) or servers.get(ENTRY) != value:
                return
            del servers[ENTRY]
            if not servers and set(now) <= {"mcp", "$schema"}:
                path.unlink(missing_ok=True)
            else:
                _write(path, now)
    return undo


def ollama_model() -> str:
    from app import providers
    entry = claude_code.ollama_entry()
    if entry.get("model"):
        return str(entry["model"])
    try:
        listed = providers.get("ollama").list_models(fresh=True)
    except providers.ProviderError:
        listed = []
    if not listed:
        raise TabError("Ollama has no model yet: pull one in a terminal (for example ollama pull llama3.2), then choose it in Settings, Providers", 409)
    return str(listed[0]["display_name"])


def private_config(where: Path, kind: str):
    path = where / HIDDEN / f"mcp-{secrets.token_hex(8)}.json"
    _write(path, {"mcpServers": {ENTRY: entry(kind)}})
    return path.relative_to(where).as_posix(), lambda: path.unlink(missing_ok=True)


def env_for(path: str | None, extra: dict | None = None) -> dict:
    return agent_lookup.child_env(path, base=terminal._env(), extra=extra, keep=claude_code.KEEP_ENV)


def open_program(kind: str, cols: int | None = None, rows: int | None = None) -> terminal.Session:
    if kind not in claude_code.PROGRAMS:
        raise TabError(f"No agent program {kind}; one of {', '.join(claude_code.PROGRAMS)}", 404)
    found = claude_code.located(kind, fresh=True)
    if found.state != "runs":
        if kind == "ollama" and claude_code.ollama_server():
            raise TabError("Ollama runs as a server at its address here: choose it in Settings, Providers and chat with its models from the model menu", 409)
        raise TabError(agent_lookup.sentence(found, agent_lookup.install(kind), f"set {claude_code.OVERRIDES[kind][0]} to its path"), 409)
    where = folder(kind)
    words, undo, extra = [found.path], [], {}
    try:
        if kind == "cursor" and Path(found.path).stem.lower() == "cursor":
            words.append("agent")
        if kind == "ollama":
            words += ["run", ollama_model()]
        elif kind == "opencode":
            undo.append(opencode_entry(where, kind))
        elif kind == "claude":
            rel, gone = private_config(where, kind)
            undo.append(gone)
            words += ["--mcp-config", rel]
        elif kind == "codex":
            more, extra = codex_overrides(kind)
            words += more
        elif kind in PROJECT_FILES:
            undo.append(project_entry(where, kind))
        env = env_for(found.path, extra)
        session = terminal.open_session(str(where), cols or 100, rows or 30, title(kind), agent_lookup.start_argv(words, env), env, kind)
    except BaseException:
        for done in undo:
            done()
        raise
    session.on_close.extend(undo)
    return session


def install(kind: str, cols: int | None = None, rows: int | None = None) -> terminal.Session:
    if kind not in claude_code.PROGRAMS:
        raise TabError(f"No agent program {kind}; one of {', '.join(claude_code.PROGRAMS)}", 404)
    env = terminal._env()
    words = agent_lookup.install_argv(kind, env)
    if not words:
        raise TabError(f"FormAT has no install command for {title(kind)} on this system", 409)
    shown = f"\x1b[2m{agent_lookup.install(kind)}\x1b[0m\r\n"
    return terminal.open_session(str(config.workspace_dir()), cols or 100, rows or 30, f"Install {title(kind)}", words, env, "shell", shown)
