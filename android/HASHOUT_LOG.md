# android HASHOUT_LOG

Living log for FormAT's Android shell, v0.44.0. The Kotlin carries no comments; the reasons live here, anchored by file and symbol.

## Org navi map

```
settings.gradle.kts, build.gradle.kts   one app module; AGP 8.13.2, Kotlin 2.2.21, Chaquopy 17.2.0, Gradle 8.14.3
app/build.gradle.kts                    version from src-tauri/tauri.conf.json or -PformatVersion, arm64-v8a, minSdk 34, signing, chaquopy block
app/src/main/AndroidManifest.xml        one activity, VIEW, SEND and SEND_MULTIPLE for PDFs, images and text, Termux, the engine provider
app/src/main/java/ai/nodemode/format/   FormatApp (owns Engine), Engine, MainActivity (WebView, bridge), Files, Termux, EngineProvider
staged/                                 written by setup/build_android, never committed: python sources, wheels, venv, site
```

## 1. FormPDF's frame, FormAT's engine · v0.44.0, logged 2026-12-15 (the whole folder)

kind: feat · logged: v0.44.0 · 2026-12-15

Sprint contract C5, group A: the layout, versions and engine start are FormPDF's (formPDF `android/`), with the names, the engine entry (`backend/format_android.py`, `start(home, dist, notices)` answering the address and the window key) and the file types changed. The engine runs in the app's process on a free loopback port with `FORMAT_PLATFORM=android` and `FORMAT_SERVE_DIST=1`, not `FORMAT_DESKTOP`, so the window takes the browser path for saving (a link download), which the WebView's download listener catches. Uvicorn runs with h11 and wsproto, since the events and terminal sockets need WebSockets and wsproto is pure Python. `useLegacyPackaging` and `extractNativeLibs` follow the contract's programs rule even though FormAT ships no program in `jniLibs`: its only formai-binaries program, FFmpeg, serves local dictation, which does not come to Android.

## 2. The window key and the engine provider · v0.44.0 (MainActivity.open, Engine.whenReady, EngineProvider)

The key is set with `addDocumentStartJavaScript` limited to the engine's origin, the same `window.__FORMAT_WINDOW_KEY` the desktop shell's initialization script sets. Once the engine answers, `Engine` publishes its address, key and `/mcp` to `EngineProvider`, the family's shared file copied unchanged except its package line (contract C9). The provider itself answers only callers signed with the same key (`checkSignatures` on the calling uid), so the manifest declares no permission of its own: the earlier `ai.nodemode.form.permission.ENGINE` element made a second Form app fail to install when two apps declared it under different keys. `EngineProvider.clear()` runs when the engine fails to start, when `format_android.running()` turns false (a watch thread polls it every five seconds), and on `Engine.stop()`, so the provider never answers for a dead engine.

## 3. Shared files arrive in the composer · v0.44.0 (MainActivity.take, hand; Files.read)

The engine cannot read a `content:` address and the window cannot read a path, so a shared or opened file is read by the app (up to 25 MB each), passed to the page as name, type and base64, and the page turns it into a File for the composer's own upload path (`window.__formatOpenFiles`). Files waiting for the first page load are handed over when it finishes.

## 4. Downloads go through the save sheet · v0.44.0 (MainActivity.download, Bridge.download; Files.fetch)

A download of an engine address is fetched by the app with the window key, staged in the cache folder under the name from Content-Disposition, offered to `ACTION_CREATE_DOCUMENT`, copied and deleted. Only the engine's own origin is fetched.

## 5. Termux · v0.44.0 (Termux, Bridge.termuxState, termuxAllow, termuxProbe, termuxRun)

`Termux.kt` is the family's shared bridge copied unchanged except its package line (contract C5). The bridge only exposes it to the engine's own page: state, the permission request, the probe (which agents Termux reports on its PATH) and starting one agent in a Termux session.

## 6. The Chaquopy runtime has a second source and a pinned hash · v0.44.1 (setup/android_wheels.py target, runtime)

kind: fix · logged: v0.44.1 · 2026-12-16

In the first suite release run, 37 Android builds fetched the same Chaquopy runtime zip from Maven Central at once, and Maven Central answered 429 Too Many Requests, so FormAT's APK was not built. `target()` now tries Maven Central and then Google's mirror of it, which serves the identical file, and refuses either copy unless its SHA-256 matches the one pinned for Chaquopy's Python 3.13.16-0.
