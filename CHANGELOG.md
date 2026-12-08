# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **Build panel: inventory by zone and shelf** — The inventory has four zone tabs (Indoor, Walls, Outdoor, Event), one chip per shelf and a titled section per shelf, four cards a row. The search matches a word's start, an id's word or a shelf keyword (English and Vietnamese in every language), best first, grouped by shelf, with the match marked. The tool rail has Lucide icons with each tool's name under it; **/** from any tool switches to Select and focuses the search.
- **A card for the selected piece** — One piece selected shows its shelf and zone, its cells, what it stands on, how many the island holds against its limit and its limit group, with the inventory still under it.
- **Island templates** — The 🏝 Island page has a card per template: **Office** (the default), **AI Lab**, **Cafe Bistro** and **Shinden-zukuri Estate**, each with what it holds. Applying one replaces the whole island at its size in one undoable step. A size change asks to start from one of the templates (Office checked) or from an empty island, on every size, Large too. The separate **Back to default** is gone (it was the Office card).
- **Quick start and Guide** — A Quick start card on the first Build (dismissed once), and a Guide page on the rail with the steps and the keys.
- **Outdoor Phase 2A: 25 pieces** — Flora (alpine pine, autumn maple, weeping willow, boxwood hedge, topiary shrub, wildflower bed, garden bed, mossy boulders, mossy stump, bamboo grove), garden architecture (vine pergola, rose arch, torii gate, greenhouse, garden gazebo, stone wall, trail signpost, flagstone pad) and camp & park (campfire pit, glamping tent, picnic table, hammock, telescope, outdoor easel, picnic blanket).
- **Places Wave 1: 10 landmarks** — Large destinations scaled to the agents, from 4×4 up to 10×7: sidewalk coffee kiosk, yatai ramen stall, night market alley, onsen bathhouse, resort pool club, outdoor amphitheater, pagoda temple, tennis court, ferris fairground and observatory dome.
- **Shinden-zukuri collection: 33 Heian pieces** — Walls and openings (shitomido shutter, shoji door, sudare blind, ranma transom, kōran veranda rail, wall lantern…), indoor pieces (fuzukue desk, brocade tatami, byōbu screen, kichō curtain, chabudai table, irori hearth, tea bar, andon lamp…), the garden (watadono and chūmon-rō corridors, tsuijibei wall, taikobashi bridge, yarimizu stream, shirasu gravel court, tachibana citrus…) and three places (tsuridono pond pavilion, chūmon gate, shinden main hall). The **Shinden-zukuri Estate** template builds a U-shaped palace for four or five agents on each of the four sizes.
- **The new pieces in the inventory** — Each of the 68 new pieces has a short name in all seven languages that fits its inventory card, follows the season, the night and the snow as the rest of the island does, and turns as the Phase 1 pieces do (R and Shift+R).

### Fixed

- **Back to default on a Tiny or Small island in winter** — The default's snowmen or reindeer could land behind the mountain or on the fountain, which refused the whole reset and left the island empty or as the medium one. The seed now keeps only the pieces that fit, which also fixes a fresh Build on those islands in winter and at Christmas.
- **Places drawing** — Isometric z-order and layering across the ten places, the observatory's dome, signs flush to their fascia and the night market's arch and lanterns centred.
- **Build panel readability** — Zone tab names no longer cut off in Vietnamese, shelf chips fit in less room, and the active button's text is readable.
- **The world page's connect command** — The guide's `npx @ai-terrarium/cli@…` command now pins 3.0.0, the version in `package.json`, instead of 2.6.0.

## [3.0.0] - 2026-12-07

You can now build the island yourself: floors, walls, rooms, lakes, mountains and more than a hundred pieces, on four island sizes. People arrive in six ways at a boat dock, teleport back to work and find more to do on a break, and Codex, OpenCode and Gemini CLI agents join Claude Code's. The hub is rebuilt for a thousand islands, one per Google account, with `/me`, `/admin`, a privacy policy and the new `terrarium` connector. The hub starts on a new database, so everyone signs in again and connects each machine again with `terrarium connect`.

### Added

- **macOS connector and `terrarium` CLI (GĐ6c)** — Packaged as `@ai-terrarium/cli` with a `terrarium` binary (`bin/terrarium.js`), zero dependencies, no install-time scripts and no auto-update (updating means running `connect` again with a pinned version).
- **Two modes: `connect`, `disconnect`, `status`, `doctor` and `uninstall`** — `terrarium connect [--hub <url>]` installs a stable copy of the app into `~/.claude-terrarium/app/`, pairs the machine via `<hub>/device`, asks before installing agent hooks (declining still connects from transcripts/rollouts), exports a custom local layout once to `~/Downloads/terrarium-layout.json` for import at `<hub>/build`, and switches the machine to hub mode (`http://localhost:4317/` shows a pointer page; local `island-layout.json` is neither read to draw nor written). `terrarium disconnect` (`leave`) stops the LaunchAgent, revokes the device on the hub, removes hub credentials from `config.json` (keeping `deviceSecret`) and returns to local mode. `terrarium status` reports mode, hub, island, send state (`sending`, `backoff`, `slow_down`, `unauthorized`…), last sent time, active agents by vendor, hooks, LaunchAgent and `minConnector`, without ever printing any token or secret. `terrarium doctor` checks the app copy, LaunchAgent plist/node, `<hub>/healthz` and clock skew in hub mode. `terrarium uninstall` disconnects, removes hooks and cleans `~/.claude-terrarium/{app,bin,run}` (keeping `bin/` if a hook file could not be cleaned, plus `config.json` and local layouts).
- **Single-daemon LaunchAgent on macOS** — `lib/launchd.js` manages `~/Library/LaunchAgents/click.openlabs.terrarium.plist` (`RunAtLoad`, `KeepAlive`, logs in `~/Library/Logs/Terrarium/`) so one background server runs in hub mode; a second server waiting on port 4317 stays idle.
- **View-only loopback port and wallpaper hub mode** — In hub mode the daemon opens a view-only relay on `127.0.0.1:<viewPort>` (`lib/view-relay.js`: GET/HEAD only, strict CSP, no cookies, 64 KB SSE frame cap, 256 KB layout cap, never exposing `viewToken`) and writes `~/.claude-terrarium/view-url` (0600). The macOS `LiveWallpaper` app polls `view-url` to switch automatically between your hub island and local mode, and lets the LaunchAgent manage the server.
- **npm Trusted Publishing workflow and release guide** — `.github/workflows/publish.yml` publishes on `v*` tags via GitHub Actions OIDC with SLSA provenance (no long-lived npm tokens, tag checked against `package.json` and `.claude-plugin/plugin.json`, full test suite before publish, `--tag next` for prereleases), documented in `docs/release.md`.
- **A hub for a thousand islands** — The hub now holds up to 1000 islands (`HUB_MAX_ISLANDS`), one per Google account, each with a random name from a pool of about 4000 (rename it at `/me`: 3–24 characters, three times a day; the old name stays yours for 7 days). When the hub is full a newcomer signs in and joins a **waitlist**: a freed place goes to whoever has waited longest, held for them for 14 days, and nobody new jumps the queue. The world page is an **island list** with a search box and an "online only" switch (virtualised, so 1000 rows cost about twenty) and opens one island at `/i/<id>`. Its React now comes from the hub itself, scripts only from the hub, with Trusted Types.
- **`/me` and `/admin` on the hub** — `/me` renames and recolours your island, makes it private, names and revokes each machine (up to 5), shows notices (a new machine, removal coming, a place granted…) and deletes the account after you type the island's name. Admins (`HUB_OWNER_EMAILS`) hide, unhide, rename and delete islands, ban and unban accounts, read and resolve members' **reports** of an island and read the audit log, at `/admin` or through `/api/v1/admin/*`. Every server-built hub page speaks the page's 7 languages.
- **The hourly reaper** — Removes an island and its account after 60 days with neither machine nor owner about (`HUB_ISLAND_IDLE_DAYS`; 14 days for an island never paired nor built), warning the owner 7 days ahead; revokes a machine unused for 60 days (`HUB_DEVICE_IDLE_DAYS`); grants freed places to the waitlist; purges expired sessions, codes, marks and old audit rows.
- **Machine packet v1 and new pairing** — Machines send a filtered v1 packet to `POST /api/v1/agents` with hashed agent keys and rooms; nothing else is trusted. Pairing is at `/api/v1/device/*`; the hub's `/device` page never takes the code from the URL, so the code is typed. A paired machine also gets a **view-only token** to watch its own island from the local page.
- **Public sign-in** — On a hub open to every Google account (`HUB_ALLOWED_DOMAINS=*`) sessions slide for 30 days of use (`HUB_SESSION_DAYS`, at most 180 days) and no Google refresh token is asked for or kept; at most 5 new accounts per IP a day. A hub limited to company domains keeps today's hourly Google check.
- **Hub metrics, a load tool and backups** — `/metrics` reports islands, waitlist, streams by kind, ingest results, event-loop lag, memory, open files and the backup's age; `tools/hub-load.mjs` drives a hub with many machines and viewers (results in `tools/README.md`). `tools/hub-backup.mjs` makes a consistent, checked copy of the database while the hub runs; the hub asks for an early backup (a `backup-now` file next to `HUB_DB`, at most once a minute) right after an account removal, a revoke or a ban. `deploy/` has the systemd units: the sandboxed hub, the hourly backup (zstd, age, rclone to R2) and the early-backup path unit. `docs/hub-setup.md` is rewritten: public and company hubs, admin, Cloudflare, backup and restore.
- **Agents from Codex, OpenCode and Gemini CLI on the local page** — A small hook program tells the local server what these tools are doing, so their agents show up beside Claude Code's with the right state (Claude Code gets exact states too). Codex agents also show from its rollout files before hooks are approved. New commands: `node server.js hooks install | uninstall | status` (shows what it will change, keeps a backup, `uninstall` puts the files back), `doctor` (checks the setup) and `open` (a one-time link for the browser). The hook reads only the event name, session id, sub-agent id and type, tool name, notification type and folder, never prompts or tool arguments; only Claude Code was checked against a real run, the others follow their documentation. A server not linked to a hub makes no connection outside the machine, and a test checks it. The hook commands name a node path that survives a Homebrew upgrade
- **People arrive in six ways, at a boat dock** — A new session no longer steps out of a door: it comes up a cloud stair or off a cloud boat at the boat dock on the west shore, or drops in by parachute, balloon, teleport beam or a big bird onto open lawn. **⚙ Settings → Arriving** picks one way, or **Random** (by the weather and the hour, never the same way twice in a row). Reduced motion skips the scenes; at most twelve play at once. The dock is a cell of the shore kept clear: Build mode refuses a piece, floor or path there (a wall may run along its edges; an island saved with something on it still loads and saves, its cell marked) and shows it as a dashed **Dock** cell while it matters. Islands in the world view keep today's door.
- **Leaving by the nearest door** — Someone whose session ends walks to the door nearest to where they stand and leaves from it, not from the office's EXIT door; with no door in reach, from the boat dock.
- **Standing to work, in groups** — Someone with no desk stands with an open laptop that shows their status, in a group of four, two or one: a sub-agent with its parent, then people of the same project together. A sub-agent now sits at the free desk nearest its parent's in the same zone, or stands beside its parent.
- **Build mode: Restore previous, the keyboard, rotating** — **Restore previous** on the 🏝 Island page puts back the island as it was before the last Done (asked first, undoable, real only on Done). While placing or with a selection, the arrow keys move it a cell and Enter places it; WASD always moves the view. **R** turns a piece a quarter clockwise and **Shift+R** back (the panel has the same two buttons and says which way the piece faces): desks, shelves, partitions, desk lamps, the kitchen and lounge pieces, the vending machine, the kennel and the fishing chair turn four ways, rugs, signs, planters, tables, benches, stairs and the waterfall two ways, each keeping the island's light on the same sides (not drawn as a mirror image), and the people at a piece face it; a waterfall turned once pours east, and R steps a fishing chair past a way that faces no water. An island saved with flipped pieces opens with each one turned the way its flip faced. Buttons are finger-sized on any touch screen, and an iPad no longer zooms the whole page.
- **Every angle on the `/assets` page** — The drawer of an item that turns has an angle selector (0°, 90°, 180° and 270° for one that turns four ways, 0° and 90° for two; each named by the way the piece faces): the picture, drawn by the game's own painter, and the placement diagram (its cells, where people stand, the slots on its top and the arrow of its front) turn with it. The Flip row is now **Directions**.
- **A tiny island** — **Tiny** joins Small, Medium and Large: about half the small island's land, 100 pieces, 8 desks.
- **Snowmen, reindeer and the big tree as pieces** — On the **Event** tab: snowmen (up to six, three looks) in winter or during an event, the reindeer (up to three, each grazing round its spot) and the big tree at Christmas. Out of season they stay hidden where you put them and keep their cells: no floor, path, piece or wall across them, and the big tree keeps the floor under it (an island saved before that still loads and saves, the piece marked when it shows). An island you built gets no snowmen of its own; the island as it shipped keeps its three, and they become yours the first time you build on it while they show. The big tree takes its four cells for placing but blocks nobody's way.
- **Floor height you can find** — The Floor tool has a **Height** row: **Auto**, **Flat** or **Raised**. A stroke that would join a building of the other height is refused in the ghost.
- **A new Build panel** — The panel is as tall as the stage, with a fixed head (Undo, Redo, Cancel, Done, size, shortcuts, fold), a tool bar down its side (keys 1–9), a middle that changes with the task (the inventory with a category column and a search box, `/`), and a fixed foot with the draft's state, the limits and the issues to fix. With Select, a click on a path picks its whole run.
- **Zones for projects with no session open** — The Zone panel lists the open projects, then recent ones from your session history, and takes a typed name.

