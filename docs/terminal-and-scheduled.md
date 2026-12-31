# Terminal, scheduled tasks and background work

## The terminal dock

Mod+J (or the terminal button in the top bar) opens a dock of real login shells on your computer. Add tabs, Restart a tab for a fresh shell in the same folder, Hide the dock. Inside it the shell keeps its own Ctrl keys, except Mod+J, which hides the dock again. The shells keep running while the dock is hidden and when the window reloads.

The **Claude** tab is read-only: Claude's commands run there live as it works, so you can watch their output.

When the dock opens with no tab of its own, it starts the program that answers your chats (Claude Code, unless you chose Codex or Antigravity in Settings, Agent) when it is installed, and a shell otherwise. **Claude Code**, **Codex** and **Antigravity** in the dock's bar each open that program in a new tab; a dimmed one is not installed, and clicking it installs it. In a very narrow window the three are only in Agents. **Agents** in the dock lists Claude Code, Codex, Cursor, Antigravity and Grok: choose one to open it in a new tab, in its own folder under FormAT's workspace. A program that is not on your computer shows **Install**; one click runs its maker's install command in a new tab (PowerShell on Windows, your login shell elsewhere) with the command shown at the top. When that tab ends and the program is found, FormAT opens it. Only one install runs at a time. The same choices are in View, Agent Programs and in the command palette. Every agent tab (Claude Code, Codex, Cursor, Antigravity and Grok) reaches FormAT as an MCP server for as long as the tab is open, under your Outside agents choice, also in the desktop app with nothing registered by hand. Codex gets the entry on its command line; Cursor, Antigravity and Grok get it in their project file in the tab's folder (`.cursor/mcp.json`, `.agents/mcp_config.json`, `.mcp.json`), beside anything already there, and it is taken out when the last such tab closes. Grok needs a SuperGrok or X Premium+ plan to sign in; if its sign-in fails, check the plan on your xAI account.

Agents and the command line can use the same shells: `./format cli terminal.write` and `terminal.read`.

## Scheduled tasks

The Scheduled page runs a prompt on a schedule: hourly, daily, on weekdays, weekly, once, or only when you press Run now. Each run is a new chat, listed in the task's history. Pause, edit or delete a task there; deleting asks first and keeps the chats its runs made.

Tasks run while FormAT is running; there is no background service when it is closed.

## Background work

The Background button in the top bar shows a count of chats that are working or waiting for you, and opens a list with each chat, its scheduled task if any, how long it has run, and Stop.
