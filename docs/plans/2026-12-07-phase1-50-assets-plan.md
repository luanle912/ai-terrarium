# Implementation Plan — Phase 1 (50 Assets)

## Step 1 — Pre-flight Alignment Fix
- Apply `fitTurn` to `bed.single`, `bed.bunk`, `bed.double`, `room-divider`, `bathroom` (completed).

## Step 2 — Art Modules (3 files, each <= 450 lines, <= 120 chars/line)
1. `web/decor-tech-lab.js` (20 items):
   - Upgrade `standing-desk`, `streaming-pod`, `soldering-bench`, `podcast-desk` to 4-way rotation (`DIRS4 = ['s','e','n','w']`).
   - Ensure `softGlow` on `streaming-pod`, `gpu-cluster`, `neon-code`, `ring-light`, `phone-booth`.
2. `web/decor-cafe-bistro.js` (20 items):
   - Use `outdoorKit(K, o)` + Christmas variants on all `both`/`grass` items (`icecream-cart`, `popcorn-cart`, `bistro-table`, `patio-umbrella-table`, `coffee-barrel`, `menu-aframe`, `cafe-arch-lights`, `espresso-bench`).
   - Use `rot: 4` for `pastry-case`, `boba-counter`, `icecream-cart`, `jukebox`, `espresso-bench`.
   - Use `fitTurn` for all `2×1` and `2×2` items.
3. `web/decor-home-accents.js` (10 items):
   - `persian-rug` (`3×2` flat), `braided-rug` (`2×2` flat), `wall-tapestry` (`2×1` mount), `window-curtains` (`2×1` mount), `wall-sconce` (`1×1` mount, `softGlow`), `globe-stand` (`1×1` top), `aroma-diffuser` (`1×1` top, animated mist), `hanging-pothos` (`1×1` ceiling), `rice-cooker` (`1×1` top, animated steam), `fruit-bowl` (`1×1` top).

## Step 3 — Catalog, Build Inventory, Idle Activities & /assets
1. `web/catalog-phase1.js` → spread into `OFFICE_DEFS` in `web/catalog-office.js`.
2. `web/edit-inventory.js` → add new `mount` items (`kanban-board`, `acoustic-panel`, `neon-code`, `status-wall`, `chalkboard-menu`, `cafe-awning`, `wall-tapestry`, `window-curtains`, `wall-sconce`) to `BUILD`.
3. `web/office-decor.js` → import the 3 modules and register in `ITEMS`.
4. `web/office-acts.js`, `web/office-render.js`, `web/office-draw-people.js`, `web/assets-cat-people.js` → add `stream`, `tinker`, `call`, `podcast`, `vr`, `music`.
5. `web/assets-cat-phase1.js` → spread into `KIT` in `web/assets-cat-office.js` with exact `uses` and `anim` tags.
6. `web/catalog-names.js` + `web/i18n/{vi,en,ja,ko,zh,es,th}.js` → add all 50 item names + 6 act labels.

## Step 4 — Tests, Visual Verification & Commit
1. Update `tests/catalog-coverage.test.mjs`, `tests/move-kinds.mjs`, `tests/edit-inventory.test.mjs`.
2. Run `assets-registry`, `catalog-coverage`, `move-test`, `i18n`, `edit-inventory`, `web-style`, `size-xs`.
3. Capture `/assets` screenshots of Phase 1 items, inspect with `read_file`, then commit on `claude/hub-gd6`.
