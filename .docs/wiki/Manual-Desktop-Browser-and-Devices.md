# Manual: The desktop app, the built-in browser and other devices

The full pages are `docs/desktop-app.md`, `docs/browser.md` and `docs/other-devices.md`.

## The desktop app

Download FormAT for macOS, Windows or Linux from formai.tools (the README links each). It runs the same engine and window as the source version, with these differences:

- A small card with a progress bar shows while the engine starts. If the engine cannot start, a message shows the last lines of its log.
- Opening FormAT while it is open brings the open window forward; a second copy never starts.
- On macOS the menus are only in the system menu bar. On Windows and Linux FormAT draws its own titlebar: drag its empty space, double-click to maximise, resize from every edge. On Linux, **View, Use the Desktop's Titlebar** brings back your desktop's frame.
- The engine listens on 127.0.0.1:8490 when that port is free, otherwise on a free port.
- Links to other sites open in your default browser. Downloads and exports are saved to your Downloads folder.
- **Window, Open Chat in New Window** opens a chat in a second window, an artifact can open as an app in its own window, and Ctrl+Shift+Space (Cmd+Shift+Space on a Mac) brings FormAT forward with a new chat from anywhere.
- The Linux AppImage adds itself to your applications menu the first time; Settings, About has the switch to remove it.

These second windows and the quick-entry shortcut were compiled but not run for v0.43.0, and the titlebar was not run in a desktop session for v0.44.0.

## The built-in browser

**View, Browser** (or the globe in the top bar) opens the Browser pane beside the chat. Type a URL and press Enter, then use the page directly; Back, Forward and Reload are in the pane's header. Sign-ins you make there stay in FormAT's own profile. The first time, the pane offers **Install the browser** (Chromium, about 150 MB); from source run `./format install-browser`. Settings, Tools, **Claude can use the built-in browser** lets Claude use the same browser, with an approval card under Ask. Not on Android.

## Other devices

Use FormAT from a phone or another computer on the same network.

1. On the computer, open **Settings, Other devices** and choose **Open to other devices**.
2. Scan the code with the phone's camera, or open the link under it.
3. The phone's browser warns about the certificate. Check that its SHA-256 fingerprint matches the one Settings shows, then continue.
4. The phone shows a waiting page with a six-digit check number. On the computer, the same request appears in Settings; if it matches, choose **Allow**, otherwise **Turn down**.
5. The phone opens FormAT, paired, and sees the same chats live.

Each code pairs one device and lasts five minutes. **Unpair** removes a device. Share links for artifacts work on the same network. The connection uses port 8492 and https only.

Related: [[User-Manual]] · [[Desktop]]
