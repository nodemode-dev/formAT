# HASHOUT_LOG · frontend · weather in chats

The reasons behind `frontend/src/weather/` from v0.47.0 on, beside the code they are about. The first entries, from 0.46.0 (two canvases, cost, positions, how snow lies, sweeping, reduced motion), are in `frontend/HASHOUT_LOG.md` under `src/weather`. Source files stay comment-free; read the entry for a file before changing it.

```
weather/
├── choice.ts       what was chosen, what falls now, the names, the event
├── season.ts       Auto: a pick by season, hour and seed
├── local.ts        Local: the window's copy of the engine's answer
├── keeper.ts       the one timer: when Auto turns, when Local asks
├── scene.ts        Scene, Basic, Stage, Paint, Pointer, Air, and FORCE for the four levels
├── layer.ts        WeatherLayer: two canvases, sizes, pointer, frame loop, colours
├── mood.ts         wind and clearing, from the work the window hears about
├── clearing.ts     the rainbow and the sunbeams
├── tint.ts         a CSS colour as numbers
├── snow.ts         flakes, sweeping, snowballs
├── drift.ts        settled snow as a row of heights
├── snowman.ts      stacked balls, dressed one thing at a time
├── tracks.ts       prints across fresh snow, and who made them
├── icicles.ts      ice under the message box
├── hail.ts         stones that bounce, roll and melt
├── rain.ts         drops, splashes, run-off
├── pool.ts         the water at the bottom: waves, swell, light
├── boat.ts         paper boats and their passengers
├── thunder.ts      clouds and the slow glow, on top of rain
├── fog.ts          mist, beads, drifting banks
├── pane.ts         the glass: what is misted, what was wiped
├── leaves.ts       five kinds of leaf
├── litter.ts       tumbling, piling and scattering, for leaves and petals
├── blossom.ts      petals on a pond
├── bough.ts        the branch in the corner
├── fireflies.ts    lights, company, grass
├── ducks.ts        a duck and her ducklings, on the rain's pool
├── koi.ts          fish under the blossom's water
├── hedgehog.ts     a visitor on the leaves
├── frog.ts         a visitor in the fireflies' grass
├── stars.ts        stars, shared by four scenes
├── land.ts         hills and pines along the bottom
├── aurora.ts       northern lights
├── night.ts        the moon, constellations, shooting stars
├── lanterns.ts     paper lanterns over water
├── campfire.ts     fire, embers and the marshmallow
├── meadow.ts       grass, flowers, seeds, butterflies
├── desert.ts       dunes, sand, tumbleweed
├── sea.ts          fish, jellyfish, bubbles, kelp
└── bubbles.ts      soap bubbles
```

---

## The parts every scene shares

### src/weather/scene.ts · Basic
- refers-to: src/weather/scene.ts `Basic`, `Air`, `Paint.ink`
- kind: rationale
- logged: 0.47.0 · 2026-12-23

Six scenes would each have repeated arriving, leaving, the level and drawing less on a slow computer. `Basic` holds that; `settle(first)` is called whenever the size, the level or the share changes. Snow and rain are older and keep their own. A scene reads its colours by token name through `paint.ink`, which remembers them until the theme or the size changes, so a new scene adds tokens and no fields.

### src/weather/pool.ts · one body of water
- refers-to: src/weather/pool.ts `at`, `slope`, `poke`, `heave`, `shine`
- kind: rationale
- logged: 0.47.0 · 2026-12-23

The rain's water moved out of `rain.ts` so that a boat can ask how high it is and how steep, petals can ride it and the storm can light its edge. `poke` is a drop's dent, `heave` a wide swell under a hand.

### src/weather/layer.ts · at most three scenes leave at once
- refers-to: src/weather/layer.ts `MAX_LEAVING`
- kind: rationale
- logged: 0.47.0 · 2026-12-23

The grid stays open while a person tries things out, so scenes can be left faster than they fade. The oldest goes at once when a fourth would leave.

### src/weather/choice.ts · no Local on Android
- refers-to: src/weather/choice.ts `EVERY`, `MODES`
- kind: rationale
- logged: 0.47.0 · 2026-12-23

MET Norway's terms want mobile apps to ask through a proxy. FormAT on Android runs its own engine and would ask directly, so Local is left out there. A phone paired with a computer keeps it, because the computer asks.

---

## Which weather

### src/weather/choice.ts · the choice and the sky are two things
- refers-to: src/weather/choice.ts `readChoice`, `setChoice`, `readSky`, `tellSky`, `sayChoice`
- kind: rationale
- logged: 0.47.0 · 2026-12-23

