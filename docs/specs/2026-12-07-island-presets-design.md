# Spec: 3 Architectural Island Presets × 4 Sizes (`xs`, `s`, `m`, `l`)

**Date:** 2026-12-07  
**Branch:** `feat/phase1-50-assets`  
**Scope:** 12 curated, architect-zoned default island layouts (3 themes × 4 sizes) + Build Panel Preset Selector.

---

## 1. Goals & Architectural Principles

Every default island layout must feel intentionally designed by an architect—never cluttered or randomly scattered:

1. **Three-Layer Isometric Composition**
   - **Backdrop (North-West / Top):** Mountain(s) + grouped tree/bush/rock clusters framing the skyline.
   - **Midground (Center):** Raised floor (`lv: 1`) building with clear architectural zoning (distinct floor materials per zone: `wood-light`, `wood-dark`, `tile`, `carpet-blue`), structured walls (`white` exterior, `glass` low dividers, `planter` green dividers, proper `open: 'door'` + `door.exit` on the west wall), and `stairs` connecting to exterior stone/dirt `trail` paths.
   - **Foreground (South-East / Bottom):** Lake(s) + Pavilion + outdoor plaza (`fountain`, `bench`, `lamp`, themed outdoor carts/patio) + balanced peripheral greenery clusters.
2. **Clear Circulation & Sightlines**
   - Minimum 1-tile unobstructed walkways between all desks, counters, and doors.
   - Every desk, bench, exit door, and interactive spot must be reachable (`0` `warn.unreached` and `0` hard rule errors from `LayoutRules.check`).
3. **Strict Cap & Schema Compliance**
   - Every layout passes `LayoutSchema.clean(doc)` with `0` errors.
   - Item counts stay comfortably below `SIZE_LIMITS` (`xs: 100`, `s: 200`, `m: 400`, `l: 480`), `desk` caps (`8 / 16 / 32 / 38`), `plant` caps, `lamp` caps, and per-item `Catalog.maxOf(def, size)`.
4. **Backwards Compatibility**
   - Medium (`m`) `classic` remains today's exact canonical `LayoutDefault.make()` so existing tests and default users are 100% unaffected.

---

## 2. The 3 Themes × 4 Sizes Matrix (12 Layouts)

| Theme Key | Vietnamese / English Name | Zoning DNA | Signature Assets |
|---|---|---|---|
| `classic` | **Văn phòng / Classic Studio** | Work Bays (`wood-light`) + Nap/Executive Suite (`wood-dark`/`carpet-blue`) + Pantry (`tile`) + Garden | `desk`, `wardrobe`, `bed.single`/`bed.bunk`, `pantry.*`, `piano`, `aquarium`, `fireplace`, `pool-table` (`l`) |
| `techlab` | **Xưởng AI / AI Tech Lab** | Dev Core (`wood-light`) + Hardware/Robotics ESD Lab (`wood-dark` + `cable-mat`) + Podcast/Call Studio + Fuel Nook (`tile`) | `standing-desk`, `streaming-pod`, `gpu-cluster`, `printer-3d`, `soldering-bench`, `robot-arm`, `phone-booth`, `podcast-desk`, `vr-stand`, `ups-battery`, `kanban-board`, `acoustic-panel`, `neon-code`, `status-wall`, `ring-light` |
| `cafe` | **Quán Cafe / Artisan Bistro** | Co-working Wing (`wood-light`) + Bakery & Boba Bar (`tile`) + Cozy Rug Lounge (`wood-dark`) + Garden Bistro Patio | `pastry-case`, `boba-counter`, `bread-rack`, `jukebox`, `bistro-table`, `coffee-barrel`, `menu-aframe`, `espresso-bench`, `chalkboard-menu`, `cafe-awning`, `copper-pots`, `persian-rug`, `braided-rug`, `wall-tapestry`, `window-curtains`, `wall-sconce`, `hanging-pothos`, `icecream-cart`, `popcorn-cart`, `patio-umbrella-table`, `cafe-arch-lights` |

### Size Scaling Blueprints

| Size | Grid Bounds | Building Footprint | Desks (`classic` / `techlab` / `cafe`) | Annexes & Scenery |
|---|---|---|---|---|
| `xs` (Tiny) | `x: 7..29, y: -5..17` | `11×7` (`x: 11..21, y: 3..9`) | `4 / 4 / 4` | `mountain.s`, `lake.s`, `pavilion`, `falls`, `kennel` (1), `stairs.south` |
| `s` (Small) | `x: 2..34, y: -10..22` | `18×12` (`x: 8..25, y: 0..11`) | `8 / 8 / 8` | `mountain.s`, `lake.s`, `pavilion`, `wc`, `smoke`, `kennel` (2), `stairs.east` + `stairs.south` |
| `m` (Medium) | `x: -5..42, y: -17..29` | `27×14` (`x: 0..26, y: 0..13`) | `16 / 16 / 16` | `mountain.l`, `lake.l`, `pavilion`, `falls`, `wc`, `smoke`, `kennel` (2), `igloo`, `stairs` |
| `l` (Large) | `x: -8..45, y: -20..32` | `32×16` (`x: -2..29, y: -2..13`) | `20 / 22 / 20` | `mountain.l`, `lake.l`, `pavilion`, `falls`, `wc`, `smoke`, `kennel` (3), `igloo`, `stairs`, Grand Plaza |

---

## 3. UI / UX Integration (Build → Island Tab)

- In `web/edit-pages.js` (`island` page), directly below the **Cỡ đảo (Island Size)** row (`xs | s | m | l`), add a **Mẫu đảo (Island Templates)** section with 3 buttons:
  - `Văn phòng` (`classic`)
  - `Xưởng AI` (`techlab`)
  - `Quán Cafe` (`cafe`)
- Clicking a template opens the standard confirmation dialog (`confirm: 'preset'`) warning that current items will be replaced by the chosen template for the **current island size**, then dispatches `LayoutOps.reset(doc, 'default', { base: LayoutSeed.dflt(s.events, doc.size, preset) })` as a single undoable command (`Ctrl+Z` restores the previous island!).
- `LayoutSeed.dflt(events, size, preset = 'classic')` now supports all 4 sizes (`xs`, `s`, `m`, `l`) and all 3 presets (`classic`, `techlab`, `cafe`).

---

## 4. Verification Criteria

1. Dedicated automated test `tests/presets.test.mjs` verifying all **12 layouts** (`4 sizes × 3 presets`):
   - `LayoutSchema.clean(doc)` → 0 errors
   - `LayoutRules.check(doc, LayoutBuild.build(doc))` → 0 hard errors (`cls !== 'warn'`) AND 0 `warn.unreached`
   - All caps respected (`total`, `desk`, `plant`, `lamp`, per-item `max`)
   - `LayoutSeed.dflt([], sz, preset)` works for every `(sz, preset)`
2. Live visual screenshots of representative presets (e.g., `techlab` & `cafe` on `m`/`l`, `classic` on `l`) inspected via `read_file`.
3. All existing test suites (`assets-registry`, `catalog-coverage`, `move-test`, `i18n`, `edit-inventory`, `web-style`, `size-xs`) + new `presets.test.mjs` pass 100%, with all `web/*.js` files ≤ 700 lines and ≤ 120 chars/line.
