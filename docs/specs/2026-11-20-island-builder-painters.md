# Island builder, phase 0: the painter audit

Task 5 of `docs/plans/2026-11-20-island-builder-gd0-plan.md`. For every placeable catalogue definition (48; the
internal `blocker` has none): the function that draws it today, how it can be called for an arbitrary tile, and what it
reads at its tile beside its own shape. Spec §3.3 (`hash(x, y)` and the shifted projection `P'`) is the question this
answers. Checked by `tests/item-paint.test.mjs`.

## The contract

`ItemPaint.get(id)(K, inst, t, st)` draws the item with its art's origin (anchor cell's corner plus `nudge`) on K's
origin `(K.ox, K.oy)`, the screen point on the ground it stands on (floor or lawn). Full contract: the head of
`web/item-paint.js`. K is shaped like `AssetsStage.stage(ctx, view, t)`; `st` like the office's env (`df`, `season`,
`fx`, `reduced`, `snow`, `look`). Per family:

| Kind | What the wrapper uses | How it moves |
|---|---|---|
| K furniture kit | `K.kit` | the kit's origin is K's origin |
| PK pantry kit | `K.pantryKit` (rebuilt `inst.z` px up for a piece on a counter), `night` from `st.df`, `inst.use` | as K |
| IP island painter | `ItemPaint.onTile(K, inst)`: `d` = inst on its shape tile (`inst.s`, else the anchor), `P` = `K.PG` moved so that tile lands on the origin (`P'`); `K.C`, `K.S`, `K.depth` | `P'`: `hash(d.x, d.y)` keeps the shape wherever it stands |
| M office method | `K.host` (`this`), `K.G`, `K.scene(x, y, z, fn, lawn)` | **scene-pinned**: draws today's instance, the canvas translated so today's anchor lands on the origin |
| B baked | as M: the bake's painter called in the scene's projection inside `K.scene` | scene-pinned, today's shape |