`format.weather` holds the choice: a weather, `auto` or `local`. `readSky` and `readWeather` still give the weather that is falling now, so the layer and the greetings did not change. Keys and old values are those of 0.46.0; a value nobody knows reads as Off, which is also what 0.46.0 makes of `auto`. The choice stays a preference of one window (see the 0.46.0 entry); only the place is in the engine, because the engine is what asks. A paired phone has its own choice and shares the place. `setWeather` became `setChoice`, and `skyLabel` takes no argument now.

### src/weather/season.ts · Auto
- refers-to: src/weather/season.ts `pickFor`, `climateOf`, `ODDS`, `PARTS`
- kind: explainer
- logged: 0.47.0 · 2026-12-23

A pick is a hash of the date, the part of the day and `format.weatherSeed` (made once, in localStorage), so a reload and every window of the origin agree without talking to each other. Parts end at 9, 13, 17, 21 and 5, so a pick holds four hours, or the whole night; hours before 5 belong to the evening before. The climate comes from the time zone's name: lists of southern and warm zones, everything else is northern. Warm means between the tropics, plus low zones up to about 29 degrees where snow would be silly (Gulf states, Karachi, Taipei, Nassau). Checked against the latitudes in zone.tab: the only differences are 12 zones put in warm on purpose, Windhoek (22.6 south, has a winter), and Pitcairn.

### src/weather/keeper.ts and src/weather/local.ts · when anything is asked
- refers-to: src/weather/keeper.ts `check`, `askAgain`; src/weather/local.ts `ask`, `due`
- kind: rationale
- logged: 0.47.0 · 2026-12-23

There is one timer, and none while the window is hidden or a plain weather is chosen. Auto wakes at the end of its part of the day (at most every 20 minutes, so a computer that slept catches up) and tells the scenes, which cross over as for any other change. Local asks the engine about once an hour plus up to 6 minutes at random, because MET Norway asks clients not to come all at once. `askAgain` waits for a question already under way, so a new place never shows the old place's answer. With no place there is no timer.

### src/ui/weather-picker.ts · focus and choice are apart
- refers-to: src/ui/weather-picker.ts `key`, `beside`, `describe`, `tab`
- kind: rationale
- logged: 0.47.0 · 2026-12-23

Arrow keys move the focus and Enter or Space chooses, unlike a plain radio group. If arrows chose, holding one down would start a scene per key repeat, each of which needs over a second to leave, and passing over Local would ask for a forecast. Up and Down go to the nearest tile of the next row by position, so rows of three and four work, and Down from the last row reaches the levels. The line's first row (name, credit, place button) and its text have fixed places and room for two lines, and a level's label fills its button, because a hover or an answer from the engine is not input to the browser and anything that moved counted as layout shift. The place button waits until the engine has said whether there is a place. A dot marks the tile that falls while Auto or Local is chosen.

### src/ui/place-field.ts · the town field
- refers-to: src/ui/place-field.ts `look`, `fill`, `take`, `close`, `hide`
- kind: warning-context
- logged: 0.47.0 · 2026-12-23

Towns show while typing, because the list is in the engine and nothing leaves the computer. The list lies over the page in `#overlay-root`, so it moves nothing. Answers carry a number, and only the last question's answer counts. `hide` only takes the list away; `close` also cancels what is still to be asked. An empty answer must use `hide`: with `close`, the answer to a first letter threw away the search for the word typed after it, about one time in thirty on a busy computer. Enter before the answer is there takes the best match once it comes. Leaving the field, or Escape, puts the chosen place's name back.

### src/styles/ft-weather.css · the button
- refers-to: src/styles/ft-weather.css `.ft-weather-toggle`; src/ui/weather-button.ts `show`
- kind: explainer
- logged: 0.47.0 · 2026-12-23

All icons lie on top of each other and one is shown, so the size never changes. Off shows the snowflake as before; Auto or Local with nothing falling shows its own icon. Under 900 px the button is hidden, and the picker opens from the palette or View in the top right corner.

---

## Hail, wind and clear skies

### src/weather/hail.ts · one kind of stone from the sky to the ground
- refers-to: src/weather/hail.ts `move`, `box`, `meet`, `clash`, `knock`
- kind: explainer
- logged: 0.47.0 · 2026-12-23

A near stone is the same body from the moment it falls until it melts: gravity against a terminal speed, a rounded message box and a floor to hit, and other stones to knock. It is stepped at most 8.5 ms at a time so a fast stone cannot pass through the box. The first two bounces return more than the later ones (about 67, 17 and 3 px for one middling stone), and a random share of each hard hit goes sideways and into spin, which is what makes round bodies behave like lumpy ones. Stones are kept sorted by x, so each only looks at its neighbours. One that lies still falls asleep and costs nothing until it is touched. Far stones are short dashes without any of this.

