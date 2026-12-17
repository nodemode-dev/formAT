# Troubleshooting

The full table for people using FormAT is `docs/troubleshooting.md`; [[User-Manual]] links it. This page adds the failure modes a developer meets, from the CHANGELOG and the HASHOUT logs. Start with `./format doctor`: it checks Node, Python, the installs, your key and whether the ports are free.

| Symptom | Cause | Fix |
|---|---|---|
| "No API key yet" in the sidebar | No Anthropic key | Settings, API keys, or `ANTHROPIC_API_KEY` in backend/.env from source |
| Port 8490 or 5490 in use | Another FormAT or another program holds it | Stop it, or set `FORMAT_PORT` for the engine |
| The engine stops at once with "FormAT is already running on the data folder" | Another engine uses the same data folder | Close it, or set `FORMAT_DATA_DIR` to another folder |
| A check talks to an old engine | A stale engine from an earlier run still answers on 8490 | Stop the earlier engine by its process id before starting a new one |
| Paired devices refuse a ws:// connection to a LAN address with a 403 during checks | A sandbox or corporate proxy | Clear the proxy variables or launch Chromium with `--no-proxy-server` |
| The Browser pane says the browser is not installed | Playwright's Chromium is missing | `./format install-browser`, then restart |
| Dictation says no transcription engine | No local model and no key | Add an ElevenLabs or OpenAI key, or `./format install-voice` |
| Claude's commands cannot install packages | The sandbox has no network by default | Allow it in Settings, Tools, or turn the sandbox off |
| A phone cannot open the pairing link | Different network, or port 8492 blocked | Same network; allow port 8492 in the firewall; use https |
| An outside agent gets "blocked" | The outside-agent setting | Settings, Outside agents |
| `./format agents sync --check` fails in a release | A command changed without a sync | `./format agents sync`, then commit the generated files |
| `format` on Windows formats a disk | Windows has its own `format` command | Always run `format.bat` with its folder (.\format.bat) |
| The Android build stopped fetching Chaquopy's runtime (v0.44.0) | The first source was busy | Fixed in v0.44.1: a second source, checked to serve the same file |
| v0.41.0 stopped building Settings at start | A bug in the new Providers and FormCite sections | Fixed in v0.42.0; v0.41.0 was never published |

## Related

[[Getting-Started]] · [[Checks]] · [[Android]]
