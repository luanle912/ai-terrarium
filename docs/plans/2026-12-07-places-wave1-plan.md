# Plan: Places Wave 1 — 10 Architectural Destination Landmarks

**Spec:** [2026-12-07-places-wave1-design.md](../specs/2026-12-07-places-wave1-design.md)

---

## Step 1 — Handcrafted Place Painters (2 Modular Files)
- **`web/decor-places-social.js`**: Implement `placeCoffeeKiosk`, `placeRamenStall`, `placeNightMarket`, `placeOnsenRyokan`, `placeResortPool` + `ItemPaint.register(...)`.
- **`web/decor-places-civic.js`**: Implement `placeAmphitheater`, `placePagodaComplex`, `placeTennisCourt`, `placeFerrisFair`, `placeObservatory` + `ItemPaint.register(...)`.
- **`web/office-decor.js`**: Import both modules.

## Step 2 — Catalog, `/assets`, `places` Shelf & 7-Language i18n
- **`web/catalog-places.js`**: Define `PLACES_W1_DEFS` (`group: 'block'`, `layer: 'stand'`, `ground: 'grass'`, `max: 1..2`, `maxBy`, `spots`, `light`, `asset: 'outdoor.place-...'`).
- **`web/catalog-blocks.js`**: Spread `PLACES_W1_DEFS` into `BLOCK_DEFS`.
- **`web/assets-cat-places.js`**: Define `PLACES_W1_ASSETS` (`cat: 'outdoor'`, exact `uses`, `tags`, `source`) and spread into `OUTDOOR` in `web/assets-cat-outdoor.js`.
- **`web/edit-shelves.js`**: Add all 10 IDs to `MAP.places` + update `tests/edit-shelves.test.mjs`, `tests/catalog-coverage.test.mjs`, `tests/move-kinds.mjs`.
- **`web/i18n/{vi,en,ja,ko,zh,es,th}.js`**: Add all 10 `assets.item.outdoor.place-*` keys in all 7 languages.

## Step 3 — Audit, Live Visual Showcase & Full Test Run
- Audit all 10 Places across all rotations (`0` overflow/off-center).
- Host temporary server + headless Chrome and place all 10 Places on a Large (`l`) showcase island (Summer Day + Winter Christmas Night), inspect screenshots via `read_file`, then stop temp daemons.
- Run all 11 test suites (`100%` pass), write `places-wave1-review.md`, and commit cleanly on `feat/outdoor-enhancement`.
