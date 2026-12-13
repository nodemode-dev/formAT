# Artifacts and documents

## Artifacts

When Claude publishes a page, an app or a small tool, the reply shows a card. Open puts it beside the chat. This is the same whether the chat answers through your API key or through Claude Code. The panel has:

- **Preview** and **Code** (highlighted), with **Copy**.
- **Version** picker: each revision is a new version; the panel follows the latest unless you pick an older one.
- **Download** (an .html file), **Share** (see below) and **Open in a new tab**.

Pages run in a sandbox: they cannot read FormAT or your files, and they load scripts only from the common CDNs. Settings, Tools can let them load images and data from the internet.

The Artifacts page in the sidebar lists every artifact from every chat. Delete in a row's menu asks first, removes the artifact with all its versions and keeps the chat that made it.

## Documents, spreadsheets and slides

Ask for one, or use Create in the + menu. They open beside the chat in their own view:

- **Documents** are written section by section: first an outline, then each section, so you watch the document fill in. Hover a section and choose Comment: your note joins your next message as a chip, and Claude revises that section.
- **Spreadsheets** show as a grid, with numbers right-aligned.
- **Slides** show one at a time, with arrows, the keyboard and Present (full screen).

**Export** in the panel's header saves a document as Word, PDF or Markdown; a spreadsheet as Excel or CSV; slides as PowerPoint, PDF, a single web page (.html) or Markdown.

## Share links

Share in the panel's header makes a read-only link to the latest version of the artifact, with Copy link, Open link and Stop sharing. While Other devices is off the link opens only on this computer; with it on, anyone on your network who has the link can open it, over https with FormAT's own certificate, so their browser warns once. Stopped links answer "no longer shared". See [Other devices](other-devices.md).

## The chat's files

The folder button in the top bar lists every file in the chat's folder and previews images, PDFs, video, audio, Markdown, code and HTML. A file Claude changes while it is open updates in place. In a Markdown or code preview, hover a block or select text and choose Comment to send Claude a note about that passage.

## Outputs

The Outputs button (Mod+.) opens a floating card: Progress (Claude's plan), the files Claude sent you, each with its caption and a Download arrow, and Download all (one .zip of everything in the list, saved as the chat's title followed by "- all files.zip", so it is never confused with a zip that is itself one of the files), and Used in this session (your uploads, the searches, pages, commands and file changes).

## Pages that remember

A page can keep data between visits: trackers, journals, games and small tools remember their state. Claude writes it with `window.formatStorage` (`get`, `set`, `delete`, `list`; JSON values, up to 20 MB per page). The data stays on this computer with the artifact and is deleted with it. The page itself still runs in its sandbox: it asks the panel, and only for its own artifact's data.

## Pages with live data from your connectors

A page can show live data from your connectors: Claude writes `window.formatTools.call('mcp__<connector>__<tool>', args)` in it, and the page gets the tool's answer each time it runs. The first time a page asks for a tool, FormAT asks you, naming the tool; allow it and that page may call that tool again whenever it runs, until you delete the artifact. Only connectors FormAT runs itself (local ones, and servers on this computer or your network) can be called this way.

## Templates

The Artifacts page has New from a template: a Dashboard (paste CSV, or ask Claude to fill it in; totals, a bar chart by any column and the table), a Whiteboard (sticky notes you drag, colour and link) and a Tracker (a checklist with dates). Each starts a chat with the page open, remembers its contents, and Claude can change it like any page it made.

## Undo Claude's change to a file

Before each write or edit step Claude takes in a chat's folder, FormAT keeps the file as it was (the last 20 versions, files up to 5 MB, in a hidden `.format-history` folder). A file Claude changed shows Undo Claude's change in the Files pane; each click goes one step further back, and undoing the step that created a file removes it. Changes made by commands Claude runs in the terminal are not kept this way.

## An artifact in its own window

The window icon in the artifact panel opens a page as an app of its own: in the desktop app it gets its own window (opening it again focuses that window), in a browser a new tab. Its saved data and connector permissions are the same as in the chat.
