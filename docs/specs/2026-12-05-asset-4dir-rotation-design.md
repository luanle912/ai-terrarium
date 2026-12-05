# Asset 4-Direction Rotation — Technical Design Spec

- **Date:** 2026-12-05
- **Branch / Worktree:** `claude/asset-4dir-rotation` (`.claude/worktrees/asset-4dir-rotation`)
- **Scope:** Full 4-direction isometric rotation (`r: 0 | 1 | 2 | 3`) for office/pantry/outdoor furniture and structures, fixing all `x/y` coordinate, cell/footprint/slot/spot/water-edge bugs and mirror-flip lighting inversions, with full Hub 6b schema compatibility, `web/` ≤ 700 lines/module, 7-language i18n, and browser visual QA.

---

## 1. Isometric Coordinate System, Lighting & `r: 0 | 1 | 2 | 3` Convention

Projection (`web/office-scene.js`, `web/decor-kit.js`, `web/pantry-kit.js`):
- `PG(x, y, z) = [OX + (x - y) * 16, OY + (x + y) * 8 - z]`
- `P(x, y, z) = PG(x, y, z + FLOOR_Z)` (`FLOOR_Z = 8`)
- Clockwise (CW) screen order of the 4 grid unit vectors:
  - `+x` = **SE** (`(+16, +8)` — front-right)
  - `+y` = **SW** (`(-16, +8)` — front-left, default front of most furniture)
  - `-x` = **NW** (`(-16, -8)` — back-left)
  - `-y` = **NE** (`(+16, -8)` — back-right)
- **Fixed isometric lighting (upper-left source):**
  - Top face (`top`): `0` (brightest)
  - `+y` face (`faceL`/`fL`, SW): `shade(top, -22)` (mid-lit)
  - `+x` face (`faceR`/`fR`, SE): `shade(top, -38)` (shaded)
  - **Rule:** NEVER use `ctx.scale(-1, 1)` canvas mirroring for rotated furniture/pantry/text items (it inverts light direction and mirrors text).

### Rotation transforms (anchor fixed at top-north grid corner `(it.x, it.y)`, base size `(w, h)`):

| `r` | CW angle | Facing (when `face0='sw'`) | `(W', H')` | Cell `(dx, dy)` | Point `(px, py)` | Rect `(x, y, bw, bh)` | Vector `(vx, vy)` |
|---|---|---|---|---|---|---|---|
| `0` | `0°` | SW (`+y`) | `(w, h)` | `(dx, dy)` | `(px, py)` | `(x, y, bw, bh)` | `(vx, vy)` |
| `1` | `90° CW` | NW (`-x`) | `(h, w)` | `(h - 1 - dy, dx)` | `(h - py, px)` | `(h - y - bh, x, bh, bw)` | `(-vy, vx)` |
| `2` | `180°` | NE (`-y`) | `(w, h)` | `(w - 1 - dx, h - 1 - dy)` | `(w - px, h - py)` | `(w - x - bw, h - y - bh, bw, bh)` | `(-vx, -vy)` |
| `3` | `270° CW` | SE (`+x`) | `(h, w)` | `(dy, w - 1 - dx)` | `(py, w - px)` | `(y, w - x - bw, bh, bw)` | `(vy, -vx)` |

- `r = 0` is identity → preserves existing default scenes pixel-for-pixel.
- `r = 3` rotates `+y` (SW) → `+x` (SE), matching legacy `f = 1` front-facing direction for furniture!

---

## 2. Schema, Backward Compatibility & Hub 6b Sync

- **`web/layout-schema.js`:**
  - Add `'r'` to `KEYS.items`.
  - Valid stored values: `r ∈ {1, 2, 3}` (`0` is omitted on clean/strip, just like `f: 0`).
  - `LayoutSchema.clean`: rejects non-integer or out-of-range `r` (`< 0` or `> 3`); strips `r` on `def.rot === 1`; validates `r ∈ {0, 1}` (or normalizes) on `def.rot === 2`.
  - `LayoutSchema.strip`: preserves `'r'` for `def.rot > 1` so `hub/layouts.js` round-trips rotated layouts cleanly without dropping `r`.
