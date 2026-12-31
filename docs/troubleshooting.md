# Troubleshooting

Start with `./format doctor`: it checks Node, Python, the installs, your key and whether the ports are free.

| Problem | What to do |
| --- | --- |
| "No API key yet" in the sidebar | add your Anthropic key in Settings, API keys (from source, `ANTHROPIC_API_KEY` in `backend/.env` also works) |
| A new model is missing from the model menu | open the model menu, More models, Check for new models. When Claude Code answers your chats, the list is the one Claude Code offers, so update it with `claude update`; with Codex or Antigravity, update that program the same way |
| A reply says Codex or Antigravity is not signed in | open it from the terminal dock, or with Sign in under Settings, Agent, sign in there once, then send again |
| "Codex not found" or "Antigravity not found" in the sidebar | install it under Settings, Agent, or set `FORMAT_CODEX_BIN` or `FORMAT_ANTIGRAVITY_BIN` to its full path |
| More models says "Built-in list" or "The last list that came" | the Anthropic API or Claude Code did not answer; the message after it says why |
| Port 8490 or 5490 in use | another FormAT, or another program, holds it; stop it, or set `FORMAT_PORT` for the engine |
| The window says the engine is not answering | the engine stopped (within a few seconds the line under the message box says so, and on every other page a notice at the bottom of the window does); start it again with `./format` (the window reconnects by itself) |
| The engine stops at once with "FormAT is already running on the data folder" | another FormAT engine uses the same data folder; close it, or start this one with `FORMAT_DATA_DIR` set to another folder |
| Dictation says no transcription engine | add an ElevenLabs key (Scribe v2) or an OpenAI key, or run `./format install-voice`; Chrome, Edge and Safari can also use the browser's recognition |
| Dictation says the local speech model could not be loaded | `./format install-voice` downloads large-v3-turbo from Hugging Face; check the network and run it again, or set `FORMAT_WHISPER_MODEL` to a model folder on this computer (an older `.env` may still say `base`) |
| Dictation says ElevenLabs transcription failed (401) | the ElevenLabs key is wrong or lacks speech to text; save a new one in Settings, API keys |
| The Browser pane says the browser is not installed | run `./format install-browser`, then restart FormAT |
| Claude's commands fail to install packages | the sandbox has no network by default; allow it in Settings, Tools, or turn the sandbox off |
| A phone cannot open the pairing link | both devices must be on the same network, and a firewall must allow port 8492 on the computer; the link starts with https, and typing http instead gets no answer |
| The phone's browser warns about the certificate | expected the first time: FormAT uses its own certificate; check that the fingerprint in the certificate details matches the one in Settings, Other devices, then continue |
| The pairing page says the link was used or is out of date | each code pairs one device and lasts five minutes; scan the code Settings shows now |
| The phone stays on the waiting page | choose Allow beside its request in Settings, Other devices, on the computer; a request runs out after five minutes |
| The phone says FormAT's window turned it down | Turn down was chosen on the computer; scan the code Settings shows now and choose Allow |
| A device that used to be paired asks to pair again | it was unpaired, or it paired with a version of FormAT before per-device pairing; scan the code again |
| A share link says "no longer shared" | sharing was stopped; Share again makes a new link |
| A plugin will not add | the .zip needs `.claude-plugin/plugin.json` with a name (lowercase, hyphens) and a description |
| A connector shows an error | open it in Customize and Reconnect; the message says what failed |
| An outside agent gets "blocked" | Settings, Outside agents |

On Windows use `.\format.bat` (`.\format.bat doctor`, `.\format.bat install-voice` and so on), never a bare `format`.
