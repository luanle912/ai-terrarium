# Spec: Places Wave 1 — 10 Architectural Destination Landmarks (`4×4` to `8×5` / `7×7`)

**Date:** 2026-12-07  
**Branch:** `feat/outdoor-enhancement`  
**Scope:** 10 self-contained architectural Places (`group: 'block'`, `layer: 'stand'`, `ground: 'grass'`, `places` shelf) scaling from Compact (`4×4`) to District (`6×6`) and Mega Landmarks (`7×6`, `6×7`, `8×5`, `7×7`).

---

## 1. Complete 10-Place Wave 1 Specification

| # | ID | Size | Height | Rot | Uses (`light/season/snow/event`) | Anim | Spots | Architectural Highlights |
|---|---|---|---|---|---|---|---|---|
| 1 | `place.coffee-kiosk` | `4×4` | 36 | 2 | `light, season, snow, event` | yes (twinkle) | 3 (`coffee`) | Paved Saigon sidewalk pad, striped awning kiosk, phin espresso bar, 3 low tables & stools, potted plant, warm Edison string lights & Xmas garland |
| 2 | `place.ramen-stall` | `4×4` | 36 | 2 | `light, snow` | yes (steam) | 3 (`snack`) | Timber Yatai noodle stall with tiled pitched roof, 4 crimson noren curtains, steaming broth pot, 3 counter stools, twin glowing red lanterns |
| 3 | `place.night-market` | `7×6` | 42 | 2 | `light, season, snow, event` | yes (lanterns) | 4 (`snack`/`table`) | **Mega**: Stone alley with neon entry gate, 4 colorful stalls (Banh Mi, Boba, Skewers, Gelato) flanking central lane, 3 rows of glowing hanging lanterns |
| 4 | `place.onsen-ryokan` | `6×6` | 44 | 2 | `light, season, snow, event` | yes (steam) | 3 (`bath`/`bench`) | Timber ryokan bathhouse with pitched tiled roof & glowing shoji doors, natural stone hot-spring pool with rising steam, bamboo spout, autumn maple & stone lantern |
| 5 | `place.resort-pool` | `7×6` | 38 | 2 | `light, snow` | yes (water shimmer) | 4 (`bath`/`bench`) | **Mega**: Turquoise tiled swimming pool with animated ripples, pink flamingo float, steel ladder, thatched pool bar cabana, 2 umbrella loungers & glowing pool lights |
| 6 | `place.amphitheater` | `6×6` | 42 | 2 | `light, snow` | yes (screen frames) | 4 (`music`/`bench`) | Raised timber stage with animated cinema/concert screen, projector beam at night, acoustic guitar & mic, 2 tiered seating benches & beanbags |
| 7 | `place.pagoda-complex` | `6×7` | 54 | 1 | `light, season, snow, event` | yes (incense smoke) | 3 (`bench`) | **Mega**: Front stone gate, flagstone courtyard, bronze incense burner with rising smoke, 2-tier curved vermilion pagoda hall with golden finial & twin red lanterns |
| 8 | `place.tennis-court` | `8×5` | 36 | 2 | `light, snow` | no | 4 (`tinker`/`bench`) | **Mega**: Full doubles blue/green court with crisp white baselines, taut center net, elevated umpire chair, shaded player benches, backstop fencing & 4 night floodlights |
| 9 | `place.ferris-fair` | `7×7` | 64 | 1 | `light, season, snow, event` | yes (rotating wheel) | 4 (`bench`/`snack`) | **Mega**: Rotating 8-cabin colorful Ferris wheel with LED rim lights, striped ticket booth, carnival ring-toss stall, bunting flags & night glow |
| 10 | `place.observatory` | `6×6` | 54 | 1 | `light, snow` | no | 3 (`tinker`/`bench`) | Circular stone tower with white hemispherical dome, open viewing slit revealing brass telescope, curved entry steps, stargazing deck & warm red/gold night lighting |

---

## 2. Quality & Integration Standards

- **Handcrafted Pixel Art (v2 Standard)**: Pitched roofs, domes, curved pagoda eaves, rotating Ferris wheel spokes/cabins, animated pool shimmer & steam, ground shadows, night `softGlow`, winter snow caps, and Christmas dressing—zero flat-box shortcuts.
- **Grid & Rotation Precision**: Every Place fits strictly inside its `W × H` isometric footprint (`fitTurn`) across every valid rotation (`0..rot-1`).
- **Modular Codebase**:
  - `web/decor-places-social.js` (5 Places: `coffee-kiosk`, `ramen-stall`, `night-market`, `onsen-ryokan`, `resort-pool`)
  - `web/decor-places-civic.js` (5 Places: `amphitheater`, `pagoda-complex`, `tennis-court`, `ferris-fair`, `observatory`)
  - `web/catalog-places.js` + `web/assets-cat-places.js`
  - Wired into `web/catalog-blocks.js`, `web/assets-cat-outdoor.js`, `web/office-decor.js`, `web/edit-shelves.js` (`places: 4 → 14`, total inventory `204 → 214`), and all 7 i18n tables.
- **Verification**: Grid/rotation audit (`0` issues), live Day + Winter Christmas Night showcase screenshots inspected with `read_file`, and all 11 test suites 100% pass.
