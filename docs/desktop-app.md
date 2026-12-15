# The desktop app

FormAT runs as a desktop app on macOS, Windows and Linux. The app is the same FormAT as the web window: it starts FormAT's engine itself, opens the window on it, and stops the engine when you quit. Nothing else needs installing: Python, the engine, the window, the built-in browser's package and local dictation are inside the app.

## Getting the app

| Platform | File |
| --- | --- |
| macOS (Apple silicon or Intel) | `FormAT_<version>_aarch64.dmg` or `FormAT_<version>_x64.dmg`: open it and drag FormAT to Applications |
| Windows | `FormAT_<version>_x64-setup.exe` or the `.msi` |
| Linux | `FormAT_<version>_amd64.deb`, `FormAT-<version>-1.x86_64.rpm` or `FormAT_<version>_amd64.AppImage` |

The files come from the release page of formcompiler (`nodemode-dev/formcompiler`), which builds macOS, Linux and Windows bundles from a `compile_vX.Y.Z` branch of this repository and publishes them as `format-vX.Y.Z`, or from building it yourself (below).

### macOS: the first launch

A build that Apple has not notarized (one signed with a Developer ID only, or signed ad hoc without one) is stopped by macOS the first time it is opened. Drag FormAT to Applications first, open it once and dismiss the warning, then open System Settings, Privacy and Security, scroll to the line about FormAT and choose Open Anyway. On macOS 14 and older, right-click FormAT in Applications and choose Open, then Open again. Or run once:

```bash
xattr -dr com.apple.quarantine /Applications/FormAT.app
```

A notarized build opens without the warning.

## Where things are

| | macOS | Windows | Linux |
| --- | --- | --- | --- |
| Chats, settings, keys, memory, skills, plugins | `~/Library/Application Support/Format` | `%APPDATA%\Format` | `~/.local/share/format` |
| Engine log | `~/Library/Logs/ai.nodemode.format/engine.log` | `%LOCALAPPDATA%\ai.nodemode.format\logs\engine.log` | `~/.local/share/ai.nodemode.format/logs/engine.log` |
| The built-in browser's Chromium | `~/Library/Caches/ms-playwright` | `%LOCALAPPDATA%\ms-playwright` | `~/.cache/ms-playwright` |
| Local dictation model | `~/.cache/huggingface` | `%USERPROFILE%\.cache\huggingface` | `~/.cache/huggingface` |

The desktop app keeps its own data, separate from a FormAT you run from the repository with `./format`.

## What is different in the app

- **Starting.** A small card with a progress bar shows while the engine starts; the window appears when it is ready, after at least a couple of seconds. If the engine cannot start, a message with the last lines of its log and the log's place appears instead, and the app closes when you dismiss it.
- **One at a time.** Opening FormAT while it is already open brings the open window forward; a second copy never starts.
- **Menus and titlebar.** On macOS the menus are only in the system menu bar at the top of the screen, and the window keeps its traffic lights. On Windows and Linux FormAT draws its own titlebar: the top bar holds the menus, its empty space drags the window, a double click maximises or restores it, minimise, maximise and close sit at the far right, and every edge resizes. On Linux, View, Use the Desktop's Titlebar brings back your desktop's own titlebar, with FormAT's menu row under it.
- **Port.** The engine listens on `127.0.0.1:8490` when that port is free (so agents' MCP settings keep working), otherwise on a free port. Other devices still use 8492.
- **Links.** Links to other sites, Open link and Open in a new tab open in your default browser.
- **Downloads.** Downloads and exports are saved to your Downloads folder and shown there.
- **Microphone.** The first dictation asks for microphone access (macOS asks once, in System Settings, Privacy and Security, Microphone).
- **Your tools.** On macOS the engine takes your login shell's PATH, so Homebrew tools, `node` and `npx` are found by terminals, Claude's commands and connectors.
- **The built-in browser.** Its package is inside the app; the first time, the Browser pane offers Install the browser, which downloads Chromium once (about 150 MB).
- **Local dictation.** faster-whisper is inside the app; the large-v3-turbo model downloads on the first local dictation (about 1.6 GB). An ElevenLabs key (Scribe v2) needs no download.

## Building it yourself

On macOS or Linux, one command in the Format folder does all of it:

```bash
./build_app
```

It checks Python (3.12 or newer), Node (20.19 or newer) and, on macOS, the Xcode command line tools; installs Rust with rustup into `~/.cargo` if there is none, and always builds with rustup's stable compiler even when Homebrew's `rust` is also installed; installs the engine, the window and the desktop packages; freezes the engine; and builds the app. On macOS it then packs a `.dmg`, copies `FormAT.app` to Applications (replacing an older copy) and clears the download warning, so FormAT opens from Launchpad. On Linux it builds the `.deb` and prints the line that installs it. Everything it prints is also kept in `build_app.log`.

| Option | Does |
| --- | --- |
| `--open` | opens the app when the build is done |
| `--no-install` | macOS: leaves the app in `src-tauri/target/release/bundle/macos` |
| `--install` | Linux: installs the `.deb` with apt |
| `--clean` | rebuilds the Rust side and the frozen engine from nothing |

The first build takes a while (about 500 Rust crates, and the engine is frozen with everything inside); later builds reuse the compiled crates. If the Rust compiler changed since the last build, it cleans the old build first; if the Rust compile still fails, it cleans and tries once more.

On Linux the webview libraries come first (`sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev patchelf`; `./build_app` prints the line if they are missing). On Windows use `.\format.bat install`, `.\format.bat install-desktop` and `.\format.bat desktop build`. `./format desktop dev` runs the app without bundling. A build makes the app for the machine it runs on; the GitHub workflow makes all four.
