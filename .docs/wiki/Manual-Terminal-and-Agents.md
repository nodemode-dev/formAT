# Manual: Terminal, scheduled tasks and agents

The full pages are `docs/terminal-and-scheduled.md` and `docs/agents-and-mcp.md`.

## The terminal dock

**View, Terminal** (Mod+J, or the terminal button in the top bar) opens a dock of real login shells on your computer. Add tabs, **Restart** a tab for a fresh shell in the same folder, or **Hide** the dock. Inside it the shell keeps its own Ctrl keys, except Mod+J, which hides the dock again. The shells keep running while the dock is hidden and when the window reloads.

- The **Claude** tab is read-only: Claude's commands run there live as it works.
- **Claude Code**, **Codex** and **Antigravity** in the dock's bar each open that program in a new tab, or install it when it is missing (then the button is dimmed). The dock opens on the one that answers your chats.
- **Agents** in the dock (and **View, Agent Programs**) lists Claude Code, Codex, OpenCode, Grok Build, Cursor, Antigravity and Ollama, the ones found first and the rest under **Not found** with their install line. Choose one to open it in a new tab in its own folder; **Install** runs the maker's install command in a new tab, with the command shown. The menu also offers the providers that are ready.
- On Android the dock lists your providers and the agents Termux has; see [[Manual-Android]].

`docs/terminal-and-scheduled.md` still lists five agent programs; the app has the seven above since v0.44.0.

## Scheduled tasks

**Go, Scheduled**, or **File, New Scheduled Task...**. A task runs a prompt hourly, daily, on weekdays, weekly, once, or only when you press **Run now**. Each run is a new chat, listed in the task's history. Pause, edit or delete a task there. Tasks run only while FormAT is running.

## Background work

**View, Background Work** (or the Background button in the top bar) shows the chats that are working or waiting for you, with how long each has run and **Stop**.

## Using FormAT from an outside agent

Claude Code, Codex, Cursor, Antigravity and Grok Build can use FormAT through its MCP server.

1. From the repository, run `./format agents install --user` once (or rely on the repository's own `.mcp.json`, `.codex/config.toml`, `.cursor/mcp.json` and `.agents/mcp_config.json`).
2. Start FormAT, then the agent.
3. When the agent calls a tool, FormAT's window asks.

Settings, **Outside agents** decides what happens:

| Choice | What happens |
|---|---|
| **Ask me** (default) | Every call waits for you, reads included: **Deny**, **Allow once**, or **Always allow this tool** (until FormAT restarts). No answer in 90 seconds fails the call |
| **Allowed** | Calls run without asking, except the most powerful tools (terminals, keys, settings, approvals, installs, connectors, plugins, skills, scheduled tasks), which ask every time |
| **Blocked** | Every call from an outside agent is refused |

The command line (`./format cli ...`) counts as an outside agent. Only the window can change this choice.

Related: [[User-Manual]] · [[Agents-and-MCP]]
