// The inventory's zones and shelves and its search (web/edit-shelves.js, docs/specs/2026-12-07-build-panel-ux-design.md
// §1, §2): every piece offered on one shelf, the shelves' sizes, the fallback for a piece the map does not name, and
// the search's word-start matching, its keywords in English and Vietnamese whatever the page's language, its ranks.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'

globalThis.React ??= { createElement: () => null, Component: class {} }
const { EditShelves } = loadWeb('edit-shelves')
const { EditInventory } = loadWeb('edit-inventory')
const { EditIcons } = loadWeb('edit-icons')
const { LayoutDefault } = loadWeb('layout-default')
const { CatalogNames } = loadWeb('catalog-names')
const { I18n } = loadWeb('i18n')
I18n.setLang('en', { persist: false })

const cells = () =>
  EditInventory.groups({ doc: LayoutDefault.make(), events: ['christmas', 'winter'] }).flatMap(g => g.items)
const nameOf = def => CatalogNames.name(def.id)

test('every piece the inventory offers sits on one named shelf, 247 in all (Phase 1 + Outdoor 2A + Places W1 + Shinden), in the planned sizes', () => {
  const all = cells()
  assert.equal(all.length, 247)
  const by = Object.fromEntries(EditShelves.sort(all).map(s => [s.shelf, s.items.length]))
  assert.deepEqual(by, {
    ...{ work: 30, lounge: 19, kitchen: 36, bedroom: 11, plants: 13, decor: 17 },
    ...{ openings: 10, hung: 24, garden: 60, scenery: 7, places: 17, event: 3 },
  })
  const zones = {}
  for (const s of EditShelves.sort(all)) zones[EditShelves.zoneOf(s.shelf)] = (zones[EditShelves.zoneOf(s.shelf)] || 0) + s.items.length
  assert.deepEqual(zones, { indoor: 126, wall: 34, outdoor: 84, event: 3 })
})

test('a piece the map does not name still lands on a shelf by what it is', () => {
  assert.equal(EditShelves.shelfOf({ id: 'x.hung', layer: 'mount', ground: 'floor', group: 'office' }), 'hung')
  assert.equal(EditShelves.shelfOf({ id: 'x.yard', layer: 'stand', ground: 'grass', group: 'office' }), 'garden')
  assert.equal(EditShelves.shelfOf({ id: 'x.room', layer: 'stand', ground: 'floor', group: 'office' }), 'decor')
  assert.equal(EditShelves.shelfOf({ id: 'x.fest', layer: 'stand', ground: 'grass', event: 'christmas' }), 'event')
  assert.equal(EditShelves.shelfOf({ id: 'x.spot', layer: 'block', ground: 'grass', group: 'block' }), 'places')
})

test('the zones and shelves are named in the page language and their icons exist', () => {
  for (const s of EditShelves.SHELVES) {
    assert.ok(EditIcons.PATHS[s.icon], s.icon)
    assert.notEqual(EditShelves.name(s.id), s.id, s.id)
  }
  for (const z of EditShelves.ZONES) assert.ok(EditIcons.PATHS[EditShelves.ZONE_ICON[z]], z)
  assert.equal(EditShelves.name('bedroom'), 'Bed & bath')
  assert.equal(EditShelves.zoneOfGroup('office'), 'indoor')
  assert.equal(EditShelves.zoneOfGroup('block'), 'outdoor')
  assert.equal(EditShelves.zoneOfGroup('build'), 'wall')
  assert.equal(EditShelves.zoneOfGroup('wall'), 'wall')
})

test('"tree" starts a word: the trees, never the Street lamp', () => {
  const r = EditShelves.find(cells(), 'tree', nameOf)
  const names = r.filter(x => x.rank === 0).map(x => nameOf(x.c.def))
  for (const n of ['Tree', 'Potted tree', 'Sakura tree', 'Palm tree', 'Bonsai tree']) assert.ok(names.includes(n), n)
  assert.ok(!r.some(x => x.c.def.id === 'lamp'), 'Street lamp is not a tree')
  const potted = r.find(x => x.c.def.id === 'plant.tree')
  assert.deepEqual([potted.at, potted.len], [7, 4], 'the match marked in "Potted tree"')
})

test('"giường" in the English page finds the bed & bath shelf, best first', () => {
  const r = EditShelves.find(cells(), 'giường', nameOf)
  assert.equal(r.length, 11)
  assert.ok(r.every(x => EditShelves.shelfOf(x.c.def) === 'bedroom'))
  assert.ok(r.every(x => x.rank === 2))
  const bed = EditShelves.find(cells(), 'bed', nameOf)
  assert.deepEqual(
    bed.filter(x => x.rank === 0).map(x => x.c.def.id).sort(),
    ['bed.bunk', 'bed.double', 'bed.single', 'flower-bed', 'shinden.chodai-bed'],
  )
  assert.ok(bed.findIndex(x => x.rank === 2) > bed.findLastIndex(x => x.rank === 0), 'names before keywords')
})

test('the search: empty is null, marks and case do not matter, an id word matches, CJK anywhere', () => {
  assert.equal(EditShelves.find(cells(), '   ', nameOf), null)
  const lamp = EditShelves.find(cells(), 'LAMP', nameOf).filter(x => x.rank === 0).map(x => x.c.def.id)
  assert.ok(lamp.includes('lamp.desk') && lamp.includes('lamp'))
  I18n.setLang('vi', { persist: false })
  try {
    const r = EditShelves.find(cells(), 'giuong', nameOf)
    assert.ok(r.some(x => x.c.def.id === 'bed.single' && x.rank === 0), 'no marks: giuong is giường')
    assert.ok(EditShelves.find(cells(), 'desk', nameOf).some(x => x.c.def.id === 'desk' && x.rank <= 1), 'id word')
  } finally {
    I18n.setLang('en', { persist: false })
  }
  I18n.setLang('ja', { persist: false })
  try {
    const name = nameOf({ id: 'bed.single' }),
      mid = [...name].slice(1).join('')
    assert.ok(EditShelves.find(cells(), mid, nameOf).some(x => x.c.def.id === 'bed.single' && x.rank === 0), mid)
  } finally {
    I18n.setLang('en', { persist: false })
  }
})