- **Lakes and mountains you place yourself** — The lake, the mountain, the waterfall, the pavilion and the fishing chair are pieces now, on Build mode's new **Lakes & mountains** tab, each card with a line on where it goes: a large and a small lake, a large and a small mountain, the waterfall, the pavilion and the fishing chair. Drag a lake or a mountain anywhere it fits on the land; overlapping water, a mountain, a building or another piece turns the ghost red with the reason. A mountain keeps the cells behind its peak clear, so no piece can stand where it would hide it (people still walk two of those cells behind the large peak), and its shadow never covers the landing where people come onto the island. The waterfall goes on a lake's water at the island's edge, pouring south: a lake whose water reaches the sea with no waterfall there is unfinished, and **Done** waits for it; a lake that meets the sea only on its east side, where no waterfall can go, is red and has to move. **Ctrl+D** (or **Duplicate**) copies a lake or a mountain beside itself where it fits, or says there is no room. The pavilion stands in a lake with a row of stepping stones to its west or north bank, one per lake; the fishing chair sits on a bank facing the water. Moving or deleting a lake takes its pavilion, waterfall and chair along, in one step you can undo. A selected lake has four switches: ducks, fish, duckweed and lotus. People bathe only at a lake and fish only from a fishing chair, and an island with no lake has neither (nor skating at Christmas). Each size has its own count: the small island 2 lakes, 1 mountain and 1 waterfall, the medium one 3, 2 and 2, the large one 4, 2 and 2, with a pavilion and a fishing chair per lake. **Clear all** and a new size now take the lakes and mountains away too, and **Back to default** brings the island back as it shipped (in winter with its snowmen, at Christmas with its reindeer, big tree and church too, as Build opens on it). The island no longer bobs while you build, and a one-time note by the **Build** button points to it until Build mode is first opened (it lets every click through to the island; its × closes it). On a touch screen the lake's switches and the note's × are a finger's size. Windows on the left-hand walls get their Christmas frost and star too. The medium island you start with is exactly the island it was, pixel for pixel. A large island with four lakes, two mountains and 38 desks draws a frame in about 3 ms, like the medium one, and its image is made in about 1.3 times the medium one's time
- **Three island sizes, and building by finger** — The island now comes in three sizes. In Build mode's **Island** section pick **Small**, **Medium** or **Large** (under each, how many pieces it holds: 200, 400 or 480); a box asks first, because a new size starts bare (every piece goes, floors and walls too, and the lakes and mountains), and the change can be undone until **Done**. Each size has its own limits: small 16 desks, 64 plants, 10 lamps, 6 benches; medium as before (32, 120, 20, 12); large 38, 144, 24, 14, and the inventory, its counters, the rules and the `/assets` page all say the size's own. The medium island is exactly the island it was; the small one has about half its land, the large one about a quarter more (a small or large island saved by an earlier build of this branch keeps its lake and mountain where they were, now as pieces, and anything left off the land, or on the cells a mountain keeps clear, is dropped or named for you to move, with a note when it loads). The large one is wider than the screen: the view opens on its middle at the size of a medium island, drags out to every shore, slides by itself while you drag a piece near the edge, and moves with the arrow keys or WASD; the wallpaper shows the whole island on every size. On a touch screen Build mode works by finger: tap to place or pick, drag to move a piece or draw floors and walls, two fingers to pan and zoom, a long press opens no browser menu, and the panel has **Select many** and **Duplicate** buttons in place of Shift and Ctrl+D. Only what can be seen is drawn (a zoomed-in view skips what lies outside it), and on the large island the walls, doors, windows and desks that stand still are drawn from pictures of them made once, so its town of 38 desks draws a frame in no more time than the medium town (about 3.5–4.5 ms against 4.5–5.5)
- **Build mode: build the office yourself** — The building is no longer fixed: Build mode now edits its floors, walls, doors and rooms as well as the furniture. The **Floor** tool (F) lays floor by dragging a box, in six styles (light and dark wood, tiles, carpet, concrete…) and their colours, on the ground or raised a step; the **Path** tool (L) lays stone, gravel or wooden paths and the **Flowers** tool plants flower beds; the **Wall** tool (T) draws along cell edges a full wall, a low wall or a planter, in four styles (white, brick, wood, glass). Hold **Alt** while dragging to erase. Doors go into walls, and the windows, the clock, the usage board, the shelves and the other hung pieces hang on them; **stairs** go down from a raised floor's south or east edge. So the office can be one building or several, of any shape (an L, a U, a raised one with its stairs), each with its own doors; pointing at a building shows its area, its height, its stairs and doors. Walls split the floor into **zones**: the **Zone** tool (Z) gives each zone with desks a project, and people of that project sit in their own zone and come in by their own building's door; a desk moved into another project's zone moves its owner to a free desk of their own. The **restroom** moves as one block against a floor's edge, and the **church** is a piece of its own that can stand on the island all year (dressed up only at Christmas). Everything the rules refuse or still miss is said in a sentence of its own in the status line, in all seven languages: floor too close to the water, a wall with no land beside it, a piece hung over a door or another piece, stairs that lead nowhere, a raised building with no stairs, a room shut in with no door, a door nobody can reach from outside, a project set on a zone that has no desks any more. The builder is now **one panel on the right** (the tools, the status line, the inventory or the panel of what is picked, the view, the animals and the island; it folds to a strip), with a **Pan** tool (H; Space + drag or the middle button with any tool) and a **?** list of the shortcuts. Outside Build mode a building's **front walls are drawn low**, so its rooms show; Build mode can hide the walls altogether. An **igloo** placed on your own island now stays there all year (the bears still come only in winter). The floors are drawn into the island's image once per change instead of every frame, so the default island's frame makes about 6–8 % fewer canvas calls than before and takes no longer
- **Build mode: arrange the island yourself** — A new **Build** button opens Build mode on the local page. The island pauses while you build (people stand still and fade, nobody comes or goes until you finish) and a grid shows where things can stand. An **inventory** by group (office, pantry, outdoors, places, event) shows every piece with how many are out and how many the island allows (each piece has its own limit, e.g. one smoking corner, three kennels, 32 desks), and pick one to place it: the ghost under the pointer is green where it fits and red where it does not (off the island, on a wall, on top of something, or where it would block the way to a seat, a door or the restroom), with the reason in the status line. Drag a piece to move it, drag on the ground to select several, Shift+click to add one, **R** to turn, **Ctrl+D** to duplicate, **Delete** to remove, **Ctrl+Z** / **Ctrl+Shift+Z** to undo and redo. The panel of a selected piece sets its style and its colours (wood, fabric, pot...). The espresso machine, the grinder, the microwave and the other small kitchen pieces go onto counters, tables and the kitchen island, and a lamp onto a desk; moving the counter moves them with it. **Animals**: how many dogs, polar bears and whether birds fly over; bears come only with an igloo. **Back to default** puts the island back as it shipped, **Clear all** takes every piece off (the land, floors, walls, doors, stairs and restroom stay); both can be undone. Light: Auto, Day or Night while building. Your draft is saved as you go, so a reload goes on where you were, and only one tab builds at a time (another tab can take over). **Done** saves the island for the page and the wallpaper; **Cancel** throws the changes away. Places where people do something work only when they are on the island: without a bench nobody rests outside, without the smoking corner nobody goes out to smoke, dogs without a kennel sleep outside, and with every desk gone people stand and work instead of leaving. Event pieces (the big tree, the cathedral) have their own tab, move like any other piece and wait hidden until their event.

