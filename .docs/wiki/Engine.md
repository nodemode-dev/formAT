# Engine

Python 3.12, FastAPI, in `backend/app`.

## Adding a command

1. Write the function in the right module with `@command("noun.verb", "Title", {params}, mutates=..., description="...")`. Parameters are JSON-schema-like dicts; `required: True` marks required ones. Raise `CommandError(message, status)` with a message that says what to do next.
2. If the module is new, add it to `COMMAND_MODULES` (and its router, if any, to `ROUTERS`) in `backend/app/routers/__init__.py`.
3. Add the command to `GUIDE` in `agent_guide.py`: its MCP tool name (verb_noun) and a "Use when" sentence.
4. Run `./format agents sync` to regenerate the skills' tool and command maps.
5. Add the rationale to `backend/HASHOUT_LOG.md`.

## Modules

| Module | Owns |
| --- | --- |
| `backend/app/core/config.py` | ports, folders, version |
| `backend/app/core/instance.py` | one engine per data folder: an OS lock on engine.lock |
| `backend/app/engine/commands.py`, `events.py`, `store.py` | the registry, the event bus, SQLite |
| `backend/app/engine/cmd_chat.py`, `chat.py` | sending, the reply loop, stop, retry, edit, branch, compact, wait |
| `backend/app/harness/`, `backend/app/providers/` | building Claude API requests; one adapter per provider |
| `backend/app/engine/tools.py` | tool definitions, approvals, executors, the per-chat folder |
| `backend/app/engine/sandbox.py` | bubblewrap or sandbox-exec around bash |
| `backend/app/engine/artifacts.py`, `documents.py` | artifacts and versions; documents, sheets, decks, exports |
| `backend/app/engine/projects.py`, `memory.py`, `skills.py`, `connectors.py`, `plugins.py` | projects, memory, skills, MCP connectors, plugins |
| `backend/app/engine/schedules.py` | scheduled tasks on a scheduler thread |
| `backend/app/engine/terminal.py` | PTY terminals and the Claude tab |
| `backend/app/engine/devices.py` | the LAN server (TLS only), the gate, one-time pairing codes that run out after five minutes, the pairing requests the window allows or turns down, share links |
| `backend/app/engine/lan_cert.py` | the listener's self-signed certificate and key, made once per install, and its SHA-256 fingerprint |
| `backend/app/engine/device_tokens.py` | per-device tokens (stored as hashes), unpairing, closing a revoked device's open connections |
| `backend/app/engine/browser.py` | the built-in browser on its worker thread |
| `backend/app/engine/voice.py` | transcription |
| `backend/app/engine/live_models.py` | the models that can be used now: every page of the Models API, or the list Claude Code, Codex or Antigravity gives when it starts, whichever answers the chats; the last list is kept in `meta` for when none does |
| `backend/app/engine/claude_code.py`, `codex_chat.py`, `antigravity_chat.py` | one reply through each agent program: Claude Code's stream-json, Codex's `app-server`, Antigravity's `acp`; each has its permissions, its model list and its sandbox note |
| `backend/app/engine/agent_reply.py` | what the Codex and Antigravity routes share: the JSON-RPC pipe and the reply that turns their steps into FormAT's cards, approvals and questions |
| `backend/app/engine/cmd_engine.py` | `engine.status`: which of the three is installed, signed in and answering |
| `mcp_server.py`, `mcp_stdio.py`, `agent_guide.py` | Format as an MCP server |

## Tools for Claude

A tool is a definition in `tools.DEFINITIONS` (or added conditionally in `tools.definitions`, like the browser), a branch in `tools.run`, and, if it never needs approval, membership of `READ_ONLY`. Tools unsafe for sub-agents go in `AGENT_EXCLUDED`. The window describes each tool's step in `frontend/src/ui/tool-cards.ts` (`describe` and `ICON`).

## Settings

Defaults are in `cmd_settings.DEFAULTS`; booleans are validated in `set_`; names allowed in `toolAllow` and `toolDeny` are `TOOL_NAMES` plus connector tools.

## Threads

The reply loop, the scheduler, terminal readers and the browser worker are threads; anything that touches the event loop goes through `events.publish` (thread-safe) or `run_coroutine_threadsafe` on the loop bound at startup. Playwright's sync API stays on the browser's own worker thread.

Related: [[Architecture]] · [[Agents-and-MCP]] · [[Window]]
