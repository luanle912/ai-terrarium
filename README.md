<p align="center">
  <h1 align="center">🏢 ai-terrarium</h1>
  <p align="center">
    <strong>Watch your AI agents work in a pixel-art terrarium.</strong>
  </p>
  <p align="center">
    <a href="#-quick-start">Quick Start</a> ·
    <a href="#%EF%B8%8F-two-modes-local-and-hub">Two Modes</a> ·
    <a href="#-privacy">Privacy</a> ·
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

**Local mode** — one command at the Claude Code prompt:

```
/plugin install ai-terrarium --marketplace luanle912/ai-terrarium
```

Open the local page with a one-time link:

```bash
node <plugin folder>/server.js open   # prints http://localhost:4317/open?t=… and opens it in your browser
```

**Hub mode (macOS)** — connect this Mac to a shared hub with one command (always pin the exact version):

```bash
npx @ai-terrarium/cli@2.6.0 connect
```

> In local mode the server starts automatically with every new Claude Code session; its toast shows the exact command.
> The `/open` link works once, for 60 seconds, and keeps that browser signed in for 30 days. See [Two Modes](#%EF%B8%8F-two-modes-local-and-hub)
> and [Privacy](#-privacy) before connecting to a hub.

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
| ✨ | **Magic teleport** | Agents on a break far from their desk come back through a magic circle and a pillar of light, landing a few steps from their seat — no more long walks back when you return to the page |
| 🎲 | **Teleport styles** | Thirty-five more ways back besides the circle (lightning run, data packet, caped hero, flying carpet, frog hop, jetpack, flying saucer, paper crane and more), with a sleigh, a lion dance, a star lantern and a bat swarm for Christmas, Tết, Mid-Autumn and Halloween. Settings → Teleport picks: Random gives each person a style of their own (the holiday's on a holiday), Off has everyone walk, or pick one style for all |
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
| 🔒 | **Private** | In local mode nothing leaves your machine (except the city name to Open-Meteo if you turn on Real weather). In hub mode only a filtered status packet leaves — see [Privacy](#-privacy) |
| 🖼️ | **Live wallpaper (macOS)** | The office as your desktop wallpaper in both local and hub modes: `terrarium wallpaper` / `node server.js wallpaper` (see below) |
| 📚 | **Assets wiki** | Every item of the game drawn by its own code, with all its variants by season, light, snow and event: open `/assets` (or ⚙ Settings → Assets) |
| 📦 | **Zero dependencies** | Pure Node.js — no `npm install`, no build step |

### Build mode

Press **Build** on the local page to arrange the island yourself. The island pauses while you build. Pick a piece from
the inventory (it shows how many of each are out and the limit) and click a cell: a green ghost fits, a red one says
why not (off the island, overlapping, or blocking the way to a seat, a door or the restroom). Drag to move, drag on the
ground to select several, **R** turns (**Shift+R** back), **Ctrl+D** duplicates, **Delete** removes, **Ctrl+Z**
undoes. A selected piece's panel sets its style and colours; small kitchen pieces sit on counters and tables, a lamp on
a desk. The Animals panel sets the dogs, the polar bears (only with an igloo) and the birds. **Back to default** and
**Clear all** can be undone. The draft saves itself as you go; **Done** saves the island for the page and the
wallpaper, **Cancel** drops the changes. Places work only when they are placed: no bench, nobody rests outside; no
desks, people stand and work. The server keeps the island in `~/.claude-terrarium/island-layout.json`.

**Templates and kits** (Build → Island) give a start to build on. Pick a tier, **Land** (the island bare), **Shell**
(the building empty, the garden kept) or **Full**, then **Try** a template (Office, AI Lab, Cafe Bistro, Library, Game
Studio): it replaces the island in one step, and **Back** (or **Ctrl+Z**) takes it back. A card says how many desks the
template has at your island's size. **Room kits** (a four-desk bay, a meeting corner, a pantry corner, a lounge, a nap
corner, a garden plaza) are groups of pieces: **Place** sets one down near the middle of the island, selected, for you
to drag where you want it. **Your templates** saves the island as a template or the selection as a kit, imports a
template file and exports or deletes your own; the server keeps them in `~/.claude-terrarium/presets/` (50 at most).
To add a template to the project, see [`web/presets/README.md`](web/presets/README.md).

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
that meets the sea only on its east side takes a waterfall on that edge too: put it there and press **R** to turn it
so it pours east). A lake is not moved where its waterfall would pour onto the land. **Ctrl+D** copies a lake
(with its switches) or a mountain beside itself, never where the copy would spill into the sea; the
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

**Rotate**: **R** turns a piece (or the ghost you are placing) a quarter clockwise, **Shift+R** back; the panel's
**Rotate** and **Rotate back** buttons do the same and say which way the piece now faces, and an arrow on the island
points that way. Desks, shelves and bookshelves, glass partitions, desk lamps, the kitchen and lounge pieces, the
vending machine, the bars, the kennel and the fishing chair turn four ways; rugs, zone signs, planters, the coffee
table, the dining table, the bench, the stairs, the floor's aisle and the waterfall turn two ways. A turned piece
keeps the island's light on the same sides (it is not drawn as its mirror image), and the people at it turn with it
to face it. Trees, bushes, rocks, pots, garden lamps, lakes, mountains, the pavilion and the blocks keep their one
look; the pantry's wall cabinet and neon sign turn to the other wall as before, and a piece hung on a wall faces out
from the wall it hangs on. A waterfall turned once pours east. A fishing chair turned away from the water is refused,
and **R** steps on to the next way that faces water. An island saved with flipped pieces opens with each one turned
the way its flip faced.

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
| `bin/terrarium.js` | The `terrarium` CLI entry point (routes subcommands through `server.js`) |
| `server.js`, `lib/` | The local server (transcripts & hooks → SSE), LaunchAgent/mode manager, hub publisher and view-only relay |
| `hook/` | The lightweight hook program (`terrarium-hook.js`) and OpenCode plugin (`opencode-plugin.js`) |
| `hub/` | The optional multi-island hub |
| `wallpaper/` | The macOS app that shows the office as your desktop wallpaper (Swift; `terrarium wallpaper`) |
| `claude-office.html`, `claude-hub.html` | The local office page (`web/main.js`) and the hub-mode pointer page |
| `web/main.js` | Entry point: imports every module in a fixed order, then mounts the page |
| `web/*-logic.js` | DOM-free logic (sky, camera, dogs, people, restroom, bubbles, world layout); `tests/` imports each one |
| `web/office.js`, `web/office-*.js` | The page component: `office.js` holds the class, each `office-*.js` adds its methods with `mixin(ClaudeOffice, class { ... })` (agents, drawing, header, panels, settings) |
| `web/world-*.js` | World mode (several islands from a hub) and the World section of ⚙ Settings |
| `web/island-*.js`, `sky-*.js`, `decor-*.js`, `pantry-*.js`, `season-*.js` | The island (its land as data, its still art, what moves on it) and drawing: sky, office decor, pantry pieces, event trees |
| `web/i18n.js`, `web/i18n/<lang>.js` | `tr()` and one translation table per language; `tests/i18n.test.mjs` checks they match |
| `web/layout-*.js`, `web/build-*.js`, `web/scene-layout.js` | The island as a layout document, and the build that turns it into the scene |
| `docs/` | Hub setup, release and workflow guides; `history.md` (finished work and the rules it still sets), `roadmap.md` (what is open), the design specs still in use |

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
terrarium hooks install      # shows what it will change, then asks; --yes to skip, --vendor codex for one tool
terrarium hooks status       # what is installed where
terrarium hooks uninstall    # takes our entries out again (a file we created is deleted)
terrarium doctor             # checks the hook setup, local server, and (in hub mode) app, LaunchAgent, hub and clock
```

Each edited file keeps a backup next to it. (You can also run these commands as `node server.js hooks …` or `node ~/.claude-terrarium/app/server.js …`.)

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

The page is available in Tiếng Việt, English, 日本語, 한국어, 简体中文, Español and ไทย. It starts in your browser's language (English if it is not one of these); pick another under **Language** at the top of the ⚙ panel and the page reloads in it and remembers the choice. The hub's own pages (sign-in, `/device`, `/me`, `/admin`) follow your browser's language in the same seven; the `server.js` command-line messages are English.

### Weather

Open the ⚙ panel in the bottom-right corner of the office:

- **Weather** picks the mode: *Random* (the default), *Real weather* or *Off (always clear)*.
- *Real weather* asks for a city. The page looks it up with [Open-Meteo](https://open-meteo.com/) (free for non-commercial use, no key) and refreshes every 15 minutes. If the lookup fails, the panel says why and the page falls back to random weather.
- The preview buttons (*Clear, Cloudy, Rain, Storm, Snow, Fog*) show a weather right away.
- The mode and city are remembered in this browser. With "reduce motion" turned on in your OS, lightning does not flash and rain and snow are lighter.
- **Event** (under *Season*) is the Christmas event: *Auto* shows it from 1 to 26 December, all of it from the first day; *On* shows all of it now (winter and snowfall included, whatever the date), *Off* never. The button previews it for a minute. The choice, like the season's, is shared with the wallpaper and your other tabs, and the newest choice wins; switching changes everything at once, even while paused. The world view on the hub cannot reach the local server, so it follows the choice made in its own browser (its own tabs follow each other) and may differ from the wallpaper until you change it there.
- **Teleport** (under *Event*): *Random* (the default) gives each person a style of their own, and everyone the holiday's style on Christmas, Tết, Mid-Autumn or Halloween (the last three only while *Season* is on *Auto*, as their trees are); *Off* has everyone walk, or pick one style for everyone, which wins over a holiday. The choice, like the season's, is shared with the wallpaper and your other tabs, and the newest choice wins.

---

## 🏝️ Two Modes: Local and Hub

`ai-terrarium` runs in one of two modes, stored in `~/.claude-terrarium/config.json`:

| | **Local mode** (default) | **Hub mode** (`connect`) |
|---|---|---|
| **Where the island lives** | On this machine at `http://localhost:4317/` (opened with `terrarium open`) | On the hub at `<hub>/i/<islandId>` (`http://localhost:4317/` shows a pointer page linking to your island) |
| **Build mode & layout** | Local **Build** button edits `~/.claude-terrarium/island-layout.json` | Hub editor at `<hub>/build`; local `island-layout.json` is neither read to draw nor written (first `connect` exports any custom local layout once to `~/Downloads/terrarium-layout.json`) |
| **What leaves the machine** | Nothing (except the city name to Open-Meteo if Real weather is turned on) | Only the filtered v1 status packet (`POST <hub>/api/v1/agents`) for all detected/hooked vendors — see [Privacy](#-privacy) |
| **Who can see it** | Only you on this machine | Signed-in members on the hub (or nobody while `terrarium private on` / private in `/me` is active) |
| **Background process** | Started on demand by the Claude Code plugin, `node server.js`, or LiveWallpaper | One macOS LaunchAgent (`~/Library/LaunchAgents/click.openlabs.terrarium.plist`) runs `~/.claude-terrarium/app/server.js` (`RunAtLoad`, `KeepAlive`; logs in `~/Library/Logs/Terrarium/`) |
| **Live wallpaper (macOS)** | Loads `http://localhost:4317/?wallpaper=1` using `local-secret` | Loads the loopback view-only relay `http://127.0.0.1:<viewPort>/?wallpaper=1` (from `~/.claude-terrarium/view-url`) showing your hub island; LaunchAgent owns the server |
| **Usage board (5H/7D)** | Shown on the local office wall | Local only (never sent to the hub) |

### CLI commands

Always **pin the exact package version** when running via `npx` (never `@latest`). `npx` is only used to install or
update the stable copy in `~/.claude-terrarium/app/` — there is **no auto-update**; to update later, run `connect`
again with the new pinned version.

```bash
# Connect this Mac to a hub (default: https://terrarium.openlabs.click; override with --hub or TERRARIUM_HUB)
npx @ai-terrarium/cli@2.6.0 connect [--hub https://terrarium.example.com]
# Optional flags: --yes  --no-hooks  --no-start  --vendor claude|codex|opencode|gemini

# Check mode, hub, island, send state, active agents by vendor, hooks, LaunchAgent and app version
terrarium status

# Disconnect from the hub and return to local mode (alias: terrarium leave)
terrarium disconnect [--remove-hooks]
```

> If `terrarium` is not on your `PATH`, run commands with `node ~/.claude-terrarium/app/server.js <cmd>` or `npx @ai-terrarium/cli@2.6.0 <cmd>`.

What **`connect`** does, step by step:

1. Confirms the hub URL (`https://`, or `http://localhost` for local testing).
2. Copies the package into `~/.claude-terrarium/app/` (so the daemon and hooks do not depend on `npx`'s cache).
3. Pairs the machine via `<hub>/device`: prints an 8-character code (e.g. `ABCD-EFGH`) and opens `<hub>/device`. Sign in
   with Google (first time), **type the code** (never passed in the URL), and approve.
4. Saves `mode: "hub"`, tokens, and a free loopback `viewPort` to `~/.claude-terrarium/config.json` (`0600`).
5. Lists each agent config file it would edit and asks before installing hooks. Declining still connects — agents then
   show from transcripts/rollouts only.
6. If `~/.claude-terrarium/island-layout.json` has a custom layout, copies it once to `~/Downloads/terrarium-layout.json`
   (never overwriting an existing file) so you can import it at `<hub>/build`.
7. Installs and starts the macOS LaunchAgent (`click.openlabs.terrarium`), then prints `terrarium status`.

Additional commands:

```bash
terrarium private on|off     # Hide or show your agents on the hub (heartbeats keep running so the machine stays online)
terrarium doctor             # Check hooks, local server, ~/.claude-terrarium/app, LaunchAgent, <hub>/healthz and clock skew
terrarium uninstall          # Disconnect, remove hooks from agents, and remove ~/.claude-terrarium/{app,bin,run} (keeps config.json and layouts)
terrarium open               # Print and open a one-time link to http://localhost:4317 (local mode)
terrarium join <hub-url>     # Alias for: terrarium connect --hub <hub-url>
```

You can also join or leave from the local page (**⚙ Settings → World**). On the hub, manage your island at `/me`
(rename, recolour, toggle privacy, name/revoke up to 5 machines, read notices, delete your account), browse islands at
`/` and `/i/<id>`, or build your island at `/build`. Inactive devices are revoked after 60 days, and islands with
neither device nor owner activity for 60 days are removed with 7 days' notice at `/me`.

To self-host a hub (public or company domain, admin, systemd, backups, Cloudflare): [docs/hub-setup.md](docs/hub-setup.md).

---

## 🔒 Privacy

Data flows **one way only, machine → hub**. The hub never runs commands, downloads code, or changes config on your
machine. The daemon only parses known fields from hub responses (`Retry-After` clamped to 300 s, hub layouts capped at
256 KB, SSE frames capped at 64 KB).

### What leaves your machine (hub mode only)

In **local mode**, nothing leaves your machine (`tests/local-no-network.test.mjs`) unless you manually turn on Real
weather (which sends only the city name to Open-Meteo).

In **hub mode**, only the following data leaves your machine:

- **During pairing (`POST /api/v1/device/start`):**
  - `os` (`macos`, `windows`, `linux`, or `other`) and `connector` (version, e.g. `2.6.0`). No hostname or machine name
    is sent; the hub assigns a default device name, which you can optionally rename yourself on `<hub>/me`.
- **During status updates (`POST /api/v1/agents`, built strictly from an allowlist in `lib/public-view.js`):**
  - **Headers:** `Authorization: Bearer trd_…`, `X-Terrarium-Instance` (random 16-hex ID per daemon start),
    `X-Terrarium-Connector` (connector version).
  - **Body (packet v1):**
    | Field | Values / Format | Notes |
    |---|---|---|
    | `v` | `1` | Packet schema version |
    | `seq` | integer `≥ 0` | Increments per daemon instance (`0` on start) |
    | `vendors` | array of `claude`, `codex`, `opencode`, `gemini`, `antigravity` | Stored on your device record on the hub; never shown to viewers |
    | `agents[].key` | 16 hex chars | `HMAC-SHA256(deviceSecret, vendor\|sessionId)` (or `vendor\|parentId\|agentId` for sub-agents); `deviceSecret` never leaves your machine |
    | `agents[].parent` | 16 hex chars or `null` | Parent agent's `key` in the same packet |
    | `agents[].state` | `starting`, `thinking`, `tool`, `talking`, `waiting_human`, `idle`, `done`, `error` | Current coarse activity state |
    | `agents[].toolKind` | `read`, `edit`, `shell`, `search`, `web`, `mcp`, `subagent`, `other`, or `null` | Sent only when `state = "tool"` |
    | `agents[].waitReason` | `permission`, `question`, `input`, or `null` | Sent only when `state = "waiting_human"` |
    | `agents[].room` | 16 hex chars or `null` | `HMAC-SHA256(accountSecret, repoId)` where `repoId` is the normalized `origin` remote URL (or folder name if none) |
    | `agents[].source` | `hook` or `transcript` *(optional in spec C5)* | Reserved for stats; currently omitted by `lib/public-view.js` |

### What NEVER leaves your machine

- Project names, repository names, folder names, or file paths
- Prompts, chat transcripts, source code, tool arguments, tool outputs, or speech bubble text
- AI agent login files, OAuth tokens, or keychain data (the connector never reads them)
- Machine hostname, OS username, or hardware identifiers
- Model names, raw tool names, or native session IDs
- Machine-only secrets (`deviceSecret` in `~/.claude-terrarium/config.json` and `local-secret`, both `0600` inside a
  `0700` directory)
- Local island layout (`island-layout.json`) and 5H/7D usage figures

Hub credentials (`token`, `viewToken`, and `accountSecret`) also live only in `~/.claude-terrarium/config.json` (`0600`
inside a `0700` directory): `token` and `viewToken` are sent only to your hub in `Authorization: Bearer` headers (for
status updates and the view-only stream/layout), and none of these secrets ever appear in packet bodies, URLs, logs,
CLI output (not even a tail), or the browser.

### Limitation of the project alias (`room`)

To seat agents working on the same repository together across your machines, `room` is computed as
`HMAC-SHA256(accountSecret, repoId)` where `repoId` is the normalized `git remote "origin"` URL (or the folder name if
there is no `origin`). Because **the hub holds `accountSecret`** (so it can hand the same key to each machine on your
account), **anyone who obtains the hub's database and encryption key could test well-known public repository URLs** (or
common folder names) against `room` hashes to guess which public repo an agent is in. Viewers never see `room` or
`accountSecret` — only opaque zone seating — **but if you want complete secrecy about which projects you work on, use
Local mode or run `terrarium private on`.**

### Revoking a machine on the hub

Open `<hub>/me` → **Devices** → click **Revoke** next to the machine. Within seconds (on the next send attempt), the
hub answers `401`, the daemon stops sending packets and stops its view-only stream, and `terrarium status` reports
`send: unauthorized`. Run `terrarium disconnect` on that Mac if you also want to stop the LaunchAgent and clear local
hub config.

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
desktop (dưới icon, click xuyên qua). Ở chế độ local, app mở `http://localhost:4317/?wallpaper=1`; khi máy đang nối hub
(`terrarium connect`), app tự đọc `~/.claude-terrarium/view-url` để mở cổng chỉ-xem nội bộ `http://127.0.0.1:<viewPort>/?wallpaper=1`
(hiển thị chính đảo trên hub của bạn, không lộ `viewToken`) và kiểm tra lại mỗi 10 giây để tự chuyển giữa đảo hub và đảo local khi đổi chế độ.
Ở chế độ hình nền, trang chỉ còn bầu trời và hòn đảo, phủ kín màn hình: không header, không nút ⚙, không panel. Bong bóng tên nhân vật vẫn hiện.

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
| Cắm sạc | Chạy live, 15 khung/giây; mỗi 15 phút chụp lại làm wallpaper hệ thống (để Mission Control, màn hình khoá thấy đúng cảnh) |
| Chạy pin hoặc Low Power Mode | Chụp khung cuối làm ảnh tĩnh, đóng trang: gần như không tốn gì |
| Khoá màn hình | macOS không cho app nào vẽ lên màn hình khoá, nên app chụp khung đang hiện làm wallpaper (màn hình khoá hiện ảnh này) rồi tạm dừng; mở khoá là chạy live lại |
| Hình nền bị cửa sổ khác che kín | WebKit tự dừng vẽ |
| Chưa có server ở `localhost:4317` (chế độ local) | Tự chạy `node server.js` của repo đã cài app; server chết thì bật lại (3 s, rồi giãn dần tới 60 s); thoát app thì tắt server đó |
| Đã có LaunchAgent (`terrarium connect`) hoặc server khác | Dùng luôn, không tự bật server thứ hai (ở chế độ hub chỉ theo dõi cổng chỉ-xem; launchd quản lý tiến trình nền) |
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
- **Màn hình khoá hiện ảnh cũ**: ảnh được chụp mỗi 15 phút và lúc khoá; nếu macOS hiện màn hình khoá trước khi kịp áp ảnh
  lúc khoá, lần khoá sau sẽ đúng.

## 🔄 Update

**Claude Code plugin:**

```
claude plugin update ai-terrarium
```

**Hub connector (macOS)** — no auto-update; run `connect` again with the new pinned version:

```bash
npx @ai-terrarium/cli@<new-version> connect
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