- **Legacy `f: 1` compatibility (`Rot.of(it, def)`):**
  - If `it.r` is a valid integer `0..3`: return `Rot.clamp(it.r, def)`.
  - Else if `it.f === 1`:
    - `def.rot === 4` → `3` (SW → SE, matching old `mirror` facing)
    - `def.rot === 2` → `1` (horizontal ↔ vertical swap)
    - `def.rot === 1` or `layer === 'mount'` → `0` (`mount` uses `at: 'x,y,n|w'`)
  - Legacy `LayoutDefault.make()` items (`aisle.1`, `stairs.south` with `f: 1`) continue working without changing `scene-default.json`.
  - When the editor rotates a legacy item, it writes `r` (omitted if `0`) and removes `f` (except `kit` items like `stairs`/`floor.aisle`/`scenery.falls` if they keep `f` or map seamlessly through `Rot.of`).

---

## 3. Catalog Classification (All 79 Definitions)

Every definition in `web/catalog-*.js` declares explicit `rot: 1 | 2 | 4` and `face0: 'sw' | 'se' | 'nw' | 'ne' | null` (exact IDs verified against `web/catalog-*.js`):

- **`rot: 1` (fixed / radially symmetric — 25 items):**
  - **5 round items downgraded from `mirror` → `1`:** `pantry.stool`, `pantry.pendant`, `pantry.floorlamp`, `pantry.potplant`, `table.pantry`.
  - **20 already-fixed symmetric/scenery/event/internal items:** `pot`, `plants`, `plant.fern`, `plant.grass`, `plant.tree`, `tree`, `bush`, `rock`, `mushroom`, `lamp`, `pavilion`, `scenery.lake.l`, `scenery.lake.s`, `scenery.mountain.l`, `scenery.mountain.s`, `blocker`, `event.big-tree`, `event.snowman`, `event.reindeer`.
  - *(Phase 3–4 heavy blocks held at `rot: 1` in Wave 1–2 while engine is 4-dir ready: `igloo`, `block.restroom`, `block.smoking`, `block.church`.)*
- **`rot: 2` (180°-symmetric or 2-face — 23 items):**
  - **Wall mounts (2 faces `n`/`w` via `at`, no `r` needed; fix text & left-wall rendering):** `clock`, `usage-board`, `wall.window`, `door.exit`, `wall.decor` *(add `w` wall with readable text)*, `pantry.wallcab` *(add `w` wall)*, `pantry.neon` *(add `w` wall with readable `CAFE`)*, `door.plain`, `door.glass`, `wall.window-wide`, `wall.window-small`, `wall.ledges`, `wall.books`.
  - **2-orientation floor/furniture/scenery items (`r ∈ {0, 1}`):** `rug`, `pantry.rug`, `pantry.coffeetable`, `pantry.planter`, `bench`, `table.dining` *(expand spots to all 4 seats on both sides!)*, `sign.zone` *(readable text on SW & SE)*, `floor.aisle`, `floor.word` *(add `ALONG_Y`)*, `stairs` *(keep 2-dir East/South for Wave 1–2)*, `scenery.falls`.
- **`rot: 4` (asymmetric 4-direction — Wave 1–2 implements all 27 items!):**
  - **Office (7):** `desk` (`face0: 'sw'`), `shelf` (`'sw'`), `bookshelf` (`'sw'`), `bookshelf.one` (`'sw'`), `partition` (`'sw'`, L-shape 2 separate wings), `lamp.desk` (`'sw'`), `vending` (`'sw'`, readable text SW/SE + back panel NW/NE).
  - **Pantry & Kitchen (18):** `pantry.fridge`, `pantry.cabinet`, `pantry.drinkfridge`, `pantry.espresso`, `pantry.grinder`, `pantry.sink`, `pantry.microwave`, `pantry.island`, `island-bar`, `pantry.sofa`, `pantry.armchair` (**`face0: 'nw'` at `r=0` so `LayoutDefault` & golden stay bit-for-bit identical**, rotating CW `r=0 NW → r=1 NE → r=2 SE → r=3 SW`!), `pantry.booth`, `pantry.cafetable`, `pantry.arcade`, `pantry.foosball` (2 spots at `y=+1` on `r=0`, rotating across all 4 sides cleanly), `coffee-bar`, `fridge`, `cooler`.
  - **Outdoor & Kennel (2):** `fishing-chair` (`face0: 'se'`, **fixing the visual/water-edge mismatch + 4-dir `drawRod4`**), `block.kennel` (`face0: 'se'`, 4-dir doghouse + `DOG_HOUSES.door` + critter entry).

