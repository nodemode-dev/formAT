# Chatting

A new chat opens with a greeting that fits the hour, with your name in it when you have given one in Settings, Account. There are more than 400, some kept for a day of the week or for when it snows or rains in your chats, and the last 45 you saw are not shown again soon.

## The composer

Type and press Enter to send (Shift+Enter for a new line; Settings, Account can switch this to Mod+Enter). While Claude replies, the send button becomes Stop. Messages you send during a reply wait in a queue above the composer; Send now stops the reply and sends.

Under the box, left to right:

- **+** opens the menu: Add files or photos, Skills, Connectors, Research, and Create (Document, Spreadsheet or Slides).
- **Microphone**: dictation (see below).
- **Model and effort**: the model menu lists your key's models with a short description; Effort goes from Low to Max where the model supports it. Show thinking displays Claude's thinking summaries above each reply.
- **Permission mode**: Ask, Allow all or Plan, and Allow for this chat for the open chat only (see [Tools and approvals](tools-and-approvals.md)).
- **/** anywhere in a message (at the start or after a space) opens the command menu above the composer: Commands (add files, Research, create a document, spreadsheet or slides, Summarize earlier messages, Manage skills), your Skills, and each plugin's commands under its name. Keep typing to filter by name, description or plugin; Up and Down move, Enter or Tab picks, Escape closes. A skill you pick becomes a pill in the composer (click it, or Backspace at the start of the message, to remove it) and loads for that message; the sent message shows it as a chip.

The reply is followed to the bottom while it streams, approval cards included. Scroll up and it stays where you are; the arrow above the composer, or sending a message, follows again. Your messages sit on the right, Claude's replies on the left. Nothing in a chat is ever wider than its column, on any screen: long commands, paths, links and code lines wrap, and an approval card's buttons wrap under its question.

While Claude works, three moving dots under the reply say what is happening and for how long: Thinking, Writing, Running a command, Reading a file, Searching the web and so on. The dots move differently for each, and turn amber and slow when Claude waits for your approval or your answer. They give way to Copy and Retry when the reply is done.
- The context meter shows how full the conversation is (hidden on screens under 480 px wide, together with the effort label; the effort is still in the model menu).

## Weather

Let it snow or rain behind your chats. It is off until you turn it on with the snowflake in the top bar, View, Weather in Chats, the palette, or Settings, Appearance. In windows 900 px wide or less the top bar has no room for the snowflake; the other three are always there.

- **Snow** settles on the message box and along the bottom of the chat. Move the pointer through the flakes and they are swept along with it. Sweep it through settled snow to dig, and along it to roll a snowball that picks up snow as it goes. A snowball that gets too big breaks into lumps, and so does a big one that falls off the message box; the lumps settle again.
- **Rain** splashes on the message box, parts around the pointer and collects in a pool at the bottom, which you can stir.
- **How much** goes from Light to Storm: flurries, steady snow, heavy snow and a blizzard, or drizzle, steady rain, heavy rain and a downpour.

In an open chat only a thin layer of snow lies on the message box, snowballs stay small, and what falls is dimmer, so the text stays easy to read. Nothing you click or select is ever blocked by the weather. It rests while the window is hidden or another page is open, draws less when the computer is slow, and stands still when your system asks for reduced motion. The choice belongs to this window, like the theme.

## Attachments

Pick, paste, or drag files from your desktop and drop them anywhere on the chat: a card says "Drop files to add them to the chat" while they are over it. Images and PDFs go to Claude as such; text and code as text; a .zip as its list of files with the readable ones included. Files of 1 MB or more are uploaded once through Anthropic's Files API and referred to after that.

Each file shows as a square tile, in the composer as soon as you add it and above your message once it is sent: a picture for images (SVG too), the first frame and length for a video, a waveform and length for audio, the first lines for text and code, and the name and type for PDFs, zips and other files. Click a tile (or press Enter on it) to open it full screen: images fit the window and a click shows them at full size, video and audio play with their controls, Markdown is rendered, code is coloured, a PDF opens in its own viewer, and long text files show their first 2 MB. The arrow keys move between the message's files, the download button saves the original, and Esc closes the view.

## Dictation

Click the microphone, speak, click again. Settings, Account, Dictation engine chooses who turns speech into text:

| Engine | Needs | Notes |
| --- | --- | --- |
| ElevenLabs Scribe v2 | an ElevenLabs key in Settings, API keys | the most accurate; audio goes to ElevenLabs |
| Local Whisper large-v3-turbo | `./format install-voice` (downloads the model once, about 1.6 GB) | runs on your computer; nothing leaves it |
| OpenAI | an OpenAI key | audio goes to OpenAI |
| The browser | Chrome, Edge or Safari | the browser's own recognition, words appear as you speak |

Automatic (the default) uses the first of Scribe v2, local Whisper and OpenAI that is set up, falling through to the next if one fails, and the browser's recognition when none is. The microphone's tooltip says which engine is recording.

## Editing, branches, retry

Hover a message you sent and choose Edit to change it; Claude answers again and the old version stays as a branch, with a pager (1 of 2) to move between versions. Retry asks again for the last reply. Copy copies a reply as Markdown.

## Long chats

When a chat nears its model's context window, FormAT summarizes the earlier part (compaction) and carries on. You can also run Summarize earlier messages from the palette. Settings, Long chats sets when it happens or turns it off.

## Tabs

Every chat you open gets a tab in the strip under the title. Click a tab to go back to that chat; the x or a middle-click closes it. A tab shows a dot while its chat is working.

- Window, New Chat Tab (Mod+T) and Close Chat Tab (Mod+W).
- Ctrl+Tab and Ctrl+Shift+Tab move to the next and previous tab; Mod+1 to Mod+8 jump to a tab and Mod+9 to the last.
- Opening a chat from the sidebar while the current tab is a new, empty chat uses that tab.
- Your tabs come back when you reload, and a deleted chat's tab goes away.
- In a browser, Window, Open Chat in New Window opens the current chat in its own window.

## Find in page

Mod+F (or Find in page in the palette) searches the open chat or page. Every match is highlighted; Enter and Shift+Enter step through them, and a match inside a folded group of tool steps opens that group. Esc closes it.

## Search chats

The palette (Mod+K) finds chats by title at once and by message text after three characters.

## Research

Choose Research in the + menu. A pill beside the microphone shows it is on for the messages that follow (click it to turn it off). Claude plans the questions, searches and reads many sources, and writes a report with citations; the reply's footer says "research".

## Sources

When Claude answers from a web search, a page it read or a document you attached, each claim it backs with a source carries a small chip after it: the site's name for a web page (click it to open the page), or the document's title and page. Hover a chip to see the source's title and the passage Claude quoted. A claim backed by more than two sources shows two chips and "+N"; hover it for the rest. The chips appear as the reply streams, and Copy leaves them out.

## Create: documents, spreadsheets and slides

Choose Create in the + menu and pick Document, Spreadsheet or Slides. The pill applies to your next message only. Claude answers with that kind of artifact beside the chat; see [Artifacts and documents](artifacts-and-documents.md).

## Memory, past chats and incognito

- Memory is on from the start: Claude keeps short notes about you and your work in Settings, Memory, and reads them in later chats. Turn it off there for every chat, or for one chat in the chat title's menu, Memory in this chat. A project's chats keep their own memory.
- With memory on, Claude can also search your past chats when you refer to something from before ("the plan we made"). It searches chats outside projects, or inside a project only that project's chats, and the step shows in the reply. Chats with memory off are never searched.
- File, New Incognito Chat (Shift+Mod+N) opens a chat that is not in the sidebar, uses no memory, is never searched, and is deleted when you close its tab (or at the next start).

## Form apps beside the chat

The Form apps button in the top bar opens a pane beside the chat with another Form app's own window, live: FormCite and FormSubstrate are listed from the start, and you can add others. Start runs the app from its folder without a window of its own and shows the window it serves here, using the one-time address it prints; Stop ends it. An app that is already running on its usual port is shown as it is. Tell Claude where an app's folder is ("FormCite is in ~/code/formcite") and it sets it up with `apps.set`; Claude can then start an app and work with it through that app's own MCP server, while you watch it happen in the pane.

## Editing files beside Claude

Open a code, Markdown or HTML file from the chat's files pane and choose Edit: it opens in an editor with syntax colours for JavaScript, TypeScript, Python, Markdown, HTML, CSS and JSON. Save (or Mod+S) writes it to the chat's folder, and Claude sees your saved changes in its next reply. If Claude changed the file after you opened it, Save says so instead of overwriting; open it again to see Claude's version. For bigger coding work in a repository, open FormSubstrate in the Form apps pane.

## Voice mode

In the model menu, Voice mode makes Claude read each reply aloud with your system's voice and then start dictation for your answer, so you can talk a whole chat through. Code blocks are not read out ("code is in the chat"). The microphone button stops the reading. Turn Voice mode off in the same menu.

## Desktop extensions (.mcpb)

Customize, Plugins, Upload plugin or extension also takes an `.mcpb` desktop extension: FormAT unpacks it in its data folder and adds its server as a local connector, filling in its folder, your home folder and its settings' defaults. Its tools ask before they run, like any local connector's.

## FormSlot: reuse before rewriting

FormSlot is the Form family's codebase memory, a command line program with no window. With FormSlot installed, ask Claude to connect it (or run `connector.addFormSlot`): FormAT adds it as a local connector running `formslot mcp`, and Claude can find the code your indexed repositories already have, read a slot's source, build a context pack under a token budget, and recall your rules and past decisions before it writes new code. Index a repository first with `formslot add <folder>` in the terminal dock.

## More windows and quick entry

Window, Open tab in new window opens the chat in a second FormAT window in the desktop app (a new browser tab on the web). In the desktop app, Ctrl+Shift+Space (Cmd+Shift+Space on a Mac) brings FormAT to the front from anywhere with a new chat ready to type in.
