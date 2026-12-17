# Architecture

```
 window (frontend/, Vite, vanilla TS)          agents (Claude Code, Codex, Cursor, agy)   ./format cli
        |  POST /api/commands/{id}                   |  MCP /mcp or ./format mcp                |
        |  WS /api/events                            |                                          |
        +--------------------------------------------+------------------------------------------+
                                       |
                   engine (backend/, FastAPI on 127.0.0.1:8490)
                   command registry  ->  engine modules  ->  SQLite (WAL) + data/ + workspace/
                                       |
                    Claude API (official SDK, harness/ builds every request)
```

## One command registry

Every action is a function decorated with `@command(id, title, params, description=...)` in `backend/app/engine/` (`cmd_*.py` and the feature modules such as `documents.py`, `devices.py`, `plugins.py`, `browser.py`). The registry serves three surfaces the same way:

- REST: `POST /api/commands/{id}` with a JSON body, answering `{ok, command, result}` or `{ok: false, error}`.
- CLI: `./format cli <id> key=value ...` (`setup/cli.py`).
- MCP: `backend/app/mcp_server.py` makes a tool per command, named by `backend/app/agent_guide.py`.

A module joins the registry by being listed in `COMMAND_MODULES` in `backend/app/routers/__init__.py`.

## Events

Changes are published with `events.publish(type, **fields)` and streamed to every window on `WS /api/events` with a sequence number. The window patches only what changed. Event types follow `noun.verb`: `conversation.created`, `message.delta`, `tool.approval`, `skills.changed`, `plugins.changed`, `browser.frame` and so on.

## State

The engine owns all state:

| Where | Holds |
| --- | --- |
| data/format.db in the data folder (SQLite, WAL, schema 9) | conversations, messages (a tree by `parent_id`), artifacts and versions, projects, connectors, schedules and runs, shares, paired devices (a SHA-256 of each device token, never the token), `meta` key-values (settings, tasks, outputs) |
| Folders under data/ | uploads, memory, skills, plugins, exports, snapshots, the browser profile, the one-time pairing code (pairing.json), the devices listener's certificate and private key (devices/, 0600), saved keys |
| `workspace/chats/<id>` | each chat's own folder for Claude's tools |

Demo chats are ordinary rows: at start `backend/app/engine/demos.py` reads each folder under `backend/app/demos` and, once per data folder, writes its conversation, messages, artifact and output files (`conversations.demo` names the demo; `meta` key `demos.seeded` remembers which were added, so a deleted demo stays deleted until `demo.restore`). `meta` key `demos.shipped` records, per demo, a digest of the shipped `chat.json`, page and files folder plus the title and file list it was made with. When the digest of the app's copy differs (or is missing, as in a data folder made before this existed) and the chat is still as made (title as shipped, only the recorded messages in one unbranched line ending in the recorded reply, only its own one-version artifact, no other files in its folder), `demos.update_if_stale` rebuilds it in place at the next start: same conversation id, pin, project and place in the list, share links moved to the new artifact. A chat the person renamed, continued, edited or branched is left alone. A demo is added by its folder alone: `chat.json` and the page, plus an optional `about.json` (`blurb`, one line for the Help menu, and `order`, an integer, 1000 when missing); `demo.list` returns them sorted by `order` and the window takes its list, menu entries and sidebar order from it.

The window keeps only view state, and layout state (sidebar, panel, terminal, side track) as data attributes on `documentElement`, set before first paint by the boot script in `index.html`.

## Top-level folders

| Folder | What it holds |
|---|---|
| `backend/app/` | The engine: `backend/app/engine/` (one module per command group, `commands.py` the registry), `backend/app/harness/` (builds every Claude request), `backend/app/providers/` (Anthropic and OpenAI-compatible providers), `backend/app/core/` (config, local guard, window key, secrets), `backend/app/routers/`, `mcp_server.py`, `mcp_stdio.py`, `agent_guide.py` |
| `backend/tests/` | Engine tests (pytest) |
| `frontend/src/` | The window: `app.ts`, `frontend/src/ui/` (views, panes, menus, the terminal dock), `frontend/src/state/`, `frontend/src/engine-client/`, `frontend/src/styles/` |
| `frontend/tests/window/` | The Playwright window smoke |
| `src-tauri/` | The desktop shell; see [[Desktop]] |
| `android/` | The Android shell; see [[Android]] |
| `native/format-render/` | The optional native renderer |
| `setup/` | Scripts behind `./format`: install, boot, build, freeze, desktop, Android, agents, notices, LGPL ffmpeg |
| `docs/` | The user manual; the wiki's [[User-Manual]] pages follow it |
| `agents/`, `.claude/skills/`, `.agents/skills/` | The agent manifest, the two skills and their mirror |
| `tools/` | Demo material and licence texts |

On Android the same engine runs inside the app under Chaquopy (`backend/format_android.py`) and the window runs in a WebView; see [[Android]].

## The request path

`chat.send` stores the message and starts `chat._run` on a thread. `_run` asks `harness.build` for the request (system prompt, project instructions, skills list, tools, effort, thinking, caching, compaction), streams the reply through the provider adapter, publishes deltas, and runs tool calls in the same message (`tools.run`), waiting on approvals when the permission mode says so. The whole multi-round reply is one message with `tool_result` blocks inline; `harness.api_messages` splits it for the API.

## Optional parts

| Part | Turned on by | Module |
| --- | --- | --- |
| Local dictation | `./format install-voice` | `backend/app/engine/voice.py` |
| Built-in browser | `./format install-browser` | `backend/app/engine/browser.py` |
| Native renderer | `./format native build`, `FORMAT_NATIVE=1` | `backend/app/engine/native.py`, `native/format-render` |
| Other devices | Settings, Other devices | `backend/app/engine/devices.py` (second server on 8492, https only), `backend/app/engine/lan_cert.py`, `backend/app/engine/device_tokens.py` |
