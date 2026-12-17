# Manual: Artifacts, documents, projects and Customize

The full pages are `docs/artifacts-and-documents.md` and `docs/projects-memory-customize.md`.

## Artifacts

When Claude publishes a page, an app or a small tool, the reply shows a card; **Open** puts it beside the chat.

| Control | What it does |
|---|---|
| **Preview**, **Code** | The page, or its code (with **Copy**) |
| Version picker | Each revision is a new version; the panel follows the latest unless you pick an older one |
| **Download** | Saves the page as an .html file (on Android, through Android's save sheet) |
| **Share** | A share link on your network; see [[Manual-Desktop-Browser-and-Devices]] |
| **Open in a new tab** | The page on its own; in the desktop app an artifact can also open as an app in its own window |

Pages run in a sandbox: they cannot read FormAT or your files. Settings, Tools, **Artifacts can load images and data from the internet** lets them load more. Pages can remember their data between visits (up to 20 MB each), and can show live data from your connectors after you allow it once.

**Go, Artifacts** lists every artifact from every chat; **New from a template** there starts a Dashboard (from a CSV), a Whiteboard or a Tracker.

## Documents, spreadsheets and slides

Ask for one, or use **+**, **Create**. They open beside the chat:

- **Documents** are written section by section. Hover a section and choose **Comment**: your note joins your next message and Claude revises that section.
- **Spreadsheets** show as a grid.
- **Slides** show one at a time; arrows or Left and Right move, **Present** goes full screen.

**Export** saves a document as Word, PDF or Markdown; a spreadsheet as Excel or CSV; slides as PowerPoint, PDF, a single web page or Markdown.

## The chat's files and Outputs

**View, Files** shows the chat's folder; **Edit** opens a file in an editor with syntax colours (Claude sees your saved changes in its next reply), and **Undo Claude's change** puts a file back as it was before Claude's last change. **View, Outputs** (Mod+.) lists everything the chat made.

## Projects

**Go, Projects**, or **File, New Project...**. A project holds **Instructions** (added to every chat in it), **Knowledge files** (up to 500; past about 150 KB Claude searches them instead of reading them whole), its chats, its own **Settings** (model, memory, research library) and a **Library** of what its chats made. A chat's title menu has **Move to project**. Deleting a project asks first and keeps its chats.

## Memory

Memory is on from the start. Claude keeps notes across chats: one set outside projects and one per project. Turn it off in Settings, Memory, or per chat in the chat's title menu. Settings, Memory shows the notes to read, edit or delete. Projects can also read your general memory, read only, with a switch per project.

## Customize

**Go, Customize** has three tabs: **Skills**, **Connectors** and **Plugins**, each with a search box and its Add actions. Each skill and plugin has an **Enabled** switch. Connectors have **Tool permissions** per tool: **Always allow**, **Needs approval** or **Blocked**. Desktop extensions (`.mcpb`) install here as connectors.

Related: [[User-Manual]] · [[Manual-Chatting]]
