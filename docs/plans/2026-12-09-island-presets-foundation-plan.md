# Plan: Island presets as foundations

**Spec:** [2026-12-09-island-presets-foundation-design.md](../specs/2026-12-09-island-presets-foundation-design.md)
**Branch:** `feat/island-presets-foundation` · one commit group per step · each step: `tools/test.sh fast <its tests>`,
then `tools/test.sh`; the gate (`tools/test.sh all`, `perf`, golden 6 islands) once at the end.

Steps run in order; each depends on the one before.

## Step 1 — Preset files and the store (P1)
- `web/preset-schema.js` (pure checks, §1.1) + `tests/preset-schema.test.mjs`.
- `lib/web-assets.js`: `.json` type + its test.
- `tools/presets-export.mjs`: writes `web/presets/techlab.json`, `cafe.json` from today's builders; fixtures of the
  builders' output under `tests/fixtures/presets/`; `tests/presets-json-parity.test.mjs`.
- `web/presets/index.json`, `classic.json` (per Q1); `web/preset-store.js` (+ Node loader for tests);
  `LayoutPresets.make` and `LayoutSeed.dflt` read the store; delete `layout-presets-tech.js`, `layout-presets-cafe.js`.
- Page boot loads the store before Build opens (`web/own-boot.js` and the hub page's boot).

## Step 2 — Tiers (P2)
- `web/preset-tier.js` + exceptions table; `tests/preset-tier.test.mjs` over every template × size × tier.
- `LayoutSeed.dflt(events, size, preset, tier = 'full')`; the reducer's `reset/preset` action carries `tier`.

## Step 3 — Gallery (P3)
- `web/edit-gallery.js` (cards, tier switch, desk count, missing size), wired into `edit-pages.js` `island()`.
- `edit-state.js`: `try` / `keep` / `back` (Back = undo of the Try command); `tests/edit-gallery.test.mjs`.
- i18n keys in 7 languages.

## Step 4 — Kits (P4)
- `LayoutOps.stamp(doc, kit, x, y)` (ids from `nextId`, `on` remapped) + `tests/layout-stamp.test.mjs`.
- Inventory **Kits** tab, placing ghost of the whole kit, red reasons (`edit-inventory.js`, `edit-overlay*.js`,
  `edit-state.js`).
- 6 kits in `web/presets/`, each stamped on an empty island of every size in the test.

## Step 5 — Saved presets (P5)
- `lib/preset-files.js` (read/list/put/delete under `~/.claude-terrarium/presets/`, limits) + `server.js` routes
  `/api/presets`; `tests/server-presets.test.mjs` (auth, 50-file cap, bad JSON, `PresetSchema` refusals).
- Page: *Save as template*, *Save as kit* (+ *Include floor and walls*), Export, Import; hidden in hub mode.

## Step 6 — Two themes (P6)
- `web/presets/library.json`, `gamestudio.json` × xs/s/m/l, made in Build and exported; `tests/presets.test.mjs`
  covers them; `web/presets/README.md` (how to add a template or a kit).

## Step 7 — Docs and gate
- README "Build mode" (templates, tiers, kits, saving); CHANGELOG entry; screenshots of the gallery and a kit.
- Gate once; report to PO (push and release are the PO's call, workflow §4).
