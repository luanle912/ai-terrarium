# Plan: 3 Architectural Island Presets × 4 Sizes (`xs`, `s`, `m`, `l`)

**Spec:** [2026-12-07-island-presets-design.md](../specs/2026-12-07-island-presets-design.md)

---

## Step 1 — Large Classic Default (`makeL`) & Preset Registry
- **`web/layout-default-sizes.js`**: Add `makeL()` (Executive Campus for Large `'l'` island: 32×16 building, 3 work wings with 20 desks, meeting/executive lounge, full pantry, restroom/smoking/kennels, grand plaza, mountain + lake + pavilion + falls + igloo).
- **`web/layout-default.js`**: Wire `size === 'l'` to `LayoutDefaultSizes.makeL()`.

## Step 2 — Architectural Preset Builders (`techlab` & `cafe`)
- **`web/layout-presets-tech.js`**: Implement `makeTechXs()`, `makeTechS()`, `makeTechM()`, `makeTechL()` using clean zoned floorplans (Dev Core, Hardware/Robotics ESD Lab, Podcast/Call Studio, Fuel Nook, Outdoor Tech Courtyard) with Phase 1 Tech Lab + core office assets.
- **`web/layout-presets-cafe.js`**: Implement `makeCafeXs()`, `makeCafeS()`, `makeCafeM()`, `makeCafeL()` using clean zoned floorplans (Co-working Wing, Bakery & Boba Bar, Cozy Rug Lounge, Garden Bistro Patio) with Phase 1 Cafe/Bistro + Home Accents + core assets.
- **`web/layout-presets.js`**: Export `LayoutPresets = { LIST: ['classic', 'techlab', 'cafe'], make(size, preset) }` delegating `classic` to `LayoutDefault.make({ size, events: [] })`, `techlab` to `LayoutPresetsTech`, and `cafe` to `LayoutPresetsCafe`.

## Step 3 — Seed, Reducer, Build UI & 7-Language i18n
- **`web/layout-seed.js`**: Update `dflt(events = [], size = 'm', preset = 'classic')` to support all 4 sizes (`xs`, `s`, `m`, `l`) and all 3 presets.
- **`web/edit-state.js`**: Handle `{ type: 'reset', how: 'preset', preset }` with `confirm: 'preset'`, `confirmPreset: a.preset`, and `confirmYes` applying `LayoutOps.reset(doc, 'default', { base: LayoutSeed.dflt(s.events, doc.size, s.confirmPreset) })`.
- **`web/edit-ui.js`**: Add `preset` entry to confirm dialog map (`build.preset.warn`, `build.preset.yes`, `build.preset.title`).
- **`web/edit-pages.js`**: Add `section('preset', tr('build.preset.label'), presets(host, s, busy))` in `island(...)` with 3 buttons (`classic`, `techlab`, `cafe`).
- **`web/i18n/{vi,en,ja,ko,zh,es,th}.js`**: Add `build.preset.label`, `build.preset.classic`, `build.preset.techlab`, `build.preset.cafe`, `build.preset.title`, `build.preset.warn`, `build.preset.yes` in all 7 languages.

## Step 4 — Automated Validation & Visual Verification
- **`tests/presets.test.mjs`**: Test all 12 `(size, preset)` combinations for schema cleanliness (`0` errors), `LayoutRules.check` (`0` hard errors, `0` `warn.unreached`), item caps, and `EditState` preset switching + undo.
- Capture live island screenshots of `l/classic`, `m/techlab`, and `m/cafe` on temporary local server + inspect visually with `read_file`, then stop temp server/Chrome.
- Run all 8 test suites (`presets`, `assets-registry`, `catalog-coverage`, `move-test`, `i18n`, `edit-inventory`, `web-style`, `size-xs`) and commit cleanly on `feat/phase1-50-assets`.
