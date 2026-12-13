# Settings

Open Settings with Mod+, or from File, Settings, the sidebar (More, Settings), the account menu at the bottom of the sidebar, or the palette.

Settings is a window over the app: the list of sections floats on the left, the sections themselves are stacked in the panel on the right, and a line joins the section you are in to the panel. Click a section in the list to scroll to it, or scroll the panel and the list follows. Click a section's heading to fold it; the button under the list folds the list to icons, and FormAT remembers that. Drag the window by its title bar. Close it with Done, the close button, Escape or a click outside. Changes apply as you make them, except the Account and Voice fields, which are saved together by either Save button.

The sections, in order: Account, Appearance, API keys, Tools, Long chats, Memory, Voice, Other devices, Outside agents, About.

## Account

| Setting | Does |
| --- | --- |
| What should Claude call you? | your name, shown in the sidebar and given to Claude |
| How Claude should respond | your standing preferences, sent with every chat after FormAT's own instructions |
| Send with | Enter, or Mod+Enter (then Enter makes a new line) |

## Appearance

| Setting | Does |
| --- | --- |
| Theme | 26 themes, six of them light: FORM-DARK (the default for new installs), AMOLED Black, Studio Dark and the rest of the Form family's set; FORM-DARK and AMOLED Black keep every surface true black |
| Accent colour | the colour of buttons, selections and marks; FormAT gold is the default for new installs, and text on it turns black or white, whichever reads better |
| Interface size | 75, 90, 100, 110, 125 or 150%, or Custom; everything in the window grows or shrinks together |
| Custom size, 50 to 200% | any size in that range; Mod+= and Mod+- step by 10%, Mod+0 goes back to 100%, and View has the same three |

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

Anthropic (powers chat), OpenAI (optional: dictation) and ElevenLabs (optional: dictation with Scribe v2). Keys are stored in `secrets.json` in FormAT's data folder (the page names the full path) with owner-only permissions and never shown again; Remove falls back to a key in the environment FormAT was started from, and when running from source, to `backend/.env`.

## Memory

Turn memory on, and read, edit or delete Claude's notes, general and per project.

## About

FormAT's version, the data folder, the number of engine commands, which dictation engines are available, and the native renderer's state.

In the Linux AppImage, Desktop app has the switch **Add to the applications menu (AppImage)**. The AppImage adds itself to your applications menu, with its icon, the first time it starts, and says so once with a Remove button; turn the switch off to remove the entry, or on to add it again.

Under Licences, open Third-party notices to read the full licence texts of the software and data that ship with FormAT. The same text is in `THIRD-PARTY-NOTICES.txt` beside the app and in the source folder.

## Providers

Besides your Anthropic key and Claude Code, FormAT can answer through any service that speaks the OpenAI chat format: OpenAI, OpenRouter, Groq, Mistral, Together, LM Studio, or a server of your own. Ollama on this computer is listed from the start at `http://127.0.0.1:11434/v1`; start Ollama and its models appear.

- Add a provider with a short name (used in model ids as `name/model`), the name to show, its base address (the part before `/chat/completions`), its API key if it needs one, and optionally the models to offer. Without a list, FormAT reads the service's `/models`.
- Test asks the service for its models now. Remove takes a provider and its key away; for Ollama it is Reset, back to the default address.
- Each provider's models are a submenu of the model menu. Tools, artifacts and documents work with models that can call tools; web search, thinking and long-chat summaries are Anthropic features and are off for these models.
- Keys are kept in FormAT's key file like the Anthropic key, and never come back to the window.

## FormCite

FormCite is the Form family's research library on this computer. Pair in Settings, FormCite: FormAT asks FormCite for a key, you approve it in FormCite's Connections (choose read, or write so Claude may add sources and fill collections), and FormAT collects the key by itself. Unpair forgets it here; revoke it in FormCite too.

Paired, Claude can search your library (cite_search), read an item (cite_item), and format citations and bibliographies in any style FormCite has (cite_format); with a write key it can add papers by DOI, arXiv id, ISBN or PubMed id (cite_add) and gather them into a collection (cite_collect). With Research on, Claude searches your library before the web and builds its Sources list with FormCite. On a project's page, Research library picks the FormCite collection that is that project's knowledge bank: searches and new sources stay in it.