"Scene-pinned" painters draw *today's* piece only (its position comes from scene constants: `WC`, `SMOKE`,
`DOG_HOUSES`, `BEARS.igloo`, `EventLandmark.SITE`, `TREE_AT`, `ISLAND`). They move as a picture, but a second instance or
another shape needs phase 1 to hand them the rectangle (spec §11: the blocks' logic already takes one).

## The table

Columns: **hash** = reads `hash(x, y)` of its tile; **context** = reads more than its own shape at its tile, and how
phase 1/2 passes the real tile; **text** = draws letters or digits; **flip** = today's definition, with the reason for
`none` and the proposal (spec: `kit` rebuilt with the axes swapped, `mirror`, `none`); **P'** = can be moved with `P'`
alone. File:line are the painter's start; the wrapper is the `ItemPaint.register` in the module named.

Reason **R1** (every `none` below unless said otherwise): today's code draws it one way round only, and
`web/catalog-item.js` keeps `flip: 'none'` until code draws both. A horizontal mirror of the screen is exactly the iso
swap x ↔ y, so `mirror` is proposed wherever the picture has no letters, no wall to hang on and no light direction that
matters; the cost is that the lit and shaded faces swap sides.

### Office

| id | painter | kind | hash | context | text | flip | P' |
|---|---|---|---|---|---|---|---|
| desk | `office-decor.js:120 deskWorkstation` (`F.desk`, `F.chair`, `F.backrest`); wrapper `office-decor.js` | K | no | ground `both`: the caller puts K's origin on the floor (`P`) or the lawn (`PG`) of the anchor. Owner (`this.agents` by desk index) and `lit` (`PropUse` by desk index): the wrapper draws it empty, `inst.lit`; phase 1 passes the desk's index | no (screen lines only) | none: R1; propose mirror | yes |
| pot | `office-draw.js:603` inline in `draw()` | M | no | `th.plant`, `th.pot`; look overlay `bauble` | no | none: R1; propose mirror | **not registered** (inline, no function) |
| shelf | `office-draw.js:622` inline in `draw()` | M | no | `th.trim`; look overlay `garland-small` | no | none: against the back wall; propose kit | **not registered** (inline) |
| clock | `office-draw.js:399` inline in `draw()` | M | no | real time (`new Date()`); look overlay `holly-sprig` | no (hands) | kit (def): the face is drawn flat (not skewed to a wall), so either wall would do | **not registered** (inline) |
| usage-board | `decor-boards.js:250 drawUsageBoard`; wrapper `decor-boards.js` | K-like (`ctx, X, Y, o, t, dir`) | no | the office's usage (`this.usage`, shown only with a plan): the wrapper takes `inst.variant`, `h5`, `d7`, `r5`, `r7` | yes | kit: honoured, `'left'` / flipped `'back'` (same span along the back wall) | yes |
| wall.window | `decor-wall.js:157 F.window`; wrapper `decor-wall.js` | K | no | night; look overlays (`frost`, `star`); the light shaft on the floor is inline in `draw()` | no | kit (def): **painter draws the back wall only**; the wrapper ignores `flip` (test `FLIP_TODO`) | yes |
| door.exit | `decor-wall.js:184 F.door`; wrapper `decor-wall.js` | K | no | look overlay `wreath` (`WREATHS`) | yes (EXIT) | kit (def): **painter draws the left wall only**; the wrapper ignores `flip` (test `FLIP_TODO`) | yes |

### Pantry (all 23: `PantryItems.I[name].draw(k, t, o)`; one wrapper loop in `pantry-items.js`)

Shared context: `night` (`Light.night(st.df)`); the contact shadow the office lays under a piece on the floor (not under
rugs, wall pieces, pendants, planters or counter pieces) is the wrapper's; `o.use` comes from `PropUse` by the piece's
number in `LAYOUT` order (phase 1: by the instance, `inst.use`); a counter piece sits `rz` = 14 px up, its host's top
(`inst.z`; phase 1 reads it off the host's `surface.z`). No pantry painter reads `hash` or `PA`.

| id | painter | text | flip | notes |
|---|---|---|---|---|
| pantry.fridge | `pantry-kitchen.js:4` | no | none: R1, stands against the back wall; propose mirror | `use`: door open |
| pantry.cabinet | `pantry-kitchen.js:60` | no | none: R1; propose mirror | |
| pantry.drinkfridge | `pantry-kitchen.js:266` | no | none: R1; propose mirror | `use` |
| pantry.espresso | `pantry-kitchen.js:86` | no | none: R1; propose mirror | counter, `inst.z` |
| pantry.grinder | `pantry-kitchen.js:138` | no | none: R1; propose mirror | counter |
| pantry.sink | `pantry-kitchen.js:176` | no | none: R1; propose mirror | counter |
| pantry.microwave | `pantry-kitchen.js:224` | yes (clock digits, real time) | none: digits would read backwards; propose kit | counter, two hosts |
| pantry.wallcab | `pantry-kitchen.js:309` | no | none: hangs on the back wall; propose kit | |
| pantry.neon | `pantry-kitchen.js:331` | yes (CAFE) | none: letters; propose kit | |
| pantry.island | `pantry-kitchen.js:373` | no | none: R1; propose mirror | |
| pantry.stool | `pantry-kitchen.js:438` | no | none: symmetric already | |
| pantry.pendant | `pantry-kitchen.js:467` | no | none: symmetric already | glows at night (below) |
| pantry.sofa | `pantry-lounge.js:5` | no | none: R1; propose mirror | |
| pantry.coffeetable | `pantry-lounge.js:44` | no | none: R1; propose mirror | |
| pantry.armchair | `pantry-lounge.js:85` | no | none: R1; propose mirror | |
| pantry.floorlamp | `pantry-lounge.js:113` | no | none: symmetric already | glows at night (below) |
| pantry.rug | `pantry-lounge.js:136` | no | none: R1; propose mirror | flat |
| pantry.booth | `pantry-lounge.js:169` | no | none: R1; propose mirror | |
| pantry.cafetable | `pantry-lounge.js:194` | no | none: R1; propose mirror | light by piece number (`cafe0..`) |
| pantry.arcade | `pantry-lounge.js:243` | no | none: R1; propose mirror | light by piece number (`arcade0..`) |
| pantry.foosball | `pantry-lounge.js:309` | no | none: R1; propose mirror | `use` |
| pantry.planter | `pantry-lounge.js:354` | no | none: R1; propose mirror | `PLANT` sway reads its own y |
| pantry.potplant | `pantry-lounge.js:369` | no | none: symmetric already | |

All pantry rows: kind PK, hash no, P' yes.

### Outdoor

| id | painter | kind | hash | context | text | flip | P' |
|---|---|---|---|---|---|---|---|
| tree | `island-art-season.js:68 drawSeasonTree` via `Paint` `tree.island`; wrapper `island-art-season.js` | IP | yes (blossoms, `tall` fir, bare twigs' side) | the look's variant (`st.look`); **holiday tree chosen by position**: the office draws the look's `tree.holiday` instead on the 3 `HOLIDAY_TREES` tiles (`SeasonIsland.holidayTrees`), so phase 1 marks those instances; the bake's `snowOnTop` over the sprite; `behindWalls` for the draw order | no | none: R1; propose mirror | yes (`onTile`) |
| bush | `island-art.js:471 drawBush` via `Paint` `bush`; wrapper `island-art.js` | IP | yes (size, berries) | look variant; holly's snow cap (`K.S`, `K.depth`), the bake's `snowOnTop` for the others | no | none: R1; propose mirror | yes |
| rock | `island-art.js:550 drawRock`; wrapper `island-art.js` | IP | yes (size) | lies in the lawn's bake (`layer: 'low'`) | no | none: R1; propose mirror | yes |
| mushroom | `island-art.js:526 drawMushroom`; wrapper `island-art.js` | IP | yes (colour, one or two) | in the lawn's bake | no | none: R1; propose mirror | yes |
| lamp | `island-art.js:371 drawLamp`; wrapper `island-art.js` | IP | no | **lamp index**: its glow (`island-life.js:561 drawLampLight`) and the pool under it (`drawPools`) find it as `geometry(island).lamps[i]`, and the candy cane (`drawCandyCane`) stands at each of `island.lamps`; the wrapper draws the post only. Phase 1: the light list from the instances with `light` | no | none: symmetric already | yes |
| bench | `island-art.js:387 drawBench`; wrapper `island-art.js` | IP | no | none (the rest corner's fish spot is its own definition) | no | none: long along x by design (who sits looks over the lake); propose mirror | yes |
| fishing-chair | none | — | — | — | — | none: no art | **not registered** (no chair is drawn today) |
| pavilion | `island-art-lake.js:241 drawPavilion`; wrapper `island-art-lake.js` | IP | no | reads `island.pavilion` (hall = pillar + 0.5): the wrapper builds that stub from the tile. Its lantern's glow (`island-life.js:577`) needs `geometry(island)`; its stepping stones are the lake's; the Christmas string is a scene-pinned overlay (`STRINGS`) | no | none: symmetric already | yes (hall only) |
| igloo | `office-draw-bears.js:148 drawIgloo`; wrapper `office-draw-bears.js` | M | no | scene-pinned `BEARS.igloo`; shown while the look's extras have it | no | none: R1; propose mirror | no: `K.scene` |
| stairs | `office-draw.js:305` inline (the plinth block, `step()`); again in `office-draw-restroom.js:109` | M | no | the floor's edge (`W`, `H`, `STAIRS`), stone colour by `df` | no | kit (def): both ways drawn today (east, south) | **not registered** (inline) |

### Blocks, event, scenery (all scene-pinned: drawn where today's are, moved by `K.scene`)

| id | painter | kind | hash | context | text | flip |
|---|---|---|---|---|---|---|
| block.restroom | `office-draw-restroom.js:33 restroomItems`; wrapper there | M | no | `WC` (RestroomLogic.layout), shut stalls from `this.agents`, basins lit by `this.propLit`, snow, the east stairs it redraws in front of the plinth | yes (`tr('office.wc.lobby')`, pictograms) | none: the rooms' layout is one-handed; propose kit via `RestroomLogic.layout` |
| block.smoking | `office-draw-smoking.js:17 smokingItems`; wrapper there | M | no | `SMOKE` (SmokeLogic.layout), snow; the Christmas string is an overlay | no | none: R1; propose kit via `SmokeLogic.layout` |
| block.kennel | `office-draw-doghouse.js:54 doghouseItems`; wrapper there | M | no | `DOG_HOUSES[i]`: **the roof colour is the kennel's index** (`ROOF[i]`; the wrapper takes `inst.n`, else the kennel on the anchor); the dog at home (`this.dogs`); the lantern is drawn with them; overlays (lights, wreath) | no | none: door faces +x; propose mirror |
| block.church | `island-art-cathedral.js:466 drawCathedral`, `island-art-cathedral-yard.js:110 drawOurLady`, `office-draw-cathedral.js:114 cathedralItems`; wrapper `item-paint-scene.js` | B + M | no | `EventLandmark.SITE` (`at`, `lady`); its lights only while the look has `cathedral` and the island has room (`site()`); snow | no | none: a landmark; never |
| event.big-tree | `office-draw-xmas.js:326 xmasTree` (`island-art-xmas.js drawBigTree` + `xmasTreeLights`); wrapper `office-draw-xmas.js` | M | no | `TREE_AT`; presents `inst.gifts`, else `look.build('gifts')` | no | none: symmetric already |
| scenery.lake.l | `island-art-lake.js:94 drawWater`, `:173 drawLakeDecor`; wrapper `item-paint-scene.js` | B | yes (field, lotus) | the whole island: `ISLAND.pond`, the land round it, lotus, the pavilion's path; frozen by the season; its life (ducks, weed, glints) is `drawLife`'s | no | none: a shape from data; propose mirror (new art, phase 4b) |
| scenery.mountain.l | `island-art-mountain.js:89 drawMountain`, `:215 drawPool`; wrapper `item-paint-scene.js` | B | yes | `ISLAND.mountain` and its pool, snow; its fall is `drawLife`'s (not in the wrapper) | no | none: as the lake |
| scenery.falls | `island-life.js:469 drawMainFall` (frozen: `island-season-life.js:69 iceColumn`); wrapper `item-paint-scene.js` | L | yes (geometry) | `ISLAND.waterfall` and the shore's lip in the lawn's bake; flow from `st.fx.rain` | no | none: pours off one edge; propose kit (rule `shore-edge`) |

## Not registered (5)

`pot`, `shelf`, `clock` and `stairs` are painted inline in `ClaudeOffice#draw` (`web/office-draw.js`): there is no
function to wrap, and lifting the code out is a refactor this task may not do. `fishing-chair` has no art at all.
Phase 1 must extract the four into functions (op-log unchanged) and draw the chair, then drop them from
`UNREGISTERED` in `tests/item-paint.test.mjs`.

## Lamps that glow

The pendant and the floor lamp light up after dark today, inside their own draw (`o.night`: the pendant's cone 32 px
wide, the floor lamp's glowing shade and a 48 px pool round its foot); no light list exists outside the lamp posts'
(`drawLampLight` by index). Their definitions now carry `light` (`{ z: 32, r: 16 }`, `{ z: 34, r: 24 }`), so the lamp
limit can count them; their `limit` stays `total`.

## Exports added for the wrappers

`drawMainFall` (`web/island-life.js`), `iceColumn` and `palette as seasonPalette` (`web/island-season-life.js`). New
module `web/item-paint-scene.js` (imported by `web/assets-main.js`): the lake, the mountain, the falls and the church
read `office-scene.js`, which the art modules must not import, and `tests/office-draw-cathedral.test.mjs` loads
`office-draw-cathedral.js` twice, so the church cannot register there.
