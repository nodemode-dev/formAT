# Getting started

## What you need

- Node 20.19 or newer (22 recommended) and Python 3.12 or newer.
- git.
- An Anthropic API key from console.anthropic.com, or one of three programs you are signed in to: Claude Code (your Claude plan), Codex (your ChatGPT plan or an OpenAI key) or Antigravity (your Google account). With a key, FormAT sends your messages to the Claude API and usage is billed to your Anthropic account. Without one, FormAT answers through Claude Code, or through the program you choose (see below).
- Optional: ffmpeg on the PATH (video and audio previews), Rust stable (the native renderer).

## The desktop app, or from source

The quickest way in is the desktop app for macOS, Windows or Linux: install it and open it, nothing else needed. See [The desktop app](desktop-app.md). The rest of this page runs FormAT from the repository.

## Install and start

```bash
./format_oc_install     # creates backend/venv, installs the frontend packages, copies backend/.env.example to backend/.env
./format                # engine on 127.0.0.1:8490, window on http://localhost:5490
./format doctor         # checks the toolchain, the installs, the key and the ports
```

`./format` prints the window's link, `http://localhost:5490/#claim=...`, in your terminal. Open that link rather than the bare address: the claim part proves the page is the window you started, and it works once each time the engine starts (a reload of that tab keeps working). `./format serve` prints its own link the same way.

On Windows run `.\format_oc_install.bat` and `.\format.bat` from the repository folder; `.\format.bat` has `doctor`, `build`, `serve`, `clean`, `install-voice` and `install-browser` too. Never type a bare `format` outside it: that is Windows' disk formatter.

Two optional parts install separately:

| Command | Adds |
| --- | --- |
| `./format install-voice` | local speech to text for the microphone (faster-whisper with Whisper large-v3-turbo, about 1.6 GB, downloaded during the install) |
| `./format install-browser` | the built-in browser (Playwright and Chromium) |

## No API key: Claude Code

If Claude Code is installed (the `claude` command) and you have signed in to it once, FormAT needs no key: each reply runs through Claude Code on your Claude plan, in the chat's own folder, and streams into the chat like any other reply. The line under the composer says "through Claude Code", and so does the account line at the bottom of the sidebar.

