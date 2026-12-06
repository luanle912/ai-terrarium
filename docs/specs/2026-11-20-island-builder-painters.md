# Island builder, phase 0: the painter audit

> **Status (06/12/2026):** a snapshot of phase 0 (20/11), kept because `web/item-paint.js` and
> `tests/item-paint.test.mjs` cite it. The contract still holds; the head of `web/item-paint.js` is its current form
> (it adds the 4-direction rotation: `docs/history.md#rotation`). Rows on "scene-pinned" painters describe phase 0;
> later phases handed those painters their rectangle (`docs/history.md#island-builder`).

Task 5 of the phase 0 plan (`docs/history.md#gd0`). For every placeable catalogue definition (48; the
internal `blocker` has none; Task 6 brought it to 64, see the last table): the function that draws it today, how it can be called for an arbitrary tile, and what it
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
| pot | `office-draw-fixtures.js:13 drawOfficePot` (lifted out of `draw()`); wrapper there | M | no | `th.plant`, `th.pot` (G's theme); look overlay `bauble` (drawn by the office, not here). The art reads only its own (x, y): the wrapper draws it in the middle of the anchor cell, so any cell works | no | none: R1; propose mirror | yes in effect (`K.scene` on the anchor, no other context) |
| shelf | `office-draw-fixtures.js:26 drawOfficeShelf`; wrapper there | M | no | scene-pinned `SHELF[0]` (position and size); `th.trim`; look overlay `garland-small` | no | none: against the back wall; propose kit | no: today's shelf, `K.scene` |
| clock | `office-draw-fixtures.js:41 drawOfficeClock`; wrapper there | M | no | scene-pinned `CLOCK[0].at`; real time (`new Date()`); look overlay `holly-sprig` | no (hands) | kit: honoured; the face is flat (not skewed to a wall), so flipped the wrapper hangs the same face on the back wall, its offset from the anchor swapped (0, 0.8) → (0.8, 0) | no: today's clock, `K.scene` |
| usage-board | `decor-boards.js:250 drawUsageBoard`; wrapper `decor-boards.js` | K-like (`ctx, X, Y, o, t, dir`) | no | the office's usage (`this.usage`, shown only with a plan): the wrapper takes `inst.variant`, `h5`, `d7`, `r5`, `r7` | yes | kit: honoured, `'left'` / flipped `'back'` (same span along the back wall) | yes |
| wall.window | `decor-wall.js:157 F.window`; wrapper `decor-wall.js` | K | no | night; look overlays (`frost`, `star`); the light shaft on the floor is inline in `draw()` | no | kit: honoured (Task 6): flipped, `decor-wall.js windowLeft` mounts the pane on the left wall, x and y swapped (the look's overlays stay the back wall's) | yes |
| door.exit | `decor-wall.js:184 F.door`; wrapper `decor-wall.js` | K | no | look overlay `wreath` (`WREATHS`) | yes (EXIT) | kit: honoured (Task 6): flipped, `decor-wall.js doorBack` mounts the leaf, mat and sign on the back wall | yes |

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
| fishing-chair | `build-furniture.js fishingChair` (new art, Task 6); wrapper there | K | no | darkens with the lawn (`st.df`); the float bobs with t. **Today the spot is a bare bank cell**: phase 1's default layout must not draw it | no | none: R1 | yes |
| pavilion | `island-art-lake.js:241 drawPavilion`; wrapper `island-art-lake.js` | IP | no | reads `island.pavilion` (hall = pillar + 0.5): the wrapper builds that stub from the tile. Its lantern's glow (`island-life.js:577`) needs `geometry(island)`; its stepping stones are the lake's; the Christmas string is a scene-pinned overlay (`STRINGS`) | no | none: symmetric already | yes (hall only) |
| igloo | `office-draw-bears.js:148 drawIgloo`; wrapper `office-draw-bears.js` | M | no | scene-pinned `BEARS.igloo`; shown while the look's extras have it | no | none: R1; propose mirror | no: `K.scene` |
| stairs | `office-draw-fixtures.js:84 drawOfficeStairs` (one flight; `draw()` loops `STAIRS`); again inline in `office-draw-restroom.js:109`; wrapper `office-draw-fixtures.js` | M | no | **the floor's edge**: an east flight runs out from `x = W`, a south one from `y = H` (`W`, `H` of the office block), `s.len`, stone colour by `df`. The wrapper picks today's flight on the side `inst.flip` names (the one on the anchor if any). Phase 1 passes the flight `{ side, x, y, len }` from the block's edge | no | kit: honoured (east unflipped, south flipped) | no: scene-pinned to the block's edge |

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

## Not registered (0)

`fishing-chair` got its art in Task 6. `pot`, `shelf`, `clock` and `stairs` were painted inline in
`ClaudeOffice#draw`; fix round 1 lifted them unchanged into `web/office-draw-fixtures.js` (`drawOfficePot`,
`drawOfficeShelf`, `drawOfficeClock`, `drawOfficeStairs`), called from the same places with the same arguments, in the
same order (op-log and golden unchanged), and registered them there.

## Task 6: the new items

All drawn on /assets only (`web/assets-cat-build.js`, `web/assets-cat-office.js`); the live page reaches none of the
new modules (`tests/build-art.test.mjs`).

| id | painter | kind | hash | context | text | flip | P' |
|---|---|---|---|---|---|---|---|
| door.plain, door.glass | `build-art.js door(ctx, P, edge, style, th)`; wrapper `build-art.js` | K-like (`K.PG`, `K.G.th`) | no | the theme's daylight (`th._day`) | no | kit: honoured, the anchor's north edge, its west edge flipped | yes |
| wall.window-wide | `build-art.js windowRun(ctx, P, edge, 4, th)`; wrapper there | K-like | no | night by `th._day` | no | kit: honoured, as the doors | yes |
| table.dining | `build-furniture.js diningTable`; wrapper there | K | no | none | no | none: R1 | yes |
| lamp.desk | `build-furniture.js deskLamp`; wrapper there | K | no | night (`st.df`): its bulb and pool; `inst.z` its host's top | no | none: symmetric enough | yes |
| sign.zone | `build-furniture.js zoneSign`; wrapper there | K | no | the zone's name and colour (`inst.text`, `inst.color`, phase 3) | yes | none: letters | yes |
| bookshelf, coffee-bar, fridge, cooler, vending, table.pantry, partition, plants | `decor-furniture.js F.<key>` (the kit's pieces, never drawn by the game); wrapper `decor-furniture.js` | K | no | none | vending: SNACK | none: R1 | yes |
| wall.decor, rug | `decor-wall.js F.walldecor`, `F.rug`; wrapper `decor-wall.js` | K | no | none | wall.decor: SHIP, EXIT | none: R1 | yes |

Floors and walls are no definitions (layout regions and edge runs): `BuildArt.floorTile` and `BuildArt.wallRun`,
`wood-light` and `white` proven call for call against `office-draw.js`, as `BuildArt.stairs` against
`drawOfficeStairs`.

## Lamps that glow

The pendant and the floor lamp light up after dark today, inside their own draw (`o.night`: the pendant's cone 32 px
wide, the floor lamp's glowing shade and a 48 px pool round its foot); no light list exists outside the lamp posts'
(`drawLampLight` by index). Their definitions now carry `light` (`{ z: 32, r: 16 }`, `{ z: 34, r: 24 }`), so the lamp
limit can count them; their `limit` stays `total`.

## Exports added for the wrappers

New module `web/office-draw-fixtures.js` (imported by `web/office-draw.js`): the four office fixtures above.

`drawMainFall` (`web/island-life.js`), `iceColumn` and `palette as seasonPalette` (`web/island-season-life.js`). New
module `web/item-paint-scene.js` (imported by `web/assets-main.js`): the lake, the mountain, the falls and the church
read `office-scene.js`, which the art modules must not import, and `tests/office-draw-cathedral.test.mjs` loads
`office-draw-cathedral.js` twice, so the church cannot register there.

## Phase 1, Task 7: the move test

`tests/move-test.test.mjs` builds the default layout with every item of one kind moved (+2, +1) cells and checks
that the live page's own loop for that kind draws those items exactly as the default draws them shifted (+16, +24) px,
in device pixels, the depth key (`z`) three more. The island's pieces are drawn under summer, spring, autumn and a
Christmas winter's night, since their painters read the season.

| kind | loop | result | why |
|---|---|---|---|
| desk | `deskItems` (`web/office-draw-items.js`) | PASS | |
| pot | `office-draw.js`, from `sceneItems().pots` | PASS | |
| block.kennel | `doghouseItems` (reads `DOG_HOUSES`, now the kennel items) | PASS | its x is still "the restroom's wall" in `DogLogic`; the roof colour is its number |
| lamp | `renderProps` (`web/sky-island.js`) | PASS | its glow and pool follow `ISLAND.lamps`, which are the lamp items |
| bench | `renderProps` | PASS | |
| shelf | `office-draw.js`, from `sceneItems().shelves` | FAIL | scene-pinned: `drawOfficeShelf` draws `SHELF[0]` (today's place) whatever the item says |
| pantry.* | `pantryItems` (`web/office-draw-furniture.js`) | FAIL (depth only) | every piece draws where it is moved, but `PantryItems.depths` keys the rug (19), the wall band (19.5 + rx / 100) and the planters (20 + ry / 100) by the wall, not x + y |
| tree | `renderProps` | FAIL | `hash(x, y)`: spring blossoms, autumn, bare twigs, Christmas firs; holiday trees chosen by position |
| bush | `renderProps` | FAIL | `hash(x, y)`: size and berries |
| rock | `renderIsland`'s low decor | FAIL | `hash(x, y)`: size |
| mushroom | `renderIsland`'s low decor | FAIL | `hash(x, y)`: colour, one or two caps |

The failing ones are left for phase 2: the shape cell `s` and `P'` (spec §3.3) for the hashed island pieces, the
item's cell for the shelf, the draw-order graph (spec §4.2) for the pantry's depth.

**Phase 2 (GĐ2) Tasks 3 and 6: every kind passes.** The test now moves each item with `s` = the cell it left, as the
editor's first move writes it. The pantry passes by the draw graph (Task 3). Task 6:

| kind | what it read at its tile | how the tile flows now | result |
|---|---|---|---|
| tree | `hash(x, y)` (blossoms, autumn leaves, bare twigs, firs); holiday tree by position | `BuildLand` keeps `s` on the decor; `renderProps` draws it with `ItemPaint.shape(d, P)` (`d` on `s`, `P'`); the holiday's three are flagged items (`holiday: true`, `LayoutDefault.make`), handed to `SeasonIsland.holidayTrees` as `built.holiday` (`legacy.holiday` on the scene); winter's bare twigs hash their snow speckle where the shape cell would put it (`d.moved`) | PASS, 4 seasons (winter by day and night) and a Christmas night; a moved holiday tree stays one |
| bush | `hash(x, y)` (size, berries) | as the tree | PASS |
| rock, mushroom | `hash(x, y)` (size; colour, caps) | `renderIsland`'s loop calls `drawLow` (`ItemPaint.shape`) | PASS |
| shelf | `SHELF[0]` (today's place), the garland's `SHELF_AT`, the dressing depth 9.01 | `SHELF` is the scene's shelf items (`office-instances.js shelfOf`: today's box moved with its cell); the node draws its own item's shelf; the garland sorts at its `x + y` | PASS (with the garland) |
| block.smoking | (already the build's `SMOKE`) | its pavers keep their fixed depth (-1); the pergola's string of lights moves with it | PASS |
| igloo | (already the build's `BEARS.igloo`) | – | PASS, by day and by night |

| kit (bookshelf, coffee-bar, fridge, cooler, vending, table.pantry, table.dining, plants, rug) | nothing: no loop drew them | any item node no loop draws (and a second bench, which the bake has no sprite for) is drawn by its catalogue painter, `fn(K, inst, t, st)`, made once per scene (`web/office-draw-paint.js`); a flat one in the flat pass | PASS (one of each placed on the lawn); `tests/live-items.test.mjs` checks every movable definition draws inside its box in the live frame |

Nothing reads `hash` at a moved item's new tile through these loops; what does read the real tile stays the real
tile: the sprite's place and depth, the snowmen and flowers kept off it, the falling leaves' trees. The passing kinds are the ones whose
definitions may become `movable: true`; `tests/catalog-coverage.test.mjs` still asserts every definition is
`movable: false`, so the flag itself waits for a ruling (Task 7 report).
