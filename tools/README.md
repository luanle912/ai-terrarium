# tools

Scripts for testing, golden-image verification, frame profiling, hub operations and fixture maintenance.

## Script index

**Test suite**
- `test.sh`: runs `node --test` under a fresh temp `HOME` (never touches `~/.claude-terrarium`), printing only failures and totals while writing the full TAP log to `$TERRARIUM_TEST_LOG` (default `${TMPDIR:-/tmp}/terrarium-test.log`).
  - `tools/test.sh` or `tools/test.sh fast [FILE...]` — fast suite (skips timing tests).
  - `tools/test.sh perf [FILE...]` — timing tests only, one at a time (`--test-concurrency=1`).
  - `tools/test.sh all [FILE...]` — full suite.

**Golden images**
- `golden-check.sh`: runs `golden.mjs --check` across one or more recorded bases (`tools/golden-check.sh DIR NAME[=FIXTURE]...`) with a per-base timeout (`GOLDEN_LIMIT`, default 600 s) that cleans up child PIDs. Never run beside `tools/test.sh`.
- `golden.mjs`: records and checks 12 local page scenes in pixels (helpers: `golden-keys.mjs`, `golden-png.mjs`).
- `golden-hub.mjs`: records and checks hub island scenes (`--record`, `--check`) and serves a dev hub for frame timing (`--serve`).

**Manual page checks & screenshots (Chrome CDP)**
- `perf-frame.mjs`: JS time and canvas calls of one frame, the island's bakes, share of GC, at a given date and time.
- `shot.mjs`: a screenshot of the page at a given date and time.
- `cdp.mjs`, `local-open.mjs`: shared CDP connection and `/open` web-session cookie helpers used by `perf-frame.mjs`, `shot.mjs` and `golden.mjs`.
- `crop.py`: tiles zoomed pixel close-ups from PNG screenshots (`python3 tools/crop.py out.png in.png:cx,cy ...`; requires Pillow).

**Hub operations & verification**
- `hub-load.mjs`: loads a dev hub with N islands, M viewers and optional layout saves (`--layouts`, `--saves-per-min`).
- `hub-backup.mjs`: copies a live hub SQLite database via `node:sqlite` `backup()` and runs `PRAGMA integrity_check`.
- `make-name-pool.mjs`: validates `hub/names-adj.txt`, `names-noun.txt` and `names-banned.txt` (lengths, duplicate keys, banned words).

**Fixtures & development helpers**
- `capture-scene.mjs`: rewrites `tests/fixtures/scene-default.json` from `web/office-scene.js` at HEAD (only when a layout change is intended).
- `record-nav.mjs`: records the default island's navigation grid and 500 seeded routes to JSON (`tests/fixtures/nav-gd2.json`).
- `hook-capture.mjs`: unshipped stdin collector that writes raw hook payloads to `$TERRARIUM_CAPTURE_DIR` (prints nothing, exits 0).

## Manual Chrome scripts (`perf-frame.mjs`, `shot.mjs`)

These drive a Chrome you start yourself:

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --remote-debugging-port=9333 \
  --user-data-dir=/tmp/terrarium-chrome about:blank
```

Both take `--at 2026-12-20T21:00:00` (the page's clock is shifted), `--url` (default `http://localhost:4317/`),
`--home` (the HOME the server runs with, default yours: its install secret buys the page's web-session cookie at
`/open`, tools/local-open.mjs; a server from before that is opened as it is) and
`--eval "js"` or `--eval @file.js`: a script run in the page (awaited) first, e.g.
`__office.setState({ dataSource: 'sim', agentCount: 16 })` to switch to simulated agents (`window.__office` is the
page).

## The picture stays the same: op-log and golden images

Twelve scenes (tests/scene-oplog.mjs): 20 Jul 12:00 and 21:00, 20 Oct 12:00, 20 Dec 12:00 and 21:00, 24 Dec 21:00,
each with 0 and 16 simulated agents. A scene is a fresh ClaudeOffice on a fresh set of modules, the clock standing
still (`freezeClock` in cdp.mjs), `Math.random` seeded (mulberry32), the weather off (so clear), 300 frames of 50 ms
with `simTick` every 250 ms, then one `draw` and one `drawSky` at the scene's moment: the scene canvas 2× the scene's
size, the sky's two canvases on a fixed 1600×1400 stage. With agents the first one drops from the EXIT door 2 s
before (a faller on the back canvas); on 24 Dec the sleigh is sent off 7 s before, so it is halfway across with a
present falling (the event draws 20 and 24 Dec alike otherwise).

- `tests/scene-oplog.test.mjs` (in the normal suite, about 1 s): every canvas call of that draw, in node, hashed and
  compared with tests/fixtures/scene-oplog.json, with the sky's canvases and the island's bakes. `UPDATE_OPLOG=1
  node --test tests/scene-oplog.test.mjs` writes the fixture again, only when a change in the picture is meant.
- `golden.mjs`: the same scenes in pixels. It starts its own server (a free port, a temp HOME and CLAUDE_DIR, no hub,
  no `claude` CLI for its usage probe, nothing else from your environment) and its own headless Chrome, stops both by
  PID on every way out, and fails every request but the page's GETs, React and the fonts. Each scene gives: `scene`,
  `back`, `front` (the fresh ClaudeOffice above), `island` (its bake), `props/<x>,<y>` (each prop sprite of the bake,
  named by the tile renderProps gives it, `#2`, `#3` … for a second or third at one tile in draw order, so a bake that
  reorders its props still matches), and `boot`, `boot-back`, `boot-front`: the page as it really boots, its own
  ClaudeOffice and canvases at the page's own size and k, with the clock frozen at the scene's start, Math.random
  seeded, the weather off, every timer and animation frame held and stepped by the tool (300 steps of 50 ms, the
  timers due run at their own time, React let render every fifth step), and its network too: each answer is held until
  the tool hands it over between steps (every one asked so far, in the order asked; before the first step, until the
  page asks nothing more; a request unanswered for 10 s fails the run), and its live stream is a fixed one (no
  session, no plan known), never the server's (whose usage probe, when it ran `claude`, listed it as a live session
  for a few seconds); with agents the page is switched to 16 simulated ones as its settings would, and the sleigh and
  the first faller go off at the same steps as above. All 12 scenes are covered, with and without agents (two runs
  equal). hashes.json keeps the commit and Chrome's version.

```bash
node tools/golden.mjs --record /tmp/golden   # PNGs of each scene, its sky, island bake and props, hashes.json
node tools/golden.mjs --check /tmp/golden    # each image equal / differ (+px) / gone / new; diffs (red) under diff/
node tools/golden.mjs --check /tmp/golden --tolerance 2/255,0.1   # a channel may be off by 2, 0.1 % of pixels
node tools/golden.mjs --check /tmp/golden --tolerance 2/255,0.1 --ruled tools/fixtures/golden-ruled.json
```

GĐ3 (since Task 7) checks against the GĐ2 base with its own rules (`tools/fixtures/golden-ruled-gd3.json`, a
`maxPx` each):

```bash
node tools/golden.mjs --check <golden-base-gd3> --tolerance 2/255,0.1 --ruled tools/fixtures/golden-ruled-gd3.json
```

`--eval @file.js` (GĐ4a Task 11): the same scenes on another island, the document a perf-frame eval script shows
(`tools/fixtures/town-l-eval.js`, or a script of your own whose `__office.useLayout(doc)` names it). The document is
taken from the script in node (nothing else of it runs: the scenes keep their own agents and camera), the fresh
ClaudeOffice's scene adopts its build and the booting page (opened with `?debug`) is handed it once it has mounted.
(GĐ4b Task 2: before that adopt, the page's own stopped office stops following the server's layout and its pull in
flight is waited out: its answer, the default, used to be adopted over the document now and then, and the scene drawn
at the medium island's size; a scene during which another document was adopted now fails instead of being kept.)
Record and check each island in a directory of its own:

```bash
node tools/golden.mjs --record /tmp/golden-town-l --eval @tools/fixtures/town-l-eval.js
node tools/golden.mjs --check /tmp/golden-town-l --eval @tools/fixtures/town-l-eval.js
```

The hub's islands have their own tool, `golden-hub.mjs` (GĐ6b Task 7; see "Hub golden images" at the end).

`--ruled <file.json>` (since phase 2): picture changes ruled acceptable, `{ size: [w, h], rules: [{ scene: '*' |
name, image: name or [names], rect: [x0, y0, x1, y1], why, maxPx? }] }`, each rect in the scene's own px (`size`,
LW × LH) and scaled to the image checked. The differing pixels inside a rect are left out of the tolerance count,
printed as `ruled: N px in <rect> (why)` and drawn blue in the diff image; everything outside still counts. A pixel
goes to the first rule whose rect holds it; a rule with `maxPx` (C19, GĐ3 Task 7) fails its image past that many. An image that
differs but passes prints `within the tolerance: N px (p %)`. The rects are kept tight round what was ruled
(tools/fixtures/golden-ruled.json says which change and why).

Record on the commit before a change, check after it; keep the directory out of the repo. `--record` takes only an
empty directory or one it wrote (it has hashes.json) and replaces only its own files there; never `~/.claude*`. About
80 s a run (the boot pictures take most of it), and it needs the network for React and the fonts. `--check` fails on
any image not equal, and when a recorded scene is not drawn or a drawn one was not recorded; another Chrome version
than the recorded one is only a warning (re-record on the base when pixels differ for that). A directory recorded
before boot and place-named props shows every prop gone/new and boot new: record the base again. `--ab` comes in
phase 3.

What they do not see: the op-log and the fresh-ClaudeOffice pictures draw once, cold, at k = 2; only `boot` sees the
page's own k, boot and React path, and only at its last frame, from an empty HOME (no real sessions, no world); the
weather is forced off, which also drops the snowfall the event forces. The op-log fails but golden is equal → the
picture is unchanged: re-record the op-log deliberately (`UPDATE_OPLOG=1`) and say why in the commit.

## Baseline 2026-11-10 (before the Christmas event; 1512×982 @2x, 9 s, first 60 frames left out)

| Scene | ms p50 / p95 | canvas calls | first bake (island + props) | later bakes |
|---|---|---|---|---|
| 20 Dec 12:00 | 3.7 / 4.5 | 18,915 | 37.6 + 9.6 ms | 8–10 + 11–15 ms |
| 20 Dec 21:00 | 3.6 / 4.3 | 18,721 | 34.9 + 10.5 ms | 8–12 + 14–21 ms |
| 20 Jul 12:00 | 3.6 / 4.2 | 18,500 | 33.9 + 11.0 ms | 8–10 + 9–14 ms |
| 20 Oct 12:00 | 3.6 / 4.5 | 19,089 | 33.9 + 8.6 ms | 7 + 10 ms |
| 20 Dec 21:00, `?wallpaper=1` | 5.1 / 6.3 | 18,709 | 33.8 + 10.5 ms | |

GC: 0.1–0.5 % of the profile.

## Budget for the Christmas event (docs/specs/2026-11-10-christmas-event-design.md §3.4)

Against the same scene: ms p50 +0.4, p95 +1; canvas calls +900 by day, +1,400 by night; a bake (island + props) at
most 65 ms the first time (cold) and 45 ms after that.

## After phase 1, winter snow with depth (2026-11-10)

Measured alternately with July on a loaded machine, so compare within a row of runs, not with the baseline above.

| Scene | ms p50 / p95 | canvas calls |
|---|---|---|
| 20 Jul 12:00 (unchanged code path) | 3.2–3.7 / 4.2–4.5 | 18,510 |
| 20 Dec 12:00 | 3.6–3.8 / 4.6–4.8 | 18,980 (+65 on the baseline) |
| 20 Dec 21:00 | 3.7–3.9 / 4.7–4.9 | 18,770 (+50) |

Bakes timed directly in the page (12 runs each, median, k = 2.3): summer props 9 ms + island 5.5 ms; winter with snow
props 20 ms + island 6.5 ms.

## After phase 2, the Christmas event (2026-11-10)

Again measured alternately with July, on a machine busy with other things.

| Scene | ms p50 / p95 | canvas calls |
|---|---|---|
| 20 Jul 12:00 | 5.3 / 6.6–7.1 | 18,510 |
| 20 Dec 12:00, event level 3 | 5.2–5.5 / 7.0 | 18,825 (−90 on the baseline: no three small trees a frame) |
| 20 Dec 21:00, event level 3 | 5.0–5.7 / 6.2–7.6 | 18,905 (+185) |
| 20 Dec 21:00, `?wallpaper=1` | 4.1 / 5.9 | 18,870 (+160) |

Bakes timed directly in the page (median of 12, k = 2.3, same load): summer props 9 ms + island 5.5 ms; winter with snow
28–32 + 7 ms; winter with the event 33–36 + 7 ms.

The wallpaper app's GPU share could not be measured: its windows were covered, and WebKit pauses a covered page.

## After phase 3, Christmas outfits (2026-11-10)

Sixteen simulated agents (four of them sub-agents) standing on the lawn, paused, 20 Dec 21:00, event level 3; the same
scene with the outfits taken off, measured alternately:

| Scene | ms p50 / p95 | canvas calls |
|---|---|---|
| outfits on | 3.9 / 4.9 | 19,339–19,357 |
| outfits off | 4.0 / 4.9–5.0 | 19,291–19,323 |

So 16 to 66 calls for sixteen people (1 to 4 each; the budget was 8 each). The dogs' clothes are baked into their
sprites and cost nothing a frame.

## After phase 4, Christmas critters (2026-11-11)

Same build, 24 Dec 21:00, 8 simulated people, the sleigh kept flying (`__sleigh()` every second), with the critters
and with them switched off in the page (`critterItems`, `drawSleigh`, `stepCritters` stubbed), runs interleaved:

| | calls p50 | ms p50 |
|---|---|---|
| critters off | 19,314 / 19,284 | 6.6 / 5.7 |
| critters on | 19,279 | 6.4 |

The critters are at most 14 `drawImage` calls a frame (3 reindeer and one nose glow, 2 elves, 4 penguins, the pile,
the sleigh, 2 parcels); that is inside the run-to-run spread of the people walking about (about ±20 calls). The
island is not baked again for them.


## After phase 5, Christmas things to do (2026-11-11)

Same build, 20 Dec 12:00, 16 simulated people, paused with one person posed at each of the event's five spots and one
at the espresso machine, with the event's idle drawing and with it switched off in the page (`idleXmasItems`,
`xmasArms` stubbed), runs interleaved:

| | calls p50 | ms p50 |
|---|---|---|
| off | 19,474 / 19,542 | 6.6 / 6.3 |
| on | 19,578 / 19,527 | 6.8 / 6.7 |

The difference is inside the run-to-run spread (about ±50 calls with snow falling). Counted in the code, all five
activities in use at once add about 30 `fillRect` calls: the arms (about 2 more than the usual ones per person), the
rolled snowball 6, the skater's trail 8, the snowball in the air 3, a puff of breath 2. The island is not baked again.

## After the Christmas landmark, Notre-Dame of Saigon (2026-11-12)

Same build, no agents, with the landmark and with it switched off in the page (`cathedralItems` stubbed,
`EventLandmark.site` returning null, the island baked again), runs interleaved, two of each:

| Scene | calls p50, on | calls p50, off | ms p50, on / off |
|---|---|---|---|
| 20 Dec 21:00, event level 3 | 16,081–16,098 | 16,044–16,060 | 3.6–3.7 / 3.4–3.6 |
| 24 Dec 21:00, Christmas Eve | 16,100–16,104 | 16,042–16,049 | 3.3–3.5 / 3.3–3.4 |
| 20 Dec 12:00, event level 3 | 16,082–16,090 | 16,067–16,074 | 3.3–3.4 / 3.3–3.5 |
| 20 Jul 12:00, no event | 15,711–15,712 | 15,712 | 3.3 / 3.4 |

