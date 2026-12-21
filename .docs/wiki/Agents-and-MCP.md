# Agents and MCP

## The MCP server

`backend/app/mcp_server.py` builds the server from the command registry: one tool per command, named and described from `agent_guide.GUIDE` (verb_noun names with a "Use when" sentence; the description ends with the engine command id), plus `run_command`, chat and artifact resources and three prompts. It is served over Streamable HTTP at `/mcp` (`backend/app/routers/mcp_http.py`) and over stdio by `./format run mcp`, or `format-engine run mcp` in an installed app (`mcp_stdio.py`, a proxy to the running engine with the header `x-format-agent`, which lists the tools itself when no engine runs; `--check` prints one line of JSON and stops; `mcp` and `--mcp` still work). Outside agents pass `agents.require`, which follows the `outsideAgents` setting (ask shows a prompt in the window and every tool waits for the answer, reads included). A command call on `/api/commands/{id}` without the window key counts as outside too, which includes `./format cli`; `settings.set outsideAgents` from an outside caller is refused, so only the window changes the choice.

## The skills

| Skill | For |
| --- | --- |
| `.claude/skills/format-driving` | an agent using a running Format: ask Claude, publish artifacts, terminals, schedules |
| `.claude/skills/format-harness` | an agent changing and releasing Format: the orchestrator, `harness-director`, with its specialists and the completion gate |

Their references (`.claude/skills/format-driving/references/tools.md`, `.claude/skills/format-harness/references/tool-map.md` and `.claude/skills/format-harness/references/command-map.md`) are generated. After any command change run:

```bash
./format agents sync      # writes agents/manifest.json, regenerates the references and mirrors both skills to .agents/skills for Codex
./format agents sync --check   # changes nothing; exits 1 and names each generated or mirrored file that is out of date
```

`./format agents install` checks the repository's own files (`.mcp.json` for Claude Code and Grok Build, `.codex/config.toml` for Codex, `.cursor/mcp.json` for Cursor, `.agents/mcp_config.json` for Antigravity). With `--user` it also registers Format for every folder: Claude Code's user scope when it is installed, Codex's `~/.codex/config.toml`, Antigravity's `~/.gemini/config/mcp_config.json` and Grok Build's `~/.grok/config.toml`; Cursor keeps using the repository's file, and OpenCode is not set up by it (`setup/agents.py`).

## The terminal dock's agent programs

The dock's Agents menu and View, Agent Programs list Claude Code, Codex, OpenCode, Grok Build, Cursor, Antigravity and Ollama (`AGENT_PROGRAMS` in `frontend/src/ui/terminal-dock.ts`), each with Open and Install commands; it lists what it found first and the rest under Not found with their install line. On Android the menu lists your providers and the agents Termux has (Claude Code, Codex, OpenCode, Grok Build), or the two setup steps; see [[Android]].

## The contract

1. A new command goes into the command registry (`backend/app/engine/commands.py`); the MCP tool, the CLI and the window all come from it. Give it a guide entry in `backend/app/agent_guide.py`.
2. After any command change run `./format agents sync`; `./format agents sync --check` must exit 0.
3. Every outside call goes through `agents.require` and the `outsideAgents` setting; only the window can change that setting.

Related: [[Manual-Terminal-and-Agents]] · [[Engine]] · [[Architecture]]
