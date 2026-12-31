# Window

Vanilla TypeScript and Vite in `frontend/src`. No framework: each view is a class that builds its DOM once and patches it.

## Shape

| File | Owns |
| --- | --- |
| `main.ts` | the boot frame, the engine probe, the event stream |
| `app.ts` | the shell, views, side track (`data-ft-side`: artifact, files, browser), layout toggles, keys, the palette's entries, event dispatch |
| `frontend/src/state/app-state.ts` | the in-memory state and its topics (`conversations`, `messages`, `skills`, `plugins`, ...) |
| `frontend/src/engine-client/` | `run(id, params)` for commands, `EventStream` for events, `watchEngine` (`watch.ts`) for whether the engine still answers |
| `frontend/src/ui/sidebar.ts`, `composer.ts`, `chat-view.ts`, `tool-cards.ts`, `markdown.ts` | the conversation |
| `frontend/src/ui/working-line.ts`, `three-dots.ts` | the line under a running reply: what Claude is doing, for how long, the dots' motions, and the check mark they settle into |
| `frontend/src/greetings/` | the new chat's greetings, one file for each of the five parts of the day (`early.ts`, `morning.ts`, `afternoon.ts`, `evening.ts`, `late.ts`) and one for the weather (`weather.ts`), how a line is read and filled (`say.ts`) and how one is chosen (`greeter.ts`). Every line holds the name once, written `{name}, ` at the start or `, {name}` later, so the line still reads without it |
| `frontend/src/ui/artifact-panel.ts`, `doc-view.ts`, `files-pane.ts`, `browser-pane.ts`, `side-panel.ts` | the side track and Outputs |
| `frontend/src/ui/views.ts`, `customize-view.ts`, `projects-view.ts`, `scheduled-view.ts` | pages |
| `frontend/src/ui/commands.ts`, `app-menu.ts`, `menubar.ts`, `native-menu.ts` | the command registry (ids, labels, keys, enabled, checked), FormAT's commands and six menus, the bar in the title row, and the same menus in the macOS menu bar |
| `frontend/src/ui/prefs-window.ts` | the settings window's shell (rail, stacked sections, the wire); its controls are in `views.ts` and `memory-panel.ts` |
| `frontend/src/ui/confirm.ts` | the confirm sheet: deleting a chat, a project, a scheduled task or an artifact goes through it |
| `frontend/src/ui/engine-note.ts` | the notice at the bottom of every page but the chat while the engine is not answering |
| `frontend/src/ui/engine-pane.ts` | Settings, Agent: who answers, and that program's models, effort, thinking and research; it asks the programs only when Settings opens |
| `demos.ts` | the demo list the window takes from `demo.list` at load (title, blurb, order), and where the demo chats sit in the sidebar and the Help menu |
| `frontend/src/ui/icons-ft.ts` | every icon, inline SVG paths drawn in `currentColor` |
| `frontend/src/weather/` | weather in chats: the choice and its event (`choice.ts`), Auto (`season.ts`) and Local (`local.ts`, `keeper.ts`), the `Scene` interface, `Basic` and the four levels (`scene.ts`), one file per scene with its helpers beside it, wind and clearing from running work (`mood.ts`, `clearing.ts`), and the two canvases, the pointer and the frame loop (`layer.ts`). The reasons are in `frontend/src/weather/HASHOUT_LOG.md`. The top-bar button and its grid are `frontend/src/ui/weather-button.ts` and `weather-picker.ts`; the engine's half of Local is `backend/app/engine/weather.py` |
| `frontend/src/styles/` | the family's vendored Studio Dark sheets unchanged, and Format's `ft-*.css` |

## Zero flash, zero shift

- Build elements once; update with `setText` and `setAttr` (they skip writes that change nothing) and toggle `hidden` only when it differs.
- Keyed lists: reuse rows by id, move them with `insertBefore` only when out of place.
- Reserve space for anything that appears later (fixed boxes, `visibility: hidden` slots).
- Swap content only when the new one is ready: iframes double-buffer, browser frames decode off screen first.
- The sidebar holds row moves until the person's next input, so rows never jump under a reader.
- Layout attributes are set before first paint in `index.html`.

## Styles

Colours, spacing, radii and z-index come from tokens (`tokens.css`, `ft-tokens.css`). z-index uses only `--z-*` tokens. Scrollbars are hidden by the family's `scrollbars.css` while everything still scrolls. Narrow windows (760 px or less) turn the sidebar into a drawer and the side track into an overlay.

## Adding a pane or view

Add its class in `frontend/src/ui/`, mount it from `app.ts`, add its CSS (display rules keyed on the `data-ft-*` attribute), a palette entry and a command in `frontend/src/ui/app-menu.ts` (with its keys, if it has a shortcut, and its place in a menu; the keyboard handler, the menus and the shortcuts sheet read the registry). Record the reasoning in `frontend/HASHOUT_LOG.md`.

## Adding a kind of weather

Extend `Basic` in `scene.ts` (`settle`, `still`, `step`, `paintBack`, `paintFront`; arriving, leaving and the level are done for you), add it to `SCENES` in `layer.ts`, to `WEATHERS` in `choice.ts` with an icon and four level names, to `SHOWS` in `clearing.ts` and, if Auto may pick it, to `ODDS` in `season.ts`; the button, the grid, the menu, the palette and Settings read those lists. Give its tile a `data-pick` colour in `ft-weather.css` and a dozen greetings in `greetings/weather.ts`. A scene that draws nothing in front returns `onlyWhile(false)` from `frontDue`, and one with solid things in it multiplies their alpha by `beside(x)`, which keeps the text column of an open chat quiet. Colours come from the `--ft-` weather tokens in `ft-tokens.css` through `paint.ink`, with values for light themes. Follow `air` for wind and clearing. `still` must leave a scene that reads well in one frame, for reduced motion. Nothing may flash.

On Android the window reads `window.__FORM_PLATFORM__` before its first script (`frontend/src/ui/android.ts`) and picks the desktop, tablet or phone layout, keeping the full menu row on each; see [[Android]].

Related: [[Architecture]] · [[Engine]] · [[User-Manual]]
