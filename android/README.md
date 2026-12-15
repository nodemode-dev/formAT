# FormAT for Android

FormAT on Android tablets, Samsung DeX, Chromebooks and other large-screen Android devices, and on phones. It is the same window and the same engine as the desktop app: chats, providers, tools with approvals, artifacts, documents, projects, memory, skills and connectors work the same way.

## How it works

| Part | What it is |
| --- | --- |
| Engine | `backend/` unchanged, run inside the app by Chaquopy (Python 3.13). `backend/format_android.py` starts it on `127.0.0.1` at a free port, in a thread of the app's own process. |
| Window | `frontend/dist`, served by the engine and shown in an Android WebView. |
| Window key | The engine hands its key to the app, which gives it only to pages from the engine's own address (a document-start script limited to that origin), as the desktop shell does. |
| Engine discovery | `EngineProvider` (the family's shared file) answers other Form apps signed with the same key with the engine's address, key and MCP path, and answers nothing to any other app or while the engine is not running. |
| Shell | `app/src/main/java/ai/nodemode/format/`: `MainActivity` (the WebView, shared files, downloads, the bridge), `Engine` (starts Python once per process), `Files`, `Termux` (the family's shared bridge), `EngineProvider`. |
| Packages | `backend/requirements_android.txt`. Pillow, lxml, cryptography and cffi come from Chaquopy's repository; pydantic-core, jiter and rpds-py are built by `setup/android_wheels.py`; the rest are pure Python. |

The engine's data lives in the app's private storage (`files/Format`), with the same folders as on a computer.

## What Android adds

- Share text, a PDF or images to FormAT from any app, or open one with FormAT: they arrive attached in the composer.
- Downloads and exports (documents, slides, the chat's files) go through Android's own save sheet.
- The window knows its form factor: `window.__FORM_PLATFORM__ = {os: "android", form}` before its first script, where form is `desktop` (at least 1024 dp wide with a mouse or touchpad), `tablet` (at least 600 dp) or `phone`; `form-platform` fires when it changes. Every form keeps the full menu row (it scrolls sideways when too narrow); tablet and phone get touch-sized controls, phone gets one column.
- Resizing a DeX or ChromeOS window, rotating or plugging in a keyboard never reloads the window.

## Agents

The Agents menu on Android lists Providers (every provider with a key, including an Ollama server reached by its address on the device or another computer) and Termux agents: Claude Code, Codex, OpenCode and Grok Build, each only when Termux reports it on its PATH. Without Termux, without the Run commands in Termux permission or without `allow-external-apps=true` in `~/.termux/termux.properties`, the menu shows those two setup steps instead. Cursor and Antigravity have no Android build and never appear.

## What stays on the desktop

The built-in browser (Playwright and Chromium), local dictation (faster-whisper with FFmpeg) and Claude Code as the chat engine need programs Android does not have; the browser pane says so, and dictation offers only the transcription services that work with a key. Terminal tabs run Android's own shell, which has few tools; agent programs run in Termux.

## Build

```bash
setup/build_android 0.44.0
```

It needs Java 17 or newer, the Android SDK (`ANDROID_SDK_ROOT`), Node 22, Python 3.13 as `python3.13` and Rust with the `aarch64-linux-android` target; it installs NDK 28.2 unless `NDK_HOME` names one. The result is `release-dist/format-<version>-android-arm64.apk`, signed with the family's release key when `FORMAI_ANDROID_KEYSTORE` (a path), `FORMAI_ANDROID_KEYSTORE_PASSWORD`, `FORMAI_ANDROID_KEY_ALIAS` and `FORMAI_ANDROID_KEY_PASSWORD` are set (`FORMAT_ANDROID_*` as fallbacks), and with Android's debug key otherwise.

## Requirements

Android 14 (API 34) or newer, 64-bit Arm (`arm64-v8a`), and an Android System WebView recent enough to run start-of-document scripts.
