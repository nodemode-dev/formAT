# Manual: Settings

Open Settings with Mod+, or **File, Settings, Settings...** (also **Account** and **API Keys** there), the sidebar's More menu, the account menu at the bottom of the sidebar, or the palette. The list of sections floats on the left and the sections are stacked on the right; click one to scroll to it, click a heading to fold it. Changes apply as you make them, except the Account and Voice fields, which are saved with Save. Close it with Done, the close button, Escape or a click outside.

The full page is `docs/settings.md`. The app shows thirteen sections, in this order:

| Section | What you set |
|---|---|
| **Account** | What should Claude call you?, How Claude should respond, Send with (Enter or Mod+Enter) |
| **Appearance** | Theme (26, six light; FORM-DARK is the default), Accent colour, Interface size (75 to 150 percent, or Custom from 50 to 200), Weather in chats (Off, Auto, Local or one of sixteen kinds, and four amounts). Local asks for a town from a list that comes with FormAT; only its coordinates, rounded to about 11 km, go to MET Norway, about once an hour while it is shown |
| **Agent** | Who answers your chats: Claude Code, Codex, Antigravity, Automatic or your Anthropic API key, with each program's version and Open, Sign in or Install; then the model, its effort levels, Show thinking, Web search and Research |
| **API keys** | Anthropic (powers chat), OpenAI and ElevenLabs (optional, for dictation). Keys are kept in your system's password store, or in an encrypted file where there is none, and never shown again; Remove falls back to a key in the environment |
| **Providers** | OpenCode, OpenCode Go, Anthropic, OpenAI, xAI, Google, OpenRouter, Ollama and LM Studio, plus **Add a provider** for any OpenAI-compatible service. Paste a key and Save; **Test** lists its models; **Use** makes new chats use it; **Remove** (or **Reset** for a preset) forgets it |
| **FormCite** | Pair with FormCite so Claude can search, cite and (with a write key) add to your library |
| **Tools** | Workspace tools (bash, files); Web search and fetch; Artifacts can load images and data from the internet; Claude can use the built-in browser; Run Claude's commands in a sandbox; Sandboxed commands can use the network; Always allowed; sub-agent limits |
| **Long chats** | Summarize long chats automatically, and at what share of the context window |
| **Memory** | Memory on or off; read, edit or delete Claude's notes |
| **Voice** | Dictation language and engine (Automatic, ElevenLabs Scribe v2, local Whisper, OpenAI, or the browser) |
| **Other devices** | Open FormAT to your network, the pairing code, devices waiting (Allow, Turn down), paired devices (Unpair) |
| **Outside agents** | Ask me, Allowed or Blocked; see [[Manual-Terminal-and-Agents]] |
| **About** | Version, data folder, engine command count, dictation engines, the native renderer, Third-party notices; in the Linux AppImage, **Add to the applications menu (AppImage)** |

Models from other providers can call tools, so artifacts and documents work with them; web search, thinking and long-chat summaries are Anthropic features and are off for those models.

Related: [[User-Manual]]
