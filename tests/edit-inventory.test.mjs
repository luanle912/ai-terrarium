// The builder's inventory and item panel (web/edit-inventory.js, web/edit-props.js, GĐ2 Task 15), with a fake h()
// that keeps the element tree: the groups (the event's only while it is on or the document holds one of its pieces),
// each item's count over its max, an item greyed with the limit that stops it, the panel's flip and colours. Also the
// "clear all" of the toolbar (EditState confirm 'blank': LayoutOps.reset to the blank island, one undoable command).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadWeb } from './web.mjs'
import { heavy } from '../tools/fixtures/heavy-layout.js'

// h() as the office's (React.createElement), keeping what it is given
globalThis.React ??= { createElement: () => null, Component: class {} }
const realCreate = globalThis.React.createElement
globalThis.React.createElement = (type, props, ...kids) => ({ type, props: props || {}, kids: kids.flat(Infinity) })

const { EditInventory } = loadWeb('edit-inventory')
const { EditRail } = loadWeb('edit-rail')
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

test('the groups: office, pantry, outdoor, scenery, build, block; the event only while it is on or the document holds ' +
  'its piece', () => {
  // (scenery: the lakes and the mountains, GĐ4b Task 4, Q14)
  const off = EditInventory.groups({ doc: DEFAULT, events: [] })
  assert.deepEqual(groupIds(off), ['office', 'pantry', 'outdoor', 'scenery', 'build', 'block'])
  const on = EditInventory.groups({ doc: DEFAULT, events: ['christmas'] })
  assert.deepEqual(groupIds(on), ['office', 'pantry', 'outdoor', 'scenery', 'build', 'block', 'event'])
  // out of season with a piece kept: the group is there, its pieces greyed "hidden until Christmas"
  const kept = { ...DEFAULT, items: [...DEFAULT.items, ...LayoutDefault.eventItems('christmas')] }
  const gs = EditInventory.groups({ doc: kept, events: [] })
  assert.ok(groupIds(gs).includes('event'))
  const tree = cellOf(gs, 'event.big-tree')
  assert.equal(tree.off, true)
  assert.equal(tree.why.code, 'event.hidden')
  // only movable, placeable pieces the editor can put down; a piece hung on the walls only in the build group (GĐ3
  // Task 15), never the pantry's own; the counter-top pieces (Task 16) go on a table or counter, their note says so
  for (const g of on)
    for (const c of g.items) {
      assert.ok(Catalog.placeable(c.def) && (c.def.movable || c.def.event), c.def.id)
      if (c.def.layer === 'mount') assert.equal(g.id, 'build', c.def.id)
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

// GĐ3 Task 15: the build group (doors, windows of three sizes, the hung pieces, the bookshelf, the stairs, the zone
// sign) and the block group (the restroom, the church), each piece in one group only
test('the build group holds the shell pieces; the block group the restroom and the church', () => {
  const gs = EditInventory.groups({ doc: DEFAULT, events: [] }),
    ids = g => gs.find(q => q.id === g).items.map(c => c.def.id)
  const build = ids('build')
  for (const d of ['wall.window-small', 'wall.window', 'wall.window-wide', 'door.plain', 'door.glass', 'stairs',
    'clock', 'usage-board', 'wall.decor', 'wall.ledges', 'wall.books', 'bookshelf.one', 'sign.zone'])
    assert.ok(build.includes(d), d)
  assert.deepEqual(build, EditInventory.BUILD.filter(d => build.includes(d)), 'in BUILD order')
  for (const d of ['block.restroom', 'block.church']) assert.ok(ids('block').includes(d), d)
  const all = gs.flatMap(g => g.items.map(c => c.def.id))
  assert.equal(all.length, new Set(all).size, 'each piece in one group')
  assert.ok(!all.includes('pantry.neon') && !all.includes('pantry.wallcab'))
  // a hung piece says where it goes
  assert.equal(cellOf(gs, 'clock').note, "On a wall: click a wall's edge")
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

// GĐ4b Task 10: the "Lakes & mountains" tab in Q14's order; a card counts what is drawn, the default's hidden fishing
// chair said apart ("0/3 +1 hidden", its line in the title), as it still counts toward the max (the rules' limit.item)
test('the scenery tab in Q14 order; the hidden fishing chair: 0/3 +1 hidden, not 1/3', () => {
  const gs = EditInventory.groups({ doc: DEFAULT, events: [] })
  assert.deepEqual(gs.find(g => g.id === 'scenery').items.map(c => c.def.id), ['scenery.lake.l', 'scenery.lake.s',
    'scenery.mountain.l', 'scenery.mountain.s', 'scenery.falls', 'pavilion', 'fishing-chair'])
  const chair = cellOf(gs, 'fishing-chair')
  assert.ok(DEFAULT.items.some(it => it.d === 'fishing-chair' && it.hide))
  assert.deepEqual([chair.n, chair.hidden, chair.max], [0, 1, 3])
  const el = EditInventory.grid(gs.find(g => g.id === 'scenery'), { thumb: () => null, active: null })
  const t = texts(el.kids.find(k => k.props['data-d'] === 'fishing-chair'))
  assert.ok(t.includes('0/3 +1 hidden'), t.join(' | '))
  assert.ok(!t.includes('1/3'), 'the chair is not 1/3')
  assert.ok(t.some(x => /^title:Fishing seat · 0\/3 \+1 hidden\n1 hidden \(dashed/.test(x)), t.join(' | '))
  // shown (its first edit): 1/3, nothing hidden
  const id = DEFAULT.items.find(it => it.d === 'fishing-chair').id
  const shown = LayoutOps.setItem(DEFAULT, id, { s: [5, 5] })
  const c2 = cellOf(EditInventory.groups({ doc: shown, events: [] }), 'fishing-chair')
  assert.deepEqual([c2.n, c2.hidden], [1, 0])
  // a patch that changes nothing keeps it hidden (the same document back)
  assert.equal(LayoutOps.setItem(DEFAULT, id, {}), DEFAULT)
  assert.equal(LayoutOps.setItem(DEFAULT, id, { f: 0, c: null, s: null, o: null }), DEFAULT)
  // the max still counts it: two more chairs, the third greyed
  let d = DEFAULT
  for (let i = 0; i < 2; i++) d = { ...d, items: [...d.items, { id: 'fc' + i, d: 'fishing-chair', x: 30 + i, y: 30 }] }
  const c3 = cellOf(EditInventory.groups({ doc: d, events: [] }), 'fishing-chair')
  assert.deepEqual([c3.n, c3.hidden, c3.off, c3.why.code], [2, 1, true, 'limit.item'])
  for (const l of ['vi', 'en', 'ja', 'ko', 'zh', 'es', 'th']) {
    I18n.setLang(l, { persist: false })
    for (const k of ['build.countHidden', 'build.hiddenNote', 'build.hint'])
      assert.ok(I18n.tr(k, { n: '0', max: '3', h: '1' }) !== k && !/\{/.test(I18n.tr(k, { n: '0', max: '3', h: '1' })),
        l + ' ' + k)
    assert.equal(I18n.tr('rules.event.fixed'), 'rules.event.fixed', l + ': rules.event.fixed retired')
  }
  I18n.setLang('en', { persist: false })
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

test('the item panel: a tree cannot rotate; a desk has colour swatches, the first today’s', () => {
  const tree = EditProps.model(stateWith('tree'))
  assert.equal(tree.kind, 'one')
  assert.equal(tree.rot.off, true)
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

// GĐ4b fix wave I1: a lake's four switches are rows a finger hits on a touch screen (36 px, as the panel's buttons)
test('I1: the lake\'s four switches are rows marked for the touch screen\'s 36 px rule', () => {
  const el = EditProps.panel({ edit: stateWith('scenery.lake.l'), buildDo() {} }, { thumb: () => null })
  const rows = []
  const walk = n => {
    if (!n || typeof n !== 'object') return
    if (n.props && n.props['data-lake-row'] != null) rows.push(n)
    ;(n.kids || []).forEach(walk)
  }
  walk(el)
  assert.deepEqual(rows.map(r => r.props['data-lake-row']), ['ducks', 'fish', 'weed', 'lotus'])
  for (const r of rows) assert.equal(r.type, 'label', 'the whole row (box and word) takes the tap')
  const css = readFileSync(new URL('../web/styles.css', import.meta.url), 'utf8')
  const coarse = /@media \(any-pointer: coarse\) \{([\s\S]*?)\n\}/.exec(css)
  assert.ok(coarse, 'the touch screen\'s block')
  assert.match(coarse[1], /\[data-section='panel'\] \[data-lake-row\] \{\s*min-height: 44px;/)
})

// GĐ3 Task 8 (C11): Clear all is reset 'blank' (LayoutOps.clear and the 'clear' question are gone): the island down to
// its land, a document that saves. GĐ3 Task 11: the restroom goes too (it moves and goes like any block; with no floor
// left it would stand against none). GĐ4b Task 3 (Q11, US-L6): the big scenery goes too, the land bare.
test('clear all: the island bare, its lake and mountain gone too; one command, undone', () => {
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
  assert.ok(!left.includes('block.restroom'))
  assert.deepEqual(left, [], 'nothing left: no lake, mountain, falls, pavilion or fishing chair either')
  assert.deepEqual([s.built.island.lakes.length, s.built.island.mountains.length], [0, 0])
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

// ---- GĐ3 Task 15: the toolbar's shell tools, the building and zone panels, Clear all, the conflict dialog ----
const { EditUi } = loadWeb('edit-ui')
const { EditPanel } = loadWeb('edit-panel')
const { EditShellUi } = loadWeb('edit-shell-ui')
const { EditShellPanels } = loadWeb('edit-shell-panels')
const nodes = (el, pred, out = []) => {
  if (!el || typeof el !== 'object') return out
  if (Array.isArray(el)) return (el.forEach(n => nodes(n, pred, out)), out)
  if (el.props && pred(el.props)) out.push(el)
  ;(el.kids || []).forEach(n => nodes(n, pred, out))
  return out
}
const one = (el, k, v) => {
  const got = nodes(el, p => p[k] === v)
  assert.equal(got.length, 1, `${k}=${v}: ${got.length}`)
  return got[0]
}
const realRebuild = (doc, prev) => {
  const built = LayoutBuild.build(doc, { events: [], own: true, prev: prev ? prev.built : null })
  return { built, issues: LayoutRules.check(doc, built, {}) }
}
function hostOf(agents = []) {
  const host = {
    building: true, agents, asked: [],
    edit: EditState.init({ base: DEFAULT, baseRev: 0, rebuild: realRebuild }),
    buildDo(a) { host.edit = EditState.reduce(host.edit, a) },
    buildAnswer(v) { host.asked.push(v) },
    buildUi() {}, leaveBuild() {}, buildSay() {},
  }
  return host
}
const click = el => (el.props.onClick || el.props.onChange)()

test('Clear all from the toolbar: asked, then the draft is the blank island (C11)', () => {
  const host = hostOf()
  // (R9: Clear all on the panel's Island page)
  EditPanel.openPage(host, 'island')
  click(one(EditPanel.panel(host), 'data-action', 'clear'))
  assert.equal(host.edit.confirm, 'blank')
  const d = EditUi.dialog(host)
  assert.equal(d.props['data-dialog'], 'confirm-blank')
  assert.ok(texts(d).some(t => /Clear the island/i.test(t) || /land/i.test(t)), texts(d).join(' | '))
  click(one(d, 'data-action', 'confirm-yes'))
  assert.deepEqual(host.edit.draft, LayoutOps.reset(DEFAULT, 'blank'))
  assert.equal(host.edit.past.length, 1)
})

test('a conflict at Done: one dialog, two buttons, keep mine / take the new one', () => {
  const host = hostOf()
  host.buildAsk = { kind: 'conflict', rev: 3 }
  const d = EditUi.dialog(host)
  assert.equal(d.props['data-dialog'], 'conflict')
  assert.equal(nodes(d, p => p['data-action'] !== undefined).length, 2)
  assert.ok(texts(d).includes("The server's copy changed"))
  click(one(d, 'data-action', 'keep'))
  click(one(d, 'data-action', 'theirs'))
  assert.deepEqual(host.asked, ['keep', 'theirs'])
})

test('Erase in the panel: a swatch for floor, path, flowers and wall only; Grass is Erase on; the caption says so', () => {
  const host = hostOf()
  const erasers = () => nodes(EditShellUi.options(host) || {}, p => p['data-action'] === 'erase')
  // (R9: the tools are the rail's, web/edit-rail.js; the caption the middle's hint line)
  const rail = () => EditRail.rail(host)
  const cap = () => texts(one(EditShellUi.caption(host)[0], 'data-tool-caption', host.edit.tool)).join('')
  for (const t of ['pan', 'select', 'zone']) {
    click(one(rail(), 'data-tool', t))
    assert.equal(erasers().length, 0, t)
  }
  for (const t of ['floor', 'path', 'cover', 'wall']) {
    click(one(rail(), 'data-tool', t))
    assert.equal(erasers().length, 1, t)
    assert.equal(erasers()[0].props['aria-pressed'], false)
  }
  click(one(rail(), 'data-tool', 'floor'))
  assert.match(cap(), /^Floor \(F\) · drag to lay floor/)
  const o0 = EditShellUi.options(host)
  click(erasers()[0])
  assert.equal(host.edit.erase, true)
  assert.equal(erasers()[0].props['aria-pressed'], true)
  assert.equal(cap(), 'Floor (F) · Erase: drag to turn floor back into grass')
  assert.notEqual(EditShellUi.options(host), o0)
  const o1 = EditShellUi.options(host)
  assert.equal(EditShellUi.options(host), o1, 'the same element while it stays')
  assert.equal(one(EditShellUi.options(host), 'data-floor-style', 'grass').props['aria-pressed'], true)
  assert.equal(one(EditShellUi.options(host), 'data-floor-style', 'tile').props['aria-pressed'], false)
  // another style: off, that style on; Grass: on again; the tool changed: off
  click(one(EditShellUi.options(host), 'data-floor-style', 'tile'))
  assert.equal(host.edit.erase, false)
  assert.equal(host.edit.brush.floor.st, 'tile')
  assert.equal(one(EditShellUi.options(host), 'data-floor-style', 'tile').props['aria-pressed'], true)
  assert.equal(one(EditShellUi.options(host), 'data-floor-style', 'grass').props['aria-pressed'], false)
  click(one(EditShellUi.options(host), 'data-floor-style', 'grass'))
  assert.equal(host.edit.erase, true)
  assert.equal(host.edit.brush.floor.st, 'tile', 'no new style in the document')
  click(one(rail(), 'data-tool', 'wall'))
  assert.equal(host.edit.erase, false)
  click(erasers()[0])
  assert.match(cap(), /^Wall \(T\) · Erase: /)
  click(one(rail(), 'data-tool', 'path'))
  assert.equal(host.edit.erase, false)
})

test('the tool buttons and their options: floor 6 styles and colours, wall 3 kinds x 4 styles, path 3', () => {
  const host = hostOf()
  const tools = EditRail.rail(host)
  assert.equal(tools.props['data-panel'], 'rail')
  assert.deepEqual(nodes(tools, p => p['data-tool']).map(n => n.props['data-tool']),
    ['pan', 'select', 'floor', 'path', 'cover', 'wall', 'zone'])
  assert.equal(EditShellUi.options(host), null, 'select: no options')
  click(one(tools, 'data-tool', 'floor'))
  assert.equal(host.edit.tool, 'floor')
  let o = EditShellUi.options(host)
  // (Grass, Task 11b, is the Erase toggle's swatch, no style of the document: the six are the rest)
  assert.equal(nodes(o, p => p['data-floor-style'] && p['data-floor-style'] !== 'grass').length, Catalog.FLOOR_STYLES.length)
  assert.equal(nodes(o, p => p['data-floor-style'] === 'grass').length, 1)
  assert.equal(nodes(o, p => p['data-floor-colour'] !== undefined).length, 3)
  click(one(o, 'data-floor-style', 'carpet-blue'))
  click(one(EditShellUi.options(host), 'data-floor-colour', 2))
  assert.deepEqual([host.edit.brush.floor.st, host.edit.brush.floor.c], ['carpet-blue', 2])
  click(one(EditRail.rail(host), 'data-tool', 'wall'))
  o = EditShellUi.options(host)
  assert.equal(nodes(o, p => p['data-wall-kind']).length, 3)
  assert.equal(nodes(o, p => p['data-wall-style']).length, 4)
  assert.equal(nodes(o, p => p['data-wall-colour'] !== undefined).length, 3)
  click(one(o, 'data-wall-kind', 'low'))
  click(one(EditShellUi.options(host), 'data-wall-style', 'brick'))
  assert.deepEqual([host.edit.brush.wall.k, host.edit.brush.wall.st], ['low', 'brick'])
  click(one(EditRail.rail(host), 'data-tool', 'path'))
  // (Grass is Erase's swatch, R9 Task 3: the three are the rest)
  assert.equal(nodes(EditShellUi.options(host), p => p['data-path-style'] && p['data-path-style'] !== 'grass').length, 3)
  // (R9: Hide walls on the View page)
  EditPanel.openPage(host, 'view')
  click(one(EditPanel.panel(host), 'data-action', 'hide-walls'))
  assert.equal(host.edit.view.hideWalls, true)
  EditPanel.openPage(host, null)
  // the panel holds the rail and the options; no raw key anywhere
  const bar = EditPanel.panel(host)
  assert.ok(nodes(bar, p => p['data-panel'] === 'rail').length === 1)
  assert.ok(nodes(bar, p => p['data-section'] === 'tool-options').length === 1)
  for (const t of texts(bar)) assert.doesNotMatch(t, /^(title:)?build\./, t)
})

test('the building panel: the building under the pointer, Raised floor switches its level', () => {
  const host = hostOf()
  host.buildDo({ type: 'reset', how: 'blank' })
  host.buildDo({ type: 'confirmYes' })
  // a flat 4 x 3 floor on the blank island (by the lake's island's middle), then pointed at with Select
  const at = (x, y) => ({ tile: { x, y, z: 0 }, id: null, lock: null })
  host.buildDo({ type: 'tool', tool: 'floor' })
  host.buildDo({ type: 'down', ...at(10, 6), shift: false })
  host.buildDo({ type: 'move', ...at(13, 8) })
  host.buildDo({ type: 'up' })
  assert.equal(host.edit.status, null, JSON.stringify(host.edit.status))
  host.buildDo({ type: 'tool', tool: 'select' })
  host.buildDo({ type: 'move', ...at(11, 7) })
  const m = EditShellPanels.building(host.edit)
  assert.deepEqual([m.area, m.lv, m.stairs, m.doors], [12, 0, 0, 0])
  assert.equal(EditShellPanels.focus(host.edit), m.k)
  const p = EditProps.panel(host, { thumb: () => null })
  assert.equal(p.props['data-section'], 'building')
  assert.ok(texts(p).includes('Raised floor') && texts(p).includes('Area: 12 cells'), texts(p).join(' | '))
  click(one(p, 'data-action', 'raised'))
  assert.equal(EditShellPanels.building(host.edit).lv, 1, JSON.stringify(host.edit.status))
  click(one(EditProps.panel(host, { thumb: () => null }), 'data-action', 'raised'))
  assert.equal(EditShellPanels.building(host.edit).lv, 0, JSON.stringify(host.edit.status))
  // off the floor: the animals again
  host.buildDo({ type: 'move', ...at(-40, -40) })
  assert.equal(EditShellPanels.focus(host.edit), -1)
  assert.equal(EditProps.panel(host, { thumb: () => null }).props['data-section'], 'animals')
})

test("the zone panel: the sessions' projects, the document's, Unassign; a zone with no desk says so", () => {
  const host = hostOf([{ dept: 'beta' }, { dept: 'alpha' }, { dept: 'gone', gone: true }])
  host.buildDo({ type: 'tool', tool: 'zone' })
  const z = host.edit.built.zones.find(q => q.work)
  host.buildDo({ type: 'down', tile: { x: z.seed[0], y: z.seed[1], z: 8 }, id: null, shift: false })
  assert.ok(host.edit.zonePick)
  let p = EditProps.panel(host, { thumb: () => null })
  assert.equal(p.props['data-section'], 'zone')
  assert.deepEqual(nodes(p, q => q['data-project'] !== undefined).map(n => n.props['data-project']),
    ['alpha', 'beta', ''])
  click(one(p, 'data-project', 'beta'))
  assert.equal(host.edit.built.zones[z.i].project, 'beta')
  // no session open: the document's project is still offered (kept or taken off)
  host.agents = []
  host.buildDo({ type: 'down', tile: { x: z.seed[0], y: z.seed[1], z: 8 }, id: null, shift: false })
  p = EditProps.panel(host, { thumb: () => null })
  assert.deepEqual(nodes(p, q => q['data-project'] !== undefined).map(n => n.props['data-project']), ['beta', ''])
  click(one(p, 'data-project', ''))
  assert.equal(host.edit.built.zones[z.i].project, null)
  const empty = host.edit.built.zones.find(q => !q.work)
  host.buildDo({ type: 'move', tile: { x: empty.seed[0], y: empty.seed[1], z: 8 }, id: null, lock: null })
  p = EditProps.panel(host, { thumb: () => null })
  assert.ok(texts(p).includes('No desk in this zone yet'), texts(p).join(' | '))
})

test('the zone panel with no session open: recent projects after the open ones, a typed name assigns', () => {
  const host = hostOf([{ dept: 'zeta' }])
  host.recentProjects = ['rec2', 'zeta', 'rec1', 'x'.repeat(65)]
  assert.deepEqual(EditShellPanels.projects(host), ['zeta', 'rec2', 'rec1'], 'open first, recent after, once each, <= 64')
  host.buildDo({ type: 'tool', tool: 'zone' })
  const z = host.edit.built.zones.find(q => q.work)
  const pick = () => host.buildDo({ type: 'down', tile: { x: z.seed[0], y: z.seed[1], z: 8 }, id: null, shift: false })
  pick()
  let p = EditProps.panel(host, { thumb: () => null })
  const btn = nodes(p, q => q['data-project'] !== undefined)
  assert.deepEqual(btn.map(n => n.props['data-project']), ['zeta', 'rec2', 'rec1', ''])
  assert.deepEqual(btn.map(n => n.props['data-open'] === '1'), [true, false, false, false], 'only the open one marked')
  assert.ok(texts(btn[0]).includes('\u25CF zeta') && texts(btn[1]).includes('rec2'))
  click(one(p, 'data-project', 'rec1'))
  assert.equal(host.edit.built.zones[z.i].project, 'rec1')
  // nothing open and nothing recent: the typed name still assigns (Enter; blank does nothing)
  host.agents = []
  host.recentProjects = []
  pick()
  p = EditProps.panel(host, { thumb: () => null })
  const box = one(p, 'data-action', 'zone-name')
  box.props.onKeyDown({ key: 'Enter', target: { value: '   ' } })
  assert.equal(host.edit.built.zones[z.i].project, 'rec1', 'blank: nothing')
  pick()
  box.props.onKeyDown({ key: 'a', target: { value: 'my-app' } })
  assert.equal(host.edit.zonePick !== null, true, 'only Enter assigns')
  box.props.onKeyDown({ key: 'Enter', target: { value: ' my-app ' } })
  assert.equal(host.edit.built.zones[z.i].project, 'my-app')
})

test.after(() => {
  globalThis.React.createElement = realCreate
})

// ---- GĐ4a Task 9: the inventory's pictures in one go (D11); the glass ledges seen (D12) ----
// A canvas that keeps its calls and fills its paths into a coverage mask (pixel centres, 2 x 2 samples, the
// transform kept: setTransform, translate, scale, transform, save, restore), so a picture's pixels unlike its first
// fill (the background) can be counted.
function rasterCanvas() {
  const cv = { width: 300, height: 150, ops: 0, painted: null, bg: null }
  let m = [1, 0, 0, 1, 0, 0], stack = [], path = [], cur = null, fills = 0
  const mul = (a, b, c, d, e, f) => {
    m = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d,
      m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]]
  }
  const pt = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
  const mask = () => (cv.painted ||= new Uint8Array(cv.width * cv.height))
  const inside = (polys, x, y) => {
    let c = false
    for (const p of polys)
      for (let i = 0, j = p.length - 1; i < p.length; j = i++)
        if ((p[i][1] > y) !== (p[j][1] > y) && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0])
          c = !c
    return c
  }
  const paint = (polys, background) => {
    const M = mask(), W = cv.width, H = cv.height
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        for (const [sx, sy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]])
          if (inside(polys, x + sx, y + sy)) { M[y * W + x] = background ? 0 : 1; break }
  }
  const ctx = new Proxy({}, {
    get(t, k) {
      if (k in t) return t[k]
      return (...a) => {
        cv.ops++
        if (k === 'setTransform') m = a.length === 6 ? a.slice() : [1, 0, 0, 1, 0, 0]
        else if (k === 'resetTransform') m = [1, 0, 0, 1, 0, 0]
        else if (k === 'transform') mul(...a)
        else if (k === 'translate') mul(1, 0, 0, 1, a[0], a[1])
        else if (k === 'scale') mul(a[0], 0, 0, a[1], 0, 0)
        else if (k === 'save') stack.push(m.slice())
        else if (k === 'restore') m = stack.pop() || m
        else if (k === 'beginPath') (path = []), (cur = null)
        else if (k === 'moveTo') path.push((cur = [pt(a[0], a[1])]))
        else if (k === 'lineTo') (cur || path.push((cur = [])) && cur).push(pt(a[0], a[1]))
        else if (k === 'rect') path.push([pt(a[0], a[1]), pt(a[0] + a[2], a[1]), pt(a[0] + a[2], a[1] + a[3]), pt(a[0], a[1] + a[3])])
        else if (k === 'fill') paint(path, false), fills++
        else if (k === 'fillRect') {
          const r = [[pt(a[0], a[1]), pt(a[0] + a[2], a[1]), pt(a[0] + a[2], a[1] + a[3]), pt(a[0], a[1] + a[3])]]
          // the first fill covering the whole card is its background
          const whole = !fills && a[0] <= 0 && a[1] <= 0 && a[2] >= cv.width && a[3] >= cv.height
          if (whole) cv.bg = t.fillStyle
          paint(r, whole)
          fills++
        }
        else if (k === 'measureText') return { width: 6 }
        else if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern')
          return { addColorStop() {} }
        else if (k === 'getImageData') return { width: 1, height: 1, data: new Uint8ClampedArray(4) }
      }
    },
    set(t, k, v) { t[k] = v; return true },
  })
  cv.getContext = () => ctx
  cv.toDataURL = () => 'data:image/png;' + cv.ops
  cv.style = {}
  return cv
}

test('a tab of 14 pictures never painted: one withBuilt for them all, each drawn; glass ledges ≥ 400 px on dark (D13)',
  () => {
  const { SceneLayout } = loadWeb('scene-layout')
  loadWeb('office-draw-fixtures') // (the painters of the shell's pieces, as the page's module graph loads them)
  const had = { document: globalThis.document, dpr: globalThis.devicePixelRatio, window: globalThis.window }
  const made = []
  globalThis.document = { createElement: () => { const c = rasterCanvas(); made.push(c); return c } }
  globalThis.window ??= globalThis
  globalThis.devicePixelRatio = 2
  const withBuilt = SceneLayout.withBuilt
  let calls = 0
  SceneLayout.withBuilt = (...a) => (calls++, withBuilt(...a))
  try {
    let s = EditState.init({ base: DEFAULT, baseRev: 0, rebuild: (doc, prev) => {
      const built = LayoutBuild.build(doc, { events: [], own: true, prev: prev ? prev.built : null })
      return { built, issues: LayoutRules.check(doc, built, {}) }
    } })
    const host = { building: true, edit: s, look: 'task9-' + Date.now(), buildTab: 'build', buildDo() {}, buildUi() {} }
    const el = EditInventory.panel(host)
    const cards = []
    const walk = n => { if (!n || typeof n !== 'object') return; if (Array.isArray(n)) return n.forEach(walk)
      if (n.props && n.props['data-d']) cards.push(n); (n.kids || []).forEach(walk) }
    walk(el)
    assert.equal(cards.length, 19)
    assert.equal(calls, 1, 'one withBuilt for the whole tab (was two adopts per card: 28)')
    assert.equal(made.length, 19)
    const url = c => { let u = null; const w = n => { if (!n || typeof n !== 'object') return
      if (Array.isArray(n)) return n.forEach(w); if (n.type === 'img') u = n.props.src; (n.kids || []).forEach(w) }; w(c); return u }
    for (const c of cards) {
      const u = url(c)
      assert.ok(u && +u.split(';')[1] > 2, `${c.props['data-d']}: drawn (${u})`)
    }
    // the ledges' card: its own dark background, and at least 400 px painted unlike it (GĐ4b D13: was 200)
    const i = cards.findIndex(c => c.props['data-d'] === 'wall.ledges'), cv = made[i]
    assert.match(String(cv.bg), /^#1/, 'a dark card')
    const px = cv.painted.reduce((n, v) => n + v, 0)
    assert.ok(px >= 400, `the glass ledges: ${px} px`)
    // open again: nothing painted, no withBuilt
    host.invEl = null
    EditInventory.panel(host)
    assert.equal(calls, 1)
    assert.equal(made.length, 19)
  } finally {
    SceneLayout.withBuilt = withBuilt
    globalThis.document = had.document
    globalThis.devicePixelRatio = had.dpr
    if (!had.window) delete globalThis.window
  }
})

// ---- GĐ4b Task 4: the big scenery's cards ----
// A canvas that keeps a mask of what was painted on it (pixel centres): filled paths and rects (scanned over their
// box only), putImageData's opaque pixels, and drawImage of another such canvas through the transform (scale and
// translate); getImageData gives the mask back as alpha.
function maskCanvas() {
  const cv = { width: 300, height: 150, style: {}, mask: null }
  let m = [1, 0, 0, 1, 0, 0], stack = [], path = [], cur = null
  const M = () => {
    if (!cv.mask || cv.mask.length !== cv.width * cv.height) cv.mask = new Uint8Array(cv.width * cv.height)
    return cv.mask
  }
  const pt = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
  const mul = (a, b, c, d, e, f) => {
    m = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d,
      m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]]
  }
  const fill = polys => {
    const A = M(), W = cv.width, H = cv.height
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (const p of polys) for (const [x, y] of p) (x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x)), (y1 = Math.max(y1, y))
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(H, Math.ceil(y1)); y++)
      for (let x = Math.max(0, Math.floor(x0)); x < Math.min(W, Math.ceil(x1)); x++) {
        let c = false
        const px = x + 0.5, py = y + 0.5
        for (const p of polys)
          for (let i = 0, j = p.length - 1; i < p.length; j = i++)
            if ((p[i][1] > py) !== (p[j][1] > py) && px < ((p[j][0] - p[i][0]) * (py - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0])
              c = !c
        if (c) A[y * W + x] = 1
      }
  }
  const ctx = new Proxy({}, {
    get(t, k) {
      if (k in t) return t[k]
      return (...a) => {
        if (k === 'setTransform') m = a.length === 6 ? a.slice() : [1, 0, 0, 1, 0, 0]
        else if (k === 'resetTransform') m = [1, 0, 0, 1, 0, 0]
        else if (k === 'transform') mul(...a)
        else if (k === 'translate') mul(1, 0, 0, 1, a[0], a[1])
        else if (k === 'scale') mul(a[0], 0, 0, a[1], 0, 0)
        else if (k === 'save') stack.push(m.slice())
        else if (k === 'restore') m = stack.pop() || m
        else if (k === 'beginPath') (path = []), (cur = null)
        else if (k === 'moveTo') path.push((cur = [pt(a[0], a[1])]))
        else if (k === 'lineTo') (cur || path.push((cur = [])) && cur).push(pt(a[0], a[1]))
        else if (k === 'rect') path.push([pt(a[0], a[1]), pt(a[0] + a[2], a[1]), pt(a[0] + a[2], a[1] + a[3]), pt(a[0], a[1] + a[3])])
        else if (k === 'fill') fill(path)
        else if (k === 'fillRect') fill([[pt(a[0], a[1]), pt(a[0] + a[2], a[1]), pt(a[0] + a[2], a[1] + a[3]), pt(a[0], a[1] + a[3])]])
        else if (k === 'createImageData') return { width: a[0], height: a[1], data: new Uint8ClampedArray(a[0] * a[1] * 4) }
        else if (k === 'getImageData') {
          const [x, y, w, h] = a, A = M(), d = new Uint8ClampedArray(w * h * 4)
          for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (A[(y + j) * cv.width + x + i]) d[(j * w + i) * 4 + 3] = 255
          return { width: w, height: h, data: d }
        } else if (k === 'putImageData') {
          const [img, x, y] = a, A = M()
          for (let j = 0; j < img.height; j++)
            for (let i = 0; i < img.width; i++) {
              const X = x + i, Y = y + j
              if (img.data[(j * img.width + i) * 4 + 3] && X >= 0 && Y >= 0 && X < cv.width && Y < cv.height) A[Y * cv.width + X] = 1
            }
        } else if (k === 'drawImage') {
          const src = a[0], A = M()
          if (!src.mask) return
          const [dx, dy, dw, dh] = a.length >= 5 ? a.slice(1, 5) : [a[1], a[2], src.width, src.height]
          const [X0, Y0] = pt(dx, dy), [X1, Y1] = pt(dx + dw, dy + dh)
          for (let Y = Math.max(0, Math.floor(Y0)); Y < Math.min(cv.height, Math.ceil(Y1)); Y++)
            for (let X = Math.max(0, Math.floor(X0)); X < Math.min(cv.width, Math.ceil(X1)); X++) {
              const sx = Math.floor(((X + 0.5 - X0) / (X1 - X0)) * src.width), sy = Math.floor(((Y + 0.5 - Y0) / (Y1 - Y0)) * src.height)
              if (src.mask[sy * src.width + sx]) A[Y * cv.width + X] = 1
            }
        } else if (k === 'measureText') return { width: 6 }
        else if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern')
          return { addColorStop() {} }
      }
    },
    set(t, k, v) { t[k] = v; return true },
  })
  cv.getContext = () => ctx
  cv.toDataURL = () => 'data:image/png;mask'
  return cv
}

test('the cards of the lakes and mountains (both sizes), the pavilion, the fishing chair: >= 200 px each', () => {
  const { EditThumb } = loadWeb('edit-thumb')
  const had = { document: globalThis.document, dpr: globalThis.devicePixelRatio, window: globalThis.window }
  const made = []
  globalThis.document = { documentElement: {}, createElement: () => { const c = maskCanvas(); made.push(c); return c } }
  globalThis.window ??= globalThis
  globalThis.devicePixelRatio = 1
  try {
    const host = { look: 'gd4b-t4-' + Date.now(), env: { season: 'summer' } }
    for (const id of ['scenery.lake.l', 'scenery.mountain.l', 'scenery.lake.s', 'scenery.mountain.s', 'pavilion',
      'fishing-chair']) {
      const n = made.length
      assert.ok(EditThumb.of(host, Catalog.get(id)), id + ': a picture')
      // the card: the first canvas made for it that is the card's size
      const card = made.slice(n).find(c => c.width === EditThumb.W && c.height === EditThumb.H)
      const px = card.mask ? card.mask.reduce((a, v) => a + v, 0) : 0
      assert.ok(px >= 200, `${id}: ${px} px`)
    }
  } finally {
    globalThis.document = had.document
    globalThis.devicePixelRatio = had.dpr
    if (!had.window) delete globalThis.window
  }
})

// GĐ5 Task 11 (D12, GĐ4b Task 5 review M2): the falls' card pours from the lip the island's own falls pours from (the
// default island's, the scene its cards are painted in), its sheet as long as the island's there, its box round it
test('the falls card: its sheet as long as the island’s own falls at its lip, the card’s box round it', () => {
  const { EditThumb } = loadWeb('edit-thumb')
  const { SceneLayout } = loadWeb('scene-layout')
  const { fallSheet } = loadWeb('island-life-water')
  const scene = loadWeb('office-scene')
  const def = Catalog.get('scenery.falls')
  const falls = LayoutDefault.make().items.find(it => it.d === 'scenery.falls')
  const { it, box, own } = SceneLayout.withBuilt(SceneLayout.defaultBuilt(), () => {
    const c = EditThumb.card(def)
    return { ...c, own: fallSheet(scene.ISLAND, falls.x, falls.y, null, falls.x, falls.y + 1, {}) }
  })
  assert.deepEqual(it.s, [falls.x, falls.y], 'the lip of the default falls')
  const sheet = SceneLayout.withBuilt(SceneLayout.defaultBuilt(), () => fallSheet(scene.ISLAND, 0, 0, it.s, 0, 1, {}))
  assert.equal(sheet.bot, own.bot, 'as long as the island’s own')
  assert.notEqual(sheet.bot, fallSheet(scene.ISLAND, 0, 0, null, 0, 1, {}).bot, 'not the stand-in 10 px lip')
  assert.ok(box[3] >= -sheet.bot + 4 && box[3] <= -sheet.bot + 20, `the box's foot ${box[3]} round ${-sheet.bot}`)
  // every other piece's card as before: no shape tile
  assert.equal(EditThumb.card(Catalog.get('pot')).it.s, undefined)
  // and painted
  const had = { document: globalThis.document, dpr: globalThis.devicePixelRatio, window: globalThis.window }
  globalThis.document = { documentElement: {}, createElement: () => maskCanvas() }
  globalThis.window ??= globalThis
  globalThis.devicePixelRatio = 1
  try {
    assert.ok(EditThumb.of({ look: 'gd5-t11-' + Date.now(), env: { season: 'summer' } }, def), 'a picture')
  } finally {
    globalThis.document = had.document
    globalThis.devicePixelRatio = had.dpr
    if (!had.window) delete globalThis.window
  }
})

// GĐ5 Task 10 fix round 1: a card by the keyboard (Enter or Space: a click whose detail is 0) picks it, or keeps it
// when it is the one being placed, and shows its ghost in the middle of the view each time (host.buildGhostMid); the
// mouse's click on the picked card still puts it down
test('a card by the keyboard: picked, its ghost shown; again: kept, shown again; a mouse click: put down', () => {
  const host = hostOf()
  let shown = 0
  host.buildGhostMid = () => shown++
  const card = () => one(EditInventory.panel(host), 'data-d', 'pot')
  card().props.onClick({ detail: 0 })
  assert.deepEqual([host.edit.tool, host.edit.placing && host.edit.placing.d, shown], ['place', 'pot', 1])
  const placing = host.edit.placing
  card().props.onClick({ detail: 0 })
  assert.deepEqual([host.edit.tool, shown], ['place', 2], 'the picked card again: no toggle off')
  assert.equal(host.edit.placing, placing, 'not picked again (the page moves its ghost)')
  card().props.onClick({ detail: 1 })
  assert.deepEqual([host.edit.tool, shown], ['select', 2], 'a mouse click on it: put down, as ever')
})
