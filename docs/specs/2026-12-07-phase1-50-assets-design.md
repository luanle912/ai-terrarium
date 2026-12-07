# Spec — Phase 1 World-Building Expansion (50 Assets)

Date: 2026-12-07  
Branch / Worktree: `claude/hub-gd6`

## 1. Scope
Implement **Phase 1 (50 new assets)** from the approved 200-asset world-building roadmap:
- **Pack 1 — AI Tech Lab & Dev Studio (20 items)** → `web/decor-tech-lab.js`
- **Pack 2 — Cozy Cafe, Bakery & Bistro (20 items)** → `web/decor-cafe-bistro.js`
- **Pack 3–4 — High-Impact Home/Kitchen Accents (10 items)** → `web/decor-home-accents.js`

## 2. Design & Technical Rules (Mandatory)
1. **Grid Alignment (`size` & `fitTurn`):**
   - All multi-cell (`2×1`, `2×2`, `3×2`) floor/grass items MUST use `fitTurn(K, dir, w0, h0, W, H, keepD)` so rendered geometry fills `[0.05..W-0.05]` cleanly without overflowing or leaving large gaps inside the Build selection wireframe.
   - `layer: 'mount'` items center on their wall span (`size[0]`) with `mount: [z0, z1]` and `block: 'none'`.
   - `layer: 'top'` items (`block: 'none'`) sit compactly centered in `1×1` so they place cleanly on desks/counters/shelves.
   - `layer: 'flat'` rugs/mats (`block: 'none'`) draw at `z: 0.2..0.4` so agents walk over them naturally.
   - `layer: 'ceiling'` items (`block: 'none'`) hang at `z: 42..56`.
2. **Rotation Policy (`rot: 1 | 2 | 4`):**
   - `rot: 4` (`'s' | 'e' | 'n' | 'w'`): asymmetric directional desks/counters (`standing-desk`, `streaming-pod`, `soldering-bench`, `podcast-desk`, `pastry-case`, `boba-counter`, `icecream-cart`, `jukebox`, `espresso-bench`).
   - `rot: 2` (`'s' | 'e'`): 2-way symmetric pieces (`gpu-cluster`, `printer-3d`, `phone-booth`, `ups-battery`, `bread-rack`, `menu-aframe`, `cafe-arch-lights`, `persian-rug`, `copper-pots`, `mech-kb-case`).
   - `rot: 1`: radial/square/wall-mount/top pieces (wall-mounted pieces orient automatically via `'back' | 'left'` wall side).
3. **Lighting, Weather & Event Adaptation:**
   - All `ground: 'grass'` and `ground: 'both'` outdoor-capable items MUST render through `outdoorKit(K, o)` so colors dim naturally at dusk/night via `K.C(col, snow)` and receive snow caps when `snow > 0`.
   - Outdoor/cafe event items (`patio-umbrella-table`, `cafe-arch-lights`, `menu-aframe`, `cafe-awning`, `icecream-cart`) MUST include Christmas (`o.christmas`) festive color/garland/twinkling-light variants.
   - Night-lit indoor/outdoor items MUST use `softGlow` (smooth radial gradient, never flat ovals) and declare `light: { z, r }` in `Catalog`.
4. **Agent Idle Interactions (`spots` + `actArms`):**
   - Interactive items declare non-overlapping `spots` (adjacent walkable tile `[dx, dy]`).
   - New idle acts (`stream`, `tinker`, `call`, `podcast`, `vr`, `music`) get dedicated `actArms` pixel animations in `web/office-draw-people.js`, labels in `web/office-acts.js`, emojis in `web/office-render.js`, character preview options in `web/assets-cat-people.js`, and 7-language i18n keys.
5. **Validation & Code Style:**
   - Every `web/*.js` module `<= 700` lines and `<= 120` characters/line (`tests/web-style.test.mjs`).
   - Exact `uses` (`light`, `snow`, `season`, `event`) and `anim` tags in `web/assets-cat-phase1.js` (`tests/assets-registry.test.mjs`).
   - All `mount` items added to `EditInventory.BUILD` (`tests/edit-inventory.test.mjs`).
   - Full `catalog-coverage`, `move-test`, `i18n`, `size-xs` pass with 0 errors.
