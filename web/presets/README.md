# Island templates and kits

Every template and kit Build offers is a JSON file in this folder; `index.json` lists them in the order the gallery
shows them. The format is version 1 (`docs/specs/2026-12-09-island-presets-foundation-design.md` §1, checked by
`web/preset-schema.js`).

- **Island template** (`"kind": "island"`): one layout document per island size it supports (`xs`, `s`, `m`, `l`).
  Build offers each in three tiers: Land, Shell (the building empty, the garden kept) and Full.
- **Kit** (`"kind": "kit"`): a group of pieces, no floor or wall, counted from the corner of its `box`. Place puts it
  down near the middle of the island and selects it, to be dragged where wanted.

`classic` points at the island default (`"sizes": "default"`): it is the layout everyone sees before they build.

## Adding a template

1. Run the local page (`node server.js`, then `node server.js open`) and press **Build**.
2. For each size you want: set the size, build the island, then **Your templates → Save island as template**, and
   **Export** it (a `u-….json` file).
3. Join the files into one template under a shipped id and a name key:

   ```bash
   node tools/presets-export.mjs --from mytheme build.preset.mytheme ~/Downloads/u-mytheme-*.json
   ```

   It writes `web/presets/mytheme.json`, or says why it would not (a file that is not a template, two of one size).
4. Add `mytheme` to `islands` in `index.json`, and `build.preset.mytheme` to the seven tables in `web/i18n/`.
5. Check it: every size and tier must have no hard error and nobody unreached.

   ```bash
   tools/test.sh fast tests/presets.test.mjs tests/preset-tier.test.mjs tests/i18n.test.mjs
   ```

## Adding a kit

Select the pieces in Build, **Your templates → Save selection as kit**, **Export**; give the file a shipped id (no
`u-`) and a `build.kit.*` name key, add it to `kits` in `index.json` and to the seven tables, then run
`tools/test.sh fast tests/layout-stamp.test.mjs`: every kit must go down on the empty building of every size.

Pieces only exist if the catalogue draws them (`/assets` lists them all); a template never brings new art.
