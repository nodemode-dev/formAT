# FormAT wiki

FormAT (A.T, the Agentic Terminal) is the Form family's chat and agent workspace. It runs on your own computer and talks to Claude through your own Anthropic API key (or another provider you set up): a sidebar of chats, a conversation in the middle, a composer at the bottom, artifacts, documents, sheets and slides beside the chat, projects with memory, and a dock of real terminals under it. The same engine commands run from the window, `./format cli` and an MCP server, so coding agents can drive it.

**Current version:** v0.48.2 · **Stack:** Python 3.12 and FastAPI (engine on 127.0.0.1:8490), vanilla TypeScript and Vite (window), Rust and Tauri 2 (desktop shell), Kotlin and Chaquopy (Android shell), an optional Rust renderer in `native/format-render` · **Platforms:** macOS, Windows, Linux, Android (in testing), web (the window from source in a browser)

## Status at a glance

| Area | State |
|---|---|
| Chats, tools with approvals, artifacts, documents, projects, memory, Customize | Stable, in daily use |
| MCP server, `./format cli`, outside-agent setting | Stable; CI runs the engine tests and an engine boot probe |
| Desktop app (macOS, Windows, Linux) | Released through formcompiler; second windows and the global shortcut (v0.43.0) were compiled but not run |
| Own titlebar on Linux and Windows (v0.44.0) | **In testing**: compiled, not run in a desktop session |
| Hosted providers (v0.44.0) | **In testing**: checked against a stand-in server only |
| Android app (v0.44.0, v0.44.1) | **In testing**: not built or run on a device for the release; see [[Android]] |
| Native renderer (`native/format-render`) | Optional and off by default |
| Tests | Engine tests and the window smoke in CI; see [[Checks]] and [[Development-Workflow]] |

## Where to go

- Using the app: [[User-Manual]], then [[Manual-Chatting]] · [[Manual-Artifacts-and-Projects]] · [[Manual-Terminal-and-Agents]] · [[Manual-Settings]] · [[Manual-Menus-and-Shortcuts]] · [[Manual-Desktop-Browser-and-Devices]] · [[Manual-Android]]. The full manual is in `docs/README.md` and the pages beside it.
- New machine or new contributor: [[Getting-Started]]
- How the parts fit together: [[Architecture]]
- Subsystems: [[Engine]] · [[Window]] · [[Agents-and-MCP]] · [[Desktop]] · [[Android]]
- Conventions, CI and branches: [[Development-Workflow]] · [[Checks]] (and `.docs/BRANCHING.md`)
- Shipping a version: [[Releasing]]
- Something broke: [[Troubleshooting]]

Read first, in this order: `CLAUDE.md` (the laws and the layout), then the two living logs `backend/HASHOUT_LOG.md` and `frontend/HASHOUT_LOG.md` (why every file is the way it is), then the page here for the part you are changing.

## Editing this wiki

The source of truth is `.docs/wiki/` in this repository. Change pages there on a `docs/*` branch and merge the pull request. The `wiki` workflow (`.github/workflows/wiki.yml`) publishes `.docs/wiki` to the GitHub wiki on every push to `main` that touches it, so direct edits in the GitHub wiki UI are overwritten by the next publish. The GitHub wiki must have one page created by hand once before the first publish; until then the workflow stops and says so.

Formatting rule for every page: no emoji, and no em dash (use an interpunct `·`, a comma, a colon or parentheses).

## The laws, short

- Single-region hand edits; no sed, patch, git apply or scripted edits of repo files.
- Zero DOM flash or re-render, layout shift 0, checked under 4x CPU and a slow network.
- No visible scrollbars anywhere; everything still scrolls.
- No emoji, no em dash in Markdown, no icon libraries (inline `currentColor` SVG), z-index only through `--z-*` tokens.
- Near-zero comments in code; the rationale goes in the HASHOUT logs.
- `v*.*.*` versions, Conventional Commits: nodemode-ai's own work as `nodemode-ai <mackin@nodemode.ai>`, a contributor's (a chat's or agent's work for one included) under the contributor's own name and GitHub email, never re-authored, re-signed, squashed or rebased.