- Claude Code's tools show as FormAT's cards (Ran a command, Edited a file, Read a file), and Ask, Allow all and Plan work the same way: in Ask, a command or file change waits for Allow once, Always allow, Allow all or Deny; Allow all allows them; Plan blocks them. FormAT's skills are offered to Claude Code too. Claude Code's questions arrive as FormAT's question card, and its sub-agents show nested.
- FormAT always starts Claude Code with Claude Code's own sandbox turned on and never in its bypass permissions mode. In the sandbox, Claude Code's commands can change files only in the chat's folder and reach only the addresses you list in Settings, Tools, Sandbox, under "Addresses Claude Code's commands can reach" (none until you add some, such as `pypi.org` or `*.github.com`). Claude Code's sandbox runs on macOS, and on Linux and WSL 2 with bubblewrap and socat installed. Elsewhere, Windows included, the reply still runs, and the same Sandbox section says in plain words that Claude Code's commands are not sandboxed. Settings in the chat's folder cannot turn the sandbox off: FormAT reads only your own Claude Code settings beside the ones it passes. On every platform, Claude Code cannot read your home folder, FormAT's own data folder or FormAT's key file, apart from the chat's folder, uploads and skills: its file tools are refused there, and in the sandbox its commands are too. On every platform, Claude Code's file tools cannot change your uploads or installed skills, so a Claude Code chat never replaces a skill behind your back; add or replace skills in Customize, which asks before replacing one of the same name.
- Each reply continues the chat's Claude Code session, so Claude remembers the chat. Editing an earlier message branches from the session at that point.
- To choose, open Settings, Agent, or the model menu, Answer through: Claude Code, Codex, Antigravity, Automatic (your API key when one is set, otherwise Claude Code) or Anthropic API key.
- If a reply says Claude Code is not signed in, run `claude` in a terminal (FormAT's terminal dock works), sign in with `/login`, then retry.
- FormAT looks for `claude` on your PATH and in its usual install folders; set `FORMAT_CLAUDE_BIN` to its full path if it lives elsewhere.

Artifacts work through Claude Code too (from 0.36.0): Claude publishes pages with FormAT's publish_artifact and writes documents, spreadsheets and slides with write_document, and each shows as a card in the reply, opens beside the chat, keeps its versions and appears on the Artifacts page, as on the API path. They need no approval, because they only add an artifact to this chat. FormAT's other own tools (memory, the built-in browser) belong to the API path; through Claude Code, Claude uses Claude Code's tools for the rest.

## Codex or Antigravity instead

Choose Codex or Antigravity in Settings, Agent, and your chats run through that program on this computer, in the chat's own folder, the way they do through Claude Code: the same cards, the same Ask, Allow all and Plan, question cards, artifacts, connectors, skills, attachments, Research and Stop. The model menu then lists that program's own models with the effort levels each one has, and FormAT remembers the model and effort you last used with each program. You can change program in the middle of a chat; the next reply gets the conversation so far.

- **Install and sign in**: Settings, Agent shows for each program whether it is installed, its version and how many models it offers. Install runs its maker's install command in the terminal dock; Sign in opens the program there, where it asks you to sign in. FormAT never sees or keeps that sign-in. The dock has a button for each of the three.
- **Codex's sandbox**: Codex's commands can change files only in the chat's folder and reach only the addresses listed in Settings, Tools. They cannot read your home folder or FormAT's own data. In Ask, every command shows a card, and one that asks to run outside the sandbox says why. In Allow all, or once you choose Always allow for commands, nothing leaves the sandbox. Codex makes its file changes in the same sandbox, so once commands are always allowed its edits run without a card too.
- **Antigravity's sandbox**: Antigravity's commands have no network. On Linux, Antigravity 1.6.6 also keeps commands from changing files in the chat's folder, so it writes with its file tools there. A command that asks to run outside the sandbox always shows a card, in Allow all too. Antigravity can search the web and write to the system's temporary folder without asking, so those steps show no question, and the Web search switch does not reach it.
- **Your own settings for each program** (`~/.codex/config.toml`, `~/.gemini`) still apply to what FormAT does not set.
- FormAT looks for `codex` and `agy` on your PATH and in their usual install folders; set `FORMAT_CODEX_BIN` or `FORMAT_ANTIGRAVITY_BIN` to the full path if one lives elsewhere.
- Long chats: each program shortens its own long conversations, so FormAT's Summarize long chats does not run for them.

## Your API key

Open Settings, API keys and paste the key. It is stored in FormAT's data folder, readable only by your user. Running from source, you can instead put `ANTHROPIC_API_KEY=...` in `backend/.env`; in the desktop app, set it in the environment FormAT starts from. A key saved in Settings wins. The models menu lists the models your key can use, read from the API.

## The window at a glance

- **Sidebar** (Mod+B folds it to a narrow rail): New chat, Projects, Artifacts, Scheduled, Customize, More (Terminal, Settings), then your chats grouped by day with pinned chats first. A dot on a chat means Claude is working there, or waiting for you.
- **Conversation** in the middle, with the composer under it.
- **Menus**: File, Edit, View, Go, Window and Help, in the top bar on Windows, Linux and in a browser, and in the system menu bar on macOS. Every command with a shortcut shows it there; Help has the shortcuts list and the demo chats. A menu opens under the bar and is at most three quarters of the window tall; when it has more rows than fit, it scrolls and shows a small pill at its bottom until you reach the last row.
- **Top bar**: the chat's title (click for rename, pin, move to a project, delete; delete asks first), Weather in chats (off, by season, a real place, or one of sixteen kinds, and how much), Background work, the terminal, the built-in browser, the chat's files, and Outputs.
- **Side track** beside the chat: an artifact, the chat's files or the browser, one at a time.
- **Terminal dock** at the bottom (Mod+J).

## Demo chats

FormAT starts with three recorded chats under **Demos** in the sidebar: Aurora page, Orrery page and Ferry dashboard. Opening one needs no API key and sends nothing: you read the conversation, its page runs beside it, Orrery page has a Credits button at the top of its page that lists the credit line and source page of each of its 26 NASA surface maps, and lists the same credits, terms and the NASA page behind each figure in Outputs, and Ferry dashboard lists its files there (a zip you can import into form.md, and each file in it). They are ordinary chats: with a key you can continue one, and you can rename, pin or delete them. A deleted demo stays deleted; Help, Demos brings it back and opens it. When a new version of FormAT improves a demo, a demo chat you have not touched is updated at the next start; one you renamed or continued stays as you left it, and deleting it and restoring it from Help, Demos brings back the new one. The pages are drawn in code and the ferry data is invented.

## Where your data lives

Everything stays on your computer in `backend/data` (chats, artifacts, uploads, settings, memory, skills, plugins, the browser profile) and `backend/data/workspace` (each chat's own folder for Claude's files). Nothing is sent anywhere except your requests to the Claude API, and web pages Claude or you open.

## Edit a chat's files in FormSubstrate

The terminal icon in the Files pane starts FormSubstrate on the chat's own folder and shows it beside the chat (set its folder once in the Form apps pane). Turn on Substrate's Claude Code IDE link in its settings, and while Substrate runs, the chat's Claude Code turns connect to it: Claude sees the file you have open, your selection and the problems Substrate reports.
