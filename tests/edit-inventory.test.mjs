// The builder's inventory and item panel (web/edit-inventory.js, web/edit-props.js, GĐ2 Task 15), with a fake h()
// that keeps the element tree: the groups (the event's only while it is on or the document holds one of its pieces),
// each item's count over its max, an item greyed with the limit that stops it, the panel's flip and colours. Also the
// "clear all" of the toolbar (EditState confirm 'blank': LayoutOps.reset to the blank island, one undoable command).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { heavy } from '../tools/fixtures/heavy-layout.js'

// h() as the office's (React.createElement), keeping what it is given
globalThis.React ??= { createElement: () => null, Component: class {} }
const realCreate = globalThis.React.createElement
globalThis.React.createElement = (type, props, ...kids) => ({ type, props: props || {}, kids: kids.flat(Infinity) })

const { EditInventory } = loadWeb('edit-inventory')
const { EditProps } = loadWeb('edit-props')
const { EditState } = loadWeb('edit-state')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutRules } = loadWeb('layout-rules')
const { LayoutOps } = loadWeb('layout-ops')
const { Catalog } = loadWeb('catalog')
const { I18n } = loadWeb('i18n')
I18n.setLang('en', { persist: false })

const DEFAULT = LayoutDefault.make()
const texts = el => {
  const out = []
  const walk = n => {
    if (n == null || n === false) return
    if (typeof n === 'string' || typeof n === 'number') return void out.push(String(n))
    if (Array.isArray(n)) return n.forEach(walk)
    if (n.props && n.props.title) out.push('title:' + n.props.title)
    ;(n.kids || []).forEach(walk)
  }
  walk(el)
  return out
}
const groupIds = gs => gs.map(g => g.id)
const cellOf = (gs, d) => gs.flatMap(g => g.items).find(c => c.def.id === d)

test('the groups: office, pantry, outdoor, block; the event only while it is on or the document holds its piece', () => {
  const off = EditInventory.groups({ doc: DEFAULT, events: [] })
  assert.deepEqual(groupIds(off), ['office', 'pantry', 'outdoor', 'block'])
  const on = EditInventory.groups({ doc: DEFAULT, events: ['christmas'] })
  assert.deepEqual(groupIds(on), ['office', 'pantry', 'outdoor', 'block', 'event'])
  // out of season with a piece kept: the group is there, its pieces greyed "hidden until Christmas"
  const kept = { ...DEFAULT, items: [...DEFAULT.items, ...LayoutDefault.eventItems('christmas')] }
  const gs = EditInventory.groups({ doc: kept, events: [] })
  assert.ok(groupIds(gs).includes('event'))
  const tree = cellOf(gs, 'event.big-tree')
  assert.equal(tree.off, true)
  assert.equal(tree.why.code, 'event.hidden')
  // only movable, placeable pieces the editor can put down (no wall piece yet); the counter-top pieces (Task 16) go
  // on a table or counter, their note says so
  for (const g of on)
    for (const c of g.items) {
      assert.ok(Catalog.placeable(c.def) && (c.def.movable || c.def.event), c.def.id)
      assert.ok(!['mount'].includes(c.def.layer), c.def.id)
    }
  for (const d of ['pantry.espresso', 'pantry.grinder', 'pantry.sink', 'pantry.microwave']) {
    const c = cellOf(on, d)
    assert.ok(c, d)
    assert.equal(c.note, 'On a table, a counter or a shelf', d)
  }
  assert.equal(cellOf(on, 'lamp.desk').note, 'On a desk')
  // the church is no event's since GĐ3 Task 12: a block of the catalogue, offered all year (not greyed out of season);
  // the event group holds the big tree
  assert.equal(cellOf(on, 'block.church').group, 'block')
  assert.equal(cellOf(off, 'block.church').group, 'block')
  assert.equal(cellOf(off, 'block.church').off, false)
  assert.equal(cellOf(on, 'event.big-tree').group, 'event')
})

test('each item shows its count over its max: desk 16/32 on the default', () => {
  const gs = EditInventory.groups({ doc: DEFAULT, events: [] })
  const desk = cellOf(gs, 'desk')
  assert.equal(desk.n, 16)
  assert.equal(desk.max, 32)
  assert.equal(desk.off, false)
  const el = EditInventory.grid(gs.find(g => g.id === 'office'), { thumb: () => null, active: null })
  assert.ok(texts(el).includes('16/32'), texts(el).join(' | '))
})

test('heavy(): every plant definition is greyed by the plant group limit', () => {
  const gs = EditInventory.groups({ doc: heavy(), events: [] })
  const plants = gs.flatMap(g => g.items).filter(c => c.def.limit === 'plant' && !c.def.event)
  assert.ok(plants.length >= 5)
  for (const c of plants) {
    assert.equal(c.off, true, c.def.id)
    assert.equal(c.why.code, 'limit.plant', c.def.id)
    assert.equal(c.why.args.max, 120)
  }
  // a greyed cell says why in its title
  const el = EditInventory.grid(gs.find(g => g.id === 'outdoor'), { thumb: () => null, active: null })
  assert.ok(texts(el).some(t => t.startsWith('title:') && /at most 120/.test(t)), texts(el).join(' | '))
})

// the item panel over an EditState state whose selection is the first item of d
const BUILT = LayoutBuild.build(DEFAULT)
const stateWith = d => {
  const s = EditState.init({ base: DEFAULT, baseRev: 0, rebuild: () => ({ built: BUILT, issues: [] }) })
  return { ...s, sel: [DEFAULT.items.find(it => it.d === d).id] }
}