- **Build pieces and new furniture on the `/assets` page** — The wiki has a new Build category: floors in six styles, walls in four, doors, windows and stairs, all drawn live by the game's own drawing code (the game does not place them yet). New furniture joins the office category: a dining table, a pantry table, a rug, a desk lamp, a zone sign and a fishing chair, and the office pieces that used to be in the catalogue only now show up as cards. Every item that can later be placed on the island shows how it sits on the grid: a footprint diagram, the ground it needs, which ways it turns, its limits and which agents use it, and a new "Placeable" filter lists just those. The office page looks and behaves exactly as before
- **The island is kept as a layout** — Where everything stands on the island (the land, the floors and walls, the desks, the pantry, the pot plants, lamps, trees and bushes) is no longer fixed in the game's code: the page works it out from one layout document, the groundwork for an island you can arrange yourself. The local server keeps it in your terrarium settings folder as `~/.claude-terrarium/island-layout.json` (with no file there it is today's island). An open page follows a new revision of that file (its `rev`) without reloading, and a file the server cannot read is set aside as `island-layout.bad-<time>.json` and the default island comes back. The page looks and behaves exactly as before; there is no editor yet
- **Magic teleport back to work** — Someone on a break who gets back to work (or is called to another desk) with a long way to walk (12 tiles or more: the pantry, the game corner, the restroom, the smoking corner, the lake) no longer crosses the whole island: a faint circle appears under them, then draws itself in light, its runes turning round a violet hexagram; they turn white, thin into a pillar of light and a comet carries them to the aisle by their desk, where a second pillar strikes down in a burst of sparks and they walk the last few steps to sit down. Coming back to the page after a while is a shower of circles a sixth of a second apart: sixteen people are at their desks in about four and a half seconds instead of twenty-four. A teleport is used only when it is quicker than walking at the chosen speed. Arrivals through the door, sub-agents and people leaving still walk. Paused, the circles stop with everyone else. With reduced motion people fade out and in over a still circle. The circle and its rings are pixel sprites baked once, on the first teleport; a frame only stamps them, and nothing is drawn when nobody teleports. Every island in the world view has it
- **Teleport styles** — Thirty-five more ways back to work besides the magic circle. Thirty-one for every day: a golden aura, a lightning run, a dash run, a data packet, cut and paste, an upload, a branch and merge, a 3D print, a game respawn, a mirror, a smoke bomb, a pipe, twin gates, a caped hero who lands on one knee in a web of cracks, a cloud ride, a hammer toss that ends in a bolt of lightning, a thread swing, falling blocks in the person's own colours, a broomstick, a flying carpet, a swarm of butterflies (fireflies at night), a frog hop, an oil lamp that pours them out as blue smoke, a cannon with a parachute, a jetpack, a flying saucer's beam, a paper crane, a bunch of balloons, a trampoline, a whirlwind and a burrow under the floor. And four for the holidays: on Christmas a sleigh and two reindeer, on Tết a lion dance, at Mid-Autumn a star lantern and on Halloween a bat swarm. Settings → Teleport chooses: Random (the default) gives each person a style of their own that stays theirs, Off has everyone walk, and any single style can be picked for everyone, the four holiday ones included, in a group of their own. On Random a holiday gives everyone its style: the sleigh while the Christmas event is on (Settings → Event, its preview included), the lion dance from three weeks before Tết to ten days after, the star lantern from two weeks before Mid-Autumn to three days after, and the bat swarm from 24 October to 1 November, these three only while Settings → Season is on Auto (as their trees are); otherwise Random never draws a holiday style. A style picked for everyone still wins on a holiday, and Off still walks. The choice is kept per browser and shared with the server like the other settings. Each style plays on its own timing, and a slow one is used only when it still beats walking. Some leave something behind for a few seconds: cracks, a standing broom, fallen leaves, holes that fill in, red paper, a present. With reduced motion every style is the still circle. Measured with sixteen people teleporting at once through the new styles: 20 to 100 more canvas calls a frame of 16,300, and about half a millisecond more a frame (up to 1.3 ms more at the 95th percentile)
- **A privacy policy and terms on the hub** — `/privacy` and `/terms`, open without signing in and linked at the foot of every page, in all seven languages (the Vietnamese text, `docs/policy/*-vi.md`, prevails), say what the hub keeps, what your machines send and never send, who sees what, for how long, and how to delete your account. Google asks for this page before it shows the hub's name and logo on its sign-in screen: it names the only Google sign-in scopes the hub asks for (`openid`, `email` and `profile`), says Google data is never sold, used for ads or used to train AI models and keeps to the Limited Use requirements of the Google API Services User Data Policy (linked, with myaccount.google.com/permissions to remove the hub's access). The contact address is `HUB_CONTACT_EMAIL`, or the project's GitHub issues when that is not set, and stays readable behind Cloudflare's Email Obfuscation
- **Fifty-eight new pieces to build with** — Build mode's inventory and the `/assets` page have 58 more pieces. For a bedroom: single, bunk and double beds, a wardrobe, a nightstand, a vanity table, a shoe cabinet and a clothes rack. For a home: a stove, a toaster and kettle, a dining table, a sideboard, a washing machine, a water dispenser, a standing fan and a ceiling fan. For the office: a meeting table, a whiteboard on a stand, a printer, a server rack, a filing cabinet, a bin, a coat rack, a reception desk, a room divider, a small rug and a bathroom. For a lounge: a beanbag, an L-shaped sofa, a TV stand, a fireplace, a piano, an aquarium, a pool table, a speaker tower and a drinks machine. Four pot plants (monstera, cactus, bamboo, bonsai). For the garden: a cherry tree, a palm, a flower bed, a wooden bridge, a fountain, a swing, a lounger under a parasol, a barbecue, a mailbox, a stone lantern, a well, a bicycle and a fence; they darken at night, take snow in winter and dress up for Christmas. Five hang on a wall as the clock does: an air conditioner, a painting (six pictures), a wall shelf, a wall TV and a bar shelf.
- **More to do on a break** — When the island has the piece, someone idle may play pool or the piano, watch the aquarium or the TV, warm up at the fireplace, talk at the meeting table, write on the whiteboard, wait at the printer, sit on the sofa, a lounger or the swing, grill at the barbecue or stand by the fountain, each with arms of its own and a line in their bubble in all seven languages.
- **Tiny and Small islands have defaults of their own** — **Back to default** on a Tiny island now gives a furnished island of its size: four desks, a bed corner and a small pantry, by a small lake and mountain. On a Small island it gives eight desks in two zones, a nap room with bunk beds, a pantry and a lounge, the restroom, the smoking corner, a small lake and a mountain. Both use the new pieces. The Medium and Large islands are unchanged.

### Changed

- **Hub publisher sends every vendor's agents and handles 401/429 cleanly** — In hub mode the publisher now sends agents from all detected/hooked vendors (Claude Code, Codex, OpenCode, Gemini CLI) in packet v1 (`lib/public-view.js`), stops sending on `401` (marking the device revoked and checking `GET /api/v1/device/me` every 10 minutes instead of looping), and honours `429 Retry-After` (clamped to 1–300 s).
- **The hub starts on a new database** — The hub's schema is new and an old database file is refused at start (move it away or point `HUB_DB` at a new file); everyone signs in again and every machine pairs again.
- **The local page and every API on the machine need opening once per browser** — The server keeps an install secret (`~/.claude-terrarium/local-secret`); run `node server.js open` for a one-time link that gives the browser a 30-day session. The CLI and the wallpaper app send the secret themselves; a page open before the update shows a hint.
- **One dog pack** — Dogs with a kennel and dogs without one play, greet and rest together; no dog stands hidden behind the wall of a building you built. Changing the number of polar bears or moving their igloo fades them out and in instead of making them jump, and each lake's ducks, fish and duckweed move on their own rhythm.
- **The default island's igloo** shows only in winter until you move or change it; then it stays all year.

### Removed

- **From the hub** — the sky of eight islands and its fixed places, share levels and the project list, "View as others", the `share` command and `join --name`, `/api/publish` and `/api/me*` (now `/api/v1/me`).

### Fixed

- **Christmas critters left behind after Build** — Penguins, elves and Santa no longer stay where their old homes were after the island changes.
- **Snow over the floors** — On an island you built, the winter drifts no longer lie over a building's floor or in a row on empty lawn: they follow the island's own floors.
- **Hung pieces off their wall** — Clocks, boards and shelves on a wall are drawn on the span they take, where their shadow and their pick box are; the EXIT door keeps its look.
- **A lamp behind a kennel** — A lamp or zone sign straight behind a kennel, where only its head would show, is refused when placed and flagged when saved.
- **Build opened and closed again** right after a server restart, over another tab's old draft; it now opens.
- **Windows at dusk** — The walls and the windows change light together at dusk and dawn instead of one minute apart.

## [2.6.0] - 2026-11-19

Christmas is whole from its first day, a new `/assets` page shows everything the game draws, polar bears move in for the winter, and the wallpaper app no longer fills the disk. Deploy the hub too, so `/assets` opens there as well.

### Added

- **An event changes everything at once** — Before, Christmas dressed up only some of the island: a few trees turned into firs while others stayed green, some doors had wreaths and others not, and decorations crept in a little more each week. Now everything the game draws knows what it is (an island tree, a bush, a door, a wall, a desk, a window, a pot plant, an outfit…), and each event says what every one of those becomes, so the whole island changes together. From the first day of Christmas every door has its wreath, every outer wall its lights, every desk its decoration whether someone sits there or not, every island tree is a snowy fir and every bush holly with red berries; the far islands and the world view's small islands wear it too, and everyone wears their outfit in every pose, at the desk, asleep, in the pond or on the way out. New for Christmas: a red runner with gold edges down the corridors, a red-and-white checker on the pantry floor, frost and a hung star in every window, a garland on the bookshelf, ribbons and baubles on the pot plants and a sprig of holly on the clock. While the event is on the small holidays step aside, and with a season picked by hand there is no holiday tree at all, so the scene always matches the season shown. Switching the event in Settings changes everything in the same moment, even while paused: people at spots that close leave within a few seconds, and the snow the event brought melts in about ten seconds. The newest choice of event or season now wins everywhere, so the wallpaper, other tabs and Simulation all follow the last change made. Every speech bubble and Settings label now fits in all seven languages
- **The `/assets` page: a wiki of everything the game draws** — Open **http://localhost:4317/assets** (or **⚙ Settings → Assets**; on a hub, `/assets` once signed in) to browse every item in the game: 114 entries in ten categories (plants, outdoor props, island & sky, animals, people, office, pantry, rooms, events, world view) and about 3,000 variants, each drawn live by the game itself, so the catalogue always matches what you see on the island. Set the light (day, dusk, night), the season, lying snow and the event for every card at once, zoom in, play or pause, search in any of the seven languages and filter by tag. Open an item for a large view with all its variants, when and where it shows up, its size and its palette. A conversion table shows, side by side, what each event turns every door, wall, desk, tree and bush into. A copied link opens the same item and scene, and on a phone the page becomes a strip of categories and a bottom sheet. The office page loads none of it and looks exactly as before
- **Idle people move on** — Someone idle used to stay at the one thing they picked until work came back. Now a stay lasts about ten minutes, a little different for each person so a group that stopped together does not all get up together, and then they go on to something else; they stay put only when there is nowhere else to go
- **Polar bears by an igloo** — All winter an igloo of snow blocks stands on the back lawn against the mountain's foot, and a polar bear and her cub live round it: the mother ambles from spot to spot, stops to look about or lie down, the cub trots after her, and at night both sleep by the igloo door. Bears are dangerous, so people keep well away, the dogs leave that part of the lawn while the bears are about and the reindeer never graze there. When winter ends the igloo and the bears are gone and the dogs have the lawn back

### Changed

- **Christmas is whole from its first day** — The event no longer comes in three weekly steps: from 1 December every decoration, outfit, critter, thing to do and way to leave is there at once, and only the presents under the big tree still grow with the days. Settings → Event no longer shows a step, and while a preview runs it shows the time left with a button to stop it
- **Santa all through December** — Santa's sleigh crosses the sky every few minutes on every day of the event, not only on Christmas Eve, and Santa sits by the presents and waves all event long. The cathedral wears its Christmas Eve lights and halo on every night of the event

### Fixed

- **The wallpaper app filled the disk** — macOS keeps a full-screen copy of every wallpaper image it is given and never lets go of them, and the app gave it a new image every minute, so a day could take over a hundred gigabytes. The app now takes a snapshot every 15 minutes (locking the screen, unplugging and quitting still take one at once) and clears the old copies, keeping only the newest few. Rebuild the app with `node server.js wallpaper`
- **Critters in the cathedral** — The Christmas critters no longer walk through the cathedral
- **The sky's first frame** — The sky could show a wrong colour for the very first moment after the page loads; it no longer does

## [2.5.0] - 2026-11-12

Notre-Dame of Saigon comes to the island for Christmas. Deploy the hub too, so islands in the world view show it as well.

### Added

- **Notre-Dame of Saigon for Christmas** — While the Christmas event is on, a scale model of Saigon's Notre-Dame Cathedral stands on the back lawn, behind the office: red brick, two bell towers with pale zinc spires and crosses, the clock on the gable, the rose window, three arched doors and four arched windows down the nave, with the white statue of Our Lady on her pedestal in a round bed before it. It dresses up with the event, a little more each week: from the 1st a wreath on the main door and a string of lights across the facade, and after dark warm windows, a lit clock face and a soft glow on the rose window and the statue; from the 8th fir garlands with red bows, two small firs by the door, a thatched crib beside the statue with its manger lit, and a second string along the nave's eave; from the 15th a star over the gable that lights up and twinkles, and a ring of bulbs round the rose window. On Christmas Eve every bulb burns and a wide warm halo stands behind the building. Snow lies on it by the depth of the cover: on the roof, the tower tops and the ledges, against the foot of the walls and on the statue's bed. Nobody walks through it and the dogs keep off, also off the few cells where it would hide them: its lawn cells are closed while the event is on and handed back in their old order when it ends, so outside the event the island is exactly as before. The building and the statue are each worked out once per event level and snow depth and only recoloured at a bake; a frame adds its bulbs as rectangles and, after dark, one sprite for all the windows and the same stamped glows the other lights use. With reduced motion the bulbs stay lit and the star does not twinkle. Every island in the world view has it

## [2.4.0] - 2026-11-11

