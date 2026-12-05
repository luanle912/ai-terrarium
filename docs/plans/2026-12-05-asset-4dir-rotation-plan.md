# Asset 4-Direction Rotation — Implementation Plan (TDD)

- **Spec:** `docs/specs/2026-12-05-asset-4dir-rotation-design.md`
- **Branch / Worktree:** `claude/asset-4dir-rotation` (`.claude/worktrees/asset-4dir-rotation`)
- **Process:** TDD per task (Red → Green → Refactor), `tools/test.sh fast <file>` while working, `tools/test.sh` before wave milestones, ≤ 700 lines/module in `web/`, 7-language i18n, browser visual QA on `/assets` + Build mode, never bind port 4317, never push.

---

## Wave 1: Core Rotation Math, Schema/Hub Sync, Catalog Metadata & 3D Kit

### Task 1: `web/rot.js` + Schema `r` + Backward Compatibility `f` + Hub 6b Sync
- **Create:** `web/rot.js`, `tests/rot.test.mjs`
- **Modify:** `web/layout-schema.js`, `tests/layout-schema.test.mjs`, `tests/layout-strip.test.mjs`, `tests/hub-layouts.test.mjs`
- **Scope:** Full `Rot` pure math API, `'r'` in `KEYS.items`, `clean` + `strip` validation, `f: 1` backward-compat mapping (`rot=4→3`, `rot=2→1`, `rot=1→0`), Hub 6b layout round-trip preserving `r`.

### Task 2: Explicit `rot` & `face0` Metadata on All 79 Catalog Items
- **Create:** `tests/rot-catalog.test.mjs`
- **Modify:** `web/catalog.js`, `web/catalog-office.js`, `web/catalog-pantry.js`, `web/catalog-outdoor.js`, `web/catalog-scenery.js`, `web/catalog-blocks.js`, `web/catalog-event.js`, `web/catalog-build.js`
- **Scope:** Explicit `rot ∈ {1, 2, 4}` & `face0` on all 79 definitions; downgrade 5 round items (`pantry.stool`, `pantry.pendant`, `pantry.floorlamp`, `pantry.potplant`, `table.pantry`) to `rot: 1`; `pantry.armchair` `rot: 4, face0: 'nw'`; `table.dining` `rot: 2` with 4 spots (both sides); `pantry.foosball` `rot: 4` keeping `r=0` spots unchanged; `fishing-chair` & `block.kennel` `rot: 4, face0: 'se'`. Verify `tests/catalog-coverage.test.mjs` passes 100%.

### Task 3: `web/rot-kit.js` — Zero-Alloc 3D Isometric Rotation Wrapper
- **Create:** `web/rot-kit.js`, `tests/rot-kit.test.mjs`
- **Modify:** `web/decor-kit.js`, `web/pantry-kit.js` (add no-op `faceBack`/`faceLeft` & `fBack`/`fLeft` on base kits so `r === 0` passthrough has identical API)
- **Scope:** `makeRotKit(K).at(W, H, r)` & `rotKit(K, W, H, r)`, fixed upper-left lighting across all 4 angles, 16-case vertical face culling/remapping, `cyl`/`top`/`P`/`PG`/`poly`/`text3`/`wallText`, `backX`/`backY`, zero-alloc verification.

---

## Wave 2: Unified 4-Dir Layout Engine, Outdoor/Kennel & Readable Wall/Text Items

### Task 4: Layout Engine 4-Dir Unification
- **Create:** `tests/rot-layout-engine.test.mjs`
- **Modify:** `web/layout-op-base.js`, `web/layout-slots.js`, `web/layout-ops.js`, `web/build-spots.js`, `web/build-order.js`, `web/build-order-blocks.js`, `web/layout-rules.js`, `web/layout-rules-scenery.js`, `web/layout-rules-shell.js`, `web/layout-reach.js`, `web/edit-pick.js`, `web/build-land.js`, `web/catalog.js` (`footprint`, `parts`, `holeProblems`)
- **Scope:** Replace all ad-hoc `it.f` swaps with `Rot`; `LayoutOps.rotateItems(doc, ids, step)` keeping `on` items attached to rotated slots; outer-footprint spot rotation via `Rot.pt(..., tx+0.5, ty+0.5)`; `partition` 2-wing independent Z-sort at all 4 angles; `EditPick` rotated mask hit-testing; keep `layout-rules.js` ≤ 700 lines.

### Task 5: Fix `fishing-chair` (4 Shores + `drawRod4`) & `block.kennel` (4 Directions)
- **Create:** `web/office-draw-people-front.js` (initial `drawRod4`), `tests/rot-outdoor-blocks.test.mjs`
- **Modify:** `web/build-furniture.js`, `web/office-draw-doghouse.js`, `web/office-draw-critters.js`, `web/office-draw-people.js`, `web/item-paint.js`
- **Scope:** Fix `fishing-chair` visual vs water-edge mismatch (`r=0` faces `+x` SE matching lake shore & `terrain-s`/`terrain-l`), unify all 4 water-edge checks via `Rot.frontVec(r, 'se')`, project rod & bobber via `P()` in 4 directions, rotate `block.kennel` + `DOG_HOUSES.door` + dog entry in 4 directions.

### Task 6: Readable Wall Mounts, Floor Word & Text Signage (Zero Mirroring)
- **Modify:** `web/decor-wall.js` (`wall.decor` on `w` wall), `web/pantry-kitchen.js` (`pantry.wallcab`, `pantry.neon` on `w` wall with readable `CAFE`), `web/build-furniture.js` (`sign.zone` 2-dir readable text), `web/decor-furniture.js` (`vending` 4-dir with readable text SW/SE + back panel NW/NE), `web/shell-art.js` (`floor.word` `ALONG_Y`), `web/item-paint.js`
- **Scope:** Remove all mirrored text, support `w` wall for `wall.decor`/`pantry.wallcab`/`pantry.neon`, readable SW/SE text for `sign.zone` & `vending`, verify 0 `scale(-1, 1)` calls.

