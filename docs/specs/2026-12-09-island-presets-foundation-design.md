# Spec: Island presets as foundations — tiers, kits, data files, saved presets, two new themes

**Date:** 2026-12-09
**Branch:** `feat/island-presets-foundation` (from `main` @ `128b7a9`)
**Builds on:** [2026-12-07-island-presets-design.md](2026-12-07-island-presets-design.md) (3 themes × 4 sizes, Build → Island → "Island templates")
**Size:** L (workflow §1): spec + plan, each step reviewed as an M task.

---

## 0. Why

Today a template **replaces the whole island** with a finished, furnished layout. Users asked for templates they can
*keep building from*: a shell to furnish themselves, or a ready room dropped into the island they already have. Templates
are also hand-written JS (≈90 lines per size), so a contributor cannot add one without writing code.

This spec adds five things, in this order:

| # | Part | User gets |
|---|---|---|
| P1 | **Preset files** (JSON) and a registry | Every template is data; a contributor adds one with a JSON file and a test run |
| P2 | **Tiers**: Land / Shell / Full | Any template as bare land, as an empty building, or furnished |
| P3 | **Template gallery** | Cards with name, size, desk count and tier; *Try* applies it with a Keep / Back bar |
| P4 | **Kits** (room prefabs) | A pantry corner, a dev bay, a meeting room… stamped into the island being built |
| P5 | **Saved presets** (local + file) | *Save as template* (whole island) and *Save as kit* (selection), export and import a file |
| P6 | **Two themes**: Library, Game Studio | 2 × 4 new island templates, written only as JSON |

