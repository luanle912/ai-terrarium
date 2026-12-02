<p align="center">
  <h1 align="center">🏢 ai-terrarium</h1>
  <p align="center">
    <strong>Watch your AI agents work in a pixel-art terrarium.</strong>
  </p>
  <p align="center">
    <a href="#-quick-start">Quick Start</a> ·
    <a href="#-features">Features</a> ·
    <a href="#%EF%B8%8F-configuration">Configuration</a> ·
    <a href="https://github.com/luanle912/ai-terrarium/releases">Releases</a>
  </p>
  <p align="center">
    <a href="https://github.com/luanle912/ai-terrarium/stargazers"><img src="https://img.shields.io/github/stars/luanle912/ai-terrarium?style=flat&color=f4b400" alt="Stars"></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="License"></a>
    <img src="https://img.shields.io/badge/node-18%2B-brightgreen" alt="Node 18+">
    <img src="https://img.shields.io/badge/dependencies-0-success" alt="Zero deps">
    <img src="https://img.shields.io/badge/claude--code-plugin-blueviolet" alt="Claude Code Plugin">
  </p>
</p>

<br>

<p align="center">
  <img src="assets/demo.gif" alt="ai-terrarium — a busy pixel-art office on a sky island: agents at their desks with live speech bubbles" width="720">
  <br>
  <sub>Simulation mode (⚙ → Data source) — the departments and sessions are made up</sub>
</p>

<br>

Each active **Claude Code session** becomes an animated character sitting at a desk in an isometric pixel-art office — on a floating sky island, above a sea of clouds. Day and night follow your real clock, weather changes on its own, and three office dogs roam the lawn.

---

## ⚡ Quick Start

**One command** at the Claude Code prompt:

```
/plugin install ai-terrarium --marketplace luanle912/ai-terrarium
```

Open the page with a one-time link — that's it:

```bash
node <plugin folder>/server.js open   # prints http://localhost:4317/open?t=… and opens it in your browser
```

> The server starts automatically with every new Claude Code session; its toast shows the exact command. The link
> works once, for 60 seconds, and keeps that browser signed in for 30 days. A page opened without it says how to get one.

---

## ✨ Features

### The Office

<p align="center">
  <img src="assets/island.png" alt="Floating sky island with autumn trees and block clouds" width="600">
</p>

| | Feature | Description |
|---|---------|-------------|
| 🏝️ | **Sky island** | The office sits in the middle of a hexagon island with a wavy shore and stacked stone blocks underneath: two low-poly peaks behind it with a fall into a small pool, a big lake at the bottom point with a one-pillar pavilion, lotus, duckweed, ducks and fish, a waterfall over the edge into the clouds, lamps, groves, a rest corner with a bench and a fishing spot by the lake, and small floating islands in the distance |
| 🌅 | **Day/night cycle** | Smooth lighting with cosine interpolation based on your local clock — warm dawn and dusk, stars and moon at night, desk lamps glow after dark |
| 🌦️ | **Weather** | Clear, cloudy, rain, storm, snow and fog — random every 20–40 min, or synced to the real weather of a city you choose via Open-Meteo. Rain runs down the windows, storms darken the office with lightning, snow whitens the lawn and the peaks, and a rainbow follows the rain |
| 🎄 | **Seasonal events** | Vietnamese holidays and seasons get their own event tree on the lawn — Tết mai blossoms, Christmas tree with blinking lights, Halloween pumpkins, cherry blossoms in spring, and more |
| ❄️ | **Winter and Christmas** | Winter snow lies with depth: drifts, icicles off the island's edge, snow on every roof and three different snowmen (on an island you built, the snowmen are the ones you place). From 1 to 26 December everything switches at once, from the first day: a big Christmas tree with presents (more each week) stands at the crossing of the office's corridors, the island's trees turn into snowy firs and the bushes into holly, it snows, a wreath hangs on every door, strings of lights glow on every outer wall, the kennels and the pavilion after dark, every desk gets a decoration, a red runner runs down the corridors, the pantry floor turns red and white, the windows frost over with a star in each, and the bookshelf, the pot plants and the clock are dressed too. On the back lawn stands a scale model of Saigon's Notre-Dame Cathedral, red brick with two spired towers, the white statue of Our Lady before it: dressed with a wreath, garlands, a crib, strings of lights and a star over the gable, with warm windows after dark. Everyone dresses for it too: five outfits and elf sub-agents, a scarf in the department's colour on each, and the dogs in antlers, a scarf and a sweater. Reindeer graze on the lawn, elves carry presents to a pile by the front stairs, penguins slide on the frozen lake, and all winter a polar bear and her cub live round an igloo beside the mountain, where nobody else goes near. All through the event Santa sits on his sack and his sleigh crosses the sky every few minutes, parachuting presents down. People on a break throw snowballs, roll a snowman, skate on the lake or sip hot cocoa, and some leave by sleigh, gift-wrapped, or down a chimney. |
| 🐕 | **Office dogs** | A corgi, a husky and a dalmatian roam the lawn: they stroll, drink at the lake, chase each other, greet people who come outside and sleep together under a tree at night; dogs with a kennel and dogs without one are one pack, and no dog stands hidden behind a building's wall |