---

## Wave 3: `desk` + Front-Facing Seated People & All 4-Dir Office/Pantry Furniture

### Task 7: `desk` 4 Directions + `drawSeatedFront` + `drawSleeperRot` + `DeskSprite` + `office-goals.js`
- **Create:** `tests/rot-desk-people.test.mjs`
- **Modify:** `web/office-draw-people-front.js`, `web/office-draw-people.js`, `web/office-decor.js`, `web/decor-furniture.js`, `web/desk-sprite.js`, `web/desk-at.js`, `web/office-goals.js`
- **Scope:** Front-facing seated pose & 4-dir sleeper in `office-draw-people-front.js` (keeping `office-draw-people.js` ≤ 700 lines), reversed draw order `backrest → chair → sitter → desk/monitorBack` for `r = 1, 2`, `DeskSprite` 4-dir cache without mirror, `office-goals.js` 4-dir seats/sub-spots/overflow.

### Task 8: All Remaining Office & Pantry Furniture (4-Dir & 2-Dir 3D Lighting)
- **Create:** `tests/rot-furniture-paint.test.mjs` (plus `web/decor-back.js` if `decor-furniture.js` approaches 660 lines)
- **Modify:** `web/decor-furniture.js`, `web/office-draw-fixtures.js` (`shelf`), `web/pantry-kitchen.js`, `web/pantry-lounge.js`, `web/build-furniture.js` (`deskLamp`, `diningTable`), `web/island-art.js` (`bench`), `web/office-draw-furniture.js`, `web/office-draw-paint.js`, `web/item-paint.js`, `web/main.js` (import any new web modules so `tests/i18n.test.mjs` reachability passes!)
- **Scope:** Complete 4-dir back faces & `backX`/`backY` Z-order for all 27 `rot: 4` items (`shelf`, `bookshelf`, `bookshelf.one`, `partition` 2-wing, `lamp.desk`, `coffee-bar`, `fridge`, `cooler`, `pantry.fridge`, `pantry.cabinet`, `pantry.drinkfridge`, `pantry.espresso`, `pantry.grinder`, `pantry.sink`, `pantry.microwave`, `pantry.island`, `island-bar`, `pantry.sofa`, `pantry.armchair`, `pantry.booth`, `pantry.cafetable`, `pantry.arcade`, `pantry.foosball`) and 2-dir 3D lighting for `rug`, `pantry.rug`, `pantry.coffeetable`, `pantry.planter`, `bench`, `table.dining`. Eliminate all `scale(-1, 1)` canvas mirroring on furniture.

---

## Wave 4: Editor UX, `/assets` 4-Dir Showcase, i18n, Perf/Golden & Browser Visual QA

### Task 9: Editor UX (`R`/`Shift+R`), Directional Arrow (`web/edit-overlay-dir.js`), Property Panel & 7-Language i18n
- **Create:** `web/edit-overlay-dir.js`, `tests/rot-editor-ux.test.mjs`
- **Modify:** `web/edit-state.js`, `web/edit-keys.js`, `web/edit-tools.js`, `web/edit-overlay.js`, `web/edit-props.js`, `web/edit-thumb.js`, `web/edit-ui.js`, `web/office-build-input.js`, `web/main.js`, `web/i18n/{vi,en,ja,ko,zh,es,th}.js`
- **Scope:** `R` CW / `Shift+R` CCW, directional arrow overlay (`edit-overlay.js` ≤ 700 lines), property panel rotate buttons + direction label, Undo/Redo, 7-language i18n parity.

### Task 10: `/assets` 4-Direction Preview & Rotated Footprint SVG
- **Modify:** `web/assets-ui-place.js`, `web/assets-ui-detail.js`, `web/assets-ui-paint.js`, `web/assets-logic.js`, `claude-assets.html` (if needed)
- **Scope:** 4-angle selector (`0°/90°/180°/270°`, 2 angles for `rot=2`, disabled for `rot=1`), rotated SVG footprint/mask/spots/slots/arrow matching canvas 100%, zero canvas mirror.

### Task 11: Full Verification Gate & Live Browser Visual QA
- **Modify:** `tests/mirror-flip.test.mjs` (upgrade to 4-dir lighting & zero-alloc verification)
- **Checks:**
  1. `wc -l web/*.js | awk '$1 > 700'` → 0 files over 700 lines.
  2. `tools/test.sh all` and `tools/test.sh perf` (not beside golden!).
  3. `tools/golden-check.sh` on 7 `gd5-final` + 3 `gd6b-hub` bases (verify bit-for-bit on unaffected bases, inspect diff PNGs if `terrain-s`/`terrain-l` differ only on fixed `fishing-chair`).
  4. **Browser subagent visual QA** on ephemeral temp-HOME server:
     - `/assets`: inspect 4 orientations (day + night) for `desk`, `pantry.sofa`, `pantry.armchair`, `partition`, `bookshelf.one`, `vending`, `sign.zone`, `pantry.neon`, `pantry.foosball`, `table.dining`, `fishing-chair`, `block.kennel`; verify lighting, readable text, back faces, SVG alignment.
     - Main island + Build mode: place & rotate 4 `desk`s with agents, 4 `fishing-chair`s around a lake, 4 `block.kennel`s, rotate desk/cabinet with `on` items, verify `R`/`Shift+R`, facing arrow, Undo/Redo, zero console errors.