### src/weather/hail.ts · low places
- refers-to: src/weather/hail.ts `dip`, `hollow`, `most`, `melt`
- kind: rationale
- logged: 0.47.0 · 2026-12-23

The floor the stones lie on dips a few px below the window's bottom edge in places. Nothing is drawn there; stones roll into the dips and the lowest ones are partly cut off, so heaps form without stones that seem to float. On the message box a very slight pull toward the ends lets stones roll off. Each stone lies 6 to 17 seconds and then melts, and melts faster the closer the count comes to `most`. In new chats 3 in 10 pass behind the box, so the ground below it is not bare.

### src/weather/hail.ts · what may be in front
- refers-to: src/weather/hail.ts `front`, `box`, `settle`
- kind: warning-context
- logged: 0.47.0 · 2026-12-23

Only stones that touch something are painted on the front canvas, and in an open chat only the lowest 13 px of them above the box. Everything in the air, chips included, is behind the conversation. In an open chat the box's sides reach down to the floor: without that, wind and pushing drove small stones under the row below the box and over its text (found in a 90 second run, 0 after the change).

### src/weather/hail.ts · drawing a stone
- refers-to: src/weather/hail.ts `quarry`, `grind`
- kind: explainer
- logged: 0.47.0 · 2026-12-23

The light must stay at the upper left while the stone turns, so a stone cannot be one picture that is rotated. There are 7 shapes in 24 turns and 3 sizes, each worked out pixel by pixel the first time it is needed and kept until the theme or the screen's pixel ratio changes.

### src/weather/mood.ts · counting what is really at work
- refers-to: src/weather/mood.ts `Mood`, `count`, `heard`, `read`
- kind: rationale
- logged: 0.47.0 · 2026-12-23

It listens to events the window already gets and to `state.running` and `state.waiting`; it asks the engine nothing and has no timer. A running chat counts as one, or as many as it has sub-agents at work, less what waits for the person. A sub-agent counts once the engine says it runs or its first step arrives (the Claude Code route may send no status), not when it is only named. Over the API the engine runs a reply's sub-agents one after another (`chat._run`), so such a reply never counts as more than one. One is a hint (0.06), two 0.3, five 1. Programs in the terminal are not counted: the window cannot know what they do.

### src/weather/mood.ts, layer.ts · when the sky clears
- refers-to: src/weather/mood.ts `ended`, `clearUp`, `breathe`, `watch`, `rest`; src/weather/layer.ts `tick`
- kind: rationale
- logged: 0.47.0 · 2026-12-23

A finished reply, summary or scheduled run clears the sky if its status is done without an error and it worked 60 seconds or more; time spent waiting for an approval or an answer is taken off. Up 2 s, 8 s clear, down 5 s. A second job adds time from where the sky is, so it never restarts. A job that ends while nothing is drawn (weather off, window hidden, another page, reduced motion) is ignored instead of being shown late. The values move only inside the layer's own frames.

### src/weather/clearing.ts · rainbow and sunbeams
- refers-to: src/weather/clearing.ts `veil`, `weave`, `bow`, `beams`
- kind: explainer
- logged: 0.47.0 · 2026-12-23

Each is two soft pictures at a fifth of the size, stretched over the chat and slowly traded for one another, so the light seems to shift. They are worked out in slices of 1.5 ms a frame as the sky starts to clear, and shown only when ready: in one go they took about 40 ms, a visible hitch. They are dropped when the sky closes. The layer paints them after the leaving scenes and before the current one.

---

## Rain, boats and thunder

### src/weather/boat.ts · a folded shape, not a picture
- refers-to: src/weather/boat.ts `SHAPE`, `FACES`, `NORMALS`, `hull`, `project`
- kind: explainer
- logged: 0.47.0 · 2026-12-23

The boat is thirteen points and twelve faces turned around its own mast and drawn flat, so spinning it really shows the other side, and each face is lit by its angle to the same upper left light as the snow. Drawing order needs no sorting: the hull faces that look away, then the sail, then the hull faces that look at you, because the sail stands inside a rounded hull. It is painted before the pool, so the pool's own half clear water covers what is under the waterline.

### src/weather/boat.ts · weight, water and sinking
- refers-to: src/weather/boat.ts `sail`, `nudge`, `struck`, `founder`, `fly`
- kind: explainer
- logged: 0.47.0 · 2026-12-23

Height and tilt follow the pool through two damped springs, which is the lag that reads as weight. `wet` runs from 0 to 1: drops alone take it to 0.28, waves over the rim, a tilt past about 35 degrees and a hard push beside it add more, a calm boat dries slowly, and past 0.82 it can no longer be saved. At 1 it sinks. In the heaviest rain a boat can go down without being touched. The ladybird sleeps through rain, and wakes only when the pointer rocked the boat within the last 1.4 seconds or the boat is filling up. It flies on the back canvas, so it passes behind text.