test('the item panel: a tree cannot flip; a desk has colour swatches, the first today’s', () => {
  const tree = EditProps.model(stateWith('tree'))
  assert.equal(tree.kind, 'one')
  assert.equal(tree.flip.off, true)
  assert.equal(tree.colours.length, 0)
  assert.ok(tree.shapes.length >= 2, 'a tree has its shapes')
  const desk = EditProps.model(stateWith('desk'))
  assert.equal(desk.colours.length, Catalog.get('desk').colors.length)
  for (const ax of desk.colours) {
    assert.ok(ax.list.length >= 2 && ax.list.length <= 4)
    assert.equal(ax.cur, 0, 'today’s colour')
  }
  const el = EditProps.panel({ edit: stateWith('desk'), buildDo() {} }, { thumb: () => null })
  const swatches = []
  const walk = n => {
    if (!n || typeof n !== 'object') return
    if (n.props && n.props['data-swatch'] != null) swatches.push(n.props)
    ;(n.kids || []).forEach(walk)
  }
  walk(el)
  assert.equal(swatches.length, Catalog.get('desk').colors.flat().length)
  // nothing selected: no panel (the animals' panel is Task 17's)
  assert.equal(EditProps.model({ ...stateWith('desk'), sel: [] }).kind, 'none')
  const two = { ...stateWith('desk'), sel: DEFAULT.items.filter(it => it.d === 'desk').slice(0, 2).map(it => it.id) }
  assert.equal(EditProps.model(two).kind, 'many')
})

// GĐ3 Task 8 (C11): Clear all is reset 'blank' (LayoutOps.clear and the 'clear' question are gone): the island down to
// its land, the big scenery kept, a document that saves. GĐ3 Task 11: the restroom goes too (it moves and goes like any
// block; with no floor left it would stand against none).
test("clear all: the island blank but for the land's scenery; one command, undone", () => {
  const rebuild = (doc, prev) => {
    const built = LayoutBuild.build(doc, { events: [], own: true, prev: prev ? prev.built : null })
    return { built, issues: LayoutRules.check(doc, built, {}) }
  }
  let s = EditState.init({ base: DEFAULT, baseRev: 0, rebuild })
  assert.equal(EditState.reduce(s, { type: 'reset', how: 'clear' }), s, "no 'clear' question any more")
  s = EditState.reduce(s, { type: 'reset', how: 'blank' })
  assert.equal(s.confirm, 'blank')
  assert.equal(s.draft, DEFAULT, 'only asked')
  s = EditState.reduce(s, { type: 'confirmYes' })
  assert.equal(s.status, null)
  assert.equal(s.past.length, 1)
  const left = s.draft.items.map(it => it.d)
  assert.ok(!left.includes('desk') && !left.includes('tree') && !left.includes('bench') && !left.includes('stairs'))
  assert.ok(!left.includes('block.restroom') && left.includes('scenery.lake.l'))
  assert.deepEqual([s.draft.floors, s.draft.walls], [[], []])
  assert.equal(s.issues.filter(q => q.cls !== 'warn').length, 0, 'nothing in the way of Done')
  assert.equal(LayoutOps.clear, undefined)
  s = EditState.reduce(s, { type: 'undo' })
  assert.equal(s.draft, DEFAULT)
})

test('select picks the items an issue names; add puts an event piece on its own cell', () => {
  let s = stateWith('desk')
  s = EditState.reduce(s, { type: 'select', ids: ['desk.1', 'nope'] })
  assert.deepEqual(s.sel, ['desk.1'])
  const rebuild = (doc, prev) => {
    const built = LayoutBuild.build(doc, { events: ['christmas'], own: true, prev: prev ? prev.built : null })
    return { built, issues: LayoutRules.check(doc, built, {}) }
  }
  s = EditState.init({ base: DEFAULT, baseRev: 0, events: ['christmas'], rebuild })
  const at = LayoutDefault.eventItems('christmas').find(e => e.d === 'event.big-tree')
  s = EditState.reduce(s, { type: 'add', d: 'event.big-tree', x: at.x, y: at.y })
  assert.equal(s.status, null, JSON.stringify(s.status))
  assert.equal(s.draft.items.filter(it => it.d === 'event.big-tree').length, 1)
  assert.equal(s.sel.length, 1)
})

test('every colour axis says what it paints, every swatch a colour name; the picture is the item as it stands', () => {
  for (const def of Catalog.all().filter(d => d.colors.length))
    def.colors.forEach((list, i) => {
      assert.doesNotMatch(EditProps.axisName(def.id, i, def.colors.length), /\d|^build\./, def.id + ' axis ' + i)
      list.forEach((_, j) => assert.doesNotMatch(EditProps.colourName(def.id, i, j), /\d|#|^build\./, def.id))
    })
  assert.deepEqual([EditProps.axisName('desk', 0, 2), EditProps.axisName('desk', 1, 2)], ['Wood', 'Chair'])
  // a coloured desk: the panel's picture asks for its colours; a tree: for its own tile (its shape)
  const asked = []
  const thumb = (def, s, c) => (asked.push([def.id, s, c]), null)
  const s = stateWith('desk'),
    id = s.sel[0],
    coloured = { ...s, draft: { ...s.draft, items: s.draft.items.map(it => (it.id === id ? { ...it, c: [2, 1] } : it)) } }
  EditProps.panel({ edit: coloured, buildDo() {} }, { thumb })
  assert.deepEqual(asked[0][2], [2, 1])
  const t = stateWith('tree'),
    tree = DEFAULT.items.find(it => it.id === t.sel[0])
  EditProps.panel({ edit: t, buildDo() {} }, { thumb })
  assert.deepEqual(asked.find(a => a[0] === 'tree')[1], tree.s || [tree.x, tree.y])
})

test.after(() => {
  globalThis.React.createElement = realCreate
})
