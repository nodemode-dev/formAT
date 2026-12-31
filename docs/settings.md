# Settings

Open Settings with Mod+, or from File, Settings, the sidebar (More, Settings), the account menu at the bottom of the sidebar, or the palette.

Settings is a window over the app: the list of sections floats on the left, the sections themselves are stacked in the panel on the right, and a line joins the section you are in to the panel. Click a section in the list to scroll to it, or scroll the panel and the list follows. Click a section's heading to fold it; the button under the list folds the list to icons, and FormAT remembers that. Drag the window by its title bar. Close it with Done, the close button, Escape or a click outside. Changes apply as you make them, except the Account and Voice fields, which are saved together by either Save button.

The sections, in order: Account, Appearance, Agent, API keys, Providers, FormCite, Tools, Long chats, Memory, Voice, Other devices, Outside agents, About.

## Account

| Setting | Does |
| --- | --- |
| What should Claude call you? | your name, shown in the sidebar and in a new chat's greeting, and given to Claude. While it is empty the greeting uses the first name on your computer's account, and Claude gets none |
| How Claude should respond | your standing preferences, sent with every chat after FormAT's own instructions |
| Send with | Enter, or Mod+Enter (then Enter makes a new line) |

## Appearance

| Setting | Does |
| --- | --- |
| Theme | 26 themes, six of them light: FORM-DARK (the default for new installs), AMOLED Black, Studio Dark and the rest of the Form family's set; FORM-DARK and AMOLED Black keep every surface true black |
| Accent colour | the colour of buttons, selections and marks; FormAT gold is the default for new installs, and text on it turns black or white, whichever reads better |
| Interface size | 75, 90, 100, 110, 125 or 150%, or Custom; everything in the window grows or shrinks together |
| Custom size, 50 to 200% | any size in that range; Mod+= and Mod+- step by 10%, Mod+0 goes back to 100%, and View has the same three |
| Weather in chats, What falls | Off (the default), Auto (by season and time of day), Local (a real place), or one of sixteen: Snow, Hail, Rain, Thunderstorm, Fog, Autumn leaves, Cherry blossom, Fireflies, Northern lights, Night sky, Paper lanterns, Campfire, Meadow, Desert, Under the sea, Soap bubbles; see [Chatting](chatting.md#weather) |
| Weather in chats, How much | four amounts, named for the weather, such as Flurries to Blizzard; with Local the forecast decides |

### Local weather

Local is off until you choose it and pick a town. The list of towns comes with FormAT, so looking one up sends nothing; you can also type coordinates such as 60.4, 5.3. After that, FormAT's engine sends the place's coordinates, rounded to about 11 km, to the Norwegian Meteorological Institute (`api.met.no`) about once an hour while a window shows local weather. Like any website, it also sees your internet address. Nothing about you or your chats is sent. Remove forgets the place. FormAT on Android does not offer Local. Weather data is from MET Norway, under CC BY 4.0.

## Agent

| Setting | Does |
| --- | --- |
| Who answers | Claude Code, Codex, Antigravity, Automatic (your Anthropic key when set, otherwise Claude Code) or Anthropic API key. Each program's row shows its version and how many models it offers, and a button: Open, Sign in or Install, all in the terminal dock |
| Check again | asks the three programs again, after an install or a sign-in |
| Model | the models of whoever answers; the same list as the model menu |
| Effort | the levels that model has, with what each is for where the program says so |
| Show thinking above the reply | thinking summaries |
| Web search | the same switch as in Tools; it does not reach Antigravity, which decides by itself when to search |
| Research mode in the composer | the same as Research in the composer's + menu |

FormAT keeps the model and effort you last used with each program. See [Getting started](getting-started.md#codex-or-antigravity-instead) for how the programs' sandboxes and questions work.

## Voice

| Setting | Does |
| --- | --- |
| Dictation language | the language code for dictation, for example en-US |
| Dictation engine | Automatic, ElevenLabs Scribe v2, local Whisper large-v3-turbo, OpenAI or the browser (see [Chatting](chatting.md)) |

## Tools

| Setting | Default | Does |
| --- | --- | --- |
| Workspace tools (bash, files) | on | Claude may run commands and change files in the chat's folder |
| Web search and fetch | on | Anthropic's web tools (searches are billed by Anthropic) |
| Artifacts can load images and data from the internet | off | otherwise pages load only scripts and fonts from the common CDNs |
| Claude can use the built-in browser | on | offers Claude the browser tool, when the browser is installed |
| Run Claude's commands in a sandbox | on | only the chat's folder is writable; home and FormAT's data hidden |
| Sandboxed commands can use the network | off | lets sandboxed commands reach the internet |
| Always allowed | | tools you chose Always allow for; remove them here |
| Sub-agents in one reply, Sub-agent model | up to 4, same as the chat | limits for spawn_agent |

## Other devices

Open or close FormAT to your network, the pairing code and link (each code lasts five minutes), the certificate fingerprint to compare on the other device, devices waiting to pair with Allow and Turn down, the list of paired devices with Unpair beside each, and Forget paired devices. See [Other devices](other-devices.md).

## Outside agents

Whether coding agents on this computer may use FormAT: Ask me (the default; every call waits for your answer in the window, reads included: deny, once, or always for that tool), Allowed (terminal, key, setting and approval tools still ask every time) or Blocked, and which agents have called. The command line counts as an outside agent. Only this page can change the choice, never an agent. If the saved choice was edited by hand or saved by an older version, the page says it was reset to Ask me. See [Agents and MCP](agents-and-mcp.md).

## Long chats

Summarize long chats automatically, and at what share of the context window (50 to 85 percent).

## API keys

Anthropic (powers chat), OpenAI (optional: dictation) and ElevenLabs (optional: dictation with Scribe v2). Keys are kept in your system's password store (Keychain, Credential Manager, or the Linux secret service), or in an encrypted file only you can read where there is none, and never shown again. Keys an earlier version kept in `secrets.json` move there on the first start and that file goes away. Remove falls back to a key in the environment FormAT was started from, and when running from source, to `backend/.env`.

## Memory

Turn memory on, and read, edit or delete Claude's notes, general and per project.

## About

FormAT's version, the data folder, the number of engine commands, which dictation engines are available, and the native renderer's state.

In the Linux AppImage, Desktop app has the switch **Add to the applications menu (AppImage)**. The AppImage adds itself to your applications menu, with its icon, the first time it starts, and says so once with a Remove button; turn the switch off to remove the entry, or on to add it again.

Under Licences, open Third-party notices to read the full licence texts of the software and data that ship with FormAT. The same text is in `THIRD-PARTY-NOTICES.txt` beside the app and in the source folder.

## Providers

Besides your Anthropic key and Claude Code, FormAT can answer through other providers. Every one of these is listed from the start: OpenCode (`https://opencode.ai/inference/openai/v1`), OpenCode Go, Anthropic, OpenAI, xAI, Google, OpenRouter, Ollama (`http://127.0.0.1:11434/v1`) and LM Studio (`http://127.0.0.1:1234/v1`). Paste a key into a provider and Save, and its models appear in the model menu; Ollama and LM Studio need no key, and their address can be changed to another computer on your network.

- OpenCode sends each model to the endpoint OpenCode serves it on: the GPT models through Responses, the models its list marks Anthropic-compatible through Messages at `https://opencode.ai/inference/anthropic/v1/messages`, the rest through chat completions. Its model list comes from `https://opencode.ai/inference/v1/models`. A setting saved with the older `/zen/v1` address moves to the new one.
- Add a provider adds your own service that speaks the OpenAI chat format: a name, its base address (the part before `/chat/completions`), its API key if it needs one, and a model. Its models are named `custom-1/model` and so on.
- Test asks the provider for its models now and offers them in its Model field. Use makes new chats use that provider's model. Remove takes your own provider and its key away; for a preset it is Reset, which forgets its key, model and changed address.
- Providers you added before 0.44.0 move into this list on the first start, with their keys.
- Each provider's models are a submenu of the model menu. Tools, artifacts and documents work with models that can call tools; web search, thinking and long-chat summaries are Anthropic features and are off for these models.
- Keys are kept where the Anthropic key is, and never come back to the window.

## FormCite

FormCite is the Form family's research library on this computer. Pair in Settings, FormCite: FormAT asks FormCite for a key, you approve it in FormCite's Connections (choose read, or write so Claude may add sources and fill collections), and FormAT collects the key by itself. Unpair forgets it here; revoke it in FormCite too.

Paired, Claude can search your library (cite_search), read an item (cite_item), and format citations and bibliographies in any style FormCite has (cite_format); with a write key it can add papers by DOI, arXiv id, ISBN or PubMed id (cite_add) and gather them into a collection (cite_collect). With Research on, Claude searches your library before the web and builds its Sources list with FormCite. On a project's page, Research library picks the FormCite collection that is that project's knowledge bank: searches and new sources stay in it.
