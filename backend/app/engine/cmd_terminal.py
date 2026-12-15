import re

from app.engine import terminal
from app.engine.commands import CommandError, command

ID = {"type": "string", "required": True, "description": "terminal id from terminal.open or terminal.list"}
ANSI = re.compile(r"\x1b\[[0-?]*[ -/]*[@-~]|\x1b\][^\x07]*(\x07|\x1b\\)|\x1b[@-_]")


def _session(sid: str) -> terminal.Session:
    try:
        return terminal.get(sid)
    except KeyError:
        raise CommandError(f"No terminal {sid}; terminal.list gives the ids", 404) from None


@command("terminal.open", "New terminal", {"cwd": {"type": "string"}, "cols": {"type": "integer"}, "rows": {"type": "integer"}, "title": {"type": "string"}},
         description="Starts the person's login shell in a real terminal (default folder: the workspace) and returns its id.")
def open_(cwd: str | None = None, cols: int | None = None, rows: int | None = None, title: str | None = None) -> dict:
    try:
        return terminal.open_session(cwd, cols or 100, rows or 30, title).describe()
    except FileNotFoundError as exc:
        raise CommandError(str(exc), 404) from None


@command("terminal.program", "Open an agent program", {"kind": {"type": "string", "required": True, "description": "claude, codex, opencode, grok, cursor, antigravity or ollama"},
                                                      "cols": {"type": "integer"}, "rows": {"type": "integer"}},
         description="Starts an agent program (Claude Code, Codex, OpenCode, Grok Build, Cursor, Antigravity, or Ollama running its chosen model) in a new terminal tab, in its own folder under the workspace, and returns the tab. Each agent gets FormAT as an MCP server for that tab (entry format_tab, with the agent key), taken out when the tab closes: Claude Code through --mcp-config, Codex through -c overrides, OpenCode through opencode.json, Grok Build, Cursor and Antigravity through their project file in the tab's folder (.mcp.json, .cursor/mcp.json, .agents/mcp_config.json), merged with what is there. Refused when the program is not installed or does not start; claudecode.status says which are.")
def program(kind: str, cols: int | None = None, rows: int | None = None) -> dict:
    from app.engine import agent_tabs
    try:
        return agent_tabs.open_program(kind, cols, rows).describe()
    except agent_tabs.TabError as exc:
        raise CommandError(str(exc), exc.status) from None
    except OSError as exc:
        raise CommandError(str(exc), 409) from None


@command("terminal.install", "Install an agent program", {"kind": {"type": "string", "required": True, "description": "claude, codex, opencode, grok, cursor, antigravity or ollama"},
                                                          "cols": {"type": "integer"}, "rows": {"type": "integer"}},
         description="Runs the maker's install command for an agent program on this computer (PowerShell on Windows, the login shell elsewhere) in a new terminal tab titled Install <program>, shows the command first, and returns the tab. Refused for a program with no install command on this system.")
def install(kind: str, cols: int | None = None, rows: int | None = None) -> dict:
    from app.engine import agent_tabs
    try:
        return agent_tabs.install(kind, cols, rows).describe()
    except agent_tabs.TabError as exc:
        raise CommandError(str(exc), exc.status) from None
    except OSError as exc:
        raise CommandError(str(exc), 409) from None


@command("terminal.list", "Terminals", mutates=False, description="Open terminals with their ids, titles, folders and whether the shell is still running. kind is shell, or agent for the read-only Claude tab where every bash command Claude runs, and its output, appears live.")
def list_() -> dict:
    items = [s.describe() for s in terminal.SESSIONS.values()]
    return {"terminals": items, "count": len(items)}


@command("terminal.write", "Type into a terminal", {"id": ID, "data": {"type": "string", "required": True, "description": "text to type; end with \\n to press Enter"}},
         description="Types text into a terminal as if at the keyboard. The window shows it live.")
def write(id: str, data: str) -> dict:
    session = _session(id)
    if not session.alive:
        raise CommandError(f"Terminal {id} has exited; open a new one with terminal.open", 409)
    if session.kind == "agent":
        raise CommandError(f"Terminal {id} shows Claude's commands and takes no input; open a shell with terminal.open", 409)
    terminal.write(id, data)
    return {"written": len(data)}


@command("terminal.read", "Read a terminal", {"id": ID, "chars": {"type": "integer", "description": "how much of the end to return, default 4000"}}, mutates=False,
         description="The end of a terminal's output as plain text, colour codes removed.")
def read(id: str, chars: int | None = None) -> dict:
    session = _session(id)
    text = ANSI.sub("", session.scrollback()).replace("\r\n", "\n").replace("\r", "")
    n = max(1, min(int(chars or 4000), 200000))
    return {"id": id, "alive": session.alive, "text": text[-n:]}


@command("terminal.snapshot", "Picture of a terminal", {"id": ID},
         description="Draws the terminal's current screen, colours included, as a PNG with the native wgpu renderer and returns its path and URL. Needs the native renderer (native.status); useful when a program's screen layout matters more than its text.")
def snapshot(id: str) -> dict:
    from app.engine import native
    session = _session(id)
    return {"id": id, "cols": session.cols, "rows": session.rows} | native.snapshot(session.scrollback(), session.cols, session.rows, id)


@command("terminal.resize", "Resize a terminal", {"id": ID, "cols": {"type": "integer", "required": True}, "rows": {"type": "integer", "required": True}})
def resize(id: str, cols: int, rows: int) -> dict:
    _session(id)
    terminal.resize(id, cols, rows)
    return {"id": id, "cols": cols, "rows": rows}


@command("terminal.restart", "Restart a terminal", {"id": ID},
         description="Ends the terminal's shell and starts a fresh one in the same tab and folder; its output so far is cleared.")
def restart(id: str) -> dict:
    if _session(id).kind == "agent":
        raise CommandError(f"Terminal {id} shows Claude's commands and has no shell to restart", 409)
    return terminal.restart(id).describe()


@command("terminal.close", "Close a terminal", {"id": ID}, description="Ends the shell and closes the terminal.")
def close(id: str) -> dict:
    _session(id)
    terminal.close(id)
    return {"closed": id}
