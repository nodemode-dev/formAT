# Agents and MCP

While FormAT runs it is an MCP server, so coding agents can use it: ask Claude in FormAT, publish artifacts, read chats, run terminals and every other engine command.

| Transport | Address |
| --- | --- |
| stdio | `./format run mcp`, or `format-engine run mcp` in an installed app (`mcp` and `--mcp` still work). It lists its tools on its own and hands tool calls to the running FormAT; `./format run mcp --check` prints one line with the version and the number of tools |
| Streamable HTTP | `http://127.0.0.1:8490/mcp`, with the header `x-format-agent-key` |

## The agent key

Each time FormAT starts it makes a new agent key and writes it to `agent.key` in its data folder, readable only by your user. `./format mcp` and `./format cli` read it and send it for you; an agent that speaks HTTP to `/mcp` itself must send it in the `x-format-agent-key` header (or set `FORMAT_AGENT_KEY` for the bridge when the data folder is elsewhere). Without it, `/mcp` and the command route refuse the call. The agent key reaches only `/mcp` and the command route; the window has its own key, kept in memory, and only the window can answer FormAT's questions or change who may use it.

Tools are named for agents (`send_message`, `wait_for_reply`, `publish_artifact`, `list_conversations`, `open_in_browser`, `add_plugin` and so on) and each says when to use it. `run_command` runs any command by its id. Chats and artifacts are resources; three prompts cover asking Claude, publishing a page and summarizing a chat.

## Consent

FormAT's window asks before an outside agent does anything. The choice is in Settings, Outside agents, and has three values: **Ask me** (the default), **Allowed** and **Blocked**.

- Under Ask me, every call from an outside agent waits, reads included, and the window asks about that one call. It names the tool, shows its arguments (keys and tokens hidden) and the name the agent gave for itself, which the agent chose and FormAT cannot check. Answer Deny, Allow once, or Always allow this tool, which lets that tool run without asking until FormAT restarts or you change the choice in Settings. A call with no answer after 90 seconds fails, and so does a call made while the window is closed; the agent can try again.
- Under Allowed, calls run without asking, except the tools that can do the most: every terminal tool, API keys (set, clear), settings, approving Claude's tool calls or answering its questions, allowing every tool or a connector in a chat, installing the built-in browser, and every change to connectors, plugins, marketplaces, skills and scheduled tasks. These ask every time, under Ask me too, show their arguments in full, and never offer Always.
- At most four questions wait at once; further calls are refused until you answer.
- The question always shows the whole call. A call whose arguments are too long to show (over 20000 characters) is refused instead of asked. Calls through `run_command` or `./format cli` can name any command, so their questions never offer Always.
- Under Blocked, every call from an outside agent is refused.
- Outside agents cannot name a folder on this computer for `plugin.add` or `marketplace.add`; add those from the window.
- The agent key and FormAT's settings live in its data folder, which any program running as you can read. The questions protect you from agents that act through FormAT's MCP tools; an agent that also has its own shell on this computer is not held back by them.
- Only the window can change the choice or answer a question. An agent that asks for the choice to be changed, over MCP or with `settings.set`, is refused.
- The command line counts as an outside agent: `./format cli ...`, and any other command call to the engine that does not come from the FormAT window, follow the same choice.
- If the saved choice is edited by hand, or was saved by an older version, FormAT reads it as Ask me and says so in Settings.

## Setting up an agent

- **Claude Code**: this repository's `.mcp.json` adds the server (Claude Code asks once before using a project server); `.claude/skills/format-driving` teaches it to use FormAT.
- **Codex**: `.codex/config.toml` (read once you trust the project) and the skills in `.agents/skills`.
- **Cursor**: `.cursor/mcp.json`.
- **Antigravity** (Google's `agy` program): `.agents/mcp_config.json` in this repository. Antigravity asks you itself before it uses a tool it has no rule for; FormAT's own question is separate.
- **Grok** (xAI's `grok` program, Grok Build): it reads this repository's `.mcp.json`, the same file as Claude Code.
- **Everywhere**: `./format agents install --user` adds FormAT to your user configuration for Claude Code (when it is installed), Codex, Antigravity (`~/.gemini/config/mcp_config.json`) and Grok Build (`~/.grok/config.toml`, or `$GROK_HOME/config.toml` when GROK_HOME is set, as one `[mcp_servers.format]` table); other servers and settings in those files are kept, and an entry named `format` that FormAT did not write is left alone. Before Grok's file is changed, its old contents are kept beside it as `config.toml.format-backup`. `./format agents status` shows which of the four user files list FormAT, and `./format agents uninstall` takes FormAT out of them again (only the entries FormAT wrote). Cursor uses this repository's `.cursor/mcp.json`.

FormAT looks for seven agent programs on your computer: Claude Code, Codex, OpenCode, Grok Build, Cursor, Antigravity and Ollama. It finds them however it was started (it also reads the PATH of your login shell), and the `claudecode.status` command says for each whether it runs, where it is and which version. Chats can be answered through Claude Code; the other agents use FormAT as an MCP server in their tab (OpenCode through an `opencode.json` in the tab's folder), and Ollama runs the model chosen for its provider. The terminal's Agents menu lists the programs it found, then the rest under Not found with their install line, then the providers that are ready to chat through. An Ollama server that answers at the Ollama provider's address counts as found and is used as a provider.

On Android, the Agents menu lists your providers and the agents Termux has on its PATH (Claude Code, Codex, OpenCode, Grok Build), each started in a Termux session. It needs the Run commands in Termux permission for FormAT and the line `allow-external-apps=true` in `~/.termux/termux.properties`; until both are there, the menu shows those two steps instead. Cursor and Antigravity have no Android build.

## The command line

Every action is also a command for `./format cli`. The command line is an outside agent (see Consent above): before a script runs these, open Settings, Outside agents in the FormAT window and choose Allowed, or answer Allow when the window asks. A script cannot make that choice itself; until it is Allowed, running a command (`list` and `describe` only read the catalogue) waits for the window, and fails after 90 seconds.

```bash
./format cli list                          # every command
./format cli describe chat.send            # one command's parameters
./format cli chat.send text="Summarize the release notes"
./format cli chat.wait conversationId=...
```