---

## 4. Core Modules & Engine Architecture

1. **`web/rot.js` (~130 lines):** Pure math (`of`, `clamp`, `next`, `size`, `cell`, `pt`, `rect`, `mask`, `frontVec`, `facing`, `isBack`, `backX`, `backY`, `inv`).
2. **`web/rot-kit.js` (~160 lines):** Zero-allocation reusable wrapper (`makeRotKit(K).at(W, H, r)`, passthrough `K` when `r === 0`) for both `decor-kit.js` and `pantry-kit.js`:
   - `box(...)` transforms rect via `Rot.rect` and always paints SW (`+y`) with `-22` and SE (`+x`) with `-38`.
   - Vertical faces (`faceL`/`fL`, `faceR`/`fR`, new `faceBack`/`fBack`, `faceLeft`/`fLeft`) perform exact back-face culling and SW↔SE face remapping across `r ∈ {0, 1, 2, 3}`.
   - `cyl`, `top`, `P`, `PG`, `poly`, `line`, `text3`/`wallText` transform coordinates cleanly without allocations or mirrored text.
   - Exposes `r`, `backX` (`r === 2 || r === 3`), `backY` (`r === 1 || r === 2`) for internal painter's-algorithm Z-order reversal.
3. **`web/office-draw-people-front.js` (~220 lines):** Split out of `web/office-draw-people.js` (currently 699/700 lines!):
   - `drawSeatedFront(ctx, a, t, P, theme)` for `desk` at `r = 1, 2` (agent faces camera diagonally while seated; draw order reverses to `backrest → chairBase → sitter (front) → desk + monitorBack`).
   - `drawSleeperRot(K, a, t, r)` for desk sleeper at all 4 angles.
   - `drawRod4(ctx, a, t, P)` projecting fishing rod tip & bobber via `P(a.x + dx * 1.5, a.y + dy * 1.5, ...)` along `a.fishDir` for all 4 lake shores.
4. **`web/edit-overlay-dir.js` (~90 lines):** Split out of `web/edit-overlay.js` (currently 699/700 lines!):
   - Draws crisp isometric directional arrow along `Rot.frontVec(r, def.face0)` (or double-headed axis indicator for `rot === 2 && face0 === null`) on ghost and selected items.
5. **Layout engine unification:** Eliminate all ad-hoc `it.f ? [h, w] : [w, h]` and `it.f ? [y, x] : [x, y]` swaps across `layout-op-base.js`, `layout-slots.js`, `layout-ops.js`, `build-spots.js`, `build-order.js`, `build-order-blocks.js`, `layout-rules.js`, `layout-rules-scenery.js`, `layout-rules-shell.js`, `layout-reach.js`, `edit-pick.js`, `build-land.js`, `desk-at.js`, `desk-sprite.js`, `office-goals.js`.
   - Outer-footprint spots (`tile` outside `[0..w, 0..h]`) rotate around box center via `Math.floor(Rot.pt(w, h, r, tx + 0.5, ty + 0.5))`.
   - `partition` L-shape splits into 2 independent render segments in `BuildOrder` so actors walking inside the concave `.` cells sort correctly in front of the back wing and behind the front wing at all 4 angles.

---

## 5. Quality & Safety Constraints

- Every `web/*.js` module MUST stay **≤ 700 lines**.
- All new UI strings MUST go through `tr()` with full 7-language parity (`vi`, `en`, `ja`, `ko`, `zh`, `es`, `th`).
- Zero per-frame allocations in `rotKit` (`tests/mirror-flip.test.mjs` updated to verify 4-dir lighting & zero-alloc).
- NEVER bind port `4317`, touch real `~/.claude-terrarium`, or run `launchctl`. Browser QA runs on an ephemeral port with a temp HOME.
- Golden check: 5/7 `gd5-final` (`base-m`, `bare-s`, `bare-l`, `town-l`, `crowd`) + 3/3 `gd6b-hub` MUST remain 12/12 bit-for-bit; `terrain-s`/`terrain-l` verified pixel-diff ONLY on fixed `fishing-chair` direction (reported to PO before any golden re-record).
