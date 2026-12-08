# Build panel UX Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Build panel gets:
- zone and shelf browsing;
- keyword search grouped by shelf;
- a labelled Lucide rail;
- an info card that keeps the inventory;
- a size change that starts from that size's default;
- a first-run onboarding card plus a Guide page.

**Architecture:**
- Three new modules:
  - `web/edit-shelves.js`: the shelf map and search scoring, pure, no React.
  - `web/edit-icons.js`: Lucide path data and an `icon(name, size)` element.
  - `web/edit-onboard.js`: the Quick start card and the Guide page.
- The existing inventory, props, rail, pages, state and dialog modules switch to them.
- The limits still come from `def.group`.

**Tech Stack:** browser ES modules with React via `h()`, `node --test`, prettier 3.3.3.

**Spec:** `docs/specs/2026-12-07-build-panel-ux-design.md`

## Global Constraints

- Every module ≤ 700 lines and every line ≤ 120 characters; run `npx prettier@3.3.3 --write` on touched files.
- Strings only via `tr('literal.key')`. Each new key goes into all of `web/i18n/{vi,en,ja,ko,zh,es,th}.js`. A key
  no longer used is removed from all seven.
- Run only the tests a task touches. Run the full suite once at the end with
  `node --test --test-concurrency=3 "tests/*.test.mjs"`.

## Review Focus

- **A piece missing from the shelf map** (a catalogue piece added later) must still show. Task 1 has a fallback
  test.
- **Search in the English UI with a Vietnamese word** ("giường"), **and "tree" vs "Street lamp".** Task 2 tests
  both.
- **The dock marker (places)** must keep showing for the places. Task 3 updates `tests/dock-marker.test.mjs`.
- **Size change to Large with "default" chosen:** Large has no default, so the island starts empty. Task 5 tests
  this.
- **localStorage throwing** (private window): the onboarding card must close for the visit and never crash.
  Task 6 tests this.

---

### Task 1: Shelf map (`web/edit-shelves.js`)

**Files:** Create `web/edit-shelves.js`, `tests/edit-shelves.test.mjs`. Add i18n keys `build.zone.{indoor,wall,
outdoor,event}`, `build.shelf.{work,lounge,kitchen,bedroom,plants,decor,openings,hung,garden,scenery,places}`, and
`build.shelf.kw.<same ids>`.

