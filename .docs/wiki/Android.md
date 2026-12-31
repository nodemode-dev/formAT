# Android

FormAT for Android (since v0.44.0) is the desktop app's engine and window in a Kotlin shell, built the way FormPDF's is. Chaquopy (Python 3.13) runs `backend/` unchanged inside the app on `127.0.0.1`, and an Android WebView shows the window. It targets tablets, Samsung DeX and Chromebooks first, and phones too. It needs Android 14 (API 34) or newer on `arm64-v8a`. It is **in testing**: the v0.44.0 notes say the app was not built or run for the release, and v0.44.1 only fixed the build. `android/README.md` is the fuller description; read `android/HASHOUT_LOG.md` before changing anything here.

## Layout

| Path | What lives there |
|---|---|
| `android/app/src/main/java/ai/nodemode/format/MainActivity.kt` | The WebView, shared files, downloads, the bridge |
| `android/app/src/main/java/ai/nodemode/format/Engine.kt`, `FormatApp.kt` | Starts Python once per process and owns the engine |
| `android/app/src/main/java/ai/nodemode/format/Files.kt` | Reading shared files (up to 25 MB each) and fetching downloads |
| `android/app/src/main/java/ai/nodemode/format/Termux.kt`, `EngineProvider.kt` | The family's shared Termux bridge and engine provider |
| `backend/format_android.py`, `backend/requirements_android.txt` | The engine's Android entry and packages |
| `setup/build_android`, `setup/android_wheels.py`, `setup/notices_android.py` | The build, the wheels no index has (pydantic-core, jiter, rpds-py), the APK's notices |
| `frontend/src/ui/android.ts` | The window's form factor and Android bridges |

## How the APK is built

`setup/build_android [VERSION]` writes release-dist/format-VERSION-android-arm64.apk. It needs Java 17 or newer, the Android SDK (`ANDROID_SDK_ROOT`), Node 22, Python 3.13 as `python3.13` and Rust with the `aarch64-linux-android` target; it installs NDK 28.2 unless `NDK_HOME` names one. Pillow, lxml, cryptography and cffi come from Chaquopy's repository; the rest are pure Python. Since v0.44.1 the build fetches Chaquopy's runtime from a second source when the first is busy, and checks that both serve the same file. The APK is signed with the family's release key when the `FORMAI_ANDROID_*` variables are set (`FORMAT_ANDROID_*` as fallbacks), else with the debug key. The build is heavy, so on a shared build machine run it under that machine's lock with `flock`. For releases, formcompiler's experimental android extra builds the APK.

## What works and what does not

| On Android | Stays on the desktop |
|---|---|
| Chats, providers, tools with approvals, artifacts, documents, projects, memory, skills, connectors | The built-in browser (Playwright and Chromium) |
| Text, PDFs and images shared or opened with FormAT arrive in the composer | Local dictation (faster-whisper with FFmpeg); only the key-based transcription services work |
| Terminal tabs, running Android's own shell (few tools) | Claude Code, Codex or Antigravity as the chat engine |
| Agents through Termux: Claude Code, Codex, OpenCode, Grok Build | Cursor and Antigravity (no Android build) |

Resizing a DeX or ChromeOS window, rotating or plugging in a keyboard never reloads the window.

## Saving

Every download and export (documents, slides, the chat's files) goes through `ACTION_CREATE_DOCUMENT`: the WebView's download listener accepts only the engine's own addresses, and Android's save sheet asks where to put the file.

## Termux

The terminal's Agents menu lists your providers (an Ollama server by its address included) and the agents Termux has on its PATH. Without Termux, without the Run commands in Termux permission, or without `allow-external-apps=true` in Termux's properties, it shows those two setup steps instead.

## Gotchas

- The window key is set with a document-start script limited to the engine's origin; the WebView must be recent enough to run start-of-document scripts.
- Other Form apps find the engine only when they are signed with the same key (`EngineProvider`).

## Related

[[Manual-Android]] · [[Architecture]] · [[Desktop]] · [[Releasing]]