### src/weather/boat.ts · passing under the message box
- refers-to: src/weather/boat.ts `size`, `stoop`, `keep`
- kind: rationale
- logged: 0.47.0 · 2026-12-23

In an open chat there are about 12 px under the message box, too low for any boat worth looking at. So the boat sails at a small size in the margins, folds its sail and lowers its ends just before the box, and opens again after. `keep` clips the box's whole rectangle away as well, so nothing can be drawn over the box or its controls whatever the waves do. With less than 10 px of room no boat comes.

### src/weather/thunder.ts · lightning that cannot flash
- refers-to: src/weather/thunder.ts `LIMIT`, `LEAST`, `SHARE`, `towards`, `burn`, `swell`, `storm`
- kind: warning-context
- logged: 0.47.0 · 2026-12-23

Flashing light can cause seizures. A flash that counts under WCAG 2.3.1 needs opposing changes of 10 percent or more of relative luminance, more than three in a second. Here no pixel reaches 10 percent even once: before a glow starts, `burn` works out the colour under every pixel of it and solves how much light may be added, with `LIMIT` 0.08 as the most. In an open chat the most is 0.044. A glow rises over 460 to 700 ms, falls over 1.3 to 2 s, and at least `LEAST` 6 s of rest follow it. It is an ellipse of at most 11 percent of the chat area that fades to nothing at its rim. If the level changes while one is up it fades out, and a theme change drops it, because it was solved for other colours. Do not raise `LIMIT` to 0.1, do not shorten `rise`, and do not add a second pulse. A thin branch of lightning was tried and left out: at a brightness this limit allows it looked like a hair on the screen.

### src/weather/thunder.ts · clouds
- refers-to: src/weather/thunder.ts `grow`, `billow`, `murmur`, `work`, `gather`, `tint`, `zoom`
- kind: explainer
- logged: 0.47.0 · 2026-12-23

Three rows of cloud, far to near, are made once from round bumps and soft noise. Light runs down from the upper left through each row and gets weaker with the cloud it has passed, which is what makes tops bright and bellies dark. Making them takes 130 to 300 ms of work, so `work` does 1.6 ms of it a frame and the bank fades in when it is done. The rows are kept as cover and light, not colours, so a theme change only colours them again. `gather` puts them together at half size about 15 times a second and one picture is drawn a frame. Clouds are drawn smaller when they hang higher, so `Far away` looks far away. In an open chat they are 52 percent solid in the dark theme and 26 percent in the light one, because muted text loses contrast on them.

### src/weather/rain.ts · wind and clearing
- refers-to: src/weather/rain.ts `breeze`, `clear`, `again`
- kind: explainer
- logged: 0.47.0 · 2026-12-23

While the sky clears a drop that lands starts its next fall 2200 to 6000 px up instead of just above the window, so rain thins in one fall and comes back by itself over a few seconds with nothing to switch back on. Drops that high do not drift, or the wind would empty the right side.

---

## Leaves and blossom

### src/weather/litter.ts · a leaf turns in space
- refers-to: src/weather/litter.ts `Sheet.draw`, `SHADES`, `LIGHT`
- kind: explainer
- logged: 0.47.0 · 2026-12-23

A leaf is a flat drawing with three angles (its own turn, its tilt, its bank) and a crease along the midrib. The two halves are drawn apart, each through its own flattened rotation, so a leaf seen from the side is a narrow V instead of a line, and each half catches the light from the upper left for itself. The sign of the flattened area says whether the top or the underside shows. Light is picked from six shades that are drawn once into one sheet, for both sides of every row; the sheet is redrawn only when the colours, the size or the pixel ratio change. Near edge-on the tilt is held at a small minimum, because a one-pixel dash read as a glitch.

### src/weather/litter.ts · the pile is real leaves on a row of heights
- refers-to: src/weather/litter.ts `Heap.bed`, `restack`, `floor`, `add`, `catches`, `trim`, `sag`
- kind: explainer
- logged: 0.47.0 · 2026-12-23

`items` is the pile from bottom to top. `restack` lays them again in that order over one height every 4 px, so whatever is taken out, the rest sinks by itself. A leaf thickens the pile more where `lump` is high, which makes hills without steering any leaf. A top leaf on a slope over `REPOSE` slides, and off the open ends of the message box it falls. A leaf that comes in sideways below the surface goes into the pile at its own height; when every leaf was put on top, a hard swipe built towers. A pile over its count or over the height for that spot marks its oldest leaves, which shrink and fade in under two seconds.