### Sessions & Agents

<p align="center">
  <img src="assets/desks.png" alt="Department desks with monitors showing agent status and speech bubbles" width="600">
</p>

| | Feature | Description |
|---|---------|-------------|
| 🔌 | **Zero setup** | Installs as a Claude Code plugin — server auto-starts on `session.start` |
| ⚡ | **Real-time** | Sessions appear and disappear as you open and close Claude Code |
| 🔍 | **Session status** | See who's working, thinking, waiting for permission, talking, or idle — monitors show the current activity (code editor, terminal, reading, thinking) |
| 🏢 | **Departments** | Sessions are grouped by working directory into up to four department zones with labelled floors |
| 🛬 | **Arrivals** | A new session comes onto the island in one of six ways: up a cloud stair or off a cloud boat at the **boat dock** on the west shore, or by parachute, balloon, teleport beam or a big bird onto open lawn. ⚙ Settings → **Arriving** picks one, or **Random** (the default: by the weather and the hour, never the same way twice in a row; no parachute, balloon or bird in rain, wind or at night). Reduced motion skips the scene; at most twelve play at once. A way in that cannot lead to the person's desk falls back to the dock, and a dock nobody can leave to the building's door |
| 🚪 | **Leaving** | Someone whose session ends walks to the door nearest to where they stand (not a door between two rooms of one building) and leaves from that door; with no door they can reach, from the boat dock |
| 🧍 | **Standing groups** | Someone with no desk stands and works in a group of four, two or one, holding an open laptop whose screen shows their status (blinking on an error): a sub-agent joins its parent's group, then people of the same project stand together |
| 🤖 | **Sub-agents** | A child agent sits at the free desk nearest its parent's in the same zone, or stands beside its parent when there is none |
| 💤 | **Vacant desks** | Unclaimed desks look greyed out; empty departments show an EMPTY label |

### Pantry & Outdoors

<p align="center">
  <img src="assets/pantry.png" alt="Modern pantry kitchen with CAFE board, espresso machine and seating area" width="480">
  &nbsp;&nbsp;
  <img src="assets/outdoor.png" alt="Pond, stairs, lawn with autumn trees and agents outdoors" width="480">
</p>

| | Feature | Description |
|---|---------|-------------|
| 🍳 | **Modern kitchen** | A full pantry with fridge, espresso machine, grinder, sink, dishwasher, microwave, drinks cooler and sorted bins along the back wall |
| 🪑 | **Break seating** | A wooden bench with tables, a sky-view bar with high stools, and a bar-height island — agents on a break heat food, snack, or watch the clouds |
| 🚬 | **Smoking corner** | A paved corner on the east lawn with a bench under a vine-covered pergola, an ash bin, a planted screen toward the pantry, and a light at the entrance |
| 🛤️ | **Lawn paths** | Stepping-stone paths run from both flights of stairs down to the lake and the rest corner on its bank, and to the smoking corner; agents follow them instead of cutting across the grass |
| 🚪 | **Walls, doors and stairs** | Agents walk the building's shell: never through a wall, a glass partition or a planter except at a door, onto a floor of the same height straight from the grass, and up or down only by a flight of stairs. Someone who re-plans a walk starts from where they stand — on the lawn behind or left of the office too (before, they were pulled onto the nearest office cell first), from a spot nobody stands on the nearest one they could; just outside a door they start on its inside |
| 🏊 | **Lake bathing, bench and fishing** | Idle agents can walk down to the lake and bathe — shown up to the shoulders with ripples around them — or sit on the stone bench by the lake or fish |

### Interaction & Display

<p align="center">
  <img src="assets/header.png" alt="Status header showing season, agent counts and department badges" width="600">
</p>

| | Feature | Description |
|---|---------|-------------|
| 🔎 | **Pan & zoom** | Drag to pan, scroll or pinch to zoom 1×–4×; works on desktop and touch screens |
| 📱 | **Phone layout** | Responsive design that fits phone screens — compact header, scrollable status strip, smaller bubbles |
| 💬 | **Speech bubbles** | Agents show what they're doing in speech bubbles above their heads |
| 📊 | **Whiteboard** | A wall-mounted board showing real Claude API usage (5-hour and 7-day quotas) |
| 🔒 | **Private** | Reads local transcripts only; nothing leaves your machine unless you turn on Real weather, which sends the city name to Open-Meteo |
| 🖼️ | **Live wallpaper (macOS)** | The office as your desktop wallpaper, with the server started for you: `node server.js wallpaper` (see below) |
| 📚 | **Assets wiki** | Every item of the game drawn by its own code, with all its variants by season, light, snow and event: open `/assets` (or ⚙ Settings → Assets) |
| 📦 | **Zero dependencies** | Pure Node.js — no `npm install`, no build step |

