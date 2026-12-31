# Manual: Chatting

The full page is `docs/chatting.md`; approvals are in `docs/tools-and-approvals.md`.

## The composer

Type and press Enter to send; Shift+Enter makes a new line (Settings, Account, Send with can switch this to Mod+Enter). While Claude replies, the send button becomes Stop. Messages you send during a reply wait in a queue; Send now stops the reply and sends.

Three moving dots under a running reply say what Claude is doing (Thinking, Writing, Running a command...) and for how long; they turn amber when it waits for you.

Under the box:

| Control | What it does |
|---|---|
| **+** | **Add files or photos**, **Skills**, **Connectors**, **Research**, and **Create** (Document, Spreadsheet or Slides) |
| Microphone | Dictation |
| Model menu | The newest Opus, Fable, Sonnet and Haiku first, **More models** with every model you can use right now and **Check for new models**, **Effort** (Low to Max where the model supports it), **Show thinking**, **Voice mode**, your other providers as submenus, and **Answer through** (Claude Code, Codex, Antigravity, Automatic or your API key). With Codex or Antigravity the menu lists that program's own models and effort levels |
| Permission mode | **Ask**, **Allow all** or **Plan**, and **Allow for this chat** |
| **/** in a message | The command menu: commands, your skills, and each plugin's commands. Up and Down move, Enter or Tab picks, Escape closes |
| Context meter | How full the conversation is |

## Approvals

Under **Ask** (the default), commands, file changes, the browser and local connector tools wait for a card in the reply:

| Button | What it does |
|---|---|
| **Allow once** | This step only |
| **Allow for this chat** | Every tool in this chat runs without asking until you turn it off |
| **Always allow** | This kind of step runs without asking from now on, in every chat (listed in Settings, Tools, Always allowed) |
| **Allow all** | Switches the mode to Allow all |
| **Deny** | Refuses the step |

**Allow all** runs everything in every chat until you change the mode (the mode button turns amber). **Plan** lets Claude read and search but not change anything. Claude's commands run in a sandbox by default: only the chat's folder is writable.

## Attachments

Pick, paste, or drag files onto the chat. Images and PDFs go to Claude as such, text and code as text, a .zip as its list of files. Each file shows as a tile; click it to open it full screen.

## Working in a chat

- **Edit, branches, retry**: edit a sent message to branch the chat; retry the newest reply.
- **Tabs**: every chat you open gets a tab. **Window, New Chat Tab** (Mod+T), **Close Chat Tab** (Mod+W), Ctrl+Tab and Ctrl+Shift+Tab to move, Mod+1 to Mod+9 to jump.
- **Find in Page** (Mod+F): Enter and Shift+Enter step through matches.
- **Search chats**: the palette (Mod+K) searches chats too.
- **Long chats**: **Edit, Summarize Earlier Messages**, or automatically (Settings, Long chats).
- **Research**: from **+**; Claude searches (your FormCite library first, when paired) and lists its Sources.
- **Create**: a Document, Spreadsheet or Slides beside the chat; see [[Manual-Artifacts-and-Projects]].
- **New Incognito Chat** (Shift+Mod+N): not in the sidebar, no memory, never searched, deleted when its tab closes.
- **Voice mode**: reads each reply aloud and then listens for your answer.
- **Weather**: the weather button in the top bar, or **View, Weather in Chats**. Snow (roll snowballs, stack them into a snowman), Hail, Rain (with a paper boat and ducklings), Thunderstorm (a slow glow, no flash), Fog (draw in it), Autumn leaves (with a hedgehog), Cherry blossom (over koi), Fireflies (and a frog), Northern lights (stroke them), Night sky (join the stars), Paper lanterns, Campfire (toast a marshmallow), Meadow (blow the dandelions), Desert (draw in the sand), Under the sea and Soap bubbles. **Auto** goes by season and time of day; **Local** shows a real place you choose. Four levels, off by default. Wind picks up while several agents work, and the sky clears when a long job finishes.

## Step by step: let Claude change files safely

1. Leave the mode on **Ask**.
2. Ask for the change. Each step shows a card; read the command or the diff.
3. Choose **Allow once** for each step, or **Allow for this chat** if you trust the whole task.
4. If a change went wrong, the Files pane's **Undo Claude's change** puts the file back, a step at a time.

Related: [[User-Manual]] · [[Manual-Menus-and-Shortcuts]]