### src/weather/litter.ts · what is repainted
- refers-to: src/weather/litter.ts `Heap.paint`, `renew`, `mark`, `BAND`, `SAG`, `lit`
- kind: warning-context
- logged: 0.47.0 · 2026-12-23

Leaves at rest live in one off-screen page per pile; only moving ones are drawn each frame. A change marks 48 px bands, and only those are redrawn, with a clip. For that to leave no seam, a leaf at rest must be redrawn exactly as it was, so its shade (`lit`) and place change only together with a mark. At most four marked bands are redrawn in one frame and the rest wait their turn (`AT_ONCE`, `turn`); all of them at once cost up to 18 ms at the heaviest level. Leaves that have just come to rest are the exception, because they stop being drawn live in that same frame. Fading, sinking and wind work about six times a second. After a sweep everything is drawn live for about a second. Compared on a settled pile, a banded repaint and a full one differed by at most 29 of 255 in single pixels.

### src/weather/litter.ts · wind and the pointer's wake
- refers-to: src/weather/litter.ts `Breeze.step`, `shed`, `carry`, `Heap.brush`, `Heap.blow`
- kind: explainer
- logged: 0.47.0 · 2026-12-23

The wind has one direction per visit. Every 8 to 16 seconds, sooner when it is lively, a gust crosses the window and lifts or rustles only what lies on top as it passes. A fast pointer leaves eddies that turn left and right by turns every 64 px; they are what makes a swept cloud curl. How much of a pile a swipe takes depends on its speed and on how deep a leaf lies; under that it only rustles. Kicked leaves go to the back canvas, so they never fly over text. Drag grows with speed, which keeps a hard swipe on the screen.

### src/weather/leaves.ts · an open chat
- refers-to: src/weather/leaves.ts `settle`, `SMALL`, `WING`
- kind: rationale
- logged: 0.47.0 · 2026-12-23

Leaves are 58 percent of their size and dimmer, the layer on the message box is low, and the ground pile has no room under the message box, only in the side margins. Going from a new chat to an open one, what no longer has room is let go as falling leaves behind the conversation. The ground reaches 44 px past both sides of the window so nothing collects against an edge.

### src/weather/blossom.ts · a pond, not a cross-section
- refers-to: src/weather/blossom.ts `line`, `float`, `gather`, `board`
- kind: explainer
- logged: 0.47.0 · 2026-12-23

