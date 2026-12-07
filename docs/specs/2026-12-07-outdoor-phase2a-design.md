# Spec: Outdoor Phase 2A — 25 Core Landscape, Garden Architecture & Camp Assets

**Date:** 2026-12-07  
**Branch:** `feat/outdoor-enhancement`  
**Scope:** 25 high-detail outdoor assets (10 Botanical Flora + 8 Garden Architecture & Paths + 7 Camp & Park Leisure), full `outdoorKit` lighting/snow/season/Christmas support, `1/2/4`-way rotation with `!R.flip` back-face occlusion, agent interaction `spots`, `edit-shelves.js` integration, and 7-language i18n.

---

## 1. Complete 25-Asset Specification

### Group A — Botanical Flora & Natural Terrain (10 items — `web/decor-outdoor-flora.js`)
| # | ID | Size | Rot | Layer / Block | Uses (`light/season/snow/event`) | Anim | Notes & Spots |
|---|---|---|---|---|---|---|---|
| 1 | `tree-pine` | `1×1` | 1 | `stand` / solid | `light, season, snow, event` | yes (Xmas lights) | Tiered alpine pine; thick winter snow; Christmas ornaments + star + glow |
| 2 | `tree-maple` | `1×1` | 1 | `stand` / solid | `light, season, snow` | yes (falling leaves) | Green (summer), blossom-tinted (spring), crimson-gold (autumn), bare snow (winter) |
| 3 | `tree-willow` | `1×1` | 1 | `stand` / solid | `light, season, snow` | yes (swaying fronds) | Weeping willow canopy with hanging animated vines; lakeside staple |
| 4 | `hedge-trim` | `2×1` | 2 | `stand` / solid | `light, season, snow, event` | yes (Xmas bulbs) | Neatly manicured boxwood hedge (`fitTurn`); spring blossoms + Xmas fairy lights |
| 5 | `hedge-corner` | `1×1` | 1 | `stand` / solid | `light, snow` | no | Sculpted spherical topiary in stone planter box |
| 6 | `wildflower-patch` | `2×2` | 1 | `flat` / `none` | `light, season, snow` | no | Walkable multi-color wildflower meadow; seasonal flower palette |
| 7 | `veggie-patch` | `2×1` | 2 | `stand` / solid | `light, season, snow` | no | Raised timber garden bed with tomatoes, carrots, leafy greens; spot `tinker` |
| 8 | `moss-boulders` | `2×1` | 2 | `stand` / solid | `light, snow` | no | 3-tier mossy rock formation (`fitTurn`); natural cliff/lakeside transition |
| 9 | `tree-stump` | `1×1` | 1 | `stand` / solid | `light, snow` | no | Mossy stump with warm bioluminescent night mushrooms (`softGlow`) |
| 10 | `bamboo-grove` | `1×1` | 1 | `stand` / solid | `light, snow` | yes (gentle sway) | Tall multi-stalk outdoor bamboo grove with layered leaf tufts |

### Group B — Garden Architecture & Paths (8 items — `web/decor-outdoor-arch.js`)
| # | ID | Size | Rot | Layer / Block | Uses | Anim | Notes & Spots |
|---|---|---|---|---|---|---|---|
| 11 | `garden-pergola` | `3×2` | 2 | `stand` / `none` | `light, season, snow, event` | yes (twinkle) | Walk-through timber pergola (`fitTurn`); flowering vines + warm night string lights |
| 12 | `rose-arch` | `2×1` | 2 | `stand` / `none` | `light, season, snow, event` | no | Walk-through rose trellis arch (`fitTurn`); roses + Xmas wreath/bow |
| 13 | `torii-gate` | `2×1` | 2 | `stand` / `none` | `light, snow` | no | Walk-through vermilion Torii gate (`fitTurn`); black curved roof + night lanterns |
| 14 | `mini-greenhouse` | `3×2` | 4 | `stand` / solid | `light, snow` | no | White iron & glass greenhouse (`fitTurn`, `!R.flip`); potted shelves + warm night glow |
| 15 | `garden-gazebo` | `2×2` | 1 | `stand` / solid | `light, season, snow, event` | no | Octagonal tiled-roof gazebo with built-in bench + warm ceiling glow + Xmas garland; spot `bench` |
| 16 | `stone-wall` | `2×1` | 2 | `stand` / solid | `light, snow` | no | Low dressed-stone garden wall (`fitTurn`) with mossy capstones |
| 17 | `wooden-signpost` | `1×1` | 4 | `stand` / solid | `light, snow` | no | 3-arrow timber trail signpost (`turn`) + hanging storm lantern (`softGlow`) |
| 18 | `stepping-stone-pad` | `2×2` | 1 | `flat` / `none` | `light, snow` | no | Walkable flagstone patio pad with tufted grass joints |

### Group C — Camp, Park & Leisure (7 items — `web/decor-outdoor-arch.js`)
| # | ID | Size | Rot | Layer / Block | Uses | Anim | Notes & Spots |
|---|---|---|---|---|---|---|---|
| 19 | `campfire-pit` | `2×2` | 1 | `stand` / solid | `light, snow` | yes (flicker + sparks) | Stone fire ring, crossed logs, dancing flames, rising embers + warm night `softGlow`; spot `bench` |
| 20 | `glamping-tent` | `3×2` | 4 | `stand` / solid | `light, snow` | no | Cream A-frame canvas tent (`fitTurn`, `!R.flip`), wooden ridge pole, bunting flags, warm interior night glow; spot `bench` |
| 21 | `picnic-table` | `2×2` | 2 | `stand` / solid | `light, snow` | no | Timber picnic table + twin benches (`fitTurn`), checkered cloth & basket; 2 `table` spots |
| 22 | `tree-hammock` | `2×1` | 2 | `stand` / solid | `light, snow` | yes (gentle sway) | Timber posts + woven striped hammock swaying gently; spot `bench` |
| 23 | `stargaze-telescope` | `1×1` | 4 | `stand` / solid | `light, snow` | no | Brass telescope on wooden tripod (`turn`, `!R.flip`) + small night lantern; spot `tinker` |
| 24 | `outdoor-easel` | `1×1` | 4 | `stand` / solid | `light, snow` | no | Wooden plein-air easel (`turn`, `!R.flip`) with mini island landscape painting + palette; spot `tinker` |
| 25 | `picnic-blanket` | `2×2` | 1 | `flat` / `none` | `light, snow` | no | Walkable red/white gingham blanket with wicker basket, teapot & open book |

---

## 2. Technical Constraints & Rules

- All 25 items belong to `group: 'outdoor'`, `ground: 'grass'` (or `'both'` for `hedge-corner`, `outdoor-easel`), and sit on the `garden` shelf in `web/edit-shelves.js` (`garden: 25 → 50`, `outdoor: 36 → 61`, total inventory: `179 → 204`).
- `limit: 'plant'` on the 8 flora items (`tree-pine`, `tree-maple`, `tree-willow`, `hedge-trim`, `hedge-corner`, `wildflower-patch`, `veggie-patch`, `bamboo-grove`) so plant caps stay consistent; `maxBy` scales cleanly across `xs / s / m / l`.
- Every `web/*.js` module stays `<= 700` lines and `<= 120` chars/line.
- Every `anim` item produces distinct frames between `t = 0` and `t = 0.75` (`tests/assets-registry.test.mjs`).
- Every `uses` entry matches exact visual sensitivity (`light`, `season`, `snow`, `event`).
