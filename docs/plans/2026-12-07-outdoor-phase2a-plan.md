# Plan: Outdoor Phase 2A — 25 Core Outdoor Assets

**Spec:** [2026-12-07-outdoor-phase2a-design.md](../specs/2026-12-07-outdoor-phase2a-design.md)

---

## Step 1 — Pixel-Art Painters (2 Modular Files)
- **`web/decor-outdoor-flora.js`**: Implement 10 botanical/terrain painters (`tree-pine`, `tree-maple`, `tree-willow`, `hedge-trim`, `hedge-corner`, `wildflower-patch`, `veggie-patch`, `moss-boulders`, `tree-stump`, `bamboo-grove`) + `ItemPaint.register(...)` with `outdoorKit`, `softGlow`, `season`, `snow`, `christmas`.
- **`web/decor-outdoor-arch.js`**: Implement 8 garden architecture + 7 camp/park painters (`garden-pergola`, `rose-arch`, `torii-gate`, `mini-greenhouse`, `garden-gazebo`, `stone-wall`, `wooden-signpost`, `stepping-stone-pad`, `campfire-pit`, `glamping-tent`, `picnic-table`, `tree-hammock`, `stargaze-telescope`, `outdoor-easel`, `picnic-blanket`) + `ItemPaint.register(...)` with `fitTurn`/`turn` & `!R.flip` occlusion.
- **`web/office-decor.js`**: Import both painter modules.

## Step 2 — Catalog, `/assets`, Shelves & 7-Language i18n
- **`web/catalog-outdoor-p2.js`**: Define `OUTDOOR_P2_DEFS` (25 placeable definitions with accurate `size`, `mask`, `rot`, `face0`, `flip`, `layer`, `block`, `height`, `light`, `spots`, `limit`, `maxBy`).
- **`web/catalog-outdoor.js`**: Spread `OUTDOOR_P2_DEFS` into `OUTDOOR_DEFS`.
- **`web/assets-cat-outdoor-p2.js`**: Define `OUTDOOR_P2_ASSETS` (25 `/assets` registry entries with exact `uses`, `tags`, `source`, `cat: 'outdoor'`).
- **`web/assets-cat-outdoor.js`**: Spread `OUTDOOR_P2_ASSETS` into `OUTDOOR` export.
- **`web/edit-shelves.js`**: Add all 25 IDs to `MAP.garden` (and update `tests/edit-shelves.test.mjs` expected counts: `garden: 50`, `outdoor: 61`, total `204`).
- **`web/i18n/{vi,en,ja,ko,zh,es,th}.js`**: Add all 25 `assets.item.outdoor.<id>` keys in all 7 languages.

## Step 3 — Visual & Automated Verification
- Run all 11 test suites (`assets-registry`, `catalog-coverage`, `edit-shelves`, `build-ux`, `presets`, `move-test`, `i18n`, `edit-inventory`, `web-style`, `size-xs`, `seed-sizes`).
- Host temporary local server + headless Chrome to place all 25 outdoor assets on a live showcase island (Daytime Summer + Nighttime Winter Christmas), inspect both screenshots with `read_file`, then stop temp daemons.
- Create visual review artifact and commit cleanly on `feat/outdoor-enhancement`.
