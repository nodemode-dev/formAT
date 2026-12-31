# FormAT User Manual

FormAT is a chat and agent workspace that runs on your own computer and talks to Claude through your own Anthropic API key, or through another provider you set up. It has a sidebar of chats, a conversation in the middle, a composer at the bottom, panels beside the chat for what Claude makes, and a dock of real terminals under it.

These wiki pages are a short guide, checked against the app's code for v0.44.1. The full manual is in the repository: `docs/README.md` and the pages beside it. Where the two differ, these pages say what the app does today.

## The window at a glance

| Part | What it is |
|---|---|
| Menus | File, Edit, View, Go, Window and Help. On macOS they are in the system menu bar; on Linux and Windows FormAT draws them in its own titlebar |
| Sidebar (left) | New chat, search, projects, recent chats, and your account at the bottom; Mod+B folds it to a rail |
| Chat tabs | One tab per open chat, under the title |
| Conversation and composer | Your messages on the right, Claude's replies on the left; the composer at the bottom |
| Outputs and side panels (right) | Artifacts, documents, the chat's files, the built-in browser; Mod+. opens Outputs |
| Terminal dock (bottom) | Real shells, Claude's read-only tab, and agent programs; Mod+J opens it |

Mod is Cmd on macOS and Ctrl elsewhere.

## Pages of this guide

| Page | Covers | Full manual page |
|---|---|---|
| [[Manual-Chatting]] | The composer, models, attachments, approvals, tabs, find, Research, Create | `docs/chatting.md`, `docs/tools-and-approvals.md` |
| [[Manual-Artifacts-and-Projects]] | Artifacts, documents and exports, the chat's files, projects, memory, Customize | `docs/artifacts-and-documents.md`, `docs/projects-memory-customize.md` |
| [[Manual-Terminal-and-Agents]] | The terminal dock, scheduled tasks, background work, outside agents | `docs/terminal-and-scheduled.md`, `docs/agents-and-mcp.md` |
| [[Manual-Settings]] | Every Settings section | `docs/settings.md` |
| [[Manual-Menus-and-Shortcuts]] | Every menu item and keyboard shortcut | `docs/shortcuts.md` |
| [[Manual-Desktop-Browser-and-Devices]] | The desktop app, the built-in browser, other devices | `docs/desktop-app.md`, `docs/browser.md`, `docs/other-devices.md` |
| [[Manual-Android]] | FormAT on Android tablets and phones | none yet (see `android/README.md`) |

Problems: `docs/troubleshooting.md`.

## Your first chat, step by step

1. Start FormAT (the desktop app, or `./format` from source and open the link it prints).
2. Open **File, Settings, API Keys** and paste your Anthropic key. No key? With Claude Code installed and signed in, FormAT answers through it; choose Codex or Antigravity instead in **Settings, Agent**.
3. Type in the composer and press Enter. Shift+Enter makes a new line.
4. Pick the model and effort in the composer's model menu.
5. When Claude asks to run a command or change a file, an approval card appears: **Allow once**, **Allow for this chat**, an always-allow choice, **Allow all**, or **Deny**.
6. What Claude makes (a page, a document, a sheet, slides) opens beside the chat; open Outputs with Mod+. to see them all.

## Files FormAT uses

Chats, files, artifacts and memory live in FormAT's data folder on this computer (Settings, About names it). Documents export to Word, Excel, PowerPoint and PDF; slides also to a single web page.