Christmas comes to the island: snow that lies deep, a December event with lights, outfits, critters and things to do in the cold, and sixteen more ways to leave. Deploy the hub too, so islands in the world view dress up as well.

### Added

- **Sixteen more ways to leave the island** — A closed or killed session, or a finished sub-agent, no longer always goes out of the EXIT door: how they go is drawn by lot from what the weather, the season and the hour allow, and never the same way twice in a row. In the rain they may be **struck by lightning** on the lawn (the skeleton shows through, a charred figure blinks, a heap of ash smokes; a storm makes this the likeliest); in a storm or autumn's wind their umbrella opens and the **wind carries them off**; in winter or falling snow they **freeze** into a block of ice that cracks and shatters; unless the lake is frozen they may **slip into the lake** and sink with a last thumbs-up and bubbles; on a clear summer day they **melt** into a puddle that dries up; on a dry day a bunch of **balloons** lifts them away; at night above all, a **flying saucer** beams them up; and at any time they may count down and leave on a **rocket pack**, drop down a **hole** that opens underfoot (holding a BYE sign that falls after them), slip on a **banana peel** and slide out of sight, come apart into **dust**, or keel over while a small **ghost** with a halo rises from them. At the lake a **big fish** may also come straight up and swallow them, or a **duck** tow them away across the water; in the cold a growing **snowball** rolls them up and rolls on, a head, arms and legs going round; on a dry day a very **big bird** may carry them off by the collar. On the way to their fate each says a line of their own in the bubble ("what is that light?", "who left this here?"), in all seven languages. The weather scenes play on open lawn in front of the office, the others a few steps along the way to the door; each lasts three to five seconds and is drawn among the scene's sprites, on the local page and on every island in world mode. With reduced motion, and in a hidden tab, people leave as before
- **The Christmas event** — From 1 to 26 December the island dresses up, a little more each week: lights on the office walls, wreaths and the big tree from the 1st; from the 8th candy canes by the lamp posts, something small on every desk that has an owner (a mini tree, a stocking, tinsel), lights on the kennels and the pergola, and the far islands in costume (a lit fir, a snowman, a cabin with a lit window); from the 15th lights round the pavilion too. **One big Christmas tree** stands inside the office, in the middle of the crossing of its two corridors, twice a tree's height; nobody walks through it (its two tiles are closed while the event is on) and the corridor between the left and right desk zones is now three tiles wide, so people pass on either side, with tinsel and presents under it that grow from two to nine; its 24 bulbs and the strings' bulbs blink in four colours, two at a time, and after dark each lit bulb, the star and the floor under the tree glow, so the island's night finally has colour. The glows are small sprites made once and stamped, the tree and its presents are one sprite painted once, the candy canes are baked with the island, and a night frame makes about 180 more canvas calls of 18,700. **Settings → Event**: Auto (1–26 December), On or Off, what is on now, and a one-minute preview; the choice is shared with the wallpaper through the local server, like the weather. **The event brings winter with it**: while it is on the season is winter whatever the date or the season chosen in Settings (snow with depth, frozen lakes, snowmen), it always snows at least lightly, and rain or a storm falls as snow (switching the weather off in Settings stops the snowfall, not the winter). Out on the island winter's bare trees become **plain firs with a little snow** on each tier. With reduced motion the lights stay lit and do not blink
- **Christmas outfits** — During the event everyone dresses up. In the first week it is a Santa hat; from 8 December each session wears one of five outfits, fixed by its session id so a person keeps the same one all month and every machine shows it alike: Santa red with white trim, a striped sweater with earmuffs, a reindeer suit with antlers, a winter coat in the department's colour with a fur collar and a bobble hat, or a snowman suit with a top hat. A scarf in the department's colour stays on every outfit, so teams still read at a glance; the selection chip, labels and floor zones are unchanged. Sub-agents become elves (green, with a pointed hat and a gold bell) and the hat stands in for their gold band. Outfits show in every pose: walking, at the desk, on a stool, asleep on the mat, in the pond (the hat only), and in every way of leaving. The dogs join in from the 8th: antlers and a red nose for the corgi, a red scarf for the husky, a red sweater with a white collar for the dalmatian, worked out from each frame's own pixels and baked into the dog's sprite. Measured with sixteen people standing outside at night: 16 to 66 more canvas calls a frame, no change in frame time.
- **Christmas critters** — From 8 December three reindeer graze on the lawn (one with a red nose that glows after dark; they look up when a dog comes near). From the 15th two elves carry presents from the island's front edge to a pile beside the front stairs, now and then slipping on the snow, and four penguins huddle on the frozen lake, taking turns to slide off on their bellies. On Christmas Eve (24 Dec 18:00 to 25 Dec 06:00) Santa's sleigh crosses the sky every few minutes, passing behind the mountain, and drops a present or two by parachute onto the pile; on Christmas Day Santa sits by it and waves. With reduced motion the reindeer and penguins stand still and there are no elves and no sleigh. In the world view every island has its reindeer and the sleigh crosses the shared sky. Each critter is drawn from a sprite prepared ahead for its pose, light and facing, so it costs almost nothing a frame.
- **Christmas things to do, and ways to go** — During the event idle people have five more things to do: throw snowballs across the front lawn (one alone packs a snowball, two throw in turn), roll a snowball that grows for twenty seconds, skate rounds on the frozen lake, set a present down beside the big tree (from 8 December), and the coffee at the espresso machine becomes hot cocoa in a red mug. Snowballs and the snowman need lying snow, skating needs ice; with reduced motion there are no snowballs and no skating. Four more ways to leave join the lot: carried off on Santa's sleigh (Christmas Eve and Day only), wrapped up as a present and pushed away by an elf, skating straight off the edge of the island, and down a chimney that rises out of the snow; each has its line in all seven languages. And whenever the snow lies deep enough by day, people standing outdoors breathe little puffs.
- **Snowy nights are moonlit** — Lying snow after dark goes toward a moonlit blue instead of grey, on the lawn, the walls and the roofs alike. The snow on the kennels' roofs has a ragged lower edge and a shaded band instead of one flat slab. The bookshelf on the back wall stands in the middle of the widened corridor. Under a Santa hat, a bobble hat, a top hat or the elf's hat a baseball cap no longer sticks out.

### Changed

- **A wider corridor between the desks** — The corridor between the left and the right pair of desk zones is three tiles wide (it was two): the right pair moved one tile east, and the aisle along the pantry's planter is one tile wide (it was two). The pot plant at the back of that aisle moved with it.
- **Winter snow has depth** — Winter's snow was only a tint: the grass faded to a pale mint, flat, with nothing on anything. It now lies as snow, in three depths that follow the snow cover (thin once it starts to settle, medium through winter, deep after a long snowfall): a white lawn with blue shade and low ripples, grass tips through a thin cover, drifts against the office's foundation, round the trees and behind the rocks and the bench, a white lip hanging over the island's edge with icicles under it, snow on top of every bush, lamp, bench, tree and on the pavilion's ridges, on the office's and the restroom block's walls, the kennels' roofs (which keep their colours) and the pergola's rafters. After dark the snow is dimmed less than grass, so a winter night is pale blue rather than grey. The three snowmen are redrawn larger and each its own: a tall one in a top hat and red scarf, a stout one with a bucket and a broom, a small one with its head to one side. People and dogs leave footprints on the lawn that fade in twelve seconds (not with reduced motion). The lying snow is painted into the island's bake, so a frame costs what it did: about 70 more canvas calls of 18,900, and a winter bake takes about 27 ms where summer's takes 15. Other seasons are unchanged
- **One Christmas tree instead of three, from 1 December** — The three small Christmas trees by the office stood mostly behind its wall and went dark at night; the big tree of the event replaces them. The Christmas season of the tree calendar now starts on 1 December (it was 21 November), with the event

## [2.3.0] - 2026-11-10

Dog houses, a fall out of the EXIT door, pixel-art far islands, the wallpaper following the browser's weather, and the usage board in the desktop app.

### Added

- **A house for each dog** — Three wooden kennels stand in a column against the restroom block's east wall, one per dog: a stone base, plank walls, a shingled gable roof in the dog's colour (corgi red, husky blue, dalmatian green) with white bargeboards, an arched door with a cushion and a paw plaque, and the dog's bowl by the door; a lantern on the wall glows over them after dark, and the smoking corner's pergola partly hides the last one. At night (22:00–6:00) each dog strolls home and lies inside with its head in the doorway, z's drifting over the roof; when it rains or storms the dogs hurry in by day too and come out once it stops (in once the rain is really falling, out once it has nearly stopped, so a passing shower does not send them in and out). They greet nobody while sheltering. This replaces the night den out on the open lawn
- **Out of the EXIT door, straight down** — Whoever leaves the office (a finished sub-agent, a closed or killed session) still walks to the EXIT door, but no longer just vanishes there: they drop straight down from it, through the island, and come out under it tumbling, arms up, in their own clothes and hair (a gold band for a sub-agent), with wind streaks above them. Out under the island they fall away into the depth, slowing, shrinking and fading over about three seconds, so the fall shows even where little sky is left below the island. It is drawn on the sky layer behind the island, which hides the part of the fall inside it; it follows the camera's zoom and pan. In a hidden tab people still leave at once

### Changed

- **The wallpaper follows the weather chosen in the browser** — Weather settings (random / real with a city / off) lived only in each browser's own storage, so the wallpaper app's web view, which has its own storage and no settings panel, always showed random weather. The local server now keeps the choice (`~/.claude-terrarium/page-settings.json`, saved by a page through `POST /api/settings`, guarded like the join button) and sends it in every snapshot; every page served by it adopts it live, the wallpaper included. A server with no choice yet takes the first one a browser page already has. Nothing of it is published to a hub
- **The usage board works in the desktop app, and only for a claude.ai plan** — The board's only source was the `statusLine` bridge, which never runs in the desktop app (Claude Code runs there without a status line), so the board always showed `--`. The server now gathers the figures in `lib/usage.js`, most trusted first: a fresh status line (≤ 10 min) from a terminal `claude`; Claude Code's own `get_usage`, asked of the machine's `claude` CLI every 5 minutes (SDK stream mode: no prompt so no tokens, no session kept, hooks and MCP off, the desktop app's own sign-in not passed on); and limits hit (a 429 in a transcript shows that window as LIMIT until it resets). The 5H / 7D limits exist only with a claude.ai plan, so the board shows only once a source confirms one (`usagePlan` in the snapshot) and is hidden with an API key or when nothing is known; a CLI that reports no plan limits is asked again after an hour. The CLI must be signed in with claude.ai (`claude auth login --claudeai`). The old `usage-quota` files, which Claude Code no longer writes, are no longer read
- **The small floating islands in pixel art** — The three far islands were smooth shapes drawn blurred (a flat diamond, one cone, a triangle tree). They are now crisp pixel art in the main island's style: an outlined diamond of checkered grass with tufts and flowers, a dirt lip, a rounded, blunt underside of layered stone with roots and vines hanging off it, and on top a clump-canopy tree in the season's colours (blossom in spring, gold in autumn, bare branches with snow in winter), an outlined boulder with a bush, or a little spring spilling over the edge as a waterfall. Winter's lasting snow whitens their grass. Each is still painted once and stamped every frame

### Fixed

- **Trees no longer stand on top of the back wall** — A tree five rows behind the office's back wall has its foot right at the wall's top edge, but only four rows were drawn before the walls, so its trunk and shadow lay over the top of the wall. Whatever stands one row further back is now drawn before the walls too (dogs still keep out of the four rows where a wall would hide them)

## [2.2.0] - 2026-11-10

The office as your Mac's live wallpaper, with the server started for you, lighter page loads on the hub, and agents that stay at their desks while their shells still run. Deploy the hub to get the lighter page loads; the protocol is unchanged, so old and new pages, publishers and hubs keep working together.

### Added

