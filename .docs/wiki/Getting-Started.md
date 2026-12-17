# Getting Started

## Download the app

formcompiler builds and releases FormAT; this repository holds the source.

| Platform | Where |
|---|---|
| macOS, Windows, Linux | The download links in the README (formai.tools) or FormAT's releases on formcompiler's release page (`format-vX.Y.Z`) |
| Android | The APK `format-<version>-android-arm64.apk` from the release, when the release carries one. Android 14 or later, arm64. In testing; see [[Android]] and [[Manual-Android]] |

## Requirements for running from source

Node 20.19 or newer (22 recommended), Python 3.12 or newer, git, and ffmpeg on the PATH for video and audio. `./format doctor` reports what is missing.

## Install and run

| System | Install | Run |
|---|---|---|
| macOS, Linux | `./format_oc_install` | `./format` |
| Windows | `.\format.bat install` | `format.bat` from the repository folder, typed as .\format.bat (never a bare `format`, which is Windows' disk formatter) |

`./format` starts the engine on 127.0.0.1:8490 and the window on http://localhost:5490; open the `#claim=...` link it prints. Add your Anthropic key in Settings, API keys (or `ANTHROPIC_API_KEY` in backend/.env, which the install writes from `backend/.env.example`). Without a key, FormAT answers through Claude Code when it is installed and signed in.

Other verbs (`./format help` lists them all):

```bash
./format backend            # the engine alone (FORMAT_PORT overrides 8490)
./format frontend           # the window's Vite server alone
./format build              # build the window into frontend/dist
./format serve              # the built window from the engine
./format cli ...            # the engine's commands from a terminal
./format mcp                # the MCP server on stdio
./format agents sync        # regenerate the agent references and mirror the skills
./format install-browser    # Playwright's Chromium for the built-in browser
./format install-voice      # local dictation
./format clean              # build output
```

## Desktop app from source

```bash
./format install-desktop    # once: Rust, the Tauri CLI, PyInstaller
./format desktop dev        # the desktop window over a dev engine
./build_app                 # the whole build on macOS or Linux
```

On Windows use `.\format.bat install-desktop` and `.\format.bat desktop build` (`setup/desktop_build.bat`); there is no build_app script for Windows. [[Desktop]] covers the shell and the frozen engine.

## Android from source

`setup/build_android [VERSION]` on Linux or macOS; see [[Android]].

## Tests

From the root: `cd backend && python -m pytest tests -q -p no:cacheprovider`, and after a build `python -m pytest frontend/tests/window -q -p no:cacheprovider`. [[Checks]] says what else a change is checked for.

Next: [[Architecture]], or [[User-Manual]] to learn the window.
