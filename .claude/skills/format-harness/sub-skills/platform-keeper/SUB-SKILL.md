---
name: platform-keeper
description: "Specialist of the format-harness pack for FormAT's platform surfaces: the Android app (android/, setup/build_android, backend/format_android.py, the window's form factors, Termux agents, the engine provider), the provider setting (presets, your own providers, OpenCode's endpoints, the stored shape and its migration), the agent dock's entries, and the menus and titlebar (macOS global menu only, the app's own titlebar on Windows and Linux, the Linux desktop-titlebar setting). Load for any change or question in those areas."
---

# Platform keeper

Three surfaces follow sprint contracts shared by every Form app, so their shapes are fixed: change behaviour inside them, never the shape.

## Providers (contract C2)

- Stored in `meta` under `providers` as `{"active", "list"}`; each entry has `id, kind, name, base_url, model, key_ref`, plus FormAT's `models` and `tools`. Code: `backend/app/providers/providers.py` (presets, `load`, `save`, `_migrate`), `backend/app/providers/__init__.py`, `backend/app/engine/cmd_providers.py`.
- The nine presets, in order: opencode-zen, opencode-go, anthropic, openai, xai, google, openrouter, ollama, lmstudio. Own providers are `custom-N`. Only Ollama, LM Studio and own providers take another address or http://.
- Anthropic is the native provider (the SDK); its key stays where `keys.set` keeps it (`secret_name`). Other keys are `provider:[id]` in the key file.
- The OpenCode preset (id `opencode-zen`, base `https://opencode.ai/inference/openai/v1`) picks the endpoint per model in `openai_compatible.py :: wire`: `gpt-` models on `/responses`, models its list marks Anthropic-compatible on `https://opencode.ai/inference/anthropic/v1/messages`, the rest on `/chat/completions`; `url` maps the models list to `https://opencode.ai/inference/v1/models`. OpenCode Go stays at `https://opencode.ai/zen/go/v1`. Other providers use chat completions.
- Commands: `providers.list`, `providers.add`, `providers.set`, `providers.use`, `providers.remove`, `providers.test`. After changing one, add it to `GUIDE` in `backend/app/agent_guide.py` and run `./format agents sync`.
- Window: `frontend/src/ui/providers-pane.ts` keeps one row per provider by id and never replaces the list as a string, so typed keys survive a refresh.

## Agent dock (contract C3)

- Entries and labels: Claude Code, Codex, OpenCode, Grok Build, Cursor, Antigravity, Ollama, then Providers. Grok Bot never appears.
- The shared finder `backend/app/engine/agent_lookup.py` is the family's file and is never edited; FormAT changes its table with `register` in `claude_code.py`.
- Desktop: `frontend/src/ui/terminal-dock.ts :: agentsMenu` lists what is installed, the rest under Not found with the install line.
- Android: Providers and the Termux agents that Termux reports (`frontend/src/ui/android.ts`, `android/.../Termux.kt`, the family's shared file, copied unchanged except its package line).

## Menus and titlebar (contract C4)

- One command list: `frontend/src/ui/app-menu.ts` feeds the in-window menu bar, the macOS global menu (`native-menu.ts`), shortcuts and the palette.
- macOS: only the global menu bar. No option may bring a menu bar into a window; `is-mac-desktop` hides it in CSS whatever happens.
- Windows and Linux: the shell opens main and chat windows without a frame; `frontend/src/ui/caption-buttons.ts` adds minimise, maximise and close, drag regions, double-click maximise and resize edges. Linux has View, Use the Desktop's Titlebar.
- Android: no titlebar; the full menu row, every top-level menu, on every form factor, scrolling sideways on a narrow window (`ft-menubar.css`, `.ft-form-tablet`, `.ft-form-phone`). Never fold it into one button.

## Android (contract C5, group A)

- `android/` is FormPDF's frame: Chaquopy runs `backend/format_android.py`, which starts the engine on a free loopback port and answers the address and the window key; the WebView loads the engine's page and gets the key by a document-start script for that origin only.
- `window.__FORM_PLATFORM__ = {os: "android", form}` is set before the first script; `frontend/src/ui/platform.ts` marks `ft-form-desktop`, `ft-form-tablet` or `ft-form-phone`.
- Packages: `backend/requirements_android.txt`. Rust wheels (pydantic-core, jiter, rpds-py) are built by `setup/android_wheels.py`; Pillow, lxml, cryptography and cffi come from Chaquopy's index. Anything that cannot run on Android (the built-in browser, local dictation) says so in the window.
- `EngineProvider.kt` (contract C9) publishes the engine's address, key and `/mcp` to other Form apps signed with the same key.
- Build: `setup/build_android [version]` gives `release-dist/format-[version]-android-arm64.apk`.

## Gate

Run the frontend build, start the engine once, and for Android changes `setup/build_android` where the SDK is installed. Log the reason for every change in the HASHOUT log of its side (`android/HASHOUT_LOG.md` for the shell).