Out of scope: a shared template store on the hub (hub mode hides P5's save/import; its page keeps P1–P4), pictures of
whole islands in the gallery (a later step: `/web/` serves no images today), kits with floors and walls (D11).

---

## 1. Preset files (P1)

### 1.1 Format, v1

`web/presets/<id>.json`, one theme per file; `web/presets/index.json` lists the ids in gallery order (the browser cannot
list a folder).

```jsonc
// island template: one layout document per size it supports (LayoutSchema v1 documents, unchanged)
{ "v": 1, "kind": "island", "id": "techlab", "name": "build.preset.techlab", "tags": ["work"],
  "sizes": { "xs": { /* layout doc */ }, "s": {…}, "m": {…}, "l": {…} } }

// kit: a piece of a layout document, cells relative to its own origin (0, 0) = top-left of its box
{ "v": 1, "kind": "kit", "id": "pantry-corner", "name": "build.kit.pantry", "tags": ["pantry"],
  "box": [6, 4], "floors": [], "walls": [], "paths": [], "cover": [], "items": [] }
```

- `name`: an i18n key for the templates the repo ships (7 languages, as today); a plain string for a user's own (P5).
- A template need not cover every size: the gallery greys out the card on a size it lacks.
- Checks (pure, `web/preset-schema.js`, shared by page, server and tests): `v`, `kind`, `id` (`[a-z0-9-]{1,40}`),
  every layout document through `LayoutSchema.clean`, its `size` equal to its key, a kit's cells inside `box`, its
  ids unique, the file under `PRESET_MAX_BYTES` (64 KiB; today's largest layout is 14 KB).

### 1.2 Loading

`web/preset-store.js`: `load()` fetches `index.json` and the files once (page: `fetch`; Node tests: `fs`), then
`get(id)`, `list(kind)`, `layout(id, size)` answer synchronously. `LayoutSeed.dflt(events, size, preset)` keeps its
signature and reads the store. Until the store is ready the gallery shows its cards disabled; nothing else waits (the
island default does not come from the store, §1.3).

`lib/web-assets.js` serves `.json` under `/web/` (one entry in its type table; both servers share the module, the hub's
CSP already allows `connect-src 'self'`).

### 1.3 The three templates already shipped

`techlab` and `cafe` (8 layouts): exported once to JSON by `tools/presets-export.mjs` from today's builders, checked
equal to what each builder made (8/8, once, before the builders went: a fixture kept after would only compare the JSON
with a copy of itself); then `web/layout-presets-tech.js` and `web/layout-presets-cafe.js` are deleted.

`classic` is not only a template: its four layouts **are the island default** (`LayoutDefault.make`), read
synchronously by 8 modules under `web/` (scene, rules, ops, seed, build…) for everyone who never saved an island. Decision
**Q1** (§7): `classic.json` points at the default.

---

## 2. Tiers (P2)

`web/preset-tier.js`: `PresetTier.of(doc, tier)` → a new document; `tier` ∈ `land | shell | full`.

| Tier | Keeps | Drops |
|---|---|---|
| `full` | everything | — |
| `shell` | floors, walls with their doors and windows, stairs, paths, cover, scenery (mountain, lake, falls, trees…), outdoor structures (restroom, smoking corner, kennels, pavilion), critters | office, pantry, decor and event pieces, rugs, wall art |
| `land` | scenery, greenery, cover, critters, the smoking corner, a bench, the igloo | floors, walls, paths, every building piece, the restroom (it hangs on a building) |

The rule is where a piece stands (its definition's `ground`), not its catalogue `group`: the `office` group holds 15
garden pieces (fence, fountain, swing…) and the door out. Shell (D10: keeps the garden) keeps doors, windows, stairs,
blocks, scenery, every piece on grass and those on either ground outside the floors; a piece on a host goes with it.
A medium island with no restroom, smoking corner, bench or igloo leaves its build pending (Done off), as Clear all does
on `main`: land keeps the last three; the restroom needs a building, so a medium land waits for one before Done.
Every `(template, size, tier)` passes `LayoutSchema.clean` and `LayoutRules.check` with 0 hard errors and 0
`warn.unreached` (a shell has no desk to reach: people stand and work, README "Build mode"), but for that one medium
land wait.

---

## 3. Template gallery (P3)

Build → Island: the three buttons become a list of cards, one per template in `index.json`, then the user's own (P5).

- One tier switch above the cards (Land · Shell · Full, default Full): what the next Try applies.
- Card: name, desks in this size, Try; greyed with the sizes it has when this size is missing.
- **Try** applies it to the draft as one command (as today) and shows a bar *Keep* / *Back*: Back is that command's undo;
  Keep (or any other edit) closes the bar. No confirm dialog: Try is undone in one step. The reducer's confirm path
  (`reset` / `preset`) stays for callers that want to ask first.
- Keeps the island's size; critters follow the template (as today).

---

## 4. Kits (P4) — groups of pieces (D11, contract v0.2)

A kit is a group of pieces, no floor or wall: the overlay that draws a ghost draws pieces only (and `edit-overlay.js`
is at its 700-line cap), while a selection's drag already shows each piece green or red with its reason.

- Build → Island, under the templates: **Room kits**, a row each (name, pieces, **Place**). The inventory's grid holds
  one catalogue piece per cell with its picture; a kit has none, so it is not a tab there.
- **Place** puts the kit down as **one command** (`Ctrl+Z` takes it back whole) on the first spot near the middle of
  the island's floors where every standing piece fits (`LayoutRules.fits`, no build), nearest first; the new pieces
  are selected, to be dragged where wanted with the drag the builder has. New ids from `doc.nextId`; a piece on a host
  names the host's new id. A spot whose build a new hard issue would bar is passed over (12 at most).
- Over a piece's own max or a group's limit: nothing put down, the status says which. No spot: `kit.room`.

Shipped (6): `kit-dev-bay` (4 desks, 2 desk lamps) · `kit-meeting` (table, whiteboard, plant, water) · `kit-pantry`
(cabinet, espresso, fridge, table, stools) · `kit-lounge` (sofa, coffee table, armchair, floor lamp) · `kit-nap`
(2 beds, nightstand, wardrobe) · `kit-garden` (fountain, benches, lamps, flower beds). Each goes down on the empty
building (shell) of every size with no hard error (tests/layout-stamp.test.mjs).

## 5. Saved presets, local + file (P5)

- **Save as template** (Build → Island): the draft as an island template of its own size. **Save as kit** (selection
  panel): the selected pieces (contract v0.2: pieces only).
- Stored by the local server in `~/.claude-terrarium/presets/<id>.json` (beside `island-layout.json`):
  `GET /api/presets` (list), `PUT /api/presets/:id`, `DELETE /api/presets/:id`; the same auth as `/api/layout`;
  checked with `PresetSchema` on the server; at most 50 files.
- **Export** downloads a template or kit as its JSON file; **Import** takes a file, checks it, and saves it (the
  layout import beside it stays as is).
- Hub mode: save, export and import are hidden; the shipped templates and kits work.

New endpoints on the local server only; nothing changes in `/api/layout` or the hub's API.

---

## 6. Two themes (P6)

Written only as JSON, the example a contributor copies (`web/presets/README.md` explains the steps).

| Theme | Zones | Signature pieces (catalogue, no new art) |
|---|---|---|
| `library` — Library / Reading Room | stacks, reading tables, quiet booths, a reading garden | bookshelves, reading lamps, rugs, armchairs, phone booth, plants |
| `gamestudio` — Game Studio | dev pit, playtest lounge, streaming corner, snack bar | standing desks, streaming pod, VR stand, neon sign, beanbags, jukebox |

Exact pieces are fixed in P6 against the catalogue; anything the catalogue lacks is left out, never drawn.

---

## 7. Decisions

**Q1 — `classic` in JSON. Decided 2026-12-09: (a).** Its layouts are the island default, read synchronously by 8 modules.
- **(a) Recommended:** `classic.json` holds `"sizes": "default"`: the gallery shows it like the others, its layouts keep
  coming from `LayoutDefault.make`. Gets: the default untouched, no second copy. Loses: one template not in JSON.
- **(b)** A JSON copy of the four default layouts, pinned equal to `LayoutDefault.make` by a test. Gets: every template
  is a file. Loses: two copies of 33 KB; any change to the default needs the export rerun.
- **(c)** The default itself read from JSON. Gets: one source. Loses: the default becomes async in 8 modules, a rewrite
  of the core load path on code just merged; not proposed.

---

## 8. Verification

- New tests: `preset-schema`, `preset-store` (index ↔ files), `preset-tier` (every template × size × tier),
  `layout-stamp` (every kit ×
  size), `server-presets` (API: auth, limits, bad files), `edit-gallery` (Try / Keep / Back, undo).
- `tests/presets.test.mjs` extended to the JSON templates and the two new themes.
- Gate: `tools/test.sh all`, `tools/test.sh perf`, golden 6 islands (the default islands must not change), web style
  (≤ 700 lines, ≤ 120 chars), i18n in 7 languages.