Each petal lands at its own distance: `near` puts it between the far edge (the pool's line) and the bottom of the window, larger and less flattened toward the viewer. That is what makes the band read as water seen from the bank. Petals within 62 px pull together until they touch and take on each other's speed, which makes the rafts. They live 34 to 74 seconds; over the limit the oldest go first.

### src/weather/blossom.ts · waves carry petals
- refers-to: src/weather/blossom.ts `wade`, `float`; src/weather/pool.ts `heave`
- kind: rationale
- logged: 0.47.0 · 2026-12-23

The rain's `wade` pushes single cells, which is right for splashes but looked ragged on still water, so the pond uses `heave`: up ahead of the pointer, down behind it, over about 30 px. A petal is moved by slope times the speed at which the water rises; that product points the way the wave travels, whichever way that is, so no wave needs to be tracked.

### src/weather/bough.ts · the branch
- refers-to: src/weather/bough.ts `bend`, `step`, `LIMBS`, `CLUSTERS`
- kind: rationale
- logged: 0.47.0 · 2026-12-23

Drawn by us as six limbs and seventeen clusters, on a new chat only and only where the chat area is over 620 by 480 px. It sits on the back canvas. Every point moves by the same small field, which grows with distance from the corner, so the whole branch gives instead of turning like a card. Brushing it or a gust adds sway; brushing it at more than a slow pace shakes a few petals loose. It is fully opaque: with some transparency the stems showed through the flowers.

---

## Fog and fireflies

### src/weather/pane.ts · the misted glass
- refers-to: src/weather/pane.ts `droplets`, `dye`, `ease`, `paint`, `draw`
- kind: explainer
- logged: 0.47.0 · 2026-12-23

The mist is one picture, one cell per CSS pixel up to 1.15 million cells, made from three things: a coarse coverage grid (one value every 8 cells), a droplet texture that repeats every 512 cells, and what has been wiped. A table of 256 by 256 values turns coverage and droplet into alpha, so thin mist breaks up into single droplets instead of fading like a vignette. A grey gradient was the first try and looked like one.

### src/weather/pane.ts · cost
- refers-to: src/weather/pane.ts `pass`, `age`, `show`, `PIECE`; src/weather/fog.ts `frontDue`
- kind: warning-context
- logged: 0.47.0 · 2026-12-23

The whole picture is redone a few rows per frame (44 frames when calm, 9 while the mist moves in) and shown when the last row is done, so no seam travels through it. A stroke redoes only its own rectangle. The picture lives in 256 px pieces: with one large canvas every small write after a draw copied all 4 MB, which was 3.7 ms a frame while drawing; with pieces it is 0.6. Pieces are drawn on whole device pixels (`snap`), otherwise a thin line shows between them at a zoomed interface size. Pieces with no mist are skipped. Do not go back to one canvas.

### src/weather/pane.ts · how a stroke stays and goes
- refers-to: src/weather/pane.ts `wipe`, `inset`, `paint`, `hold`, `creep`
- kind: explainer
- logged: 0.47.0 · 2026-12-23

Every wiped cell keeps its distance to the edge of the stroke and the moment it was wiped. After `hold` (about 25, 21, 18 and 16 seconds for the four levels) a line moves inward from the edge over `creep` (about 15, 12, 10 and 8 seconds), a little uneven from cell to cell. Keeping the distance instead of an alpha is what keeps edges sharp and lets strokes that cross join up. Outside the edge a thin band is darker (wet) with a broken bright line of water; both fade with the mist, so a stroke that leaves the mist ends softly.

### src/weather/fog.ts · where mist may be
- refers-to: src/weather/fog.ts `hush`, `reach`
- kind: rationale
- logged: 0.47.0 · 2026-12-23

`quiet` is the area that stays clear: greeting and message box on a new chat, the whole column from top to bottom in an open chat. Coverage is zero inside it at every level, not just thin. Outside, three layers of slow noise push the edge in and out, and corners get more than the middle of a side; a plain distance made two flat slabs with a straight edge beside the conversation. When a chat opens, `quiet` glides to its new place in about a second, so nothing jumps. In a narrow window the column fills the chat and there is almost no mist, which is meant.

### src/weather/fog.ts · lifting the finger
- refers-to: src/weather/fog.ts `finger`, `press`, `LIFTED`
- kind: rationale
- logged: 0.47.0 · 2026-12-23

A mouse cannot be lifted off the glass, so speed does it: from 1900 px a second the finger presses less, at 3300 it does not touch. Fast everyday moves across the chat leave the mist alone, and a flick starts a new letter. Points are joined by curves through their midpoints, so quick drawing has no corners.

### src/weather/fog.ts · beads
- refers-to: src/weather/fog.ts `rub`, `spill`, `water`
- kind: explainer
- logged: 0.47.0 · 2026-12-23

Water follows the finger: sideways movement leaves beads along the lower edge, downward movement carries water that is dropped where the finger turns up again (the point of a heart). A bead grows, takes in its neighbours, and past about 3.4 px radius it runs, sometimes sticking for a moment, wiping its own track and leaving small drops. Where there is no mist it dries up within about a second, so none crosses the message box or the text. At most 110 beads. Now and then one starts by itself in a margin.

### src/weather/fireflies.ts · the blink
- refers-to: src/weather/fireflies.ts `wink`, `shine`, `close`
- kind: rationale
- logged: 0.47.0 · 2026-12-23

Each light rises in a third to half a second, fades over 1.5 to 2.7 seconds and pauses, with new times every round, so no two keep step. The shortest possible round is about 2.2 seconds, for one beside a resting pointer: do not shorten these. A light climbs a little while it is lit, as some real ones do.

### src/weather/fireflies.ts · company
- refers-to: src/weather/fireflies.ts `lure`, `CURIOUS`, `part`, `offer`, `gather`
- kind: explainer
- logged: 0.47.0 · 2026-12-23

After the pointer has rested for about half a second, up to 34 of them come and circle at 46 to 112 px and keep apart from each other; without the limit the highest level emptied the rest of the window into one ball. Fast movement within 170 px scatters them. Two to five sit on the message box or on a blade of grass. The seated one's body is on the front canvas, on the top edge; its glow is behind the box, and only a thin strip of light lies on the border. With `air.clear` they form a ring around the greeting and the message box, or around the middle of an open chat.

### src/weather/fireflies.ts · light theme
- refers-to: src/styles/ft-tokens.css `--ft-firefly`, `--ft-firefly-core`
- kind: rationale
- logged: 0.47.0 · 2026-12-23

A bright core disappears on white, so in the light theme the core is darker than the halo and both are gold.

---

## Snowmen, tracks and icicles

### src/weather/snowman.ts · how a snowman is built without a click
- refers-to: src/weather/snow.ts `climb`, `start`, `meet`, `touch`, `carry`, `guide`, `light`, `fits`; src/weather/snowman.ts `add`, `balance`
- kind: explainer
- logged: 0.47.0 · 2026-12-23

The canvases take no clicks, so there are three ways, all with the pointer only. Push a ball against a resting one: the smaller hops on top, and a mover up to 12 percent larger still counts as the smaller. A larger ball kept pressed against a smaller one for a quarter of a second lets the smaller one hop up. Dip straight down into a ball and move up: it rides on the pointer (`hand`), and it is let go when held still over a bigger ball or a snowman for 0.22 s, when the pointer drops fast, rises too far (250 px on a new chat, 90 px in an open one) or after 6 s. A ball in the air is steered toward a ball it could land on (`guide`), so one rolled off the message box lands on one below it. Mostly vertical movement inside a ball no longer pushes it sideways, otherwise nobody could get under it. `balance` sorts the upper balls and eases their sizes into good proportions, so any two or three balls make a figure that stands well.

### src/weather/snowman.ts · wobble, topple and what is left
- refers-to: src/weather/snowman.ts `brush`, `shove`, `tips`, `scatter`, `Bits`; src/weather/snow.ts `topple`
- kind: explainer
- logged: 0.47.0 · 2026-12-23

The figure is a damped spring in one angle. A pass slower than 480 px/s does nothing; faster ones push it in proportion, and past 0.5 rad it goes over. Hit only on the head, only the head comes off and the rest grows a new face; a gentle fall leaves the lowest ball to build on again. For 1.5 s after a ball hops up the pointer cannot shove it, because the hand that pushed the ball is still moving through. Falling balls are ordinary balls marked `doomed`: they break when they land and do not count toward the five loose ones. Hat, scarf, nose, arms and coal fly as `Bits` (26 at most), lie on the snow for about 5 s and sink.

### src/weather/snow.ts · where a snowman may stand
- refers-to: src/weather/snow.ts `stand`, `spot`, `MARGIN`, `STANDS`
- kind: rationale
- logged: 0.47.0 · 2026-12-23

Two at most on a new chat, one in an open chat. Under the message box its height is limited to the room below the buttons; on the box to 196 px, 84 px with a project chip. In an open chat it only stands in a side margin of 74 px or more, scaled to a 17 px base, never on the box, because the conversation is right above it. When there is no room it is `away` (kept, not drawn) and comes back when there is, so sending a message or opening a panel does not cost anyone their snowman. On the ground it is painted on the back canvas, which repaints every frame anyway, so a waving scarf costs no front repaint and it can never cover text; the drift in front hides its foot. On the message box it is painted in front, every second frame.

### src/weather/tracks.ts · prints on snow seen from the side
- refers-to: src/weather/tracks.ts `pace`, `press`, `paintFront`, `begin`, `level`
- kind: explainer
- logged: 0.47.0 · 2026-12-23

The front of the drift is read as a slope toward the person, so prints are flattened marks just under the crest that follow its tilt, the far foot higher than the near one. Prints right at the crest also bite a small notch out of it (`destination-out`); carving the heights did not last, `settle` smooths a 3 px dent within a second. `source-atop` keeps marks on the snow. Each animal has its own rhythm: fox in one line, cat in short steps with pauses, bird in paired hops that end in two wing marks, rabbit in groups of four. A print remembers the height it was made at and goes when the snow there drops by 4.5 px, which covers sweeping, rolling balls and falls without any of them knowing about tracks. The first walk comes 20 to 40 s after the ground is half full, then every 60 to 120 s. About a quarter of the ground walks of rabbit, fox and cat go over the ridge, and the animal looks out for two or three seconds; it ducks when the pointer comes within 120 px. A pointer near the walker makes it hurry.

### src/weather/icicles.ts · where icicles may hang
- refers-to: src/weather/icicles.ts `place`, `seed`
- kind: warning-context
- logged: 0.47.0 · 2026-12-23

They hang from `.ft-composer-box`, over the buttons row. `place` reads the rectangles of the controls and of the notice's text (only when the layout is measured, never per frame): over a control an icicle stays shorter than the gap above it, between controls it may reach 52 px. They are painted on the back canvas, behind the row, so text and buttons stay readable even if a name grows before the next measure. A `ResizeObserver` on the row measures again when the model name or notice changes and is closed when the scene leaves. None in an open chat, there is no room under the row.

### src/weather/snow.ts · wind and a clearing sky
- refers-to: src/weather/snow.ts `fall`, `step`; src/weather/mood.ts `air`
- kind: explainer
- logged: 0.47.0 · 2026-12-23

`air.wind` adds a gusty push to the left, up to about 45 percent more fall speed, and lifts the scarves. While `air.clear` is up, up to 93 percent of the flakes shrink away and stay parked, drifts and icicles almost stop growing, and flakes come back one by one afterwards so no curtain falls.

### src/weather/snowman.ts · sprites
- refers-to: src/weather/snowman.ts `Sprite`, `dots`, `sharp`
- kind: rationale
- logged: 0.47.0 · 2026-12-23

Balls of a snowman, hat, scarf band and prints are drawn once to a small canvas and reused; the key holds a rounded radius, so easing sizes does not redraw them every frame. Cloth, carrot and fur are shaded with the same stipple as the snow (`dots`, one tile per colour and paint).


---

## The second eight, and the visitors

### src/weather/scene.ts · onlyWhile and beside
- refers-to: src/weather/scene.ts `onlyWhile`, `beside`; src/weather/layer.ts `tick`
- kind: rationale
- logged: 0.48.0 · 2026-12-23

Clearing the front canvas makes the browser upload it again, which on a large screen costs more than most scenes draw. Six of the new scenes have nothing in front, so `frontDue` is `onlyWhile(false)`: painted while the scene arrives, then left alone. `layer.ts` paints once more in the frame after the last leaving scene has gone, or a faint rest of it would stay. `beside(x)` is 1 on a new chat and in the side margins of an open one, and drops to 0.24 over the text column: a lit lantern or a school of fish behind white text made it unreadable.

### src/weather/aurora.ts · curtains out of columns
- refers-to: src/weather/aurora.ts `weave`, `DYES`, `push`, `charge`
- kind: explainer
- logged: 0.48.0 · 2026-12-23

Each curtain is a row of one-pixel-wide pictures of a ray, drawn on a canvas a fifth of the size and scaled up, which blurs it for free. The row is folded by moving x with a few slow waves, so rays pile up where it turns, as in the sky. A ray is as wide as the step to the next one; with a fixed width, stretched folds showed black bars. A sweep of the pointer pushes the columns (`push`, a chain of springs) and lights them (`charge`, gone after a few seconds). Every change of light takes a second or more: nothing here may flash.

### src/weather/night.ts · the moon and the figures
- refers-to: src/weather/night.ts `moonAge`, `rise`, `FIGURES`, `join`
- kind: explainer
- logged: 0.48.0 · 2026-12-23

The phase is counted from the new moon of 6 January 2000, 18:14 UTC, in months of 29.530588853 days; that is a mean month, so it can be about half a day off, which cannot be seen at this size. The lit part is the northern view. The three figures are drawn from their shape as people know it, not from coordinates, and stay where the greeting and the message box are not. Lines the person draws join the nearest star within 22 px and last eleven seconds.

### src/weather/campfire.ts · fire without flicker
- refers-to: src/weather/campfire.ts `blaze`, `burn`, `roast`, `haze`
- kind: warning-context
- logged: 0.48.0 · 2026-12-23

Flames are three layers of the same five tongues, whose tips sway; soft sprites alone looked like a blur. Brightness hardly changes (the glow breathes by ten percent over seconds), because a real fire's flicker is exactly what must not happen here. The glow is made with noise in its alpha, or light themes show rings. The marshmallow appears when the pointer is within 1.75 fire sizes and below the message box; it toasts by nearness, is golden after about 7 s close by, burnt after 15 s, and new after 5 s away. In an open chat the fire is small and stands in the left margin, or is left out when the margin is too narrow.

### src/weather/desert.ts · drawing in sand
- refers-to: src/weather/desert.ts `dig`, `dent`
- kind: explainer
- logged: 0.48.0 · 2026-12-23

The front dune is a base line plus dents. A stroke lowers the dents to the pointer's depth and pushes a third of that sand ahead as a ridge; bends sharper than sand can hold flow out, and the wind fills the rest at a speed that follows how hard it blows.

### src/weather/sea.ts, meadow.ts, lanterns.ts, bubbles.ts · what makes room
- refers-to: src/weather/sea.ts `swim`, `fizz`; src/weather/lanterns.ts `step`; src/weather/meadow.ts `perched`; src/weather/bubbles.ts `bump`
- kind: explainer
- logged: 0.48.0 · 2026-12-23

Everything solid knows the message box. Fish swim around it, bubbles in the sea gather under it and slide out at the nearer end, soap bubbles bounce off it, near lanterns slip out from under it, and jellyfish drift out of its way. A butterfly is only painted in front once it is at the box's top edge, so it never crosses what is being typed. Fish follow a point on a slow curve with a place of their own in the school, which looks like flocking and costs nothing per pair.

### Ducks, koi, hedgehog, frog
- refers-to: src/weather/ducks.ts, koi.ts, hedgehog.ts, frog.ts
- kind: explainer
- logged: 0.48.0 · 2026-12-23

Only on a new chat, where there is room below the message box. Ducks and the hedgehog come now and then and leave; koi and the frog stay. Each follows its scene's ground (`pool.at`, the pile's `top`) and has one answer to the pointer: hurry, gather or dart, curl up, hop away. The hedgehog is painted over the leaves, in front, and asks for front frames only while it is out.