### Build mode

Press **Build** on the local page to arrange the island yourself. The island pauses while you build. Pick a piece from
the inventory (it shows how many of each are out and the limit) and click a cell: a green ghost fits, a red one says
why not (off the island, overlapping, or blocking the way to a seat, a door or the restroom). Drag to move, drag on the
ground to select several, **R** flips, **Ctrl+D** duplicates, **Delete** removes, **Ctrl+Z** undoes. A selected
piece's panel sets its style and colours; small kitchen pieces sit on counters and tables, a lamp on a desk. The
Animals panel sets the dogs, the polar bears (only with an igloo) and the birds. **Back to default** and **Clear all**
can be undone. The draft saves itself as you go; **Done** saves the island for the page and the wallpaper, **Cancel**
drops the changes. Places work only when they are placed: no bench, nobody rests outside; no desks, people stand and
work. The server keeps the island in `~/.claude-terrarium/island-layout.json`.

**The panel** on the right is always as tall as the stage and keeps its head, its tool bar and its foot in place; only
the middle changes with what you are doing, and scrolls when it does not fit:

- **Head:** ↶ Undo, ↷ Redo, **Cancel**, **Done**, **A−** / **A+** (the panel's size) and **?** (the shortcuts; the
  last three sit in a **⋮** menu where the row is too narrow, as on a touch screen), and **»** to fold the panel to a
  strip of Done, Undo, Redo and the tools (« opens it again; a tool with options, or a piece picked on the island,
  opens it too).
- **Tool bar** (down the left side): Pan, Select, Floor, Path, Flowers, Wall, Zone, then the **👁 View** page (Hide
  walls, Grid, Auto / Day / Night) and the **🏝 Island** page (size, animals, Restore previous, Back to default, Clear
  all). The keys **1**–**7** pick the tools in that order, **8** and **9** open the two pages; a page's button again
  goes back to the tool. On a touch screen, or from A+ 1.3, each tool's name shows under its icon.
