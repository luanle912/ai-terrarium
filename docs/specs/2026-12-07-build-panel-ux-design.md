# Build panel UX: shelves, search, object info, island flow, onboarding — design

Date 2026-12-07. Branch `feat/build-ux` (stacked on `fix/build-default-tiny-small`, which it needs for §5).
Source: the Build UX audit and proposal on the design canvas (boards 1–2, wireframes A–D), and the PO's two asks:
"phân chia type, tìm kiếm, bố cục side bar tool" and "không biết làm sao về default của tiny/small, xem thông tin
object khó, rà lại flow UI/UX", then "lên plans + specs => onboarding cho user".

## Decisions (the proposal's four open questions, taken as recommended)

1. **12 shelves** in 3 zones plus Event (no merge of indoor plants into decor).
2. **Lucide icons** (ISC licence), drawn inline as SVG from path data kept in one module; no new dependency.
3. **No eighth tool.** A separate "Items" tool would move every digit key (1–7 tools, 8 View, 9 Island). The problems
   it was meant to fix are fixed instead by: the inventory staying under the selected piece's card (§4), and "/"
   opening the inventory's search from every tool (§3).
4. **A size change starts from an island template at that size** (Office, the default; AI Lab; Cafe: the templates
   of `web/layout-presets.js`, every size has the three since Phase 1, 07/12) or from an empty island.

## 1. Shelves (classification)

The catalogue's `group` keeps driving the limits (`limit.<group>`) and stays untouched. A UI-only map
(`web/edit-shelves.js`) puts every offered piece on exactly one shelf; the inventory shows zones and shelves.

| Zone | Shelf (id) | Pieces |
|---|---|---|
| Indoor | `work` | 12 |
| Indoor | `lounge` | 14 |
| Indoor | `kitchen` | 23 |
| Indoor | `bedroom` | 10 |
| Indoor | `plants` | 10 |
| Indoor | `decor` | 7 |
| Wall | `openings` | 8 |
| Wall | `hung` | 11 |
| Outdoor | `garden` | 20 |
| Outdoor | `scenery` | 7 |
| Outdoor | `places` | 4 |
| Event | `event` | 3 (only while an event or season shows them, as today) |

Total 129, the same set the inventory offers today. The exact ids are in the module. A piece the map does not name
(a future catalogue addition) falls back by its layer and ground: `mount` → `hung`, grass-only → `garden`,
otherwise `decor`, so nothing disappears.

The inventory's top is a 4-tab zone switch (icon and name). Under it, one chip per shelf of that zone ("All" first)
filters the grid. In "All" each shelf is a titled section (icon, name, count). The vertical category column is gone,
and the grid takes the freed width (4 columns at the panel's 340 px, 3 when narrower).

`host.buildTab` now holds a zone id; `host.buildShelf` holds the chip (`null` = All). The dock marker (places)
shows while the Outdoor zone is open with All or Places chosen, or while the search's results hold a place.
The foot's limit counters follow the zone's pieces.

## 2. Search

- **Names:** a query matches a piece when it starts a word of the piece's name in the page's language (no marks,
  no case, widths folded, đ = d), so "tree" no longer finds "Street lamp". In scripts written without spaces
  (CJK, Thai) any substring matches.
- **Keywords:** each shelf has a keyword list per language (`build.shelf.kw.<id>`). The query is also checked
  against the English and Vietnamese lists whatever the page's language, so "giường" finds beds in the English UI.
  It is also checked against the piece id's words ("bed", "lamp").
- **Ranking:** name word-start, then id word, then shelf keyword.
- **Display:** results grouped by shelf with section titles, the matched part of the name highlighted, a count
  line ("7 results on 2 shelves").
- **Reach:** "/" from any tool switches to Select and focuses the box.

## 3. Rail

- Every rail button shows its Lucide icon with its name under it, always, not only on touch or at a large scale.
- The pages group gains **Guide** (§6).

## 4. Object info

When one piece is selected, the middle shows its card on top and the inventory under it, instead of replacing it.
The card adds an info list:

- shelf and zone;
- footprint in cells (w × h, turned as it stands);
- where it can stand (floor, grass, both, water, shore, on a wall, on a table top);
- how many of it the island holds over its max for this size;
- the piece's placement note when it has one (bench, igloo, lake…).

Several selected: unchanged.

## 5. Island page

- **Island templates** (revised 07/12 after Phase 1 brought `layout-presets.js`): a card per template under the sizes,
  icon + name + one line on what it holds (`web/edit-templates.js`, shared with the size dialog): Office (the
  default), AI Lab, Cafe. A card asks "The island is replaced by the <name> template, <size>", then is one
  undoable command (`reset {how: 'preset'}`). The separate "Back to default" button is gone: it was the Office card.
- The size dialog asks "Start with": the three templates (Office checked) or "Empty island", each a radio card. Yes
  is one undoable command: resize, then reset to `LayoutSeed.dflt(events, size, template)` unless Empty was chosen.
- "Clear all" moves to a red-bordered danger box at the end of the page.

## 6. Onboarding

- **First Build:** the first time a user opens Build (`localStorage['ai-terrarium.buildTour'] !== 'done'`), the
  middle shows a "Quick start" card above whatever the tool shows. It has four steps, each with an icon:
  1. Pick a piece: zone, shelf or "/" to search; click a card, then click the island to place it.
  2. Click a piece on the island to see what it is, turn it (R), duplicate or delete it.
  3. The rail's tools paint floors, walls, paths, flowers and zones.
  4. The Island page changes the size or picks a template (Office, AI Lab, Cafe); Done saves.
- "Got it" closes the card for good. It is kept in localStorage in a try/catch, and a storage that throws keeps
  it closed for this visit only.
- **Guide page:** the Guide page (rail, pages group) shows the same four steps plus the keys (/, R, Shift+R,
  Ctrl+D, Delete, Esc, Ctrl+Z, digits). It can always be reopened.

## Out of scope

Recent/pinned pieces, a hover tooltip on the island, header regrouping, and cleaning the default islands' own
warnings. These stay on the roadmap.

## Constraints

- Modules stay ≤ 700 lines, lines ≤ 120 characters, formatted with `npx prettier@3.3.3`.
- Every string goes through `tr('literal.key')`. The same keys go in all 7 tables (vi, en, ja, ko, zh, es, th),
  and every key must be used (tests/i18n.test.mjs).
- Run only the touched tests (CLAUDE.md). The full suite runs only once at the end, with `--test-concurrency=3`.