**Produces:**
- `EditShelves.ZONES`: `['indoor','wall','outdoor','event']`.
- `EditShelves.SHELVES`: frozen `[{ id, zone, icon }]` in display order, ending with `event`.
- `shelfOf(def) -> shelf id` (the map, else the fallback: mount → hung, ground grass → garden, else decor; an
  event's piece → event).
- `zoneOf(shelfId) -> zone id`.
- `name(shelfId)` and `zoneName(zoneId)`: the translated strings.
- `sort(cells) -> [{ shelf, items }]`: shelves in SHELVES order, empty ones left out.

- [ ] Test: every cell of `EditInventory.groups({doc: default m, events: ['christmas','winter']})` has an explicitly
  mapped shelf, and the counts per shelf are work 12, lounge 14, kitchen 23, bedroom 10, plants 10, decor 7,
  openings 8, hung 11, garden 20, scenery 7, places 4, event 3. A fake def `{id:'x', layer:'mount'}` maps to hung,
  `{ground:'grass'}` to garden, `{ground:'floor'}` to decor.
- [ ] Implement the module and add the keys in all 7 tables.
- [ ] Run `node --test tests/edit-shelves.test.mjs tests/i18n.test.mjs`, then commit.

### Task 2: Search (`EditShelves.find`)

**Produces:** `EditShelves.find(cells, text, nameOf) -> [{ c, rank, at, len }] | null`.
- `rank`: 0 for a name word-start, 1 for an id word, 2 for a shelf keyword.
- `at` and `len`: where the name matched, used for the highlight (−1 when it was not the name).
- Keywords are read from `tr` and from `I18N_STRINGS.en` / `.vi` (comma-separated lists).

- [ ] Tests (English UI):
  - "tree" returns Tree, Potted tree, Sakura tree, Palm tree, Bonsai tree, Xmas tree, and never Street lamp;
  - "giường" returns the 10 bedroom pieces, the beds first;
  - "lamp" finds Desk lamp and Street lamp at rank 0;
  - "" returns null;
  - in Japanese a mid-word substring matches.
- [ ] Implement it. `EditInventory.find` delegates to it, keeping its signature (cells in rank order).
- [ ] Run the touched tests, then commit.

### Task 3: Inventory UI (zones, chips, sections, results)

**Files:** Modify `web/edit-inventory.js` (column → zone tabs and chips; grid sections; results grouped with `mark`;
`onPlaces`; the grid uses `repeat(auto-fill, minmax(CELL_W px, 1fr))`), `web/edit-panel-frame.js` (`tabLimits` by
zone). Update `tests/dock-marker.test.mjs`, `tests/edit-inventory.test.mjs`, `tests/panel-b-inventory.test.mjs` and
the other inventory tests to the zone ids. Remove `build.group.*` and `build.find.results` if they become unused.
Add `build.shelf.all` and `build.find.count` ("{n} results on {s} shelves").

- `host.buildTab`: a zone id (default `indoor`; an old group id maps through `zoneOfGroup`). `host.buildShelf`:
  a shelf id or null.
- The tabs carry `data-zone`; the chips carry `data-shelf`; sections carry `data-shelf-head`.
- [ ] Tests: the zone tabs render 4 (3 without the event); choosing a chip filters to that shelf; a search shows
  `data-shelf-head` sections and a count line; `onPlaces` is true on outdoor/All and outdoor/places, false on
  indoor and on outdoor/garden.
- [ ] Implement, run the touched tests, then commit.

### Task 4: Rail icons and labels, info card, "/" from any tool

**Files:**
- Create `web/edit-icons.js`: the Lucide paths for armchair, mouse-pointer-2, hand, grid-2x2, brick-wall,
  footprints, flower-2, land-plot, eye, tree-palm, circle-help, search, x, monitor, sofa, coffee, bed-double, sprout,
  lamp, door-open, frame, trees, mountain, map-pin, gift, house, rotate-cw, copy, trash-2, triangle-alert, history,
  check, and the ISC notice.
- Modify `web/edit-rail.js` (SVG icons, names always shown), `web/edit-shell-ui.js` (TOOL_ICON → icon names),
  `web/edit-props.js` (info list), `web/edit-panel-frame.js` (`work`: one selected → card then inventory),
  `web/office-build-ui.js` (`buildFindFocus`: no box → pick Select, focus after the render).

**Produces:** `EditIcons.icon(name, size = 16) -> element`.

- [ ] Tests:
  - every TOOL_ICON / PAGE_ICON name exists in `EditIcons.PATHS`;
  - the rail shows `data-rail-name` on every button at scale 1;
  - a desk selected → the props region has `data-info` rows (size "2 × 2", ground, count "n/32"), and the inventory
    region is also present.
- [ ] Implement, run the touched tests, then commit.

### Task 5: Island page and size flow

**Files:** `web/edit-state.js` (`reset {how:'size', size, start}` stores `confirmStart`; `{type:'confirmStart',
start}` changes it; `confirmYes` for a size with start 'default' and size in xs/s/m → resize then
`LayoutOps.reset(…,'default',{ base: LayoutSeed.dflt(events, size) })`), `web/edit-ui.js` (size dialog: two
radio-buttons `data-action="start-default"` / `"start-blank"`, or a note for Large), `web/edit-pages.js` (Back to
default names the size; Clear all in a danger box `data-part="danger"`).

- [ ] Tests:
  - medium → xs with the default start gives the xs default (items > 0, floors > 0, no reject) in one undo step;
  - with the blank start it gives an empty island;
  - → l gives an empty island even if 'default' was asked;
  - `confirmStart` defaults to 'default' for xs/s/m and 'blank' for l.
- [ ] Implement, run `tests/edit-state.test.mjs tests/seed-sizes.test.mjs` and the touched UI tests, then commit.

### Task 6: Onboarding (`web/edit-onboard.js`)

**Produces:**
- `EditOnboard.card(host) -> element | null`: shown while not dismissed.
- `EditOnboard.dismiss(host)`.
- `EditOnboard.page(host) -> element`: the Guide page, `data-page="help"`.
- `EditOnboard.seen()`: reads localStorage in a try/catch.

Wiring: the `help` page joins `EditRail.PAGES` (no digit, tooltip "Guide"), `EditPanelFrame.middle` renders the
page and puts the card first in the tool's body. Keys: `build.tour.title`, `build.tour.step1..4`, `build.tour.ok`,
`build.tour.keys`, `build.part.help`.

- [ ] Tests:
  - no storage → the card shows; dismiss → hidden and `localStorage.setItem('ai-terrarium.buildTour','done')`;
  - a storage that throws → dismiss hides it for the host and does not throw;
  - `openPage(host,'help')` → middle has `data-page="help"`.
- [ ] Implement, run the touched tests, then commit.

### Task 7: Verify and document

- [ ] Run the full suite with `--test-concurrency=3`.
- [ ] Open the page in the browser: a Tiny island, change to Small with the default start, search "giường", select
  a desk, open the Guide page.
- [ ] Add a docs/history.md entry and remove the done items from docs/roadmap.md, then commit.