- **The office as your Mac's wallpaper** — The LiveWallpaper app now lives in the repo (`wallpaper/`, macOS 14+) and `node server.js wallpaper` builds it and installs it to `~/Applications` (`wallpaper build` only builds; elsewhere the command says the app is macOS only). It shows the page on every screen at desktop level, under the icons and letting clicks through, and copies it into the system wallpaper every minute; on battery or Low Power Mode it keeps the last frame as a still wallpaper and closes the page. When the screen locks it saves the frame on screen as the wallpaper (the lock screen shows it: macOS lets no app draw there) and pauses, and it goes live again on unlock. The menu bar opens the normal page in the browser. The app also runs the server: when nothing answers on `localhost:4317` it starts the `server.js` of the repo it was built from (paths recorded at build time, since an app opened from Finder has no shell `PATH`), restarts it if it dies (3 s, doubling up to 60 s) and stops it on quit; a server someone else runs (the plugin, a terminal) is used as is. The server log goes to `~/Library/Logs/LiveWallpaper-server.log`; the app also quits cleanly on SIGTERM (`pkill`, logging out, a reinstall), so that server never outlives it
- **`?wallpaper=1`** — The page shows only the sky and the island, edge to edge: no header, frame, settings button, panels or "server needed" box, and no pointer input. Bubbles still follow the saved bubble setting. It is drawn at 15 frames a second instead of every screen refresh, with the far sky redrawn on every other frame: on a MacBook with an external screen the wallpaper went from about 190 % of a CPU core (WebKit's GPU process 135 %) to about 65 %

### Changed

- **Page loads are much lighter, on the hub and locally** — The page's 75 scripts and stylesheet are kept in memory with an ETag and a gzip copy: a first load sends about 291 KB instead of 879 KB, and a reload gets `304 Not Modified` for each file instead of downloading them again (files are still revalidated on every load, and an edited file is served new at once)
- **The hub does less per publish and per viewer** — SQL statements are prepared once and reused, an `island` frame identical to the last one sent is not sent again, and the once-a-minute sign-in check looks up each session once however many tabs it has open
- **The local server uses far less memory** — It reads transcripts a megabyte at a time instead of in one 64 MB piece: about 105 MB instead of 250 MB, with the same sessions

### Fixed

- **A session with shells still running looks busy** — When a turn ends but background shells keep running (Claude Code's "N shells still running", e.g. waiting for a pipeline), the agent no longer goes to rest as if done: it stays at its desk with the terminal on its screen and "Bash · shell nền", until the last shell finishes. An API error that stopped the turn still shows as an error

## [2.1.0] - 2026-11-09

A new island in four seasons, office devices that wake only when used, and a sturdier link to the world. Deploy the hub before the plugin (either order works with the old side).

### Added

- **The island in four seasons** — The island changes with the month of the viewer's clock (northern hemisphere: spring March–May, summer June–August, autumn September–November, winter December–February). The trees keep one round-canopy shape all year and only change colour: fresh green with pale blossom clusters in spring, deep green in summer, gold and orange in autumn with leaves already on the lawn, bare branches with snow on them in winter. Spring's bushes carry small red and purple fruit and the lawn grows more flowers; autumn's grass leans to gold; winter keeps a cover of snow on the lawn, the mountain and the pavilion roof whatever the weather, and two or three snowmen stand on open lawn by the lake and the office. Petals drift down in spring, many leaves fall and blow on a slow, turning breeze in autumn (the vines lean with it), and snow falls in winter, lightly in clear weather and thick when the weather is snow (rain and storms bring rain instead). In winter the lake and the pool under the mountain **freeze** (pale ice with cracks and patches of snow): no ducks, fish, duckweed or lotus, nobody fishes or bathes (the bench stays open), the dogs do not drink there, no fireflies, and both waterfalls stand still as columns of ice; everything comes back when the season changes. Holiday trees still replace a few trees by the office on their days, and the header chip names the season shown (with the holiday while one is on) in the season's colour. The world overview's small islands follow the season too. The still parts are baked once per season (15–22 ms when it changes); the falling particles are a fixed set drawn without allocating, within 0.2 ms a frame of summer
- **Season in ⚙ Settings** — A *Season* section of its own under *Weather*: *Auto (by date)*, Spring, Summer, Autumn or Winter (remembered in this browser), a "Now: …" line, and four preview buttons that show a season for a minute and then return to the choice. Weather and season are independent: snow can fall in summer, and a clear winter day still has its snow cover. Clicking the season chip in the header opens Settings at this section. In all seven languages
- **A new office island** — The office stands in the middle of a hexagon-shaped island, pointed at the top and the bottom, with about four tiles of lawn beside the office and a wavy, uneven shore: headlands and bays along the slanted sides, and the two upright sides broken into short runs of rock rather than a ruler-straight edge. The whole island is ringed with a 1 px outline in deep violet, over a thin brown soil layer and a wavy grass lip, on a soft two-tone grass checker. Underneath hang columns of grey stone blocks, staggered and lit left, shaded right, long under the middle and short toward the shore, so the underside narrows to a stepped point; roots and vines hang from the lip and sway in the wind. Behind the office stand two low-poly grey peaks with a grassy foot and snow caps when it snows; a fall pours from between them into a small stone-rimmed pool with foam where it lands. At the bottom point lies a big lake, its soft pixel shore ringed with cobbles, that spills over the edge as the main waterfall with mist where it falls into the clouds. In the lake stands a small **one-pillar pavilion** (inspired by Hanoi's One Pillar Pagoda: a stone pillar, a railed platform, a square hall under two tiers of curved roof) with stepping stones out to it and a lantern that glows warm after dark and shines on the water; pink and white lotus grow round it, duckweed drifts slowly, ducks swim slow loops and now and then dive (they sleep at night), dim fish glide under the surface and rain rings the water. By the lake's inner bank is a **rest corner**: a stone bench and a fishing spot, new places for idle agents (a dog comes to lie by whoever sits on the bench); agents can also bathe at the lake's edge and the dogs drink there. Iron lamps line the stone path and light up after dark, birds cross the sky by day and fireflies drift over the lake at night, the falls run harder in the rain and a rainbow shows at the main waterfall once the sun is back. Trees grow in groves, with bushes, mushrooms, rocks and flowers in small clumps, and small floating islands bob in the distance; the sun is drawn as a flat disc with two flat rings. Everything follows day and night, the seasons and the weather, and an island in world mode looks the same. The still parts are drawn once per resolution and light (the underside and the lake are worked out once and only recoloured when the light changes); what moves is a small fixed set drawn each frame without allocating
- **Office devices light up only when used** — Desk keyboards are backlit only while their owner sits at the desk, and the arcades, microwave, sink, espresso machine, grinder, fridge displays, drinks cooler, bar tablet, café candles, foosball table and restroom taps stay off until someone has arrived and is using them; they ease on and off, on the local page and on every island in world mode. The game corner's spots became their own *arcade* and *foosball* activities

- **"Máy này" and a log on the local page** — In ⚙ Settings → *World* a box under the joined line shows what this machine's publisher is doing: its state (sending, connecting, private, offline, rejected, standby, waiting for sign-in, revoked), when it last sent, its last error (the code, how many failures in a row, and the wait before the next try only when a retry is planned; "retrying" once it is due; nothing while paused for sign-in) and a *Log* button with the last 50 lines (kept in memory only). The error code carries the system reason from Node (`network:ECONNREFUSED`, `network:ENOTFOUND`), `timeout` or `network`. An older server has no log, so the box shows the state only
- **`/healthz`, `/metrics` and HEAD on the hub** — `GET /healthz` (200 `{ok, uptimeS, db, streams, version}`, 503 when the database does not answer) for uptime monitors; `GET /metrics` in Prometheus format (publish results, streams, islands, 429s) only when `HUB_METRICS_TOKEN` (at least 32 characters) is set, 404 otherwise and 401 without `Authorization: Bearer <token>`. Both go through the general rate limit (120 per minute per IP) and the counters reset when the hub restarts. `HEAD` works on the page and `/web/*`; `HEAD /api/world/stream` is 405. See `docs/hub-setup.md` 3g
- **"Sent at …" and islands that fade with age** — The hub sends each island's last-heard time (`lastAt`) and its own clock (`now`). An island whose machine went quiet fades from 45 s, shows "gửi lúc HH:MM · N phút trước" and is offline after 90 s. To keep the stream calm the hub only emits a world change for `lastAt` when it crosses a 15 s step, while every frame carries the exact value, so a live island's `lastAt` is at most about 16 s old. An older hub sends neither, and the page then behaves as before
- **A legend for the three connection states** — The connection chip in the world header has a "?" that explains grey *Island offline*, yellow *Reconnecting* and red *Hub not responding*, and lights the one the page is in (Esc closes it)
- **"Máy này" in "Của tôi"** — The device the page was opened from (the local page's link carries `#this-device=<id>`) is listed first with a tag and its last-sent time

### Changed

- **The pond, the old waterfall and the island's lawn layout** — The pond by the east edge is gone: agents now bathe at the big lake at the bottom point, and nobody walks into water, onto the mountain, into the pool or out to the pavilion (it is scenery). People and dogs are sorted with the trees, bushes, lamps, bench and pavilion, so someone behind a lamp post or a tree is hidden by it. Event trees now grow on every lawn, not only in front of the office, and take the night light after dark instead of glowing. The scene frame takes in the mountain without making the office more than 10 % smaller, and the 8-island overview is unchanged
- **Hub deploys no longer send viewers to "Thử lại"** — On SIGTERM the hub tells every stream when to come back (`event: restarting` plus `retry:`, 5-20 s, spread per viewer) and the page reconnects by itself at that time, keeping the scene (dimmed while the link is down, wiped only after 5 minutes without a connection); older pages wait out the same `retry:`. Measured with 300 streams: all 300 were back within 20 s, and the hub sends each viewer at most one `world` event a second. For 90 s after a start, islands whose machines have not sent again carry `waking: true` and are drawn as waiting for their machine rather than offline
- **Publisher backs off at most 15 s and resends when the machine wakes** — A failing hub is retried after 2 s growing to 15 s, and a gap of 10 s or more between ticks (sleep) logs `terrarium: woke up; resending` and sends at once
- **`HUB_TRUST_PROXY` is strict** — Only `''` (or `0`), `1` or `cloudflare` start the hub; any other value now fails at startup, so check the production environment before deploying
- **Rollout** — Deploy the hub first, then the plugin (either order works with the old side, see `docs/hub-setup.md` 3e and 3f). `Retry-After` on the 429/503 stream caps is for clients: a browser's `EventSource` ignores it. The `restarting` frame is written just before the connections close and can be lost on the way (by a proxy, or as the hub closes its sockets); viewers then fall back to their own backoff

### Fixed

- **Tool errors no longer turn an employee red** — A failing tool call (a non-zero Bash exit, a denied edit) is an ordinary step now; only a real API or session error shows as an error
- **No false "waiting for approval" in auto mode** — A session in auto (or bypass) mode that runs a slow tool is `working`, not waiting for a permission nobody will be asked for
- **Background sub-agents are not reported as finished** — A sub-agent still running after its parent ended the turn keeps showing `working`; each sub-agent is judged by its own transcript
- **An empty registry no longer makes ghosts** — A registry file that is empty or cannot be read keeps its session, and a stale `prev` only counts for a live process; of duplicate registry files the newest wins
- **A packet the hub refuses is reported and resent** — The publisher reads the hub's publish reply: a rejected packet (400/413, `stale_seq`, `other_instance`) is never counted as sent; a bad packet (400/413) shows `rejected` with the hub's reason, a `stale_seq` is resent past the hub's seq, `other_instance` stands by, and none is silently dropped
- **The hub tells the truth about dropped packets** — `POST /api/publish` answers `200 {accepted, reason?}` instead of an empty 204 (`reason`: `stale_seq` with the hub's `seq`, or `other_instance`)
- **Two Claude Offices on one machine no longer fight** — Each publisher identifies itself to the hub, which lets only the newest instance of a device publish and the other one stands by (and takes over again 90 s after the sender goes quiet)
- **Employees come back when an island returns** — When an island goes offline and online again, its agents reappear without a reload
- **A frozen stream is noticed** — The hub sends a named `event: ping` every 25 s, so the page can tell a silent, stuck stream from a quiet one and reconnects
- **Rooms keep their letter** — A project's room no longer changes letter when one machine goes off or the local server restarts: letters are kept in `rooms.json` next to the config (keys only, never a project name)
- **"Thoát" while pairing is not overwritten** — Leaving the world during a join in progress cancels it, and the late join result can no longer write a config or a status over it
- **Pairing does not hang on a silent hub** — Every step of a join has a time limit; a hub that never answers ends in an error instead of a wait that never finishes
- **A reused pid is not a ghost** — A session whose pid was taken by another process is no longer shown as running
- **A hidden tab does not hold the desk of someone who left** — A browser tab in the background removes an agent that left at once, so its desk is free when the tab is shown again
- **Finished sub-agents leave on time** — A sub-agent marked done walks out about 3 s later even when nothing else arrives from the hub, on the local page and on every island, and a background tab no longer creates it again on the next update
- **Pairing errors of the local server are visible** — When the local server answers a join or leave with an error, or does not answer, the page says so (with the status) and stops asking after three failed checks, instead of waiting for ever
- **The chip does not vanish when the local server dies** — After two failed polls the "World" chip turns grey "server local không phản hồi" instead of disappearing

## [2.0.0] - 2026-11-06

A major version because the source layout changes completely (the page moved from one HTML file into ES modules under `web/`); the page, the hub protocol, the CLI and the configuration work as before.

### Added

- **How bubbles show** — With many people in the office the scene was mostly name tags. ⚙ Settings → *Bubble text* now picks how bubbles show: *Compact* (the default) keeps the bubble of everyone at work (typing, thinking, talking, waiting), while someone on a break says a line for about six seconds when they start something new and then it fades, at most four at a time; *Always* shows every bubble as before; *Off* shows none. Approvals, errors, the selected agent and the one under the mouse always show theirs, and the choice is remembered in the browser

### Changed

- **The page is split into modules** — `claude-office.html` was one 7,150-line file that every change touched, so pull requests kept colliding, parts were hard to find and many lines held several statements (the longest ran to 1,032 characters). It is now a short shell that loads `web/main.js`, and the code lives in about 50 ES modules under `web/`, grouped by concern (office, world, sky, decor, pantry, event trees, logic, translations), each importing exactly what it uses; the page component is spread over `office-*.js` and `world-*.js`, and `render()` is cut into header, panels and settings. Everything is formatted with Prettier (one statement per line, 120 columns, settings in `.prettierrc.json`), no file is over 700 lines, and a test keeps it that way. The page looks and behaves exactly as before: every step was checked against screenshots of the old page taken with a fixed random seed and clock, pixel for pixel. There is still no build step and no runtime dependency. Both the local server and the hub serve `web/` (only plain `[a-z0-9-]` names, never cached stale), the hub's page policy now allows its own scripts instead of hashing inline ones, and the tests import the same modules the page runs (Node 22.12+ for the tests). **After updating, restart `node server.js`** if you run it yourself: an older server cannot serve `web/`, and the page says so instead of staying blank. Plugin users get the new server with the update
- **README demo** — The hero image is now a short animation of the office in simulation mode (zoom, rain, snow), and the links to the hosted page are gone

### Fixed

- **Blurry bubbles when zoomed** — Zoomed in, the name tags turned blurry because the browser kept the island layer at the size it was first drawn and stretched it; the layer is now redrawn sharp as soon as the zoom or pan stops

## [1.6.0] - 2026-11-05

### Added

- **Sky of 8 islands** — A hub holds at most 8 islands (`MAX_ISLANDS`, no setting to raise it), each in a fixed slot 0-7 that never changes; the 9th person gets "Hub đã đủ 8 đảo" on the device page and in `join` (`the hub is full (8 islands); ask a hub owner to remove one`), and an owner's "Xoá đảo" or leaving the hub frees the slot for the next pairing; the hub DB upgrades in place to v3 (existing hubs with more than 8 islands keep them, the 9th onwards stay hidden until a slot frees up, see `docs/hub-setup.md`)
- **Cloud transition** — Moving between "Toàn cảnh" and one island is a pixel-cloud transition (two banks close, the view swaps, they part; a short fade with reduced motion); Esc or "← Toàn cảnh" goes back
- **Men and women** — Every agent is now a man or a woman, picked from its session id so a reload (or another island showing the same session) never changes anyone, and drawn to read that way at a glance: women with long, wavy, bob, ponytail or bun hair, a blouse, tee, cardigan or dress and often an A-line skirt, lips and sometimes earrings; men with a crop, side part, quiff, buzz cut, curls or a cap, often a beard or moustache, and a tee, collar and tie, hoodie or open jacket. Eight skin tones, ten hair colours and the clothes are combined per session, the shirt keeps its department colour, and every pose (walking, at the desk, on a stool, smoking, washing up, asleep on the desk, in the pond) shows the hair and beard
- **Thai** — The office page also speaks Thai (ไทย); a browser set to Thai picks it on its own, and it is in the **Language** picker in ⚙

### Changed

- **Clouds follow the zoom** — Zooming and panning the island now carries the sky with it by depth: the sky colour, sun, moon and stars stay put, far clouds and islands drift a little, the cloud sea grows toward the island's own zoom, the mist over the island moves with it exactly and the near mist bank a little more
- **"Toàn cảnh" is centred on the viewer** — Your island sits in the middle, a little larger, with the other 7 places in a ring around it in the same order for everyone (2 columns below your island on a phone); free places read "chỗ trống", a viewer without an island sees "chỗ của bạn" or "Hub đã đủ 8 đảo", and islands are drawn in a light simplified style; no dragging or zooming
- **A revoked or banned island stays offline in its slot** — Revoking someone's last device, or an automatic `google_revoked` ban, no longer removes the island from the sky: it goes offline with no staff and keeps its place (the machine is still cut at once); only "Xoá đảo" and leaving the hub free the slot
- **One-island panel** — On a phone the island's panel is a bottom sheet that starts as a one-line bar (name and status) and opens on tap; on a wide screen it can be collapsed, and the island is drawn beside it rather than under it. Esc with a modifier key held no longer leaves the island
- **Restroom rebuilt** — An open-top restroom block now continues the office past the pantry's east side, on the same floor and along the same back wall, drawn the way the office is drawn: a full office back wall, lower front and east walls with two doorways and swing doors that open as people pass, solid room walls inside for privacy, the pantry's floor tiles and planks, its cabinets, worktops, steel sinks, white pot plants and bar stool, the smoking corner's bench, small pictogram plaques beside each door and on a lobby sign post, and SẢNH CHUNG painted on the lobby floor like PANTRY. The men's room has two dusty-blue stalls and two urinals with solid screens, the women's room three dusty-pink stalls and a makeup corner, both with a double vanity under a mirror; a little land was added at the north-east corner so the block fits. Now and then an idle agent walks in from the pantry to their own room, disappears behind a stall door for a few seconds, washes their hands and moves on; the dogs stay out
- **Smoking corner moved beside the restroom** — The whole corner (pad, pergola, bench, ash bin, planted screen, light, extinguisher and sign) now stands right against the restroom block's east side on a new strip of land, its planted screen facing the block; a stepping-stone path runs from the east stairs along the front of the block to its entrance, smokers come in only through that entrance, never over the bench back, and the dogs still keep out
- **Restroom use** — Men now go to WC NAM and women to WC NỮ (it used to go by odd and even numbers), and idle agents pick the restroom about one time in four instead of rarely; a room never holds more people than it has stalls, so when they are all taken the others go for a coffee or a stretch instead of queueing

### Fixed

- **Checking a code on a full hub** — Looking up a pairing code while the hub already has 8 islands now only shows "Hub đã đủ 8 đảo"; the code stays valid, so it can still be approved if a place frees up before it expires
- **Smoother sky of islands** — The simple islands are kept as GPU-friendly images with a least-recently-used cache (no burst of redraws at dusk), the 8 name plates are measured once instead of every frame, and the hub no longer reads its database for every island update or re-sends every island after a removal

### Removed

- **Free camera and minimap of the world view** — Dragging, zooming, flying to an island and the minimap are gone from the hub page (the local page on port 4317 keeps its own drag and zoom)

## [1.5.0] - 2026-11-05

### Added

- **Languages** — The office page speaks Vietnamese, English, Japanese, Korean, Simplified Chinese and Spanish. It follows the browser language (English when there is no match), and a "Language" picker at the top of the ⚙ panel switches and remembers the choice; strings live in one table per language in the page, and `tests/i18n.test.mjs` checks every language has every key with the same placeholders
- **Multi-island hub** — A small hub server (`hub/server.js`, no dependencies) lets people sign in with Google, pair their machine and see everyone's island in one sky. A public hub runs at https://terrarium.openlabs.click; setup guide for your own in `docs/hub-setup.md`
- **Join the world from Settings** — Joining used to mean running `node server.js join` in a terminal, copying a code and typing it into the hub. The ⚙ Settings panel now has a **World** section (Thế giới): *Join the world* asks the hub for a code and opens its approval page with the code already filled in, so joining is one click on "Cho phép"; *Leave world* (click twice to confirm) removes this machine from the hub and forgets the local settings; *Cancel* stops a join that is still waiting. The header keeps just the status chip, and clicking it opens the world on the hub. All of it is translated into the six page languages
- **Open sign-in** — Setting `HUB_ALLOWED_DOMAINS=*` lets any verified Google account sign in, personal Gmail included; before, only accounts of a listed company domain could, and Google's account chooser hid Gmail accounts
- **Welcome page** — Visitors who are not signed in now land on a short page with the island logo, what the hub shows and does not show, and a "Đăng nhập bằng Google" button, instead of being sent straight to Google's sign-in screen
- **Logo** — A pixel-art floating island with the little office, a pond and an autumn tree (`assets/logo.png`), shown on the hub pages and usable as the Google sign-in app logo
- **World view** — The hub page has two modes: "Toàn cảnh" (the whole sky) and "Của tôi" (your own island); the local page shows a "Thế giới" chip once the machine has joined a hub
- **Publisher commands** — `node server.js join <hub>`, `share kin|co-ban`, `private on|off`, `status` and `leave`; only an allow-list of fields leaves the machine, and `private on` shows the island as private within 3 seconds
- **Device management** — Devices can be removed at `/me` on the hub; a removed machine's publisher logs `revoked` and stops sending
- **Self-service island** — Rename and recolour your island, see each device's sending state in "Của tôi" and at `/me`, get a "Máy mới" notice for 7 days after a new device, and leave the hub from `/me/leave` (removes island, devices and sessions and revokes the Google token)
- **"Xoá đảo" for owners** — Owners (emails in `HUB_OWNER_EMAILS`, checked on every request) can remove a member's island from the world view; there is no manual ban
- **"Xem như người khác"** — A setting on the local page that draws exactly what others would see, usable before the machine has joined a hub
- **Automatic access loss** — The hub asks Google for offline access (`access_type=offline`, scope still `openid email profile`), stores the refresh token encrypted, checks it hourly and bans anyone whose Google access was revoked or who left the allowed domain; people without a refresh token are cut after 24 hours until they sign in again
- **Audit log** — An `audit` table in the hub DB records bans, island removals, renames, device pairing and revocation, and leaving
- **Restroom** — A small restroom stands on the east lawn against the pantry wall, where the smoking corner used to be: two doors with pictograms and a vacant/occupied light under a teal awning, a wash basin with a mirror and a WC plate, a lamp that glows at night and a frosted window that lights up when someone is inside; now and then an idle agent walks over ("đi vệ sinh"), steps inside for a few seconds and then moves on, and the dogs leave them be

### Changed

- **Hub pages redesigned** — The pairing, approval, "Của tôi", leave and error pages were plain black-on-white HTML that looked nothing like the app. They now share the app's dark pixel style: the logo and pixel font, cards with a hard drop shadow, chunky buttons. The approval page shows the machine's name and its code in large type; after "Cho phép" it names the machine and opens the world by itself after 3 seconds; "Của tôi" shows each device with a Đang gửi / Riêng tư / Ngoại tuyến / Đã thu hồi tag and picks the island colour from swatches; and a browser that runs into an error (wrong account, expired sign-in, missing page) gets a page in Vietnamese with a way back instead of a line of English text
- **Approval links carry the code** — The link a machine opens now goes straight to the confirm page for its code, and if you are not signed in yet you land back on that page after signing in. Opening a link never approves anything by itself: "Cho phép" still has to be clicked, and wrong codes in links count toward the same 5-try lock as typed ones
- **Default hub** — The local page joins `https://terrarium.openlabs.click`; set `TERRARIUM_HUB` to use another hub
- **`HUB_SECRET_KEY` is required** — 32 random bytes in base64, even with dev login; it encrypts stored refresh tokens. Changing it drops all stored refresh tokens, so everyone falls back to the 24-hour rule until they sign in again
- **Hub security** — ID tokens are verified against Google's JWKS; the world page is served with a hash-based CSP and SRI for React; HSTS on `https://` and `Cross-Origin-Opener-Policy: same-origin`; full per-route rate limits and SSE stream caps (5 per user, 300 total)
- **Upgrading from GĐ1** — The hub DB upgrades in place (`PRAGMA user_version` 2); stop the hub, back up `hub.sqlite`, set `HUB_SECRET_KEY`, start the new version; everyone signs in again within 24 hours so their machines keep sending
- **`leave` revokes on the hub** — `node server.js leave` now revokes the device on the hub before removing the local config; `join` again also revokes the old token
- **Local server hardening** — The local server only trusts loopback host names on its own port (extra names via `ALLOWED_HOSTS`) and no longer answers cross-origin requests unless `ALLOWED_ORIGIN` is set
- **Per-user rate limit when signed in** — The hub's general limit (120 requests a minute) now counts per signed-in user or paired device instead of per IP, so an office behind one NAT no longer shares a single budget; anonymous requests still count per IP
- **World view performance** — Small islands keep their canvas and first draws are spread over frames, so "Toàn cảnh" with 10 islands stays under 1 ms of script per frame even without a GPU, and switching back from "Của tôi" no longer stutters
- **Hub islands follow v1.4.x drawing** — Islands in the world view use the new desk design, pantry and office dogs; the 5H/7D usage board is left off on hub islands and in "Xem như người khác" because those carry no usage data
- **Smoking corner moved down the east lawn** — The whole corner (pad, pergola, bench, ash bin, planted screen, light, extinguisher and sign) now stands further down the lawn, beside the garden path from the east stairs, so its smoke stays away from the restroom; smokers come in only through its entrance, never over the bench back, and the dogs still keep out

### Fixed

- **Usage board stuck at 0%** — The 5H/7D board reads the rate limits from the Claude Code statusLine (`node server.js statusline [--chain "<cmd>"]`, written to `~/.claude-terrarium/usage.json`) and shows `--` instead of 0% when there is no data
- **Items deferred from GĐ1 review** — `?server=` is ignored when the local page is served over `https:`; device-code approval only succeeds for a code that is pending and unexpired; a signing-in browser's old session is ended; a publisher that gets 401 no longer marks a newer config as revoked; departments with more than 16 projects no longer repeat letters; the hub page offers "Thử lại" when its stream is refused (too many tabs), the hub is busy (429, the button waits for `Retry-After`) or the hub is unreachable (including a check that gets no answer within 8 seconds or a stream that stalls three times in a row)
- **Pantry draw order** — The microwave, which stands partly on the drinks cooler, was drawn under the cooler's countertop; it now sits on top of the counter. The wooden wall cabinet tied with the fridge in draw order and lost, so the fridge's top covered the cabinet's edge; pieces on the back wall now draw in order along the wall, and the cabinet covers the fridge's side as it should

## [1.4.2] - 2026-11-05

### Removed

- **Pantry event tree** — The seasonal event tree that stood in the front corner of the pantry is gone; the pantry is now just a kitchen without a decorative tree taking up floor space. Event trees on the island lawn are unchanged

## [1.4.1] - 2026-11-05

### Fixed

- **Pantry fridge** — The tall fridge was drawn over the wooden cabinet and espresso machine next to it, making it look like the fridge was in front of both even though it stands behind them; the fridge now draws before the cabinet and espresso so their shorter bodies correctly cover the overlap, and the top of the fridge still shows above the counter as it would in a real kitchen
- **Department desks** — Desks in the four department zones were missing the detailed design: the monitor showed a blank rectangle, chairs had no backrest, and seated agents sometimes overlapped the desk edge; desks now show the full pixel-art design with a monitor that reflects the agent's current state (code editor, terminal, reading, thinking, permission prompt, error or done), an animated keyboard, a mug with rising steam, a desk lamp with glow, and seated agents layer correctly behind the desk backrest

## [1.4.0] - 2026-11-05

### Added

- **Lawn paths** — Stepping-stone paths run from both flights of stairs to the pond and on to the smoking corner, drawn with the island for day, night and snow; agents going outside follow them instead of cutting across the grass
- **Office dogs** — A corgi, a husky and a dalmatian live on the lawn: they stroll, drink at the pond, chase each other, trot over to greet people who come outside and, from 22:00, sleep together under the east tree. At night they dim only half as much as the scenery so they stay easy to see, and they leave people in the smoking corner alone
- **Smoking corner** — Idle agents can step out to a paved corner on the east lawn: a bench under a vine-covered pergola, a stainless ash bin, a planted screen toward the pantry, and a light, an extinguisher and a sign at the entrance; speech bubbles of people sitting out on the lawn sit right above their heads

### Fixed

- **Phone layout** — The page now fits phone screens: it sizes to the device width, the header is one row with a status strip that scrolls sideways, and speech bubbles are smaller and narrower; the desktop layout is unchanged

## [1.3.5] - 2026-11-05

### Fixed

- **Pantry bench** — The planter behind the wooden bench was drawn over it, so only a thin strip of the seat and its two ends showed; the bench is now drawn one tile at a time in front of the planter, with the whole seat and its slats visible, and people sitting on it still drawn on top

## [1.3.4] - 2026-11-04

### Fixed

- **Pinch to zoom on phones and tablets** — Two fingers now zoom the island 1×–4× about the point between them, and the island follows the fingers as they move; before, only the mouse wheel and a trackpad pinch could zoom, and a two-finger pinch on a touch screen just dragged the view

## [1.3.3] - 2026-11-04

### Changed

- **Pantry layout** — The pantry is laid out like a modern office kitchen, in three zones joined by a walkway that stays clear from the door to both flights of stairs:
  - **Kitchen wall** — Along the back wall, in the order it is used: fridge, coffee bar with cup shelves and a CAFE board, sink with a filtered-water tap, dishwasher, microwave (it lights up while someone heats food), drinks cooler and sorted bins. Only the fridge is tall, and it stands where the wall has no window
  - **Island** — A bar-height island with three high stools, far enough from the counter for two people to pass, with fruit and snack jars instead of the vending machine
  - **Seating** — A wooden bench with three tables for two, and a sky-view bar with three high stools on the open edge; the kitchen half has light tiles and the seating half wood planks
  - **Planter divider** — The glass partition between the office and the pantry is now a concrete planter of bamboo over leafy plants; the doorway stays where it was
  - **Seasonal tree** — Smaller, potted on a low stand in the front corner instead of the middle of the room
- **Pantry activities** — Agents on a break can also heat food, sit down for a snack or watch the clouds from the bar; people on high stools sit higher than on chairs. The free-standing water cooler, the vending machine and the round table with four stools are gone

## [1.3.2] - 2026-11-04

### Added

- **Front stairs** — A second flight of stone steps on the pantry's front edge, in front of the PANTRY sign; agents use whichever stairs is closer to reach the pond

### Changed

- **Wall fixtures sit on the wall** — The whiteboard labels and percentages, the EXIT sign and the clock are drawn in the wall's plane: the board reads label, bar filling left to right, then the percentage; the EXIT sign is a small green box mounted above the door; the clock is a disc standing slightly off the wall with its hands turning in that plane

### Fixed

- **EXIT door** — A leftover dark patch outside the door was painted over the wall base, and at night the door was almost black, so the doorway looked like a hole; the patch is gone and the door is a wooden door with an inset panel, day and night

## [1.3.1] - 2026-11-04

### Added

- **Pan and zoom** — Drag to pan, scroll or pinch to zoom the island 1×–4× about the cursor; a press only becomes a drag after 4 px so clicking an agent still selects it, bubbles keep their size and the sky stays put. The view moves at half the mouse speed, and zoomed in the island always fills the view except for a small margin left and right
- **Vacant desks and empty departments** — Unclaimed desks drop their papers, lamp, plant and mug and look greyed out; a zone no department owns gets a darker floor and an EMPTY label

### Fixed

- **Only live sessions** — Who is in the office now comes from the live Claude Code process registry (`~/.claude/sessions/<pid>.json`), with the old time-based filter as a fallback; departments are grouped by repo. Sessions get desks first (up to 16) and sub-agents have their own cap of 12, so they can no longer push sessions out of the office
- **Finished sub-agents** — Workflow sub-agents that hand in their result (`StructuredOutput`, `SubagentHandback`) leave after 30 s instead of showing "thinking" for 10 more minutes; workflow `journal.jsonl` files are no longer read as agents, and workflow sub-agents are attached to their real session
- **Interrupted sessions** — Tool calls left over from an interrupted turn no longer keep a session on "waiting for permission"
- **Horizontal drag at 1×** — Some left-right drag is allowed when the island exactly fits the stage width
- **Vacant-desk performance** — Greyed-out desks use a palette instead of `ctx.filter`, back to 60 FPS at 2× DPR
- **Lawn stuck white or grey after a snow preview** — Previewing *Tuyết* used to write straight into the lawn's real snow cover, which takes 20 minutes to melt, so after switching weathers the lawn stayed white (grey at night). A preview now only shows a snowy lawn while it lasts; real snow still builds over about 10 minutes and melts over about 20

## [1.3.0] - 2026-11-04

### Added

- **Sky island** — The office now stands on a floating island: a fixed, gently curving shore with 6 tiles of lawn in front and a thin 2-tile strip behind the walls, a deep earth-and-stone underside, hanging vines, a waterfall falling into the clouds, and a few trees, rocks and flowers. Three lawn spots are kept free for future outdoor areas
- **Raised plinth** — The office floor sits on a stone plinth above the lawn, with a soft shadow on the grass around it
- **Pond and bathing** — A small pond on the front-right lawn, sunk below the grass with earth banks and a ring of rim stones, open only where it spills over the shore. The waterfall is a sheet of water lying on the island's cliff face (it slants with the cliff, then falls on into the clouds) and dims at night. Idle agents can walk down new stone stairs on the pantry's east edge and bathe in the pond ("💦 tắm hồ"), shown up to the shoulders with ripples around them
- **Sky that fills the whole view** — A sea of block clouds below the horizon, cloud layers that get smaller, hazier and slower with distance, a haze band on the horizon and distant islands; the sun moves with the hour, warm skies at dawn and dusk, stars and a moon at night
- **Weather** — Clear, cloudy, rain, storm, snow and fog, blending over 30–60 s. Random mode changes every 20–40 min (mostly clear; snow only December–February, never the same weather twice in a row except clear). Rain runs down the windows, storms darken the office while lightning softly lights the sky behind the island, snow slowly whitens the lawn and ices the pond
- **Weather settings** — The ⚙ panel picks Random, Real weather (city name looked up on Open-Meteo, refreshed every 15 min, falling back to Random with the reason shown if it fails or takes over 15 s) or Off, plus preview buttons that show a weather for one minute. The choice is remembered in the browser
- **Tests** — `node --test "tests/*.test.mjs"` covers the island shape, weather scheduling, WMO code mapping, settings storage, the Open-Meteo client and sky colours (no dependencies)

### Changed

- The view is fitted to the island's top surface (the deep underside may run off the bottom), so the office keeps about 76% of its previous size on screen; scenery is drawn at the screen's exact resolution
- "Reduce motion" in the OS turns off lightning flashes, thins rain and snow and slows the clouds
- README: the privacy note now says the city name is sent to Open-Meteo when Real weather is on

### Fixed

- **Pantry floor at dusk** — The pantry floor no longer flashes white between day and night; it now blends smoothly

## [1.2.7] - 2026-11-04

### Changed

- **Department names on the floor** — Each zone's folder name is painted on its floor along the middle aisle, all in one size and up to 12 characters, replacing the floating badges. A longer name drops its leading words first (`core-payment-merchant` → MERCHANT, `core-payment-fe` → PAYMENT-FE), so sibling projects no longer all read "CORE-PAYMENT"
- **Walls and floor with real thickness** — Walls show their top edge and cut ends, the floor is a slab with visible front edges, a soft shadow runs along the wall base, and windows and the door sit recessed in the wall
- **Sharper scenery** — The office is drawn at the screen's resolution (up to 4× the base scene), so furniture, walls and glass edges are as crisp as the characters on high-DPI screens
- **Version label** — The server version from 1.2.5 now sits next to the title in the compact header

### Fixed

- **Restored 1.2.2 and 1.2.3 layout** — 1.2.4 accidentally shipped an older copy of the page, which brought back page scrolling, the tall header and the footer hint; the full-window layout, compact header and in-office ⚙ button are back
- **Clouds stay inside windows** — Clouds drift behind the window frame instead of over the frame and wall
- **PANTRY floor label** — Moved one tile right so the entrance plant no longer covers it

## [1.2.6] - 2026-11-04

### Security

- **Bind localhost only** — Server now listens on `127.0.0.1` instead of all interfaces, preventing network exposure
- **CORS restriction** — Replaced wildcard `*` with localhost-only policy; custom origin via `ALLOWED_ORIGIN` env
- **SSE client limit** — Max 20 concurrent SSE connections to prevent connection flooding
- **File descriptor leak fix** — `readSync`/`closeSync` wrapped in try/finally
- **Remove path disclosure** — Catch-all route no longer reveals the watched directory path

## [1.2.5] - 2026-11-04

### Added

- **Version display** — Server version shown next to "CLAUDE CO." title in the header, read from `plugin.json`

### Fixed

- **SSE auto-connect** — Web UI now uses `location.host` as default SSE endpoint instead of hardcoded `localhost:4317`, so it works on any port

## [1.2.4] - 2026-11-04

### Fixed

- **Ghost session cleanup** — Server now prunes in-memory entries for transcript files that were deleted on disk, so stale fork/scratchpad agents no longer persist as phantoms in the office

## [1.2.3] - 2026-11-04

### Changed

- **Compact header** — Summary bar condensed to a single row for more office viewport space

## [1.2.2] - 2026-11-04

### Changed

- **Full-window layout** — Office canvas fills the viewport without page scroll

## [1.2.1] - 2026-11-04

### Fixed

- **Whiteboard cleanup** — Removed cluttered decorative bars from the API usage whiteboard; now shows only the clean 5H/7D usage bars

## [1.2.0] - 2026-11-04

### Added

- **Department system** — Sessions are grouped into departments based on working folder (`cwd`). Each department gets a unique color, and agents prefer desks in the same zone as their department mates
- **4 department zones** — Office is divided into 4 quadrants (top-left, top-right, bottom-left, bottom-right), each can be "owned" by a department via majority count. Floor tiles are tinted with the department's color
- **Glass partition walls** — Zones are separated by translucent glass segments with department-colored caps, using edge-based BFS collision to prevent walking through them
- **Pantry area** — Right side of the office (columns 20–26) is a dedicated break area with:
  - Coffee counter with espresso machine and sink
  - Printer/scanner
  - Fridge and water cooler
  - Round table with 4 stools
  - Vending machine
  - Decorative plants
- **Idle pantry behavior** — Idle agents now walk to the pantry and perform activities (pha cà phê, lục tủ lạnh, lấy nước, chọn snack, lướt điện thoại, vươn vai, nhâm nhi cà phê) instead of only sleeping at their desk
- **Activity arm animations** — Each pantry activity has unique arm/hand animations (phone screen glow, coffee cup raise, fridge door reach, water bottle tilt, vending button press, stretching)
- **Stool sitting** — Agents at the round table sit on stools with adjusted leg and body positioning
- **Department chips** — "PHÒNG BAN" row in the UI shows each department's short label, full name, color badge, and agent count
- **Zone nameplates** — Department name displayed as colored badges floating above glass partition walls, clearly visible above furniture
- **Dashed zone dividers** — Visual dashed lines separating the 4 work zones and the pantry corridor

### Fixed

- **Sub-agent infinite respawn** — Done sub-agents no longer re-enter the office in an endless loop (tracked via `goneSids` Set)
- **Idle agents always go to pantry** — Fixed timing bug where sleeping check fired before pantry spot assignment
- **Department grouping by folder** — Sessions sharing the same working directory (`cwd`) are now correctly grouped, not by session name
- **Full session names in bubbles** — Bubble labels show full names (e.g., "playground", "api-gateway") instead of abbreviated codes ("PLA1", "API1")
- **Event tree scale** — Seasonal tree scaled 1.8× to match office proportions

### Changed

- **Expanded office layout** — Map grows from 16×13 to 27×14 tiles, with 16 desks (up from 12) arranged in 4 zones of 4 desks each
- **Door repositioned** — Entrance moved to left wall center (y=7) to accommodate the taller office
- **Event tree relocated** — Seasonal tree now appears in the pantry area at P(23.5, 6.7) instead of replacing desk #1, so no desk reservation is needed
- **Whiteboard repositioned** — API usage bars adjusted to fit the new wall layout (y: 1.15–4.35)
- **Desk accessories** — Each desk now has one of: desk lamp, potted plant, or photo frame (cycling by desk index)
- **Simulation departments** — Simulated agents are distributed across 4 departments: WEB, API, MOB, INF

## [1.1.0] - 2026-11-04

### Added

- **Seasonal event tree** — Desk #1 transforms into a themed tree based on the current date. Supports 16 Vietnamese and international events:
  - **Lunar events**: Tết Nguyên Đán (mai tree + lì xì), Trung Thu (lantern tree)
  - **Fixed events**: New Year (tinsel + fireworks), Valentine (heart-shaped topiary), Women's Day 8/3 (rose bouquet), Reunification Day 30/4 (flag bunting + dove), Children's Day 1/6 (balloon tree), National Day 2/9 (flag pole), Vietnamese Women's Day 20/10 (flower basket), Halloween (dead tree + jack-o-lanterns), Teachers' Day 20/11 (book stack + chrysanthemum), Christmas (decorated pine)
  - **Seasons**: Spring (cherry blossom), Summer (coconut palm), Autumn (maple with falling leaves)
  - Falls back to a normal desk on days with no active event
- **Season indicator chip** in the summary bar showing the current event name with accent color
- **Lunar calendar lookup tables** (2026–2031) for Tết and Trung Thu dates
- **Priority-based season resolution** — event dates take precedence over season ranges; overlapping events resolve by cultural significance

### Changed

- Desk #1 (top-left) is now reserved for the event tree when an active season is detected; the agent previously at desk #1 is automatically relocated to the next free desk

## [1.0.1] - 2026-11-03

### Fixed

- **Visitor/sub-agent overlap** — Multiple characters visiting the same desk no longer stack on top of each other. Sub-agents now occupy spots to the right of the desk, while visitors take spots in front/left, each with unique coordinates
- Added `parent !== target` guard to prevent a parent session from appearing in the visitor position of its own sub-agent

## [1.0.0] - 2026-11-03

### Added

- Initial release
- Pixel-art isometric office rendered on HTML5 Canvas
- Real-time session visualization via SSE from local Claude Code transcripts
- Day/night cycle with smooth cosine interpolation based on local clock
- Session status indicators: working, thinking, talking, waiting, permission, error, idle, done
- Sub-agent spawning with antenna indicator and unique positioning
- Simulation mode with configurable agent count and speed
- Session detail panel with activity history
- Whiteboard showing real Claude API usage (5-hour and 7-day quotas)
- Settings panel for data source, speed, bubble text, and auto-approve
- Zero dependencies — pure Node.js server, no build step
- Claude Code plugin integration with auto-start on `session.start`

[Unreleased]: https://github.com/luanle912/ai-terrarium/compare/v3.0.0...HEAD
[3.0.0]: https://github.com/luanle912/ai-terrarium/compare/v2.6.0...v3.0.0
[2.6.0]: https://github.com/luanle912/ai-terrarium/compare/v2.5.0...v2.6.0
[2.5.0]: https://github.com/luanle912/ai-terrarium/compare/v2.4.0...v2.5.0
[2.4.0]: https://github.com/luanle912/ai-terrarium/compare/v2.3.0...v2.4.0
[2.3.0]: https://github.com/luanle912/ai-terrarium/compare/v2.2.0...v2.3.0
[2.2.0]: https://github.com/luanle912/ai-terrarium/compare/v2.1.0...v2.2.0
[2.1.0]: https://github.com/luanle912/ai-terrarium/compare/v2.0.0...v2.1.0
[2.0.0]: https://github.com/luanle912/ai-terrarium/compare/v1.6.0...v2.0.0
[1.6.0]: https://github.com/luanle912/ai-terrarium/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/luanle912/ai-terrarium/compare/v1.4.2...v1.5.0
[1.4.2]: https://github.com/luanle912/ai-terrarium/compare/v1.4.1...v1.4.2
[1.4.1]: https://github.com/luanle912/ai-terrarium/compare/v1.4.0...v1.4.1
[1.4.0]: https://github.com/luanle912/ai-terrarium/compare/v1.3.5...v1.4.0
[1.3.5]: https://github.com/luanle912/ai-terrarium/compare/v1.3.4...v1.3.5
[1.3.4]: https://github.com/luanle912/ai-terrarium/compare/v1.3.3...v1.3.4
[1.3.3]: https://github.com/luanle912/ai-terrarium/compare/v1.3.2...v1.3.3
[1.3.2]: https://github.com/luanle912/ai-terrarium/compare/v1.3.1...v1.3.2
[1.3.1]: https://github.com/luanle912/ai-terrarium/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/luanle912/ai-terrarium/compare/v1.2.7...v1.3.0
[1.2.7]: https://github.com/luanle912/ai-terrarium/compare/v1.2.6...v1.2.7
[1.2.6]: https://github.com/luanle912/ai-terrarium/compare/v1.2.5...v1.2.6
[1.2.5]: https://github.com/luanle912/ai-terrarium/compare/v1.2.4...v1.2.5
[1.2.4]: https://github.com/luanle912/ai-terrarium/compare/v1.2.3...v1.2.4
[1.2.3]: https://github.com/luanle912/ai-terrarium/compare/v1.2.2...v1.2.3
[1.2.2]: https://github.com/luanle912/ai-terrarium/compare/v1.2.1...v1.2.2
[1.2.1]: https://github.com/luanle912/ai-terrarium/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/luanle912/ai-terrarium/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/luanle912/ai-terrarium/compare/v1.0.1...v1.1.0
[1.0.1]: https://github.com/luanle912/ai-terrarium/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/luanle912/ai-terrarium/releases/tag/v1.0.0
