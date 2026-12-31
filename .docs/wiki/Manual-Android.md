# Manual: FormAT on Android

FormAT for Android runs the same engine and window as the desktop app on tablets, Samsung DeX, Chromebooks and phones. It needs Android 14 or later on a 64-bit Arm device. **It is in testing**: it has not yet been built or run on a device for a release, so tell the maintainers what does and does not work.

## Install

1. Download `format-<version>-android-arm64.apk` from the FormAT release, when the release carries one.
2. Open it on the device and allow the install when Android asks.
3. Open FormAT and add a key in Settings, API keys, or set up a provider in Settings, Providers.

## The layout follows the device

| Device | Layout |
|---|---|
| A wide window (at least 1024dp) with a mouse or touchpad | The desktop layout |
| A tablet (at least 600dp) | Touch-sized controls |
| A phone | One column |

Every layout keeps the full menu row (File, Edit, View, Go, Window, Help); it scrolls sideways when it does not fit. Resizing a DeX window, rotating or plugging in a keyboard never reloads the window.

## What works

- Chats, providers, tools with approvals, artifacts, documents, projects, memory, skills and connectors.
- Share text, a PDF or images to FormAT from any app (or open one with FormAT): they arrive attached in the composer, up to 25 MB each.
- Terminal tabs, running Android's own shell (few tools).

## What stays on the computer

- The built-in browser.
- Local dictation (the key-based transcription services still work).
- Claude Code, Codex or Antigravity as the chat engine.
- Cursor and Antigravity.

## Saving files

Every download and export (documents, slides, the chat's files, artifacts) opens Android's save sheet (`ACTION_CREATE_DOCUMENT`): you pick the folder and the name.

## Agents in Termux

The terminal's **Agents** menu lists your providers (an Ollama server by its address included) and the agents Termux has: Claude Code, Codex, OpenCode and Grok Build.

1. Install Termux.
2. Give FormAT the Run commands in Termux permission.
3. Set `allow-external-apps=true` in Termux's properties file.
4. Open the Agents menu again and pick an agent.

Without these, the menu shows the two setup steps instead.

Related: [[User-Manual]] · [[Android]]