So +20 to +55 calls a frame after dark, about +55 on Christmas Eve and +10 to +25 by day. Counted in the code at
level 3: by day 24 bulb rectangles and the star's 3; after dark also one sprite for all the windows, 3 halos, the
manger's light and a glow under each lit bulb (about 12). In July the frame is the same with and without.

Bakes as `perf-frame.mjs` reports them (island + props; the island's is the same code either way): a later bake
12–14 + 14–23 ms with the landmark and 13–14 + 12–18 ms without; the first bake of a page 36–51 + 11–24 ms
and 35–39 + 12–16 ms. The building is worked out once per event level and snow depth (about 1 ms) and only recoloured
after that, so the difference stays inside the spread, under the 45 ms a later bake may take. GC 0.3–0.5 % either way.

## After labelled assets and event packs (2026-11-18)

Before is `claude/assets-wiki` @ 69937da (the event in weekly levels), after is `claude/asset-labels` (labels, theme
packs, Christmas whole from its first day, the three event trees by the office stamped from kept sprites). No
agents, the Event choice on Auto, three runs of each scene alternated before / after; medians, ranges in brackets.

| Scene | calls before | calls after | ms p50 before / after | ms p95 before / after |
|---|---|---|---|---|
| 20 Jul 12:00 | 15,713 | 15,714 | 4.0 (3.5–4.7) / 4.1 (3.7–4.5) | 5.9 / 5.8 |
| 20 Dec 12:00 | 16,085 | 16,727 | 4.1 (3.6–4.5) / 4.4 (3.9–4.5) | 5.4 / 6.0 |
| 20 Dec 21:00 | 16,099 | 16,737 | 4.3 (3.7–4.8) / 3.8 (3.7–5.2) | 6.4 / 6.0 |

The calls today are not those of 2026-11-10 (that July was 18,500, this one is 15,714), so each side is read against
its own July, in the same scene. What December adds over July:

| | by day (12:00) | by night (21:00) |
|---|---|---|
| baseline 2026-11-10, winter without the event | +415 | +221 |
| after, winter with the event | +1,013 | +1,023 |
| the event's own cost (after − baseline) | **+598** (budget +900) | **+802** (budget +1,400) |

So inside the budget of docs/specs/2026-11-10-christmas-event-design.md §3.4. Against the branch before, the event
now costs about +640 calls by day and by night: what it shows on every one of its days (D1), counted per call site
in a frame. That is the light strings on the restroom block's walls as well as the office's (about 300), frost and
a star on the windows (about 140), a decoration on every desk with or without an owner (about 55), the corridor
runner (about 45), and the shelf, pot plants and clock (about 80). The three decorated Christmas trees by the office
cost 3 `drawImage` calls a frame (web/event-tree-sprite.js: four kept pictures of the tree's lights, one sprite per
tile by day on the scene's own pixel grid, one tinted sprite for all after dark) instead of about 280 rectangles.
The p50 moves by −0.5 to +0.3 ms against the same scene before and by at most +0.3 ms against July, inside the
run-to-run spread. Bakes (island + props) after 36–58 + 8–20 ms, before 42–54 + 10–21 ms, on a busy machine; GC
0.1–1.0 % on both sides. No page errors in any run.

## Island builder phase 0 (2026-11-20)

The catalogue, the painter registry and the new build art are additive; the live scene modules only gained painter
registrations and one pure extraction (`web/office-draw-fixtures.js`). Checked against the branch base (29e4445):
`golden.mjs --check` 12 of 12 scenes equal, and the same scene in three alternating rounds, base served first, 20 Dec
21:00, 16 simulated agents, two servers on their own ports:

| Round | base ms p50 / p95 | base calls | branch ms p50 / p95 | branch calls |
|---|---|---|---|---|
| 1 | 3.9 / 5.2 | 17,633 | 3.7 / 5.0 | 17,626 |
| 2 | 3.7 / 4.7 | 17,603 | 3.8 / 4.9 | 17,624 |
| 3 | 3.8 / 4.9 | 17,637 | 3.7 / 4.9 | 17,659 |

p50 3.7–3.9 on both sides and calls within 0.2 % (the people walking about move it by about ±20), so the page costs
the same as before; bakes are in the same range too (island 37–45 ms cold, props 11–21 ms).

### Perf procedure (phase 0), exact commands

**Warning: `perf-frame.mjs` defaults to `--url http://localhost:4317/`, a live server. Always pass your own `--url`.**
Two checkouts, two servers on their own ports and a throwaway home, one headless Chrome, rounds alternating:

```sh
REPO=$PWD; T=$(mktemp -d)                      # the checkout under test; all temp state lives in $T
git worktree add "$T/base" <sha>                # the commit to compare against; the branch under test is this checkout
mkdir -p "$T/home/.claude" "$T/chrome"
# exec: the subshell becomes node, so the PID written is the server's and kill stops it
# TERRARIUM_CLAUDE: no program there, so the usage probe never runs the real `claude` (its sign-in is in the
# login Keychain, which the throwaway HOME does not hide)
(cd "$T/base" && PORT=4411 HOME="$T/home" CLAUDE_DIR="$T/home/.claude" TERRARIUM_HUB=http://127.0.0.1:9 \
  TERRARIUM_CLAUDE="$T/no-claude" exec node server.js) & echo $! > "$T/base.pid"
(cd "$REPO"   && PORT=4412 HOME="$T/home" CLAUDE_DIR="$T/home/.claude" TERRARIUM_HUB=http://127.0.0.1:9 \
  TERRARIUM_CLAUDE="$T/no-claude" exec node server.js) & echo $! > "$T/branch.pid"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --user-data-dir="$T/chrome" \
  --remote-debugging-port=9333 about:blank & echo $! > "$T/chrome.pid"
# alternate, base first, 3 rounds; the same --at every time
for i in 1 2 3; do
  node tools/perf-frame.mjs --url http://localhost:4411/ --home "$T/home" --port 9333 --at 2026-12-20T21:00:00   # base
  node tools/perf-frame.mjs --url http://localhost:4412/ --home "$T/home" --port 9333 --at 2026-12-20T21:00:00   # branch
done
# stop by PID only, then drop the second checkout
kill $(cat "$T/base.pid") $(cat "$T/branch.pid") $(cat "$T/chrome.pid")
git worktree remove --force "$T/base"
```

The ports (4411, 4412, 9333) are examples: any free ones will do, never 4317. Fake the 16 agents with the usual
`--eval @file.js` if the comparison needs them.

## Island builder phase 1 (2026-11-20)

The island is now worked out from a layout document (`LayoutBuild.build(LayoutDefault.make())`, adopted by
web/office-scene.js); the scene's draw list keeps what does not move sorted once per bake (web/office-draw-static.js)
and merges the people, dogs and desks into it each frame. Checked against the branch base (dea7634, which draws as
main does): the op-log of all 12 scenes unchanged (fixture not re-recorded), `golden.mjs --check` 12 of 12 scenes
equal. Perf as in phase 0 (two servers with their own temp HOME, one headless Chrome), 16 simulated agents
(`--eval` running `__office.setState({ dataSource: 'sim', agentCount: 16 })` and waiting 4 s), base first, three
scenes per round. The machine was heavily loaded (load average 13 rising to 24 during rounds 1–3, steady at 21–26
for rounds 4–6), so frame times are about 2.5× the baseline above; read base and branch against each other only.

| Round | Scene | base ms p50 / p95 | base calls | branch ms p50 / p95 | branch calls |
|---|---|---|---|---|---|
| 1 | 20 Dec 12:00 | 5.1 / 6.6 | 17,592 | 5.7 / 8.4 | 17,612 |
| 1 | 20 Dec 21:00 | 5.8 / 7.1 | 17,609 | 6.1 / 8.5 | 17,664 |
| 1 | 20 Jul 12:00 | 6.3 / 10.8 | 16,523 | 6.3 / 8.5 | 16,541 |
| 2 | 20 Dec 12:00 | 8.4 / 14.6 | 17,626 | 10.6 / 17.3 | 17,598 |
| 2 | 20 Dec 21:00 | 10.6 / 15.5 | 17,631 | 10.3 / 14.7 | 17,645 |
| 2 | 20 Jul 12:00 | 9.4 / 13.6 | 16,479 | 9.4 / 14.2 | 16,520 |
| 3 | 20 Dec 12:00 | 11.1 / 15.6 | 17,644 | 10.6 / 16.1 | 17,676 |
| 3 | 20 Dec 21:00 | 10.9 / 16.1 | 17,644 | 11.1 / 15.8 | 17,662 |
| 3 | 20 Jul 12:00 | 9.6 / 14.0 | 16,512 | 10.3 / 14.3 | 16,491 |
| 4 | 20 Dec 12:00 | 10.7 / 15.5 | 17,628 | 10.7 / 15.0 | 17,596 |
| 4 | 20 Dec 21:00 | 10.3 / 14.4 | 17,589 | 10.4 / 14.1 | 17,625 |
| 4 | 20 Jul 12:00 | 11.1 / 15.8 | 16,521 | 10.6 / 14.7 | 16,518 |
| 5 | 20 Dec 12:00 | 10.3 / 16.1 | 17,611 | 9.8 / 15.1 | 17,589 |
| 5 | 20 Dec 21:00 | 9.7 / 15.2 | 17,622 | 9.8 / 13.6 | 17,667 |
| 5 | 20 Jul 12:00 | 8.9 / 12.2 | 16,528 | 8.5 / 11.8 | 16,503 |
| 6 | 20 Dec 12:00 | 9.4 / 12.9 | 17,654 | 9.0 / 12.5 | 17,631 |
| 6 | 20 Dec 21:00 | 9.3 / 12.8 | 17,639 | 8.8 / 12.1 | 17,626 |
| 6 | 20 Jul 12:00 | 8.3 / 11.5 | 16,456 | 8.2 / 11.1 | 16,510 |

Medians of the six rounds, branch against base: p50 +3.6 % (20 Dec 12:00), +0.5 % (20 Dec 21:00), −2.2 % (20 Jul
12:00); calls −0.1 %, +0.15 %, 0.0 % (the people walking about move them by about ±40). Rounds 4–6 alone, at a steady
load: −3 %, +1 %, −4.5 %. The +26 % of 20 Dec 12:00 in round 2 came while the load was climbing (its base ran first)
and is not repeated in any later round. Bakes are in the same range on both sides (island 50–100 ms, props 9–53 ms on
this load); GC 0.2–3.3 % on both; no page errors. Boot builds the scene from the default document:
`LayoutBuild.build(LayoutDefault.make())` takes about 50–70 ms in node, and tests/layout-build-time.test.mjs keeps it
under 120 ms (median of nine after two warm-up builds; a
batch over the limit is measured again, up to three, so a busy machine does not fail it).

## Island builder phase 2 (2026-11-20)

### The heavy fixture

`tools/fixtures/heavy-layout.js` (`heavy()`, node) is the default island plus items up to every limit of the
catalogue and every definition's own max (`Catalog.maxOf`, the product owner's per-item caps) where the island has
room: 400 items as the limits count them (`LayoutRules.counts`: not the two blockers and the hidden fishing chair, so
the document holds 403), 32 desks (16 on the grass south of the office, an outdoor office), 120 plants, 20 lamps, 3
kennels, the church and the big tree on their fixed cells (so December's frames draw them: the page shows the document
as the user's own), 12 benches, 8 zone signs, the office's floor filled with the pantry's and the office's furniture
each to its max (counters with their pieces, sofas, booths, café tables, stools, fridges, vending machines, tables,
bookshelves, rugs, pendants...: `INDOOR` in the file; each blocking piece only where every seat, the door, the
restroom and every spot stay reached), rocks to fill the total, `critters { dogs: 3, bears: 2, birds: true }`; 25 KB
of JSON; the same document every call (tests/heavy-layout.test.mjs). Under their max: what the plant, lamp or total
limits leave no room for, the wall pieces (the editor places none yet) and the partition (its L leaves walkable cells
inside its drawing; since GĐ3 Task 5 eight of them stand on the office floor, below). The rules (web/layout-rules.js) find nothing to reject or mend in it and every seat is reached.

**Heavy per frame (GĐ2 Task 10).** Phase 1's fixture added 162 rocks, which lie in the lawn's bake and cost a frame
nothing. Page canvas calls p50 and frame ms p50 / p95 (perf-frame, 32 simulated agents, one server and one headless
Chrome, load average ~4, three runs of the heavy layout, all within 0.2 %):

| Scene | default | heavy, Task 10 | budget (spec 9) |
|---|---|---|---|
| 20 Jul 12:00 | 17,033 calls, 3.4 / 4.1 ms | 30,261–30,320 calls, 6.7–6.8 / 7.5–7.8 ms | 45,000 calls, 9 / 12 ms |
| 20 Dec 21:00 | 18,392 calls, 3.8 / 4.4 ms | 31,664–31,711 calls, 7.1 / 7.9 ms | 45,000 calls, 9 / 12 ms |

Scene canvas calls of one frame in node (`node tests/heavy-calls.mjs`, the recording canvas of tests/scene-oplog.mjs,
which counts more than perf-frame, so compare among themselves only), 0 / 16 agents:

| Scene | default | heavy, phase 1 (162 rocks) | heavy, Task 10 |
|---|---|---|---|
| 20 Jul 12:00 | 48,209 / 50,997 | 58,540 / 61,308 | 97,821 / 100,386 |
| 20 Dec 12:00 | 49,528 / 52,364 | 59,949 / 62,706 | 99,344 / 102,137 |

The baseline below was measured on phase 1's fixture; the perf gate at the end of phase 2 runs on this one.

The page cannot import tools/, so `tools/fixtures/heavy-eval.js` is generated from it
(`node tools/fixtures/heavy-layout.js`; the test fails when it is stale): a plain script (the `await` is inside an
async function it returns) that calls `__office.useLayout(doc)` and `__office.setState({ dataSource: 'sim',
agentCount: 32 })`, then waits 4 s. **`useLayout` exists only with `?debug`, so load the page with it:**

```sh
node tools/perf-frame.mjs --url "http://localhost:<port>/?debug" --home <the server's HOME> --port <chrome port> --at 2026-12-20T21:00:00 \
  --eval @tools/fixtures/heavy-eval.js
```

(the perf procedure above: own server on a free port, never 4317, throwaway HOME, one headless Chrome, stop by PID).

### Baseline of the heavy fixture, on the phase 1 head (8ad79ae)

32 simulated agents, three alternating runs per scene, one server and one Chrome. The machine was loaded (load
average 12–15 at the start of each run, see `uptime`), so read these as an upper bound and against runs of the same
condition only. For scale, the default island with the same 32 agents at 20 Dec 21:00, two runs: 8.7 / 12.6 and
8.3 / 12.0 ms, 17,650 calls.

| Run | Scene | ms p50 / p95 | calls p50 | load average (1 min) |
|---|---|---|---|---|
| 1 | 20 Dec 21:00 | 7.3 / 12.7 | 20,349 | 13.4 |
| 1 | 20 Jul 12:00 | 5.7 / 10.6 | 19,164 | 12.0 |
| 2 | 20 Dec 21:00 | 10.0 / 16.2 | 20,423 | 11.9 |
| 2 | 20 Jul 12:00 | 8.4 / 12.3 | 19,093 | 15.0 |
| 3 | 20 Dec 21:00 | 5.9 / 8.3 | 20,430 | 14.5 |
| 3 | 20 Jul 12:00 | 5.2 / 7.6 | 19,193 | 12.0 |

Medians of the three: 20 Dec 21:00 p50 7.3 (5.9–10.0), p95 12.7, 20,423 calls; 20 Jul 12:00 p50 5.7 (5.2–8.4), p95
10.6, 19,164 calls. The calls are steady (about +2,750 over the default island with 32 agents, 17,650), the times
move with the load (the quietest run, 3, is 5.2–5.9 / 7.6–8.3 ms). GC 0.7–1.1 %, no page errors.

`LayoutBuild.build(heavy())` in node, median of nine after two warm-up builds, at the same load: 26 ms (min 19.5,
max 37); the default's 31 ms (min 21, max 38), so the heavy build costs no more than the default's (rocks, lamps
and plants are one cell each).

### GĐ2: thứ tự chen của nhân vật (Task 3: the frame walks the draw graph)

The frame draws the floor flat, then walks `built.draw` (web/office-draw-walk.js): the walls a strip at a time
(web/office-draw-walls.js, today's wall pieces clipped to each strip's screen columns), the rims drawing the floor
cells in front of each strip after it, the items, and the actors slotted among them. The strip behind the walls
(`behindWalls`) is gone. tests/order-diff.test.mjs holds every difference from phase 1's op-log
(tests/fixtures/oplog-gd1.json, cut into units) to the lists in tests/fixtures/order-diff.json: the walls' and the
floor's calls are phase 1's (as sets), every other unit is phase 1's to the call, and only these moved:

| Scenes | bound pairs | free pairs | actor moves | of which people |
|---|---|---|---|---|
| 20 Jul 12:00, 20 Oct 12:00, 0 agents | 244 | 388–389 | 4 (2 dogs, the rug, a restroom tile entry) | 0 |
| same, 16 agents | 244 | 388–389 | 9 | 5 |
| 20 Jul 21:00, 0 / 16 agents | 244 | 388 | 5 / 12 | 0 / 7 |
| 20 Dec 12:00 / 21:00, 24 Dec 21:00, 0 agents | 254 | 445 | 41–43 (the event's overlays drawn with their node; strings, wreaths, a snowman) | 0 |
| same, 16 agents | 254 | 445 | 47–50 | 6–7 |

Bound pairs are pairs phase 1 drew against the graph (its strip behind the walls first, the pantry's hand-keyed
depths); free pairs the graph leaves to the priority. The people move only within a few nodes, e.g. at 20 Jul 12:00
with 16 agents (actor: before < . < after, then phase 1's):

- person 1: desk.2 < . < seg:0,6,n (was seg:1,6,n < . < tree.21.-13)
- person 3: desk.11 < . < seg:12,6,n (was pot.2 < . < pantry.planter.0)
- person 4: desk.11 < . < seg:12,6,n (was seg:12,8,n < . < pantry.cabinet.0#0)
- person 8: seg:11,6,n < . < seg:8,9,w (was seg:8,9,w < . < desk.5)
- person 14: seg:8,10,w < . < seg:19,0,w (was seg:12,8,n < . < pantry.cabinet.0#0)

An actor standing in an item's rectangle (at the arcade, on a sofa) goes after the item when its depth of today is at
least the item's, as phase 1 merged them (without it the arcade covered its player: 2,000 px on 20 Dec 12:00 boot).

Golden against phase 1 (fe3a434), `--tolerance 2/255,0.1 --ruled tools/fixtures/golden-ruled.json`: 12/12. Every
differing image, by its pixels outside the ruled rects (scene / boot):

| Scene | scene | boot |
|---|---|---|
| 20 Jul 12:00, 0 / 16 | 1,208 / 1,149 (0.029 / 0.028 %) | 2,403 / 4,668 (0.048 / 0.100 %) |
| 20 Jul 21:00, 0 / 16 | 1,035 / 1,083 (0.025 / 0.026 %) | 1,909 / 3,342 (0.038 / 0.072 %) |
| 20 Oct 12:00, 0 / 16 | 1,236 / 1,193 (0.030 / 0.029 %) | 2,209 / 4,232 (0.044 / 0.091 %) |
| 20 Dec 12:00, 0 / 16 | 1,340 / 1,386 (0.033 / 0.034 %) | 3,502 / 4,359 (0.070 / 0.093 %) |
| 20 Dec 21:00, 0 / 16 | 1,110 / 1,122 (0.027 / 0.027 %) | 3,774 / 3,652 (0.076 / 0.078 %) |
| 24 Dec 21:00, 0 / 16 | 1,110 / 1,108 (0.027 / 0.027 %) | 3,848 / 3,657 (0.077 / 0.078 %) |

Every diff image of the 16-agent scenes was looked at. What is left is 1 px lines: the walls' base lines (the floor's
edge drawn after the strip where phase 1 drew it after all the walls), the row of rim cells' clip edges, and on the
boot pictures (the page's own k, not a whole number) the walls' caps and trims drawn under a strip's clip (Chrome
rasterizes their edges a level or two apart there). No person, dog or item is drawn over or under anything it was
not before, outside the ruled rects. 20 Jul 12:00 with 16 agents' boot sits at the limit (0.100 %), all of it those
lines.

Ruled (tools/fixtures/golden-ruled.json, both rects on every scene's scene and boot pictures): the pantry planters now
stand in front of the glass partitions at x = 19 and y = 8 (the graph: the glass is behind them); phase 1 drew the
glass over their bamboo and leaves because PantryItems.depths keyed the planters by the wall (20 + y / 100). Ruled
by the controller as right (the planters stand on the pantry side). 1,290–1,425 px per rect on a scene picture,
1,595–1,884 on boot. Before / after crops (outside the repo, one-off): `planters-2-3.png` (the bamboo of planters 2
and 3 over the y = 8 glass and the x = 19 glass south of the corridor, at scene px 490–547 × 395–436) and
`planters-0-1.png` (planters 0 and 1 over the x = 19 glass north of the corridor, 597–666 × 328–385): on the left
phase 1, the glass panes and their rails across the leaves; on the right the leaves whole in front of the panes.
`wallcab-fridge.png` shows the wall cabinet drawn over the fridge's edge again, as in phase 1 (a piece hung on a wall
is a node after its wall and after what stands against the wall where their columns meet).

Canvas calls of the default, page paint calls p50 (perf-frame, three alternating runs, fe3a434 / now): 20 Dec 21:00
16,737 / 16,827 (+0.5 %), ms p50 5.1 / 5.1; 20 Jul 12:00 15,722 / 15,782 (+0.4 %), ms p50 4.6 / 4.7. Op-log calls
(every call, node, tests/scene-oplog.mjs's scenes): +0.7–0.8 % in July and October, +1.0–1.1 % in December (the
clip of each strip, the wall polygons crossing a strip's edge, the rims' floor paint near their cells).

### GĐ2 Task 5: the idle spots in document order (the order changed once)

Phase 1 listed the idle spots (IDLE_SPOTS) and the device lights (PropUse.NAMES) in today's order by a table in
web/build-spots.js (`RANK`), because an agent held a spot by its number. Since Task 5 people hold a spot by its key
(`a.spotKey`, `'pantry.fridge#0'`) and a desk by its item's id (`a.deskId`; web/office-rebuilt.js), so the table is
gone: the spots come in document order (each item's where the item is; a block with no item, the land's place standing
in, after the items), then LayoutDefault.FREE_SPOTS' groups, the event's last. The same 40 spots (the fixture's
IDLE_SPOTS compared as a set before it was written again; nothing else in tests/fixtures/scene-default.json changed),
in this order now:

    pantry.fridge, pantry.drinkfridge, pantry.espresso, pantry.grinder, pantry.sink, pantry.microwave,
    pantry.island #0-3, pantry.cafetable.0-2, pantry.foosball #0-1, bench, fish, wc #0-4, smoke #0-4, lake #0-1,
    free.arcade #0-1, free.lounge #0-3, event #0-4

(GĐ5 Task 6: the free groups are their pieces' own late spots now, keyed `pantry.arcade.0#0`, `pantry.arcade.1#0`,
`pantry.sofa#0-3`, in the same place of the order; LayoutDefault.FREE_SPOTS is gone.)

(was: the kitchen with the drinks fridge after the microwave, the island, the cafe tables, the arcades, the foosball,
the lounge, the smoking corner, the restroom, the lake, the bench, the fishing spot). The device lights follow the
same rule: `drinkfridge` now comes after `fridge` (PropUse's today is the default build's table, worked out from its
items; every prop is read by name, so nothing lights differently).

Who goes where moved: an idle person picks a free spot at random by its number (RestroomLogic.pickIdle), so the same
draws now land on other spots. In the op-log scenes that is 20 Jul 21:00, 20 Dec 21:00 and 24 Dec 21:00 with 16
agents (re-recorded once, tests/fixtures/scene-oplog.json); the noon scenes and every 0-agent scene are unchanged. The
whole picture change comes from the order alone: the op-log hashes of the 16-agent scenes are the same with only
web/build-spots.js changed as with all of Task 5.

Golden against golden-base-gd2 (6812fbb), `--tolerance 2/255,0.1`, no rects ruled: 7/12 scenes equal. Differing, all
16-agent pictures: 20 Jul 12:00 boot 12,084 px (0.259 %), 20 Jul 21:00 scene 12,567 px (0.306 %), 20 Oct 12:00 boot
12,074 px (0.258 %), 20 Dec 12:00 boot 5,930 px (0.127 %), 20 Dec 21:00 scene 4,557 px (0.111 %); 24 Dec 21:00 scene
2,351 px (0.057 %, within). Every diff image was looked at: only people at other spots or desks (a monitor lit or dark
with them), the dogs that go to greet them, and their footprints in the snow. tests/order-diff.test.mjs, which
holds the units of these scenes to phase 1's, fails on the three night scenes with 16 agents for the same reason.

### The perf gate at the end of phase 2 (Task 18, 2026-11-21)

Measured on 5bff9db (Build mode whole), as in the phase 0 procedure above (two servers with their own ports and a
throwaway HOME, `TERRARIUM_CLAUDE` pointing at nothing, one headless Chrome, stopped by PID; the base a `git worktree`
of 8ad79ae, the phase 1 head). Nothing else ran on the machine; the 1-minute load average is given for each run.

**Default island, phase 1 (8ad79ae) against phase 2**, 16 simulated agents (`__office.setState({ dataSource: 'sim',
agentCount: 16 })`, 4 s), three rounds, base first, the three scenes in each round. ms p50 / p95, page canvas calls p50:

| Round | Scene | base | base calls | phase 2 | phase 2 calls | load (base / phase 2) |
|---|---|---|---|---|---|---|
| 1 | 20 Dec 12:00 | 3.6 / 4.7 | 17,584 | 3.6 / 4.4 | 17,703 | 2.9 / 3.2 |
| 1 | 20 Dec 21:00 | 3.5 / 4.2 | 17,617 | 3.7 / 4.4 | 17,775 | 3.1 / 3.3 |
| 1 | 20 Jul 12:00 | 3.3 / 3.8 | 16,556 | 3.4 / 3.9 | 16,583 | 3.4 / 3.2 |
| 2 | 20 Dec 12:00 | 3.6 / 4.1 | 17,616 | 3.7 / 4.3 | 17,731 | 3.1 / 2.9 |
| 2 | 20 Dec 21:00 | 3.6 / 4.0 | 17,647 | 3.7 / 4.3 | 17,765 | 2.7 / 2.4 |
| 2 | 20 Jul 12:00 | 3.5 / 3.9 | 16,561 | 3.4 / 3.9 | 16,595 | 2.5 / 2.6 |
| 3 | 20 Dec 12:00 | 3.6 / 4.1 | 17,620 | 3.7 / 4.3 | 17,753 | 3.1 / 3.1 |
| 3 | 20 Dec 21:00 | 3.6 / 4.1 | 17,639 | 3.8 / 4.4 | 17,771 | 2.9 / 2.9 |
| 3 | 20 Jul 12:00 | 3.3 / 3.7 | 16,465 | 3.5 / 3.9 | 16,587 | 2.8 / 2.6 |

Medians of the three, phase 2 against phase 1: p50 +2.8 % (20 Dec 12:00, 3.6 → 3.7 ms), +2.8 % (20 Dec 21:00),
+3.0 % (20 Jul 12:00, 3.3 → 3.4 ms), within the gate's +10 % (a step of 0.1 ms is 3 % here). Calls +0.65 %, +0.75 %,
+0.19 % (+115, +132, +31): the walls drawn a strip at a time under their own clip since Task 3 (it measured +0.4–0.5 %
on the page, +0.7–1.1 % in the op-log, December the most), the rest the people walking about (±40 a run). No other
rise: the overlay draws nothing outside Build mode, and the frame walks the same draw list. GC 0.3–0.7 % on both
sides, no page errors.

**Heavy fixture** (`tools/fixtures/heavy-eval.js`, `/?debug`, 32 simulated agents), three runs per scene on 5bff9db:

| Run | Scene | ms p50 / p95 | calls p50 | load |
|---|---|---|---|---|
| 1 | 20 Jul 12:00 | 7.0 / 7.6 | 30,266 | 2.5 |
| 1 | 20 Dec 21:00 | 7.4 / 8.2 | 31,705 | 2.5 |
| 2 | 20 Jul 12:00 | 7.1 / 7.8 | 30,304 | 2.7 |
| 2 | 20 Dec 21:00 | 7.4 / 8.3 | 31,760 | 3.0 |
| 3 | 20 Jul 12:00 | 7.0 / 7.7 | 30,245 | 3.0 |
| 3 | 20 Dec 21:00 | 7.4 / 8.0 | 31,653 | 3.3 |

Under the budget (p50 ≤ 9 ms, p95 ≤ 12 ms, ≤ 45,000 calls) with room: worst p50 7.4, p95 8.3, 31,760 calls, the same
as Task 10 measured (30.3k / 31.7k). So the third lever of the plan (stamping still items into a cached layer,
`web/item-stamp.js`) was not built: the gate does not need it.

**Build mode** (in the page, a script over the DevTools protocol, 16 simulated agents, the default at 20 Dec 21:00 on
three fresh servers, heavy() at 20 Jul 12:00 with its 32 agents; load 3.4–3.6):

| | default | heavy (403 items) |
|---|---|---|
| Enter on the untouched default / the layout shown (`buildOpen`: one build of the draft, the overlay) | 40–45 ms | 37 ms |
| Enter again on the user's own document (the shown build reused) | 1.4–1.7 ms | 1.7 ms |
| `enterBuild` whole (tab check, GET /api/layout, open) | 42–51 ms | 49 ms |
| Pointer move, 400 over the island (two picks and a reduce, no build) | mean 0.010 ms, p95 0.1, max 0.8 | mean 0.013 ms, p95 0.1 |
| Dragging an item, 30 moves (no build during the drag) | mean 0.007–0.013 ms, max 0.1 | mean 0.010 ms, max 0.1 |
| The drop (one build with the land of the build before, the rules, adopt) | 15.2–15.3 ms | 16.2 ms |
| Done (PUT /api/layout, the server's check in its worker, adopt) | 59–74 ms | 83 ms |

The frame while building, the default: ms p50 3.7 / 3.7 and 17,757 / 17,679 calls against 3.6 / 3.7 and 17,707 /
17,691 not building (two runs each): nobody is stepped; the overlay is its own canvas, drawn on a change only.

**In node** (median of nine after two warm-up builds unless said; load 3.2–3.4): `LayoutBuild.build(heavy())` 17.8 ms
(17.3–18.3; the default's 18.5), under the 70 ms gate; with the build before it (`prev`, one desk moved) 9.2 ms
(default 8.0). `LayoutRules.check` 0.82 ms on heavy() (default 0.51; gate 2 ms a command), `LayoutReach.of` 0.06 ms.
A pointer move in the builder (screenToTile, pickItem, reduce): median 0.003 ms, max 0.03 ms on heavy(). `bfs()`
(web/office-util.js) on the longest of 400 seeded walks (77–95 steps): 0.35 ms on the default, 0.34 ms on heavy()
(gate 1.5 ms). tests/bfs-time.test.mjs holds bfs() to 1.5 ms on both (median of nine, up to three batches): it
replaces the "< 3 ms" timing of tests/sky-logic.test.mjs's longest walks (B18), which failed now and then when the
suite ran its files in parallel; that test keeps its paths, without the timing. The overlay: 0 calls outside Build mode
(tests/edit-overlay.test.mjs), no overlay object until Build mode is entered and none after leaving it (checked in the
page above).

**Golden.** Against golden-base-gd2 (cabca88, after Task 5's spot order), `--tolerance 2/255,0.1`: 12/12 scenes
equal, every image equal to the hash. Against phase 1's pictures (golden-base-gd1), `--tolerance 2/255,0.1 --ruled
tools/fixtures/golden-ruled.json`: 7/12. The five that differ are the 16-agent pictures Task 5 named, for its reason
(the idle spots in document order: the same random draws land people on other spots and desks), on top of Task 3's
1 px wall lines that stay within the tolerance everywhere else:

| Scene | image | differing px |
|---|---|---|
| 20 Jul 12:00, 16 agents | boot | 16,746 (0.358 %) |
| 20 Jul 21:00, 16 agents | scene | 13,638 (0.332 %) |
| 20 Oct 12:00, 16 agents | boot | 16,300 (0.349 %) |
| 20 Dec 12:00, 16 agents | boot | 10,278 (0.220 %) |
| 20 Dec 21:00, 16 agents | scene | 5,667 (0.138 %) |

The diff images show people at other desks and spots (their monitors lit or dark), the dogs that greet them and the
walls' 1 px lines; every 0-agent scene and 24 Dec 21:00 with 16 agents (0.084 %) are within the tolerance, the ruled
planter rects as in Task 3. hashes.json now also keeps each prop sprite's place in the bake (`places`, B16), so a
sprite that only moved fails its own image; a base recorded before (golden-base-gd1, golden-base-gd2) skips that.

## Island builder phase 3 (2026-11-21)

### GĐ3 Task 5: partitions in the heavy fixture, and the town

**heavy() with eight partitions (C13).** Since Task 4 a partition is drawn as its two parts and its two holes are
walked and kept free, so heavy() now holds all eight (`PARTITIONS` in tools/fixtures/heavy-layout.js): the dining
tables are placed first, then the partitions on cells found by search (every 3 x 2 box apart from the others and from
every item's, every seat, door, spot and the restroom still reached), then the rest of `INDOOR`. The office floor has
no room left for all of it: no placement of eight partitions leaves room for the second kitchen island and all eight
office pot plants (now 1 of 2 and 2 of 8, under their max; the lawn's trees make up the plant group). Still 400
items counted, no build or draw issue, nothing for the rules to reject or mend, 32 seats reached.

Canvas calls of one frame in node (`node tests/heavy-calls.mjs`, 0 / 16 agents), eac8c4d against this fixture: 20 Jul
12:00 97,821 / 100,386 → 97,574 / 100,503; 20 Dec 12:00 99,344 / 102,137 → 99,091 / 101,847 (the default's
unchanged: 48,209 / 50,997 and 49,528 / 52,364).

In the page (perf-frame, `/?debug`, `heavy-eval.js`, 32 simulated agents; two servers, eac8c4d and this branch, a
throwaway HOME, one headless Chrome, stopped by PID; three rounds, base first; load 2.0–3.7). ms p50 / p95, calls p50:

| Round | Scene | eac8c4d | this branch |
|---|---|---|---|
| 1 | 20 Jul 12:00 | 6.9 / 7.7, 30,278 | 6.7 / 7.7, 28,799 |
| 1 | 20 Dec 21:00 | 7.3 / 8.2, 31,703 | 7.3 / 8.0, 30,267 |
| 2 | 20 Jul 12:00 | 7.0 / 7.7, 30,342 | 6.8 / 7.5, 28,900 |
| 2 | 20 Dec 21:00 | 7.4 / 8.2, 31,744 | 7.3 / 8.1, 30,275 |
| 3 | 20 Jul 12:00 | 7.0 / 7.7, 30,253 | 6.8 / 7.5, 28,862 |
| 3 | 20 Dec 21:00 | 7.3 / 8.1, 31,714 | 7.3 / 8.0, 30,290 |

The new baseline of heavy(): 20 Jul 12:00 p50 6.8 ms, p95 7.5, 28,862 calls; 20 Dec 21:00 p50 7.3, p95 8.0, 30,275
calls (medians of the three), about 1,450 calls fewer than before (the second kitchen island and six pot plants gone,
the partitions drawn as two parts each); GC 0.7–0.8 %, no page errors. (Measured just before one grinder moved to a
cabinet slot whose spot is reached, `indoor()`'s tops rule; the node calls above are the same either way.) In node (median of nine after two warm-ups,
load ~2–3): `LayoutBuild.build(heavy(), { own: true })` 18.3 ms (eac8c4d 20.9), `BuildOrder.make` 3.3 ms (451 nodes;
eac8c4d 3.0, 436), `LayoutRules.check` 0.41 ms.

**The town** (`tools/fixtures/town-layout.js`, `town()`, node; `tools/fixtures/town-eval.js` for perf-frame): four
buildings in the four corners of the blank medium island, A raised (two work zones split by a glass wall with a
two-edge gap), B an L, C a U (raised, moved one cell west of the plan so it does not touch D), D the pantry with the
toilet against it; 32 desks, 120 plants, 20 lamps, 3 kennels, a stone path of tiles joining them, three projects on
their zones. Where the island has no more room: 324 items of 400, 2 partitions of 8 (the file's header says why). No
build, draw or zone issue (tests/town-layout.test.mjs). In node: `LayoutBuild.build(town(), { own: true })` 18.0 ms,
`BuildOrder.make` 2.1 ms (368 nodes; tests/build-order.test.mjs gates it at 10 ms), `BuildShell.make` +
`BuildZones.make` 0.15 ms, `LayoutRules.check` 0.31 ms.

**town() in the page** (GĐ3 Task 7, ShellPaint the only painter, `--eval @tools/fixtures/town-eval.js`, 32 simulated
agents, a fresh headless Chrome per run, three rounds): 20 Jul 12:00 p50 17.5 ms, p95 19.0, 23,405 calls; 20 Dec
21:00 p50 18.4, p95 19.7, 27,336 calls (medians); GC 0.2–0.3 %, no page errors. (No comparison with Task 6: its
'old' painter drew today's office there, not the town.) The calls are mostly the items', not the shell's (below).

## Island builder phase 3

### ShellPaint beside today's painter (GĐ3 Task 6)

`office.shellPaint` (`'old'` by default; `?debug` adds `__office.shellAB('new' | 'old')`) picks who draws the walls
and the floor. With `'new'`, ShellPaint draws them from the build: each wall strip of `built.shell` (the draw graph's
wall and door nodes) draws its own line and the lines that meet it (an end on the other), the hung items in
`MOUNT_ORDER` (the windows, the usage board, the left wall's glass ledges and books, the clock through its own item's
painter, C24), the doors; the floor its cells, zones, names, shadows, aisles (floor.aisle with the look's runner),
the pantry's word (floor.word), the EXIT's mat and the windows' light. The left wall's ledges and books, the three
aisles and the word are items of the default now, and the pantry's floor is `tile` (rows 0-8) and `wood-dark` (9-13),
which `BuildArt.floorTile` draws as today's pantry when they have no colour.

Canvas calls of one frame in node (40 steps, the recording canvas of tests/scene-oplog.mjs, `office.shellPaint` set
before the page's first frame; the document adopted through `SceneLayout.use(doc, true)`), 0 / 16 agents, `'old'` →
`'new'`; the op-logs' hashes are equal where the counts are:

| Scene | default | heavy() | town() |
|---|---|---|---|
| 20 Jul 12:00 | 48,209 / 50,997 → same | 97,574 / 100,522 → same | 52,105 / 54,729 → 67,088 / 69,654 |
| 20 Dec 12:00 | 49,589 / 52,425 → same | 99,098 / 101,639 → same | 53,248 / 56,105 → 68,735 / 71,534 |

On the default and heavy() (today's shell) the two painters draw the same calls: the op-log fixture and the golden
images with `'old'` are unchanged (12/12 equal against the GĐ2 head's), and `--ab shell` finds 0 px in all 12
scenes. On the town the old painter draws today's 27 × 14 office that is not there; ShellPaint draws the four
buildings' floors (twice over a cell, today's boards then the zone or style) and their walls in every style
(BuildArt.wallRun, with its brick and boards), about +15,000 calls: Task 7 moves the floors into the island's bake.
Before strips drew only the lines that meet them, the town took 86,480 / 89,046 calls by July (a strip drew every
wall within its columns, another building's too).

### ShellPaint the only shell painter; the floor baked by rev.shell (GĐ3 Task 7)

`office.shellPaint`, `__office.shellAB`, `--ab shell`, web/office-draw-walls.js and office-draw-floor.js are gone.
The island's image (`renderIsland`, through `env.shell`, after the land and before the low decor) holds what of the
shell lies still (`ShellPaint.bake`, web/shell-paint-bake.js): the paths of tiles (`BuildArt.pathTile`), the raised
floors' faces and stairs, every floor cell by style and colour (a corridor's darkened), the aisles, the runner and the
floor's words, at the light's tenth. It is baked again only when the land, the floors / paths / cover (rev.shell), the
first building's box, the low decor or the floor's paint change (web/office-draw.js `imageKey`); the props stay keyed
by the scene. Each frame draws over it (`ShellPaint.overlay`): the work zones' tints (one fill a zone, a polygon a row
run), names, the contact shadows, the EXIT's mat and the windows' light; each strip's first rim stamps the image back
over its cells (`ShellPaint.rim`).

Canvas calls of one frame in node (40 steps, as above), 0 / 16 agents, GĐ2 (= Task 6) → Task 7:

| Scene | default | heavy() | town() |
|---|---|---|---|
| 20 Jul 12:00 | 48,209 / 50,997 → 39,590 / 42,378 | 97,574 / 100,522 → 88,955 / 91,903 | 67,088 / 69,654 → 61,233 / 63,799 |
| 20 Dec 12:00 | 49,589 / 52,425 → 40,510 / 43,346 | 99,098 / 101,639 → 90,074 / 93,124 | 68,735 / 71,534 → 65,150 / 67,947 |

(tests/shell-paint.test.mjs (b) holds the default under GĐ2 and town under Task 6.) The hung pieces' art (the
decor kit's windows, EXIT door and usage board, BuildArt's other walls, doors and wide windows) is kept as its calls
(web/draw-list.js) per state and replayed, the strip's band culling the pens' columns as before; so ShellPaint and
everything it calls make no array, object, closure or string frame after frame (test (a)): 600 frames of heavy() at
20 Dec 21:00, 58 KB a frame before (the art's), 1.9 KB after (0.06 KB of objects, the rest numbers the engine boxes);
town() at 20 Dec 12:00, ~563 KB a frame before, 4.5 KB after (0.01 KB of objects). town()'s shell is about 11,400 of
its calls (strips 9,800, rims 900, overlay 700); the rest are its items (catalogue painters ~15,300, the pantry
~8,800, chairs ~4,400, the restroom ~4,500): fewer item calls are GĐ3 Task 16's.

In the page (perf-frame, a fresh headless Chrome per run; three rounds, medians), ms p50 / p95, calls p50,
fc66b6c → Task 7:

| Scene | default | heavy() |
|---|---|---|
| 20 Jul 12:00 | 4.3 / 4.9, 15,786 → 3.9 / 4.4, 14,457 | 21.3 / 23.4, 28,876 → 19.1 / 20.6, 27,511 |
| 20 Dec 21:00 | 4.6 / 5.3, 16,818 → 4.3 / 4.7, 15,738 | 22.8 / 24.3, 30,329 → 20.8 / 22.4, 29,258 |

Golden against the GĐ2 base (golden-base-gd3, a1ad2f5), `--tolerance 2/255,0.1 --ruled
tools/fixtures/golden-ruled-gd3.json`: 12/12 (the rules and their counts: the file, and GĐ3 Task 7's report).

### The perf gate at the end of phase 3 (GĐ3 Task 16, 2026-11-23)

Measured on 2032ad8 as in the phase 0 procedure (two servers on their own ports with a throwaway HOME,
`TERRARIUM_CLAUDE` pointing at nothing, one headless Chrome **with its GPU** (no `--disable-gpu`: the Task 7 numbers
above of ~20 ms for heavy() were taken with it, on both sides), all stopped by PID; the base a `git worktree` of
a1ad2f5, the phase 2 head). The machine was not idle (1-minute load 2.8–5.2 for the default, up to 10 for the rest).

**Default island, phase 2 (a1ad2f5) against phase 3**, 16 simulated agents, three rounds, base first, the three scenes
in each round. ms p50 / p95, page canvas calls p50:

| Round | Scene | base | base calls | phase 3 | phase 3 calls |
|---|---|---|---|---|---|
| 1 | 20 Dec 12:00 | 3.8 / 4.8 | 17,739 | 3.2 / 3.9 | 16,390 |
| 1 | 20 Dec 21:00 | 3.6 / 4.2 | 17,739 | 3.3 / 3.8 | 16,643 |
| 1 | 20 Jul 12:00 | 3.4 / 4.5 | 16,599 | 3.3 / 3.9 | 15,286 |
| 2 | 20 Dec 12:00 | 3.9 / 4.5 | 17,771 | 3.4 / 4.0 | 16,343 |
| 2 | 20 Dec 21:00 | 4.3 / 5.2 | 17,719 | 4.0 / 5.3 | 16,691 |
| 2 | 20 Jul 12:00 | 3.9 / 4.5 | 16,584 | 3.3 / 3.7 | 15,258 |
| 3 | 20 Dec 12:00 | 4.0 / 4.6 | 17,741 | 3.6 / 4.2 | 16,302 |
| 3 | 20 Dec 21:00 | 4.0 / 4.6 | 17,754 | 3.8 / 4.4 | 16,676 |
| 3 | 20 Jul 12:00 | 3.8 / 4.6 | 16,615 | 3.5 / 4.0 | 15,306 |

Medians, phase 3 against phase 2: p50 3.9 → 3.4 ms (−13 %, 20 Dec 12:00), 4.0 → 3.8 (−5 %, 20 Dec 21:00), 3.8 → 3.3
(−13 %, 20 Jul 12:00); calls 17,741 → 16,343 (−7.9 %), 17,739 → 16,676 (−6.0 %), 16,599 → 15,286 (−7.9 %): the floor
is in the island's image (Task 7). GC 0.3–0.8 %, no page errors.

**heavy() and town()** (`/?debug`, `--eval @tools/fixtures/heavy-eval.js` / `town-eval.js`, 32 simulated agents,
three runs per scene; heavy() of phase 2 with phase 2's own fixture beside it), medians (worst run):

| Scene | heavy() phase 2 | heavy() phase 3 | town() phase 3 |
|---|---|---|---|
| 20 Jul 12:00 | 7.4 / 9.0 (13.6), 30,271 | 7.2 / 8.1 (8.2), 27,253 | 5.8 / 6.7 (6.9), 22,324 |
| 20 Dec 21:00 | 7.7 / 9.5 (12.3), 31,694 | 7.4 / 8.4 (12.5), 28,928 | 6.1 / 7.0 (7.3), 25,284 |

Under the gate (p50 ≤ 9 ms, p95 ≤ 12 ms, ≤ 45,000 calls in the page). The one p95 of 12.5 ms (heavy(), round 2,
December) came with a load of 4.9 and a GC share of 1.6 %, the other two 8.3 and 8.4; phase 2 had its 13.6 and 12.3
the same way. The ≤ 45,000 line is the page's count (the seven painting calls perf-frame counts); the node op-log
counts every call of the context (save, restore, paths, transforms) and runs higher:

| Canvas calls in node (`tests/heavy-calls.mjs`, 40 steps), Jul 0 / Jul 16 / Dec 0 / Dec 16 agents | phase 2 | phase 3 |
|---|---|---|
| default | 48,209 / 50,997 / 49,528 / 52,364 | 39,591 / 42,379 / 40,510 / 43,346 |
| heavy() (phase 2's fixture; phase 3's has the partitions) | 97,821 / 100,386 / 99,344 / 102,137 | 88,672 / 91,456 / 89,778 / 92,664 |
| town() | | 59,770 / 62,336 / 62,703 / 65,502 |

**In node** (median of nine after two warm-ups; the page rounds were running, load ~4–6):

| | default | heavy() | town() | gate |
|---|---|---|---|---|
| `LayoutBuild.build` | 21.4 ms | 23.4 | 20.8 | ≤ 70 |
| with `prev` (one desk moved) | 10.3 | 12.0 | 11.4 | ≤ 20 |
| `BuildShell.make` + `BuildZones.make` (inside the build) | 0.25 | 0.32 | 0.25 | ≤ 3 |
| `LayoutRules.check` | 0.76 | 1.09 | 0.83 | ≤ 2 |
| `bfs` (the longest 8 of 400 seeded walks) | 0.43 | 0.30 | 0.41 | ≤ 1.5 |

**Build mode on town()** (in the page: the town PUT as the user's island on a third server with its own HOME, 32
simulated agents, edits through `__office.buildDo`; three runs, the third at load 13–14):

| | 20 Jul 12:00 | 20 Dec 21:00 |
|---|---|---|
| Frame, not building | 6.4–6.7 ms p50, 22.3k calls | 6.6, 25.3k |
| Frame, building, panel open / folded | 5.9–7.9 / 5.8–10.1 ms, 22.6k calls | 6.9 / 6.9, 26.6k |
| DOM mutations in 4 s: not building / panel open / folded | 4,000–5,800 (the people's labels) / 5–6 / 5–6 | 3,383 / 5 / 5 |
| Floor drag, 30 moves: builds / island bakes / mean move | 0 / 0 / 0.003–0.007 ms | 0 / 0 / 0.003 ms |
| Wall drag, 30 moves: builds / island bakes | 0 / 0 | 0 / 0 |
| Floor commit (`up`: build + check + adopt) | 20.2 ms (build 16.1, check 1.9) | 19.6 (16.4, 1.8) |
| The island's rebake after it (once, at the commit) | 35.4 ms | 33.8 |
| Wall commit refused by the check (reach.cut): build + check | 16.3 ms | 15.1 |
| Enter / Done (PUT, the server's check, adopt) | 18–33 / 114–394 ms | 31 / 314 |

The rebake against phase 2's island bake: phase 2 baked the whole island again at every commit (any new scene) and
on entering Build mode, 29.1 and 35.1 ms in two runs (cold 32–39 ms in the perf runs above); phase 3 bakes it only
when the floor, paths or what lies on the lawn change, 33.8–35.4 ms after a floor commit, 23–28 ms (eight commits
in a row, each undone; ShellPaint.bake 0.5–1.5 ms of it): ≤ 1.2 times phase 2's, under the gate's 1.6. The overlay
makes no call outside Build mode and is gone after Done (tests/edit-overlay.test.mjs; checked in the page). The
panel re-renders only on a change (the 300 ms render key): 5–6 DOM mutations in 4 s while building idle.

**Golden** against the phase 2 head's pictures (golden-base-gd3, a1ad2f5), `--tolerance 2/255,0.1 --ruled
tools/fixtures/golden-ruled-gd3.json`: 12/12 scenes equal. Ruled at most: the island image 431,448 px (maxPx
440,000), the work zones' overlay 8,263 px (maxPx 9,500); the dusk and start-set rules 0 px (maxPx 0). Every rule has
its maxPx (C19; tests/golden-ruled.test.mjs) and fails its image past it. `--ab shell` is gone with the old painter;
its last result stands in GĐ3 Task 6 above: 12/12 scenes within 2/255, 0.1 %, 0 px on all 12.

## Island builder phase 4a (2026-11-23)

### GĐ4a Task 4: the town at every size

`town(size = 'm')` (`tools/fixtures/town-layout.js`): `town()` / `town('m')` is GĐ3's town byte for byte
(tests/town-layout.test.mjs pins the sha-256 of its JSON; `town-eval.js` is unchanged). `town('l')`: the four
buildings where the medium town has them and a fifth, E (west, flat, 16 desks, wooden walls, one door); desk 48,
plant 180, lamp 30, bench 18, rocks 90, 452 of 600 items (the most that fits: what counts only against the total is at
its max), 27.8 KB. `town('s')`: A' (raised, 12 desks, stairs), D' (the pantry, the toilet on its east edge) and 8
desks on the lawn; desk 20, plant 80, lamp 12, bench 8, 202 of 250 items (the lawn's free cells run out: rocks 17 of
38), 12.0 KB. `node tools/fixtures/town-layout.js` writes `town-eval.js`, `town-s-eval.js` (32 agents),
`town-l-eval.js` (48 agents, the page's own camera) and `town-l-fit-eval.js` (48 agents, then the camera at zoom 1,
`__office.setCam({ z: 1, tx: 0, ty: 0 })`, after the 4 s settle).

| Canvas calls in node (`node tests/heavy-calls.mjs`, 40 steps), Jul 0 / Jul 16 / Dec 0 / Dec 16 agents | |
|---|---|
| default (unchanged) | 39,591 / 42,379 / 40,510 / 43,346 |
| heavy() (unchanged) | 88,672 / 91,456 / 89,778 / 92,664 |
| town('s') | 36,416 / 38,904 / 37,274 / 39,782 |
| town('l') | 79,881 / 82,673 / 83,831 / 86,638 |

The s and l scenes are recorded on today's scene canvas (the canvas follows the size from Task 5), so their counts
are a baseline for Tasks 5–11, not the page's.

GĐ4a Task 12 (the product owner, 23/11) made the small and large islands a fifth smaller and their caps a fifth lower,
so both towns were made again (the tables below are Task 4's): `town('l')` keeps A–D where they were and E moves east
to [-5, -4, 5, 8) with 6 desks; desk 38, plant 144, lamp 24, bench 14, rocks 72, partitions 8, 384 of 480 items, 24.8
KB. `town('s')` keeps A' and D' and has 4 desks on the lawn; desk 16, plant 64, lamp 10, bench 6, rocks 0 of 30 (its
lawn takes the cells both 3 mod 4 too, and still runs out), 161 of 200 items, 10.6 KB. The evals keep 32 agents (s)
and 48 (l: 10 of them stand, so the frame gate is no lighter than Task 11's). Canvas calls in node now: town('s')
33,677 / 36,288 / 34,523 / 37,088; town('l') 74,451 / 77,251 / 78,195 / 81,004 (default and heavy() unchanged).

### The perf gate at the end of phase 4a (GĐ4a Task 11, 2026-11-23)

Measured as in the phase 0 procedure, all in one headless Chrome **with its GPU**, three servers on their own ports
with a throwaway HOME (`TERRARIUM_HUB=http://127.0.0.1:9`, `TERRARIUM_CLAUDE` pointing at nothing), all stopped by
PID: the phase 3 head (a134bbc, `git archive`), this branch before Task 11 (7816bd5, "before") and the branch. Three
rounds, each scene in turn on each side; each cell is the median of the three, ms p50 / p95 and page canvas calls p50
(perf-frame's seven painting calls). 1-minute load 2–4 for most runs (single runs up to 15: other projects' work).

| Scene (eval) | Moment | phase 3 | before Task 11 | phase 4a |
|---|---|---|---|---|
| default, 16 agents | 20 Dec 12:00 | 3.2 / 3.7, 16,338 | | 3.3 / 3.7, 16,364 |
| default, 16 agents | 20 Dec 21:00 | 3.3 / 3.7, 16,693 | 3.3 / 3.8, 16,665 | 3.3 / 3.8, 16,646 |
| default, 16 agents | 20 Jul 12:00 | 3.0 / 3.4, 15,280 | | 3.0 / 3.4, 15,269 |
| heavy() | 20 Jul 12:00 | 6.4 / 6.9, 27,262 | | 6.4 / 7.0, 27,262 |
| heavy() | 20 Dec 21:00 | 6.7 / 7.4, 28,884 | 6.8 / 7.4, 28,903 | 6.8 / 7.4, 28,918 |
| town() | 20 Jul 12:00 | 4.9 / 5.4, 22,354 | | 4.8 / 5.4, 22,336 |
| town() | 20 Dec 21:00 | 5.5 / 6.1, 25,259 | 5.5 / 6.1, 25,287 | 5.5 / 6.2, 25,280 |
| town('l'), home zoom (`town-l-eval.js`) | 20 Jul 12:00 | | 8.9 / 10.0, 32,909 | **5.0 / 7.7, 10,284** |
| town('l'), home zoom | 20 Dec 21:00 | | 10.2 / 12.6, 36,839 | **6.6 / 8.1, 13,894** |
| town('l'), zoom 1 (`town-l-fit-eval.js`) | 20 Jul 12:00 | | 6.6 / 9.2, 32,946 | **4.2 / 7.1, 10,348** |
| town('l'), zoom 1 | 20 Dec 21:00 | | 7.2 / 10.6, 37,044 | **5.1 / 7.5, 14,006** |
| town('s') (`town-s-eval.js`) | 20 Jul 12:00 | | | 3.2 / 3.6, 10,419 |
| town('s') | 20 Dec 21:00 | | | 3.4 / 3.8, 11,668 |

Every line is under the gate (the default within +10 % of phase 3 and its calls no more; heavy(), town(), town('l')
at both zooms and town('s') at p50 ≤ 9 ms, p95 ≤ 12 ms, ≤ 45,000 calls). The large island's drop is Task 11's lever
(web/draw-sprite.js, web/desk-sprite.js): on the large island only, the walls' kept lists (runs, doors, wide windows, a
window's view) are drawn once into an image each and copied, and a desk's still parts, its chair and backrest the
same, its screen, keys and the mug's steam drawn over them each frame. The medium and small islands draw call for call
as before (scene-oplog unchanged; golden 12/12 bit for bit). In node (`tests/draw-sprite.test.mjs` (e), 20 Dec noon,
16 agents) town('l')'s frame makes 31,960 calls with the images, 86,620 without; `tests/heavy-calls.mjs` (which adopts
the build's legacy view, so it never takes the large island's path) is unchanged for every scene.

The island's image (renderIsland, the same runs): the medium one 33–38 ms; town('l') at the home zoom (k 2.5) 42–52 ms,
two runs 88 and 91 ms; at zoom 1 (k 2) 44–48 ms: about 1.4 times the medium one's (gate 1.6), the two slow runs past
it.

**In node** (medians of nine; load 3–4):

| | measured | gate |
|---|---|---|
| `IslandLand.landOf('l')` cold (fresh process, after landOf('m')) | 17.8 ms | ≤ 20 |
| `LayoutBuild.build(town('l'))` cold (fresh process, the default built first) | 51.9 ms (test: 49.9) | ≤ 70 (ruling: 110) |
| with `prev` (one rock moved) | 12.7 ms | ≤ 20 |
| `LayoutRules.check` on town('s' / 'm' / 'l') | 0.55 / 0.60 / 0.81 ms | ≤ 2 |
| `bfs`, the longest walks of town('l') | 0.67 ms | ≤ 1.5 |
| canvas at kMax (s / m / l) | 10.66 / 16.45 / 16.45 MP (k 4 / 4 / 3.243) | the medium's |
| size change (reset + yes: build with no prev + check), m → l / l → m / l → s | 11.4 / 7.9 / 4.4 ms (+ the island's image, 42–52 ms) | ≤ 150 |
| floor drag and wall drag on town('l'), 30 moves each | 0 builds / 0 builds | 0 |
| the edge slide on town('l'), 120 frames (tests/office-build.test.mjs) | 0 builds | 0 |
| the overlay outside Build mode (tests/edit-overlay.test.mjs) | 0 calls | 0 |

**Golden.** Against the phase 3 head's pictures (golden-base-gd4a, a134bbc): `node tools/golden.mjs --check
<golden-base-gd4a>` (no tolerance, no rules) 12/12 scenes equal, bit for bit; with `--tolerance 2/255,0.1` 12/12 too.
The pictures GĐ4b starts from, recorded with `--eval`, 12 scenes each: blank('s') and blank('l') on e48fcad,
town('l') again on 507bd20 after Task 11's fix round (e3aed68 put the desk lamp's light back over the keys: its 6
night scenes differed by 225–324 px from the first recording; the new one checked twice after, 12/12 bit for bit).
Looked at: the lake, the falls at the shore, the mountain and the pavilion where the land has them, nothing floating
or missing:

```bash
node tools/golden.mjs --record <golden-gd4a-blank-s> --eval @<blank-s-eval.js>   # LayoutDefault.blank('s') shown
node tools/golden.mjs --record <golden-gd4a-blank-l> --eval @<blank-l-eval.js>   # LayoutDefault.blank('l')
node tools/golden.mjs --record <golden-gd4a-town-l> --eval @tools/fixtures/town-l-eval.js
```

A blank eval is one line: `(async () => { __office.useLayout(<LayoutDefault.blank(size) as JSON>) })()`. The three
directories were kept in the session's scratch space (golden-gd4a-blank-s, -blank-l, -town-l): record them again on the
phase 4a head if that is gone.

### The size gates again after GĐ4a Task 12 (2026-11-23)

The small and large islands a fifth smaller (s R 16: 968 cells, frame 800 × 707; l R 26: 2500 cells, frame 1232 ×
1038, kMax 3.586, home zoom 1232 / 1104) and their caps a fifth lower (s 200 / 16 / 64 / 10, l 480 / 38 / 144 / 24).
Measured as above: one headless Chrome with its GPU, two servers with a throwaway HOME (the commit before, c0bd77c,
`git archive`, each side with its own evals, and the branch), three rounds alternating, each cell the median of
three, ms p50 / p95 and page calls p50; load 2–4.7.

| Scene (eval) | Moment | before (c0bd77c) | after | gate |
|---|---|---|---|---|
| default, 16 agents | 20 Jul 12:00 | 2.9 / 3.3, 15,269 | 2.9 / 3.3, 15,290 | +10 %, calls not more (±0.2 %: the walkers) |
| default, 16 agents | 20 Dec 21:00 | 3.1 / 3.6, 16,668 | 3.2 / 3.6, 16,670 | same |
| town() | 20 Jul 12:00 | 4.6 / 5.2, 22,358 | 4.6 / 5.2, 22,330 | ≤ 9 / 12, 45,000 |
| town() | 20 Dec 21:00 | 5.5 / 6.1, 25,254 | 5.5 / 6.1, 25,295 | same |
| town('l'), home zoom | 20 Jul 12:00 | 3.9 / 6.1, 10,367 | 3.6 / 5.5, 10,211 | same |
| town('l'), home zoom | 20 Dec 21:00 | 5.0 / 6.8, 13,981 | 4.3 / 6.0, 13,673 | same |
| town('l'), zoom 1 | 20 Jul 12:00 | 3.3 / 5.7, 10,376 | 3.2 / 5.5, 10,211 | same |
| town('l'), zoom 1 | 20 Dec 21:00 | 4.0 / 6.5, 14,063 | 3.9 / 5.2, 13,676 | same |
| town('s') | 20 Jul 12:00 | 3.1 / 3.6, 10,422 | 3.0 / 3.5, 9,933 | same |
| town('s') | 20 Dec 21:00 | 3.3 / 3.7, 11,609 | 3.1 / 3.7, 11,093 | same |

The island's image (renderIsland, largest bake a run, median of six): default 36.8 ms, town('l') home 42.3 (before
47.6), zoom 1 42.7 (before 49.8), town('s') 34.6: l about 1.15 times the medium one (gate 1.6).

In node: `landOf('l')` cold 13.6 ms (median of 9 processes; the test's lowest 14.0, gate 25), `landOf('s')` 6.8;
`build(town(z))` cold, the test's lowest of up to ten processes, s 19.4 / m 23.1 / l 41.2 ms (gates 70 / 70 / 110);
with prev s 3.2 / l 10.3 ms (≤ 20); check s 0.38 / m 0.59 / l 0.63 ms (≤ 2); bfs, town('l')'s longest walks 0.49 ms
(≤ 1.5); size change (build with no prev + check) m → l 13.1, l → m 11.2, l → s 6.3, m → s 5.9 ms (+ the image, about
42 ms: ≤ 150); canvas at kMax s 9.05 / m 16.45 / l 16.44 MP.

Golden, the medium island: `--check <golden-base-gd4a> --tolerance 2/255,0.1` 12/12 equal. The GĐ4b bases for
blank('s'), blank('l') and town('l') were recorded again on the Task 12 commit (their land, frame and town changed):
`--record <golden-gd4a-blank-s | -blank-l | -town-l> --eval @…` as above, the blanks' evals made from today's
`LayoutDefault.blank(size)`; Task 11's recordings kept beside them as `*-task11`.

## Island builder phase 4b (2026-11-24)

### GĐ4b Task 8: the terrain at the scenery's caps

`tools/fixtures/terrain-layout.js`, `terrain(size)`: `LayoutDefault.blank(size)` with the scenery at the size's caps
(plan Q3: lakes s 2 / m 3 / l 4, mountains and falls 1 / 2 / 2, a pavilion and a fishing chair on every lake), then
buildings A and D taken whole out of `town(size)` (which does not change by a byte; on the large island D moves by
(-12, -4) to [0, 11, 10, 18), off the south-west lake), then desks on the lawn to the size's cap. `terrain('l')`: two
`lake.l` (south-east and south-west shores, a falls each), two `lake.s` inland, `mountain.l` at the north point and
`mountain.s` on the east lawn, 38 desks, 7.7 KB; `terrain('s')`: `lake.l` with its falls, `lake.s`, `mountain.l`, 16
desks, 5.8 KB. `node tools/fixtures/terrain-layout.js` writes `terrain-s-eval.js` (32 agents), `terrain-l-eval.js`
(48 agents, the page's own camera) and `terrain-l-fit-eval.js` (48 agents, then zoom 1).

| Canvas calls in node (`node tests/heavy-calls.mjs`), Jul 0 / Jul 16 / Dec 0 / Dec 16 agents | |
|---|---|
| default, heavy(), town('s'), town('l') | unchanged (Task 7's numbers) |
| terrain('s') | 30,906 / 33,499 / 31,551 / 34,036 |
| terrain('l') | 49,520 / 52,166 / 50,172 / 52,922 |

In the page (perf-frame, one headless Chrome with its GPU, two servers with a throwaway HOME: 9ce8f8e and the branch,
three alternating rounds, each cell the median of three, ms p50 / p95 and page calls p50; load 2–5):

| Scene (eval) | Moment | before (9ce8f8e) | after | gate |
|---|---|---|---|---|
| default, 16 agents | 20 Jul 12:00 | 2.9 / 3.3, 15,273 | 2.9 / 3.3, 15,243 | +10 %, calls not more (the walkers) |
| default, 16 agents | 20 Dec 21:00 | 3.1 / 3.6, 16,643 | 3.1 / 3.5, 16,698 | same |
| town('l'), home zoom | 20 Jul 12:00 | | 3.4 / 5.5, 10,212 | ≤ 9 / 12, 45,000 |
| town('l'), home zoom | 20 Dec 21:00 | | 4.1 / 5.8, 13,674 | same |
| terrain('l'), home zoom | 20 Jul 12:00 | 3.0 / 3.8, 8,606 | 2.9 / 3.7, 8,553 | same |
| terrain('l'), home zoom | 20 Dec 21:00 | 3.1 / 3.9, 9,873 | 3.1 / 3.9, 9,811 | same |
| terrain('l'), zoom 1 | 20 Jul 12:00 | | 2.8 / 3.6, 8,633 | same |
| terrain('l'), zoom 1 | 20 Dec 21:00 | | 2.9 / 3.8, 9,827 | same |
| terrain('s') | 20 Jul 12:00 | | 2.8 / 3.3, 9,012 | same |
| terrain('s') | 20 Dec 21:00 | | 3.0 / 3.5, 10,070 | same |

The island's image (renderIsland, largest bake a run, median of three): default 34.8 (Jul) / 37.9 (Dec) ms, terrain('l')
54.7 / 53.6 (zoom 1 55.0 / 52.0), town('l') 37.1 / 41.9, terrain('s') 28: four lakes take the large island to about
1.4–1.6 times the medium one (before Task 11's paintWater fix; after it about 1.3 times, 1.22–1.39 a run: below) (gate
1.6; the same before this task: the cost is the four lakes' water, laid out once per lake).

In node (tests/terrain-layout.test.mjs, bfs-time, scenery-lists): `build(terrain('l'))` cold 37.9 ms (lowest of the
processes; gate 110), s 17.8 (70); with prev, a desk moved, l 6.5 / s 2.4 ms (20); check l 0.70 / s 0.46 ms (2); bfs,
terrain('l')'s longest walks 0.49 ms (1.5); lakeAt of its four lakes cold 2.6 ms (12), none made again when a desk
moves; 600 frames of the four lakes' life allocate nothing.

### The perf gate at the end of phase 4b (GĐ4b Task 11, 2026-11-24)

Measured as in the phase 0 procedure: one headless Chrome **with its GPU**, three servers on random high ports with a
throwaway HOME (`CLAUDE_DIR` inside it, `TERRARIUM_HUB=http://127.0.0.1:9`, `TERRARIUM_CLAUDE` pointing at nothing),
all stopped by PID: the phase 4a head (43e22df, `git archive`), this branch before Task 11 (338a72a, "T10") and the
branch. Three rounds, each scene in turn on each side; each cell the median of three, ms p50 / p95 and page canvas
calls p50. 1-minute load 1.9–3.7 (one run 6.1).

| Scene (eval) | Moment | phase 4a | phase 4b | gate |
|---|---|---|---|---|
| default, 16 agents | 20 Jul 12:00 | 2.9 / 3.4, 15,253 | 2.9 / 3.4, 15,262 | p50 ≤ +10 %, calls not more (±0.2 %: the walkers) |
| default, 16 agents | 20 Dec 12:00 | 3.0 / 3.5, 16,331 | 3.1 / 3.6, 16,311 | same |
| default, 16 agents | 20 Dec 21:00 | 3.1 / 3.6, 16,650 | 3.1 / 3.6, 16,644 | same |
| heavy() | 20 Jul 12:00 | 6.3 / 6.9, 27,267 | 6.3 / 7.0, 27,234 | ≤ +10 % |
| heavy() | 20 Dec 21:00 | 6.7 / 7.4, 28,927 | 6.7 / 7.5, 28,886 | same |
| town() | 20 Jul 12:00 | 4.6 / 5.3, 22,356 | 4.6 / 5.3, 22,329 | same |
| town() | 20 Dec 21:00 | 5.4 / 6.1, 25,277 | 5.4 / 6.1, 25,424 | same |
| town('s') | 20 Jul 12:00 | 3.0 / 3.5, 9,938 | 3.0 / 3.5, 10,002 | same |
| town('s') | 20 Dec 21:00 | 3.1 / 3.6, 11,093 | 3.1 / 3.6, 11,132 | same |
| town('l'), home zoom | 20 Jul 12:00 | 3.5 / 5.7, 10,182 | 3.6 / 4.3, 10,566 | same (calls +4 %: the left-hand windows, Task 9) |
| town('l'), home zoom | 20 Dec 21:00 | 4.2 / 5.6, 13,674 | 4.3 / 5.4, 14,350 | same (+5 %, Task 9's dressing) |
| town('l'), zoom 1 | 20 Jul 12:00 | 3.2 / 5.5, 10,307 | 3.2 / 4.1, 10,591 | same |
| town('l'), zoom 1 | 20 Dec 21:00 | 3.9 / 5.5, 13,671 | 3.9 / 4.9, 14,402 | same |
| terrain('l'), home zoom | 20 Jul 12:00 | (T10 3.0 / 3.7, 8,661) | 3.0 / 3.7, 8,670 | ≤ 9 / 12 ms, 45,000 |
| terrain('l'), home zoom | 20 Dec 21:00 | (T10 3.2 / 3.9, 9,912) | 3.2 / 4.1, 9,935 | same |
| terrain('l'), zoom 1 | 20 Jul 12:00 | (T10 2.8 / 3.6, 8,677) | 2.9 / 3.6, 8,696 | same |
| terrain('l'), zoom 1 | 20 Dec 21:00 | (T10 2.9 / 3.8, 9,942) | 2.9 / 3.9, 9,934 | same |
| terrain('s') | 20 Jul 12:00 | (T10 2.8 / 3.3, 8,996) | 2.9 / 3.3, 8,962 | same |
| terrain('s') | 20 Dec 21:00 | (T10 3.0 / 3.4, 10,048) | 3.0 / 3.5, 10,087 | same |

**The island's image** (renderIsland after the eval's `useLayout`; the medium one is each run's boot bake): Task 11
made `paintWater` (web/island-art-lake.js) read its pixels inline (no pair per pixel, the field's quad straight off
its typed grids, a colour's key once), the same pixels bit for bit. terrain('l') at the home zoom, nine runs a side:
T10 47–55 ms (Jul) / 50–54 (Dec), now 38–40 / 41–44, against the medium one's 29–33: **about 1.3 times** (median;
1.22–1.39 a run; gate 1.6, Task 8 had 1.57). Three runs of the 27 had a slow bake (63–75 ms, both sides have them:
T10 70). terrain('s') 29.6 / 32.8 (0.95–1.0 times); town('l') 34.4 / 37.8 (1.15). The medium island's own bake fell
from 34–39 to 30–32 ms (its one lake).

**M5, a wheel zoom and then still** (`<scratch>/m5.mjs`: four or fourteen wheel ticks, then 1.5 s; the frame that
catches the canvas's k up, 150 ms after the last tick, bakes the island again and draws the large island's images
again at the new k): town('l') home ↔ one step in (k 2.5 ↔ 3), six zooms: median 42 ms (Jul) / 49 ms (Dec), worst 65
/ 69 (the first zoom of a page); terrain('l') 40 / 45, worst 46 / 51. To the top zoom (k 3.586) and back: town('l')
68–69 in, 89–93 back (about 250 images drawn again), terrain('l') 64–65 in, 33 back. The island's bake is 8–18 ms of
it; the rest is the images. Under the 100 ms line, so the images are not spread over frames (the plan's fallback);
the zoom back from the top on town('l') is the closest, at 93.

**In node** (fresh processes for the cold lines, medians of nine; load 3.6–3.7):

| | measured | gate |
|---|---|---|
| `landOf('s')` / `landOf('l')` cold, after the medium land | 6.4 / 13.3 ms (0.34 / 0.71 of the medium's) | ≤ 10 / 25 ms or ≤ 1× |
| `build(terrain('s'))` / `build(terrain('l'))` cold, the default built first | 18.5 / 37.9 ms | ≤ 70 / 110 |
| with prev, a desk moved, s / l | 2.9 / 6.8 ms | ≤ 20 |
| `check` terrain s / l | 0.25 / 0.38 ms | ≤ 2 |
| a lake moved on terrain('l') (build with prev + check), three lakes | 9.3–10.1 ms (+ the image, 38–44 in the page) | ≤ 150 |
| `bfs`, terrain('l')'s longest walks (tests/bfs-time.test.mjs) | pass | ≤ 1.5 ms |
| canvas at kMax (tests/layout-sizes.test.mjs) | ≤ 16.45 MP | 16.45 MP |
| 120 pointer moves dragging a lake (tests/scenery-edit.test.mjs) | 0 builds, 0 water painted | 0 |
| the overlay outside Build mode (tests/edit-overlay.test.mjs) | 0 calls | 0 |

**Allocation** (tests/draw-cull.test.mjs (d2), new): 120 whole frames of town('l') and terrain('l') with the
camera on part of the island (the view never null, the large island's images on) found three closures that made a
context at every call, every frame: DrawSprite's shape cache read (about 180 a frame on town('l')), a window's parts
(ShellPaint) and the walk's state; each is now made apart, and the walk's per-frame `for-of` loops are indexed. What
is left there is the frame's list of entries (emptied each frame, one array made again when the first entry is
pushed: since GĐ4a). The painters' own points (the decor kit's arrays) are the art's and not counted here.

**Golden.** `node tools/golden.mjs --check <base> [--eval @…]`, no tolerance, no rules, on the Task 11 code (d3bb845):
the medium island against the phase 4a head's pictures (golden-base-gd4b, 43e22df) 12/12 equal, bit for bit; and the
six GĐ4b bases (bare s and l, the phase 4a documents blank s, blank l and town('l'), terrain('l')) 12/12 each. The
pictures GĐ5 starts from, recorded on d3bb845 and checked again at once, 12/12 each (directories in the session's scratch
space: `golden-gd4b-final-bare-s`, `-bare-l`, `-town-l`, `-terrain-s`, `-terrain-l`; record them again on the phase 4b
head if that is gone):

```bash
node tools/golden.mjs --record <golden-gd4b-final-bare-s> --eval @<bare-s-eval.js>   # LayoutDefault.blank('s')
node tools/golden.mjs --record <golden-gd4b-final-bare-l> --eval @<bare-l-eval.js>   # LayoutDefault.blank('l')
node tools/golden.mjs --record <golden-gd4b-final-town-l> --eval @tools/fixtures/town-l-eval.js
node tools/golden.mjs --record <golden-gd4b-final-terrain-s> --eval @tools/fixtures/terrain-s-eval.js
node tools/golden.mjs --record <golden-gd4b-final-terrain-l> --eval @tools/fixtures/terrain-l-eval.js
```

Looked at (terrain('s') and terrain('l'), day and Christmas night): every lake reads from every side with its pavilion,
stones and lotus, the falls only at the shore, nothing standing behind a mountain.

## Island builder phase 5 (2026-11-24)

### D0: the baseline phase 5 is measured against (GĐ5 Task 1)

Measured as in the phase 4b gate (Task 11): one headless Chrome with its GPU, two servers on their own ports with a
throwaway HOME (`CLAUDE_DIR` inside it, `TERRARIUM_HUB=http://127.0.0.1:9`, `TERRARIUM_CLAUDE` pointing at nothing),
stopped by PID: the phase 4b head (1644ae1, the plan's commit over 2b9f6e2, `git archive`) and Task 1 (800c9bf, the
boat dock). Three rounds, each scene on the head then on Task 1; each cell the median of three, ms p50 / p95 and page
canvas calls p50. 1-minute load 1.7–6.6 (mostly 2–4). The bare islands have evals of their own now:
`tools/fixtures/bare-s-eval.js` and `bare-l-eval.js` (`LayoutDefault.blank('s' | 'l')`, 16 simulated agents).

| Scene (eval) | Moment | phase 4b head (D0) | Task 1 |
|---|---|---|---|
| default, 16 agents | 20 Jul 12:00 | 2.9 / 3.4, 15,279 | 2.9 / 3.3, 15,246 |
| default, 16 agents | 20 Dec 12:00 | 3.1 / 3.5, 16,349 | 3.1 / 3.6, 16,342 |
| default, 16 agents | 20 Dec 21:00 | 3.2 / 3.6, 16,697 | 3.1 / 3.6, 16,655 |
| heavy() | 20 Jul 12:00 | 6.4 / 7.0, 27,216 | 6.3 / 7.0, 27,236 |
| heavy() | 20 Dec 21:00 | 6.7 / 7.5, 28,878 | 6.8 / 7.5, 28,877 |
| town() | 20 Jul 12:00 | 4.8 / 5.4, 22,354 | 4.7 / 5.3, 22,315 |
| town() | 20 Dec 21:00 | 5.4 / 6.0, 25,362 | 5.5 / 6.1, 25,384 |
| town('s') | 20 Jul 12:00 | 3.0 / 3.5, 9,937 | 3.0 / 3.5, 9,973 |
| town('s') | 20 Dec 21:00 | 3.2 / 3.6, 11,084 | 3.2 / 3.7, 11,056 |
| town('l'), home zoom | 20 Jul 12:00 | 3.5 / 4.3, 10,498 | 3.7 / 4.4, 10,518 |
| town('l'), home zoom | 20 Dec 21:00 | 4.4 / 5.3, 14,275 | 4.5 / 5.3, 14,304 |
| town('l'), zoom 1 | 20 Jul 12:00 | 3.3 / 4.1, 10,494 | 3.3 / 4.1, 10,647 |
| town('l'), zoom 1 | 20 Dec 21:00 | 4.0 / 4.9, 14,340 | 4.1 / 5.1, 14,442 |
| terrain('l'), home zoom | 20 Jul 12:00 | 3.0 / 3.6, 8,683 | 2.9 / 3.6, 8,685 |
| terrain('l'), home zoom | 20 Dec 21:00 | 3.2 / 3.8, 9,937 | 3.2 / 3.8, 9,901 |
| terrain('l'), zoom 1 | 20 Jul 12:00 | 2.8 / 3.5, 8,676 | 2.9 / 3.6, 8,677 |
| terrain('l'), zoom 1 | 20 Dec 21:00 | 3.0 / 3.8, 9,962 | 3.0 / 3.7, 9,903 |
| terrain('s') | 20 Jul 12:00 | 2.9 / 3.4, 9,012 | 2.9 / 3.4, 8,988 |
| terrain('s') | 20 Dec 21:00 | 3.1 / 3.6, 10,032 | 3.0 / 3.6, 10,024 |
| blank('s') | 20 Jul 12:00 | 1.6 / 2.9, 728 | 1.6 / 2.8, 737 |
| blank('s') | 20 Dec 21:00 | 1.7 / 3.1, 1,332 | 1.7 / 3.0, 1,275 |
| blank('l'), home zoom | 20 Jul 12:00 | 1.6 / 2.8, 730 | 1.6 / 2.9, 722 |
| blank('l'), home zoom | 20 Dec 21:00 | 1.5 / 3.1, 1,296 | 1.6 / 3.0, 1,345 |

Task 1 draws nothing new outside the builder (the dock is only the overlay's: a dashed, named cell), so the two sides
are the same within the run-to-run spread (calls ±1.5 %: the walkers, more on the bare islands where they are most of
the picture). Every later GĐ5 gate compares against the D0 column.

**Golden.** On Task 1 (800c9bf): the medium island against golden-base-gd4b with no tolerance 12/12 equal, bit for
bit; golden-gd4b-final-bare-s / -bare-l (`--eval @tools/fixtures/bare-s-eval.js` / `bare-l-eval.js`), -town-l,
-terrain-s, -terrain-l with `--tolerance 2/255,0.1` 12/12 each. None recorded again. The op-log of the default
(tests/scene-oplog.test.mjs) and tests/fixtures/scene-default.json unchanged.

### The perf gate at the end of phase 5 (GĐ5 Task 15, 2026-12-01)

Measured as in the phase 4b gate: one headless Chrome with its GPU, three servers on their own ports with a throwaway
HOME (`CLAUDE_DIR` inside it, `TERRARIUM_HUB=http://127.0.0.1:9`, `TERRARIUM_CLAUDE` pointing at nothing), all stopped
by PID: the start of phase 4b (94558c6, `git archive`), the start of phase 5 (1644ae1, D0's head) and HEAD (1712363
plus this task's commits). Three rounds, each scene on the three in turn; each side runs its own commit's eval where it
has one (an older schema refuses the newer documents: the hung pieces' `u`, the EXIT door's), HEAD's otherwise. Each
cell the median of three, ms p50 / p95 and page canvas calls p50. 1-minute load 3.6–6.8 most of the run (another
Chrome, not ours, used about one core throughout), one spike to 54 in round 2 (terrain and bare scenes; two runs of
terrain('l') zoom 1 at Dec 21:00 failed in it and are left out: n = 2 there). The phase 4b start has no terrain: its
terrain and bare columns draw what that code makes of the documents and are not comparable.

| Scene | Moment | GĐ4b start | GĐ5 start | HEAD | HEAD vs GĐ5 start |
|---|---|---|---|---|---|
| default | 20 Jul 12:00 | 3.4 / 3.7, 15,252 | 3.4 / 3.7, 15,281 | 3.3 / 3.7, 15,250 | -3 %, calls -0.2 % |
| default | 20 Dec 12:00 | 3.7 / 4.0, 16,309 | 3.6 / 4.0, 16,307 | 3.6 / 4.0, 16,341 | +0 %, calls +0.2 % |
| default | 20 Dec 21:00 | 3.8 / 4.3, 16,675 | 3.8 / 4.2, 16,647 | 3.7 / 4.2, 16,679 | -3 %, calls +0.2 % |
| heavy | 20 Jul 12:00 | 7.3 / 8.0, 27,258 | 7.3 / 8.0, 27,229 | 7.0 / 7.6, 27,483 | -4 %, calls +0.9 % |
| heavy | 20 Dec 21:00 | 7.7 / 8.5, 28,932 | 7.7 / 8.4, 28,941 | 7.4 / 8.2, 29,153 | -4 %, calls +0.7 % |
| town | 20 Jul 12:00 | 5.8 / 6.5, 22,354 | 5.8 / 6.5, 22,358 | 5.7 / 6.4, 22,358 | -2 %, calls +0.0 % |
| town | 20 Dec 21:00 | 6.6 / 7.4, 25,280 | 6.5 / 7.1, 25,489 | 6.4 / 7.1, 25,445 | -2 %, calls -0.2 % |
| town-s | 20 Jul 12:00 | 3.4 / 3.8, 9,971 | 3.4 / 3.8, 9,931 | 3.3 / 3.6, 9,989 | -3 %, calls +0.6 % |
| town-s | 20 Dec 21:00 | 3.7 / 4.1, 11,122 | 3.7 / 4.1, 11,148 | 3.6 / 4.0, 11,131 | -3 %, calls -0.2 % |
| town-l | 20 Jul 12:00 | 4.4 / 6.8, 10,236 | 4.3 / 5.3, 10,481 | 4.5 / 5.5, 10,624 | +5 %, calls +1.4 % |
| town-l | 20 Dec 21:00 | 5.4 / 7.1, 13,688 | 5.8 / 7.0, 14,293 | 5.9 / 7.1, 14,365 | +2 %, calls +0.5 % |
| town-l-fit | 20 Jul 12:00 | 3.9 / 6.3, 10,246 | 3.9 / 5.0, 10,550 | 3.9 / 5.0, 10,641 | +0 %, calls +0.9 % |
| town-l-fit | 20 Dec 21:00 | 5.0 / 6.8, 13,706 | 5.2 / 6.5, 14,367 | 5.1 / 6.2, 14,466 | -2 %, calls +0.7 % |
| terrain-l | 20 Jul 12:00 | 10.9 / 13.2, 10,587 | 3.4 / 3.8, 8,642 | 3.3 / 3.9, 8,794 | -3 %, calls +1.8 % |
| terrain-l | 20 Dec 21:00 | 11.5 / 13.7, 12,029 | 3.7 / 4.4, 9,873 | 3.7 / 4.3, 9,994 | +0 %, calls +1.2 % |
| terrain-l-fit | 20 Jul 12:00 | 7.8 / 11.8, 10,588 | 3.2 / 3.8, 8,707 | 3.2 / 3.8, 8,728 | +0 %, calls +0.2 % |
| terrain-l-fit | 20 Dec 21:00 | 8.6 / 13.7, 12,073 | 3.5 / 4.2, 9,869 | 3.5 / 4.2, 9,980 | +0 %, calls +1.1 % |
| terrain-s | 20 Jul 12:00 | 4.5 / 6.8, 9,689 | 3.1 / 3.5, 9,009 | 3.0 / 3.3, 9,015 | -3 %, calls +0.1 % |
| terrain-s | 20 Dec 21:00 | 4.9 / 7.3, 10,838 | 3.3 / 4.3, 10,005 | 3.3 / 4.2, 10,035 | +0 %, calls +0.3 % |
| bare-s | 20 Jul 12:00 | 0.7 / 3.0, 1,050 | 0.8 / 3.1, 786 | 1.5 / 2.9, 948 | +88 %, calls +20.6 % |
| bare-s | 20 Dec 21:00 | 1.5 / 3.4, 1,383 | 1.6 / 3.2, 1,310 | 1.7 / 3.1, 1,414 | +6 %, calls +7.9 % |
| bare-l | 20 Jul 12:00 | 1.4 / 3.0, 999 | 1.6 / 3.0, 737 | 1.5 / 2.9, 889 | -6 %, calls +20.6 % |
| bare-l | 20 Dec 21:00 | 1.7 / 3.4, 1,362 | 1.6 / 3.4, 1,265 | 1.6 / 3.3, 1,380 | +0 %, calls +9.1 % |
| crowd | 20 Jul 12:00 | — | — | 2.1 / 3.1, 2,105 |  |
| crowd | 20 Dec 21:00 | — | — | 2.1 / 3.3, 2,710 |  |
| arrive | 20 Jul 12:00 | — | — | 5.8 / 6.4, 22,587 |  |
| arrive | 20 Dec 21:00 | — | — | 6.5 / 7.2, 25,700 |  |

**The gates.** The default (16 agents, three moments): p50 −3 % to 0 %, calls −0.2 % to +0.2 % (the walkers' spread):
passed. heavy(), town(), town('s'), town('l') (home zoom and zoom 1), terrain('l') (both), terrain('s'): every p50
within −4 % .. +5 % of the phase 5 start: passed. `crowd-eval` (32 agents, 3 sub-agents, 28 standing, 4 desks on
blank('m')): p50 2.1 ms, p95 3.1 / 3.3 ms, 2,105 / 2,710 calls (gate 9 ms, 12 ms, 45,000): passed. `arrive-eval`
(twelve arrival scenes, two of each way, kept playing on town('m')): p95 6.4 / 7.2 ms (gate 12); its calls over town()'s
at HEAD +229 (Jul) / +255 (Dec 21:00), under 12 × 160 = 1,920: passed. The bare islands (not gated): their p50 sits
near 0.7 or near 1.6 ms run by run on every side alike (round 1 all 0.7, rounds 2–3 mostly 1.6), so bare-s at Jul
12:00 reads +88 % by median of three while each round's three sides match; their calls are +8–21 % over the phase 5
start: the 16 people with no desk stand in groups with lit laptops and arrive by scenes now (Q1, Q5).

**M5 again (D17)**, a wheel zoom then still: four ticks in or out (home ↔ one step), six zooms, and fourteen to the
top and back twice; the worst frame from the first tick to 1.5 s after the last. On HEAD before this task, town('l')
zooming back out took 100–108 ms (Jul) and 94–108 (Dec), back from the top 125 / 135–139; the phase 5 start the
same (102 / 145) under today's load. A profile of the frame that catches the zoom up showed the island's props bake
(renderProps) at 67 ms, 56 of it one `getImageData`: outlinePx reading the pavilion's pixel layer back from a GPU
canvas waits for all the page's drawing. The pixel layers are now CPU canvases (`willReadFrequently`, the same
pixels): town('l') worst 51 ms (Jul) / 71 (Dec), from the top 53 / 58; terrain('l') 31 / 46, from the top 33 / 34.
Under 100 ms, so the images are not spread over frames (a K_PER_FRAME limit on DrawSprite's k redraws was tried and
measured: no gain once the readback was gone, so it was not kept). The island's bake in those frames: 9–23 ms.
The cathedral's glow (tests/draw-cull.test.mjs (f), 425 documents): 30 px past its box against PAD 32, as at GĐ4b,
not past PAD − 2: the box stays.

**In node** (`tools/test.sh perf`, one file at a time, after the full suite; 244/244): `BuildExits.make` on
terrain('l') ≤ 2 ms, `BuildWallShade.of` on the large terrain ≤ 1 ms, `bfs` on the default, heavy(), the raised L,
town('l') and terrain('l') ≤ 1.5 ms: passed. `build(terrain('l'))` cold 51.4 ms (gate 110), with prev 9.0 ms (20);
`check` terrain s / l 0.58 / 0.88 ms (2). `BuildStand.groups` (no test of its own times it; a median of nine batches
of twenty here): 0.04 ms on terrain('l')'s 106 places (gate 1). The allocation traps of Tasks 3, 5, 7, 12 and 14 (the
twelve arrival scenes, exitFor, 32 standing, the mixed dog pack by day and asleep, the bears fading, the flipped
pieces on town('l'), frame-alloc (a)) all 0. In `tools/test.sh all` (everything at once, under load) 12 timing tests
missed and passed alone in the perf run, and one store test (two backups in one millisecond) failed once and passed
3/3 alone.

**Golden.** `tools/golden-check.sh`, no tolerance, on HEAD with this task's commits: the medium island and the five
other bases against the references approved last (`~/.cache/ai-terrarium-golden/gd5-r10`, 1712363: base-m, bare-s,
bare-l, terrain-s, terrain-l, town-l) 12/12 each, bit for bit (so the pixel layers' move to the CPU changed no pixel).
**The references the next phase starts from** are at `~/.cache/ai-terrarium-golden/gd5-final/` (outside the repo,
which golden refuses), recorded on that code and checked again at once, 12/12 each:

```bash
G=~/.cache/ai-terrarium-golden/gd5-final
tools/golden-check.sh "$G" base-m bare-s=bare-s bare-l=bare-l town-l=town-l terrain-s=terrain-s terrain-l=terrain-l \
  crowd=crowd
# recorded with: node tools/golden.mjs --record "$G/<name>" [--eval @tools/fixtures/<fixture>-eval.js]
```

`crowd` is new: crowd-eval.js's document (blank('m') and its four desks) with the scenes' own 0 and 16 agents (golden
takes only the document); at 16 the twelve with no desk stand in groups by the boat dock.

## Hub load test (GĐ6a Task 19, 2026-12-02)

`tools/hub-load.mjs` loads a **dev** hub (spec D8): it signs in N people with `/auth/dev`, pairs one machine each,
then sends packets and holds viewer streams, reads `/metrics` every 10 s and prints PASS/FAIL against the thresholds
(hub event-loop p99 < 100 ms, viewer latency p99 < 2000 ms, no stream cut or silent, hub RSS < 400 MB; exit 1 on
FAIL). Without `/metrics` data (no or wrong token) the lag and RSS checks FAIL, never pass. Use a fresh hub (empty
DB) for every run. See
the header of the file for the model. Each simulated person sends its own `CF-Connecting-IP` (10.x.y.1), so the hub
runs with `HUB_TRUST_PROXY=cloudflare` and every per-IP cap (sign-ups, pairing, 20 streams) applies per person as
behind Cloudflare: **no limit is overridden in the hub**. The default `HUB_MAX_ISLANDS` (1000) and
`HUB_STREAMS_TOTAL` (5000) are enough for the run below.

```bash
S=$(mktemp -d); PORT=<a free port, never 4317>; TOKEN=$(openssl rand -hex 24)
env -i PATH="$PATH" HOME=$S/home HUB_PUBLIC_URL=http://127.0.0.1:$PORT HUB_PORT=$PORT HUB_DEV_LOGIN=1 \
  HUB_TRUST_PROXY=cloudflare HUB_ALLOWED_DOMAINS=example.com HUB_OWNER_EMAILS=boss@example.com \
  HUB_SECRET_KEY=$(openssl rand -base64 32) HUB_DB=$S/hub.sqlite HUB_METRICS_TOKEN=$TOKEN \
  node hub/server.js > $S/hub.log 2>&1 &
HUB=$!
HUB_METRICS_TOKEN=$TOKEN node tools/hub-load.mjs --url http://127.0.0.1:$PORT --islands 1000 --viewers 2500 \
  --busy 0.3 --seconds 120
kill $HUB
```

Model: 300 busy islands send a changed packet every 500 ms (the connector's top rate), 700 idle ones the same two idle
agents every 30 s (its heartbeat): ~624 POST/s, the top of D8's 400–600. 500 streams stay on the list, 2000 watch the
300 busy islands (the worst case). Latency = send of a packet → the `island` frame that carries it, read off a marker
agent key; the island valve (one frame a second per island, the newest folded into a trailing send) sets the ~500 ms.
`terrarium_event_loop_lag_ms` comes from `monitorEventLoopDelay` at 10 ms resolution, so an idle hub reads ~10–12 ms.

Run on the work machine (Apple Silicon, 10 cores, 24 GB; Node 24.22.1), hub and load tool on loopback, **no tunnel**
(spec D8 asks for one more run through the tunnel before going public). Load averages: before 2.18 6.49 10.56, after
2.00 5.06 9.44 (other sessions were running).

| | Result | Threshold |
|---|---|---|
| Setup (1000 sign-ins + pairings) | 1.9 s | |
| Packets | 74 907 sent (624/s), 74 902 accepted, 0 × 429, 0 failed | |
| Streams | 2500 open (500 list, 2000 island), 0 refused, 0 cut, 0 `restarting` | no cut |
| Viewer latency send → frame | p50 472 ms, p99 501 ms, max 537 ms (238 905 samples) | p99 < 2000 ms |
| Hub event-loop p99 (10 s windows) | worst 23.7 ms (first window, streams still settling), then 12.7–16.2 ms; p50 ~10.5 ms | < 100 ms |
| Hub RSS | 156 MB at 10 s, 229 MB at the end (ps: 253 MB, 45% of one core) | < 400 MB |
| Hub open fds | ~2600 | |
| Load tool's own event-loop p99 | 12.7 ms (4 workers) | |

All four thresholds PASS. (Recorded before the tool gained its silent-stream check and per-person IP on packets;
neither changes what the hub does with this load: ingest is keyed by device, not IP.)

**Layouts on the hub (GĐ6b).** `--layouts N` gives the first N islands a real-size layout of their own at setup (a
Done, `PUT /api/v1/me/layout` as the owner with CSRF and Origin; the documents take turns: the heavy layout at every
limit, `tools/fixtures/heavy-layout.js`, and `town('m')`, `town('l')`, `tools/fixtures/town-layout.js`).
`--saves-per-min M` (needs `--layouts`) sends M Done saves a minute during the run, the N islands in turn, each its
document with one small change (`nextId` moved on) over the island's current revision, so each save takes the whole
path (limits, size, migrate, clean, the rules in the checker worker, the write, the island frame). The tool prints the
setup's and the run's save latencies (p50/p99/max) with their 200/409/429/other 4xx/5xx counts, and adds two checks:
every setup layout saved, and no save answered 5xx (a 503 for a full check queue counts) or not at all. The hub's
event-loop p99 < 100 ms still decides the run with the saves going on. The gate run:

```bash
HUB_METRICS_TOKEN=$TOKEN node tools/hub-load.mjs --url http://127.0.0.1:$PORT --islands 1000 --viewers 2500 \
  --busy 0.3 --seconds 120 --layouts 200 --saves-per-min 20
```

Result (2026-12-02, same machine, fresh dev hub on loopback, Node 24):

| | Result | Threshold |
|---|---|---|
| Setup saves (200) | 200 × 200, p50 129 ms, p99 284 ms, max 301 ms | every one saved |
| Saves during the run (20/min) | 43 × 200, p50 33 ms, p99 43 ms; 0 × 409/429/4xx/5xx | no 5xx, none unanswered |
| Packets | 81 284 sent (625/s), 81 281 accepted, 0 × 429, 0 failed | |
| Streams | 2500 open, 0 refused, 0 cut, 0 silent, 0 `restarting` | no cut |
| Viewer latency send → frame | p50 479 ms, p99 501 ms, max 559 ms | p99 < 2000 ms |
| Hub event-loop p99 | worst 21.5 ms (first window), then 11.6–12.3 ms | < 100 ms |
| Hub RSS | 297 MB at 10 s, worst 306 MB, 281 MB at the end (228 MB without `--layouts`) | < 400 MB |

All six checks PASS. The first run failed RSS (416 MB at 10 s, worst 467 MB): the checker worker's young generation,
left to V8, grew past 120 MB under the 200 setup checks (worker heap 150 MB). `lib/layout-check.js` now caps it
(`maxYoungGenerationSizeMb` 16, `YOUNG_MB`): the worker heap stays ~41 MB, a check takes the same ~15 ms.

## Hub in Docker: resources (GĐ6d, 2026-12-06)

The same gate run (`--islands 1000 --viewers 2500 --busy 0.3 --seconds 120 --layouts 200 --saves-per-min 20`)
against the production image (`docker build -t terrarium-hub:dev .`), hardened as on the server (`--read-only`,
`--tmpfs /tmp`, `--cap-drop ALL`, `no-new-privileges`, `nofile 65536`), dev login on the container's loopback; the
load tool ran in a second container sharing its network namespace (`--network container:<hub>`), so the hub's
numbers are its own. `docker stats` every 3–4 s (CPU % of one core). Docker Desktop VM on the work machine (Apple
Silicon, Node 24.23.0 in the image), load average 3–8 from other sessions.

| Limit | Hub CPU avg / peak | Hub memory (cgroup / RSS) | Event-loop p99 worst | Latency p99 | Result |
|---|---|---|---|---|---|
| 2 CPUs, 1 GB | 21 % / 32 % of a core | 204 MiB / 233 MB | 17.3 ms | 501 ms | 6/6 PASS |
| 1 CPU, 512 MB | 33 % / 100 % (setup burst) | 174 MiB / 202 MB | 50.9 ms (setup), then 13–15 ms | 502 ms | 6/6 PASS |

Packets 625/s, 0 × 429, 2500 streams, 0 cut or silent, setup saves 200/200 (p99 493 ms at 2 CPUs, 1132 ms at 1),
saves during the run p99 79 / 101 ms. Sizing: at the GĐ6 target (1000 islands, 2500 viewers) the hub needs about a
third of a core and ~250 MB; one vCPU and 512 MB hold it, two and 1 GB (the compose limits) leave room for bursts.

## Hub backup (GĐ6a Task 20)

`node tools/hub-backup.mjs --db <hub.sqlite> --out <dir> [--mark <file>]` copies the hub database with
`node:sqlite`'s `backup()` in its own process (the hub keeps writing; a WAL reader blocks nobody), switches the copy
to a rollback journal, runs `PRAGMA integrity_check` on it and prints its path, `<dir>/hub-<UTC basic ISO>.sqlite`
(0600). Exit 1: the copy failed or the check is not `ok` (nothing is left in `<dir>`, the mark is untouched); exit 2:
usage or no database (never creates one). `--mark` touches a file after a good copy (`HUB_BACKUP_MARK`, the
`terrarium_backup_age_seconds` of `/metrics`). Compression, encryption and upload are in `deploy/hub-backup.service`;
tests: `tests/hub-backup.test.mjs` (no zstd, age or rclone needed).

## Hub golden images and frame time (GĐ6b Task 7)

`tools/golden-hub.mjs` takes the hub's pictures as `golden.mjs` takes the page's: one island on the hub's 'one'
view, with the layout of a perf-frame eval script (`--eval @tools/fixtures/*-eval.js`, read as `golden.mjs` reads
it) saved as its owner's on the hub, or none (the default island). It starts its own dev hub (`node hub/server.js`,
`HUB_DEV_LOGIN=1`, a free port on 127.0.0.1, a temp database, HOME and TMPDIR: never port 4317 or
`~/.claude-terrarium`) and its own headless Chrome, and stops both by PID. On the hub the owner signs in
(`/auth/dev`), saves the layout (`PUT /api/v1/me/layout`, session + CSRF), pairs a machine and sends one packet with
the scene's agents; a viewer signs in and opens `/i/<island>`, which fetches the island's layout and builds it
(web/world-layouts.js). The page's own office runs (it opens the island, follows the hub) but draws no island until
the tool does, so the modules' running phases are a fresh page's. Then a fresh IslandScene of that island is stepped
as tests/scene-oplog.mjs steps a scene (frozen clock, `Math.random` seeded, 300 steps of 50 ms) for each of the 12
scenes, and gives `scene` (its canvas at k = 2, the island's own frame), `island` (its bake), `props/<x>,<y>` and
`view` (the hub's world canvas on the 'one' view, the island at the screen's k, at most its frame's kMax). Two runs
are equal image for image.

```bash
G=~/.cache/ai-terrarium-golden/gd6b-hub
node tools/golden-hub.mjs --record $G/hub-default
node tools/golden-hub.mjs --record $G/hub-heavy --eval @tools/fixtures/heavy-eval.js
node tools/golden-hub.mjs --record $G/hub-town --eval @tools/fixtures/town-l-eval.js
node tools/golden-hub.mjs --check $G/hub-heavy --eval @tools/fixtures/heavy-eval.js   # equal / differ, as golden.mjs
# the hub's default island against the page's (a base golden.mjs recorded: no `hub` in its hashes.json)
node tools/golden-hub.mjs --check <copy of gd5-final/base-m> --tolerance 2/255,0.1
```

`hub-heavy` is `heavy()` (the medium island: the fixture has no large one), `hub-town` is `town('l')`, the large
island, which shows the island's own frame (1232 × 1038, kMax ≈ 3.59; the view at k 1.87 on the 1512 × 982 stage
where the medium one takes 2.08). About 2 min a run.

Against a base of the page (`--check` on a `golden.mjs` directory) the island's bake and its props are compared:
the layout alone decides them. The scene canvas is compared and its count printed, never failed: the hub's islands
draw no usage board (IslandScene.noUsage), their people come from the packet, and the dogs, ducks and critters roll
their own dice (an IslandScene does not draw `Math.random` in a ClaudeOffice's order). Record into a copy: `--check`
writes `diff/` into the directory it checks.

**hub-default against gd5-final/base-m** (`--tolerance 2/255,0.1`, the Xây Đảo spec §4.5 tolerance: at most 2/255
on at most 0.1 % of pixels): 12/12 scenes, every bake and prop sprite (65–73 a scene) bit-identical. The scene
canvas, 0 agents: 0.46–0.73 % differ, of it the usage board (the wall the page draws it on, 15,563–19,264 px) and,
outside it, 0.078 % (20 Jul / 20 Oct 12:00, the dogs and ducks), 0 (20 Jul 21:00) and 0.24–0.26 % (December, its
critters); 16 agents 3.5–4.1 % (other people). Each hub base checks 12/12 equal against itself.

`--serve <agents> [--eval @file.js]` sets up the same hub and island (the machine sending its packet every 10 s),
with Chrome on the GPU as the perf procedure's, prints the perf-frame command (its Chrome port and `/i/<island>`) and
runs until stopped. perf-frame measures `ClaudeOffice.frame`, which on the hub is the world's frame (the island's
step and draw, web/world-draw.js drawOne).

```bash
node tools/golden-hub.mjs --serve 32 --eval @tools/fixtures/heavy-eval.js &
node tools/perf-frame.mjs --port <its Chrome port> --url http://127.0.0.1:<its port>/i/<island> \
  --at 2026-12-20T21:00:00
```

Frame on the hub's 'one' view, 32 agents from the packet, 1512 × 982 at 2×, three runs (load 2.0–3.7, on 2dd98b8 +
this task):

| Island | Scene | ms p50 / p95 | calls p50 |
| --- | --- | --- | --- |
| hub-heavy (heavy(), 403 items) | 20 Dec 21:00 | 8.3 / 9.3, 8.3 / 9.0, 8.2 / 9.1 | 29,000 |
| hub-heavy | 20 Jul 12:00 | 7.7 / 8.8, 7.7 / 8.3, 7.6 / 8.5 | 27,420 |
| default (two runs) | 20 Dec 21:00 | 3.8 / 4.4, 3.7 / 4.2 | 17,350 |
| default | 20 Jul 12:00 | 3.5 / 4.0, 3.5 / 3.9 | 15,960 |
| town('l') (two runs) | 20 Dec 21:00 | 4.5 / 5.4, 4.5 / 5.3 | 14,140 |
| town('l') | 20 Jul 12:00 | 3.9 / 4.7, 3.8 / 4.4 | 10,430 |

hub-heavy is inside the island builder's heavy budget (p50 ≤ 9 ms, p95 ≤ 12 ms). The island's Built is adopted and
given back twice a frame (its step and its draw: SceneLayout.withBuilt, four adopts), about 0.1 ms a swap on heavy().
In software (Chrome with `--disable-gpu`, as the pictures are taken) the same frame takes ~22–24 ms, nearly all of it
canvas fills: measure on the GPU.

## Hook latency

The agent hook (`hook/terrarium-hook.js`) must not slow an agent down (target: median under 50 ms). Measured
2026-12-02 on a Mac, Node 24.22.1: one fixture payload piped to the hook, 20 runs per case with `spawnSync`, median
wall time of the whole process (start to exit), `TERRARIUM_DIR` a temp folder. "Listening" means a small node server
on `run/hook.sock` that reads and drops what it gets (started and killed by PID); "no socket" means nothing listening
(the case when the terrarium is off).

| Tool (event) | no socket | socket listening |
|---|---|---|
| Claude Code (PreToolUse) | 28.0 ms | 27.5 ms |
| Codex (PreToolUse) | 29.5 ms | 27.4 ms |
| Gemini CLI (BeforeTool) | 28.7 ms | 27.4 ms |
| `node -e 0` (bare start, for scale) | 23.9 ms | |

An earlier run, Claude 34.0 ms (no socket) and Gemini 25.6 ms, agrees within the noise of a laptop. Nearly all of it
is Node starting up. OpenCode has no per-event process: its plugin runs inside OpenCode, so there is nothing to time.