- **Middle:** a one-line hint, then the inventory (a column of categories, a search box, three cards to a row), the
  selected piece's panel, or the tool's options. Type in the search box (**/** to get there, **Esc** to clear it) to
  find a piece by its name in any category, without minding case or accents.
- **Foot:** the draft's state, the pieces against the limit, the limits of the open category, and **N to fix** when
  something keeps **Done** off (click it for the list; an entry selects the piece). A refusal shows here in red for a
  few seconds.

The office itself is built the same way, from the panel on the right:

- **Floor** (F): drag a box to lay floor in one of six styles and its colour, on the ground or raised a step: pick
  **Auto**, **Flat** or **Raised** under Height (Auto follows the building the stroke touches), or click a floor and
  tick Raised floor to raise a whole building. A raised floor needs **stairs**, which go down from its south or
  east edge. Floor stays a cell back from the water.
- **Wall** (T): drag along the cell edges for a full wall, a low wall or a planter, in white, brick, wood or glass.
  Doors go into full walls; windows, the clock, the usage board and the shelves hang on them. A building can be any
  shape (an L, a U) and there can be several, each with its own doors; a room shut in with no door is flagged.
- **Path** (L) and **Flowers**: stone, gravel or wooden paths, and flower beds, on the lawn. With **Select**, a click
  on a path (where no piece stands) picks its whole run, the joined cells of one style: change its style or **Delete
  this run** (or press Delete), in one step you can undo.
- **Zone** (Z): walls split the floor into zones. Click a zone with desks to give it a project: that project's people
  sit there and come in by their building's door.
- **Toilet**: the restroom moves as one block, its doors against a building's floor.

**Lakes and mountains** are pieces too, on the inventory's **Lakes & mountains** tab: a large and a small lake, a large
and a small mountain, the waterfall, the pavilion and the fishing chair. Drag a lake or a mountain anywhere it fits on
the land: overlapping water, a mountain, a building or another piece turns the ghost red with the reason. A mountain
keeps the cells behind its peak clear (no piece stands where it would hide it; people still walk two of those cells
behind the large peak) and never hides the landing. The waterfall goes on a lake's water at the island's edge, pouring
south, where the water would otherwise spill into the sea (until then the lake is unfinished and **Done** waits; a lake
that meets the sea only on its east side takes a waterfall on that edge too: put it there and press **R** so it pours
east). A lake is not moved where its waterfall would pour onto the land. **Ctrl+D** copies a lake (with its switches)
or a mountain beside itself, never where the copy would spill into the sea; the
pavilion stands in a lake with a row of stepping stones to its bank, one per lake; the fishing chair faces the water.
Moving or deleting a lake takes its pavilion, waterfall and chair with it, in one step you can undo. A selected lake has
switches for its **ducks**, **fish**, **duckweed** and **lotus**. People bathe only at a lake and fish only from a
fishing chair; an island with no lake has neither (and no skating at Christmas). How many: tiny island 1 lake, 1
mountain, 1 waterfall; small 2, 1, 1; medium 3, 2, 2; large 4, 2, 2; a pavilion and a chair per lake.

**Snowmen** are pieces on the **Event** tab in winter or while an event is on: up to six, each in one of three looks
(the tall one in a top hat, the stout one with a bucket, the small one), on open lawn only, never on water, a floor, a
path or another piece, and nobody walks through one. Out of season they stay where you put them, hidden, and come back
in winter; while hidden they keep their cells, so no floor, path or piece goes where one stands. An island you have
built gets no snowmen of its own; the island as it shipped keeps its three, and opening Build on it in winter or
during an event turns those three into pieces you own, on the same spots, once you press **Done**.

**Island size**: the **🏝 Island** page of the panel picks **Tiny**, **Small**, **Medium** or **Large** (100, 200, 400
or 480 pieces; tiny 8 desks, 32 plants, 5 lamps, 3 benches; small 16, 64, 10, 6; medium 32, 120, 20, 12; large 38, 144,
24, 14). The tiny island has about half the small one's land. A box asks first, as
a new size starts bare (no lake or mountain either), and it can be undone until **Done**. The large island is wider
than the screen: drag the view to any shore, use the arrow keys or WASD, and the view slides by itself while you drag
a piece near its edge.

**Touch screens**: tap to place or pick, drag to move a piece or draw floors and walls, two fingers to pan and zoom
(on an iPad the page itself no longer zooms); the panel's **Select many** and **Duplicate** stand in for Shift and
Ctrl+D, and its buttons are finger-sized on any touch screen.

**Keyboard**: while a piece is being placed, or pieces are selected, the **arrow keys** move it a cell along the
island's grid and **Enter** places it (or puts the moved selection down, one step you can undo); **Esc** backs out.
With nothing placed or selected the arrows move a cell cursor, and **WASD** always moves the view.

**Flip**: **R** turns a piece the other way. Desks, bookshelves, rugs, desk lamps, kitchen pieces, benches and the
fishing chair flip as a mirror image (the people at them too); a waterfall flipped pours east, a fishing chair turns to
face the water the other way. Trees, bushes, rocks and garden lamps keep their one look; what hangs on a wall turns to
the other wall as before.

**Restore previous**: the **🏝 Island** page's **Restore previous** puts back the island as it was before the last
**Done** (it asks first, can be undone, and is real only once you press **Done**); with no earlier version it is off.

**The boat dock** is a cell of the west shore kept clear for arrivals: no piece, floor or path goes there (a wall or
a door may run along its edges; a saved island with a piece on it still loads and saves, its cell marked so you can
move the piece). Build mode shows it as a
dashed cell labelled **Dock** on the Places tab and while a piece is near it.

**Christmas pieces**: during the event the **Event** tab also holds the **reindeer** (up to three, each grazing round
its spot) and the big tree, which takes its four cells for placing but blocks nobody's way. Out of season they stay
hidden where you put them, keeping their cells: no floor, path, piece or wall across them, and the big tree keeps the
floor under it. The default island's igloo shows only in winter until you move or
change it; then it stays all year.

**Zones** can be given a project with no session open: the Zone panel lists the open projects first, then the recent
ones from your session history, and a box to type a name.

To erase, pick the first swatch of a tool's Style row (**Grass ✕**, for walls **Erase ✕**), or hold **Alt** while
dragging. **H** (or Space + drag, or the middle button) pans the view; **?** lists the
shortcuts. Outside Build mode a building's front walls are drawn low so its rooms show. **Clear all** and a new size
take the lakes and mountains away too; **Back to default** brings back the island as it shipped, with the snowmen in
winter and the reindeer, big tree and church at Christmas, as Build opens on it then. The island holds still
while you build, and a one-time note by the **Build** button points to it until Build mode is first opened (its ×
closes it).

---

## 🔧 How It Works

```
~/.claude/projects/**/*.jsonl  →  SSE Server :4317  →  Pixel-Art Canvas
       (transcripts)               (Node.js)           (HTML5 Canvas)
```

The plugin hooks into `session.start` and spawns a lightweight Node.js server:

1. **Reads** Claude Code transcript files from `~/.claude/projects/`
2. **Detects** session state — active, idle, thinking, permission, error
3. **Streams** state via Server-Sent Events to the browser
4. **Renders** each session as an animated character at an isometric desk

### Project layout

Still no build step and no dependencies: the browser runs the ES modules in `web/` as they are.

| Path | What it is |
|------|------------|
| `server.js`, `lib/` | The local server (transcripts → SSE) and the publisher that sends your island to a hub |
| `hub/` | The optional multi-island hub |
| `wallpaper/` | The macOS app that shows the office as your desktop wallpaper (Swift; `node server.js wallpaper`) |
| `claude-office.html` | A short shell page that loads `web/main.js` |
| `web/main.js` | Entry point: imports every module in a fixed order, then mounts the page |
| `web/*-logic.js` | DOM-free logic (sky, camera, dogs, people, restroom, bubbles, world layout); `tests/` imports each one |
| `web/office.js`, `web/office-*.js` | The page component: `office.js` holds the class, each `office-*.js` adds its methods with `mixin(ClaudeOffice, class { ... })` (agents, drawing, header, panels, settings) |
| `web/world-*.js` | World mode (several islands from a hub) and the World section of ⚙ Settings |
| `web/island-*.js`, `sky-*.js`, `decor-*.js`, `pantry-*.js`, `season-*.js` | The island (its land as data, its still art, what moves on it) and drawing: sky, office decor, pantry pieces, event trees |
| `web/i18n.js`, `web/i18n/<lang>.js` | `tr()` and one translation table per language; `tests/i18n.test.mjs` checks they match |
| `web/layout-*.js`, `web/build-*.js`, `web/scene-layout.js` | The island as a layout document, and the build that turns it into the scene |

Each module imports exactly what it uses. After editing `web/`, run `npx prettier@3.3.3 --write web` (settings in `.prettierrc.json`); `tests/web-style.test.mjs` keeps files under 700 lines and lines under 120 characters. After pulling a new version, restart `node server.js`: an older server does not know about `web/` and the page says so.

**Layout → build → adopt.** Where things stand on the island is data, not code: a layout document (`web/layout-schema.js`; the default from `web/layout-default.js`, or the server's `~/.claude-terrarium/island-layout.json` from `GET /api/layout`) is built by `LayoutBuild.build` (`web/layout-build.js` with the `web/build-*.js` steps) into a scene: land, walls, desks, items, walking grid and the places people and dogs go. `web/office-scene.js` adopts that build, and the rest of the page reads the scene only through it; what a module works out from the scene (`memoScene`, `onBuilt` in `web/scene-hooks.js`) is worked out again for each new one. The page follows the server's revision (`layoutRev` in each snapshot, `web/layout-sync.js`) and adopts a new build without reloading.

---

## 🖥️ Alternative: Run Without Plugin

Don't want to install the plugin? Run the server standalone:

```bash
git clone https://github.com/luanle912/ai-terrarium.git
node ai-terrarium/server.js
# in another terminal: a one-time link to http://localhost:4317 (the page needs it)
node ai-terrarium/server.js open
```

After a `git pull`, restart `node server.js` so it serves the new page.

---

## 🤝 Agents from other tools

Claude Code sessions show up on their own (the server reads their transcripts). The terrarium hook is the way in for
other tools: **Codex, OpenCode and Gemini CLI** agents then show up on the local page too, and Claude Code gets
faster, exact states. Install it into their settings:

```bash
node server.js hooks install      # shows what it will change, then asks; --yes to skip the question, --vendor codex for one tool
node server.js hooks status       # what is installed where
node server.js hooks uninstall    # takes our entries out again (a file we created is deleted)
node server.js doctor             # checks the hook setup and the local server
```

Each edited file keeps a backup next to it. Until this checkout ships the hook program itself, `hooks install` says so
and writes nothing.

### Which tool shows what

| | Claude Code | Codex | Gemini CLI | OpenCode |
|---|---|---|---|---|
| Shown without the hook | yes (transcripts) | yes, from `~/.codex/sessions` rollout files, until hooks are approved in Codex `/hooks` | no | no |
| Starts, thinking, using a tool, done | yes | yes | yes | yes |
| Waiting for you (permission) | yes (also notifications) | permission requests | permission notification | yes |
| Error | yes | no | no | yes |
| Sub-agents | yes | yes | no | not checked |
| Session ends | yes; an interrupt is caught from the transcript | yes, but it can come late; a row with no events for 15 minutes is dropped | yes | yes |
| Checked against | a real run (Claude Code 2.1.333, 2026-12-02) | docs only: Codex was not signed in here | docs only | plugin types only (`@opencode-ai/plugin` 1.19.6), not captured |

Plainly: only **Claude Code** was verified against a real run. The Codex, Gemini CLI and OpenCode parts were built
from their documentation (and OpenCode from its plugin type definitions), then tested with fixtures; payloads from a
real run may differ (details in `tests/fixtures/hooks/README.md`). Codex hooks run only after you approve them in
Codex `/hooks`. Gemini CLI no longer runs for free-tier accounts since 2026-06-18, so it could not be tried;
**Antigravity CLI hooks are unverified and not supported**.

### What the hook reads

The hook reads only the **event name, the session id, the sub-agent id and type, the tool name, the notification type
and the working directory**. It never reads your prompts, the arguments or output of a tool, or the tools' login
files. Data flows one way, from the tool to the terrarium; the hook prints nothing back (except `{}` for Gemini CLI, which wants it) and the terrarium never
writes to the tool. In local mode nothing leaves your machine: the hook talks to a private socket in
`~/.claude-terrarium/run/` (a folder only you can open), and a server not linked to a hub makes no connection outside
this machine (`tests/local-no-network.test.mjs`).

### The local secret

The local page and every API on this machine need to know you: the server makes an install secret on first start
(`~/.claude-terrarium/local-secret`, only you can read it). Open the page with `node server.js open` **once per
browser**: it prints a one-time link (good for 60 seconds) that gives that browser a 30-day session. A page that was
open before an update shows a hint to do the same.

---

## ⚙️ Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `4317` | Server port |
| `CLAUDE_DIR` | `~/.claude/projects` | Transcript directory |
| `ACTIVE_MIN` | `120` | Minutes before a session is considered inactive |

### Language

The page is available in Tiếng Việt, English, 日本語, 한국어, 简体中文, Español and ไทย. It starts in your browser's language (English if it is not one of these); pick another under **Language** at the top of the ⚙ panel and the page reloads in it and remembers the choice. The hub sign-in pages and the `server.js` command-line messages are still Vietnamese.

### Weather

Open the ⚙ panel in the bottom-right corner of the office:

- **Weather** picks the mode: *Random* (the default), *Real weather* or *Off (always clear)*.
- *Real weather* asks for a city. The page looks it up with [Open-Meteo](https://open-meteo.com/) (free for non-commercial use, no key) and refreshes every 15 minutes. If the lookup fails, the panel says why and the page falls back to random weather.
- The preview buttons (*Clear, Cloudy, Rain, Storm, Snow, Fog*) show a weather right away.
- The mode and city are remembered in this browser. With "reduce motion" turned on in your OS, lightning does not flash and rain and snow are lighter.
- **Event** (under *Season*) is the Christmas event: *Auto* shows it from 1 to 26 December, all of it from the first day; *On* shows all of it now (winter and snowfall included, whatever the date), *Off* never. The button previews it for a minute. The choice, like the season's, is shared with the wallpaper and your other tabs, and the newest choice wins; switching changes everything at once, even while paused. The world view on the hub cannot reach the local server, so it follows the choice made in its own browser (its own tabs follow each other) and may differ from the wallpaper until you change it there.

---

## 🏝️ Chia sẻ đảo

Ai có tài khoản Google cũng đưa được đảo của mình lên bầu trời chung tại **https://terrarium.openlabs.click**.
Chỉ trạng thái đã lọc rời khỏi máy: không có nội dung, đường dẫn hay tên agent. Mức Cơ bản gửi thêm tên tool và model;
tên project chỉ gửi khi bạn chọn.

**Tham gia:** mở ⚙ Cài đặt ở góc phải dưới trang `http://localhost:4317`, mục **Thế giới**, bấm **Tham gia thế giới**.
Trang hub mở ra với mã đã điền sẵn: đăng nhập Google (lần đầu) rồi bấm **Cho phép**. Vài giây sau đảo của bạn xuất hiện
và chip "Thế giới" trên header chuyển xanh; bấm chip để mở thế giới. Muốn rút ra thì bấm **Thoát thế giới** trong cùng mục.

**Máy này đang gửi thế nào?** Dưới dòng "đã tham gia" trong mục **Thế giới** có ô **Máy này**: trạng thái (đang gửi,
đang kết nối, riêng tư, mất kết nối, hub từ chối, máy khác đang gửi, chờ đăng nhập lại hub, bị thu hồi), "gửi lúc …"
của lần gửi cuối, lỗi cuối (mã lỗi như `network:ECONNREFUSED` hay `timeout`, số lần thất bại; thời gian chờ chỉ hiện khi
đã hẹn thử lại, "đang thử lại" khi đến lúc, và không hiện gì khi đang chờ bạn đăng nhập lại) và nút **Nhật ký** mở 50
dòng gần nhất của publisher. Gói bị hub từ chối hiện đỏ "hub từ chối" kèm lý do (ví dụ `duplicate id`). Nếu server
local không trả lời, chip "Thế giới" chuyển xám thay vì biến mất. Server cũ không có nhật ký thì ô chỉ có trạng thái.

Trang thế giới có chip kết nối với nút **?** giải thích ba trạng thái: xám **Đảo offline** (máy của một đảo ngừng
gửi: đảo mờ dần từ 45 giây, ghi "gửi lúc …", offline sau 90 giây), vàng **Đang kết nối lại** (trang mất luồng từ hub
và tự nối lại, mọi đảo tạm mờ), đỏ **Hub không phản hồi** (hub không trả lời, từ chối hoặc đang bận; trang tự thử
lại). Trong **Của tôi**, máy bạn đang dùng có nhãn "Máy này" và giờ gửi cuối.

Trang local có công tắc **Xem như người khác** trong Cài đặt để xem đúng phần người khác thấy, kể cả khi chưa tham gia.
Trên hub, ở chế độ **Của tôi** và trang `/me`, bạn đổi tên và màu đảo, xem và thu hồi từng máy, hoặc rời hub.

Vẫn dùng được từ terminal:

```bash
node server.js join https://terrarium.openlabs.click   # Pair this machine; approve it in your browser
node server.js share kin|co-ban                         # Set the share level (Private or Basic)
node server.js private on|off                           # Hide or show your agents to others
node server.js status                                   # Show the current hub connection and settings
node server.js leave                                    # Revoke this device on the hub and remove the local config
```

Owner của hub có thêm quyền "Xoá đảo" của một member. Người nghỉ việc mất quyền trong vòng 24 giờ, tự động
(hub dùng quyền truy cập offline của Google, nên lần đăng nhập đầu có màn hình đồng ý).

**Bầu trời 8 đảo.** Một hub chứa tối đa 8 đảo, mỗi đảo một chỗ cố định. Ở **Toàn cảnh**, đảo của bạn nằm **giữa**, to hơn
một chút, 7 chỗ còn lại xếp vòng quanh (đảo offline mờ đi nhưng giữ chỗ, chỗ chưa ai dùng ghi "chỗ trống"). Không kéo,
không zoom. **Bấm một đảo** để vào xem (mây khép rồi mở), nút **← Toàn cảnh** hoặc phím **Esc** để ra. Chưa có đảo thì ô
giữa là "chỗ của bạn" (bấm để xem cách ghép máy); hub đủ 8 đảo thì ô giữa ghi "Hub đã đủ 8 đảo" và `join` báo
`the hub is full (8 islands)`: nhờ owner "Xoá đảo" bớt một đảo để lấy chỗ. Trên điện thoại, đảo của bạn ở trên cùng, các
đảo còn lại xếp hai cột bên dưới.

Muốn dựng hub riêng (giới hạn theo tên miền công ty, owner, sao lưu): [docs/hub-setup.md](docs/hub-setup.md).
Đặt `TERRARIUM_HUB=<url>` để nút Tham gia trỏ về hub của bạn.

---

## 📊 Hiện mức dùng 5H/7D

Bảng **USAGE** trên tường hiện mức dùng gói claude.ai (5 giờ và 7 ngày). **Chỉ có với gói claude.ai** (Pro, Max,
Team, Enterprise): máy dùng API key, Bedrock hay Vertex không có các giới hạn này nên bảng tự ẩn.

Server lấy số liệu theo thứ tự (`lib/usage.js`):

1. **Status line** của một phiên `claude` trong terminal, nếu bạn đã cài (xem dưới) và số liệu còn mới (≤ 10 phút).
2. **Claude Code CLI của máy**: mỗi 5 phút server hỏi `claude` lệnh `get_usage` (chế độ SDK, không gửi prompt nên
   không tốn lượt, không lưu phiên, không chạy hook). Cần CLI `claude` đăng nhập bằng tài khoản claude.ai:

   ```bash
   claude auth status                 # "authMethod": "claude.ai" là được
   claude auth login --claudeai       # nếu đang là API key
   ```

   Đây là nguồn chính khi bạn dùng Claude Code trong **app desktop**: app chạy Claude Code không có status line, nên
   cách 1 không bao giờ chạy ở đó.
3. **Chạm trần**: mỗi lần bị chặn (429) transcript ghi cửa sổ và giờ reset; cửa sổ đó hiện **LIMIT** tới giờ reset.

Bảng hiện khi một nguồn xác nhận có gói; CLI trả lời "không có giới hạn gói" thì bảng ẩn và server hỏi lại sau 1 giờ.
Đặt `TERRARIUM_CLAUDE=/đường/dẫn/claude` nếu CLI nằm chỗ khác.

**Status line (tuỳ chọn, cho ai dùng `claude` trong terminal):** thêm một lần vào `~/.claude/settings.json`, trỏ tới
một bản repo cố định (không phải worktree tạm):

```json
"statusLine": { "type": "command", "command": "node <đường dẫn repo>/server.js statusline" }
```

Có status line riêng thì giữ bằng `--chain "<lệnh cũ>"`. Lệnh ghi `~/.claude-terrarium/usage.json` (quyền 0600) và in
một dòng như `🏝 5H 23% · 7D 41%`.

## 🖼️ Văn phòng làm hình nền (macOS)

App `LiveWallpaper` (thư mục `wallpaper/`) đặt văn phòng làm hình nền máy Mac. Mỗi màn hình có một cửa sổ nằm ở tầng
desktop (dưới icon, click xuyên qua) mở `http://localhost:4317/?wallpaper=1`. Ở chế độ này trang chỉ còn bầu trời và
hòn đảo, phủ kín màn hình: không header, không nút ⚙, không panel. Bong bóng tên nhân vật vẫn hiện.

### Cần có

- macOS 14 trở lên.
- Swift: Xcode hoặc Command Line Tools (`xcode-select --install`).
- Node 18 trở lên (như server).

### Cài và chạy

```bash
node <đường dẫn repo>/server.js wallpaper         # build, cài vào ~/Applications rồi mở app
node <đường dẫn repo>/server.js wallpaper build   # chỉ build ra wallpaper/build/LiveWallpaper.app
```

Xong là xong: app tự chạy server nếu chưa có ai chạy (xem dưới), biểu tượng hiện trên menu bar, hình nền đổi thành văn
phòng sau vài giây. Muốn bật cùng máy: menu bar → **Khởi động cùng máy**.

Server chỉ mở trang cho ai có bí mật lần cài (`~/.claude-terrarium/local-secret`, server tạo ở lần chạy đầu). App tự
đọc file này và mở trang bằng `/open`, không cần làm gì thêm; trong trình duyệt thì dùng **Mở trong trình duyệt** ở
menu bar, hoặc `node <đường dẫn repo>/server.js open` (in và mở một link dùng một lần).

### Nó làm gì

| Lúc | App làm gì |
|---|---|
| Cắm sạc | Chạy live, 15 khung/giây; mỗi phút chụp lại làm wallpaper hệ thống (để Mission Control, màn hình khoá thấy đúng cảnh) |
| Chạy pin hoặc Low Power Mode | Chụp khung cuối làm ảnh tĩnh, đóng trang: gần như không tốn gì |
| Khoá màn hình | macOS không cho app nào vẽ lên màn hình khoá, nên app chụp khung đang hiện làm wallpaper (màn hình khoá hiện ảnh này) rồi tạm dừng; mở khoá là chạy live lại |
| Hình nền bị cửa sổ khác che kín | WebKit tự dừng vẽ |
| Chưa có server ở `localhost:4317` | Tự chạy `node server.js` của repo đã cài app; server chết thì bật lại (3 s, rồi giãn dần tới 60 s); thoát app thì tắt server đó |
| Đã có server khác (plugin của một phiên Claude Code, hay chạy tay) | Dùng luôn, không chạy thêm |
| Server chưa trả lời, hoặc chưa có file bí mật | Ẩn cửa sổ (wallpaper tĩnh lộ ra), 5 giây thử lại một lần |

Menu bar: trạng thái hình nền và server, **Tải lại trang**, **Chụp làm wallpaper ngay**, **Mở trong trình duyệt**
(trang thường, có header và cài đặt), **Khởi động cùng máy**, **Thoát**.

Đo trên MacBook + một màn ngoài khi cắm sạc: khoảng 65 % một lõi CPU (phần lớn là WebKit đưa hai màn retina lên GPU),
server ~105 MB RAM.

### Sau khi cập nhật repo

App nhớ đường dẫn `node` và `server.js` **lúc build**. Sau `git pull` (hoặc khi chuyển repo sang chỗ khác) chạy lại
`node server.js wallpaper` để app dùng code mới; lệnh này tắt app cũ đàng hoàng (kèm server do nó chạy) rồi mở bản mới.

### Tuỳ chỉnh

```bash
defaults write local.kham.livewallpaper url "http://localhost:4317/?wallpaper=1"   # địa chỉ trang (127.0.0.1 tự đổi thành localhost)
defaults write local.kham.livewallpaper node /đường/dẫn/node                       # node khác bản lúc build
defaults write local.kham.livewallpaper server /đường/dẫn/server.js                # server.js khác
```

Thêm tham số vào `url` như ở trang thường, ví dụ `&lang=en`. Đổi xong thì thoát rồi mở lại app.

### Gỡ bỏ

Menu bar → **Khởi động cùng máy** (bỏ chọn) → **Thoát**, rồi:

```bash
rm -rf ~/Applications/LiveWallpaper.app ~/Library/Application\ Support/LiveWallpaper ~/Library/Logs/LiveWallpaper-server.log
defaults delete local.kham.livewallpaper
```

Hình nền hệ thống giữ ảnh chụp cuối; đổi lại trong System Settings → Wallpaper.

### Gặp trục trặc

- **Hình nền đứng yên, menu báo "Không kết nối được server"**: xem `~/Library/Logs/LiveWallpaper-server.log`. Menu
  báo "Server: không tìm thấy node" thì chạy lại `node server.js wallpaper` từ terminal có `node`, hoặc đặt
  `defaults write … node`.
- **Hình nền vẫn có header / nút ⚙**: server đang chạy là bản cũ (chưa có `?wallpaper=1`). Tắt server cũ, chạy lại
  `node server.js wallpaper`.
- **Màn hình khoá hiện ảnh cũ**: ảnh được chụp mỗi phút và lúc khoá; nếu macOS hiện màn hình khoá trước khi kịp áp ảnh
  lúc khoá, lần khoá sau sẽ đúng.

## 🔄 Update

```
claude plugin update ai-terrarium
```

---

## 📋 Requirements

- **Node.js 18+** — check with `node -v`
- **Claude Code 2.1+**

---

## 📄 License

[MIT](LICENSE)

---

<p align="center">
  <sub>Built with ❤️ for the Claude Code community</sub>
  <br>
  <sub>If you find this useful, a ⭐ would be much appreciated!</sub>
</p>
