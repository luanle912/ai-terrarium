// Item limits by island size (docs/plans/2026-11-23-island-builder-gd4a-plan.md, Task 3, Q3): Catalog.limitsOf,
// maxOf(def, size) and maxBy, problems() on maxBy, and every reader (rules, ops, the editor's reducer, the
// inventory card, the panel's counters) following the document's size. The medium island is GĐ3's, number for number.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'

globalThis.React ??= { createElement: () => null, Component: class {} }
globalThis.React.createElement = (type, props, ...kids) => ({ type, props: props || {}, kids: kids.flat(Infinity) })
loadI18n('en')

const { Catalog, resetCatalogForTest } = loadWeb('catalog')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutRules } = loadWeb('layout-rules')
const { LayoutOps } = loadWeb('layout-ops')
const { EditState } = loadWeb('edit-state')
const { EditInventory } = loadWeb('edit-inventory')
const { EditPanel } = loadWeb('edit-panel')
const { CatalogNames } = loadWeb('catalog-names')

const T = (x, y) => ({ x, y, z: 8 })
const real = () => (doc, prev) => {
  const built = LayoutBuild.build(doc, { prev: prev ? prev.built : null })
  return { built, issues: LayoutRules.check(doc, built, { before: null }) }
}

// GĐ4a Task 12 (PO, 23/11): the small and large islands a fifth smaller, their limits a fifth lower (they were s 250,
// 20, 80, 12, benches 8, rocks 38; l 600, 48, 180, 30, 18, 90)
test("limitsOf: the product owner's table for the four sizes; medium is LIMITS itself, frozen", () => {
  const XS = Catalog.limitsOf('xs'), S = Catalog.limitsOf('s'), M = Catalog.limitsOf('m'), L = Catalog.limitsOf('l')
  assert.deepEqual([XS.total, XS.desk, XS.plant, XS.lamp], [100, 8, 32, 5])
  assert.deepEqual([S.total, S.desk, S.plant, S.lamp], [200, 16, 64, 10])
  assert.deepEqual([M.total, M.desk, M.plant, M.lamp], [400, 32, 120, 20])
  assert.deepEqual([L.total, L.desk, L.plant, L.lamp], [480, 38, 144, 24])
  assert.equal(M, Catalog.LIMITS)
  assert.equal(Catalog.limitsOf(), Catalog.LIMITS, 'no size: medium')
  for (const k of ['restroom', 'smoking', 'church', 'kennel'])
    assert.deepEqual([XS[k], S[k], L[k]], [Catalog.LIMITS[k], Catalog.LIMITS[k], Catalog.LIMITS[k]],
      k + ' does not follow the size')
  // (GĐ4b Task 8, plan Q3: the scenery follows the size: tested below)
  for (const t of [XS, S, M, L]) assert.ok(Object.isFrozen(t))
  assert.equal(Catalog.SIZE_LIMITS.s, S)
})

test('maxOf(def, size): maxBy where a definition has it, max elsewhere, Infinity for the unknown', () => {
  assert.equal(Catalog.maxOf('bench', 'xs'), 3)
  assert.equal(Catalog.maxOf('bench', 's'), 6)
  assert.equal(Catalog.maxOf('bench'), 12)
  assert.equal(Catalog.maxOf('bench', 'l'), 14)
  assert.equal(Catalog.maxOf('desk', 'l'), 38)
  assert.equal(Catalog.maxOf('desk', 'm'), 32)
  assert.equal(Catalog.maxOf('rock', 's'), 30)
  assert.equal(Catalog.maxOf('rock', 'l'), 72)
  assert.equal(Catalog.maxOf('pantry.fridge', 's'), 3)
  assert.equal(Catalog.maxOf('block.church', 'l'), 1)
  assert.equal(Catalog.maxOf('nothing', 's'), Infinity)
  assert.equal(Catalog.maxOf(Catalog.get('desk'), 's'), 16, 'a definition as well as an id')
  // every definition as big as its group's cap follows each size's cap
  for (const d of Catalog.all().filter(q => q.max === Catalog.LIMITS[q.limit]))
    for (const z of ['xs', 's', 'l']) assert.equal(Catalog.maxOf(d, z), Catalog.limitsOf(z)[d.limit], `${d.id} ${z}`)
})

test('problems() judges maxBy: a missing one, one over the size cap, bad keys and values', () => {
  assert.deepEqual(Catalog.problems(), [])
  const all = Catalog.all()
  try {
    resetCatalogForTest()
    Catalog.register(all.filter(d => d.id !== 'tree'))
    const mk = o => Object.assign({}, all.find(d => d.id === 'tree'), { id: 'fake' }, o)
    const run = o => {
      resetCatalogForTest()
      Catalog.register([mk(o)])
      return Catalog.problems()
    }
    assert.ok(run({ max: 120, maxBy: undefined }).some(p => /fake: max equals the plant cap/.test(p)))
    assert.ok(run({ max: 120, maxBy: { xs: 32, s: 90, l: 144 } }).some(p => /maxBy\.s 90 is over the s island's plant limit 64/.test(p)))
    assert.ok(run({ max: 50, maxBy: { m: 5 } }).some(p => /keys xs, s and l only/.test(p)))
    assert.ok(run({ max: 50, maxBy: { s: 0 } }).some(p => /maxBy\.s needs an integer >= 1/.test(p)))
    assert.ok(run({ max: 50, maxBy: { l: 1.5 } }).some(p => /maxBy\.l needs an integer/.test(p)))
    assert.deepEqual(run({ max: 120, maxBy: { xs: 32, s: 64, l: 144 } }), [])
    // R5: the extra-small island's too: needed with s and l, at most its cap, at most the small island's
    assert.ok(run({ max: 120, maxBy: { s: 64, l: 144 } }).some(p => /needs maxBy \{ xs, s, l \}/.test(p)))
    assert.ok(run({ max: 120, maxBy: { xs: 40, s: 64, l: 144 } }).some(p => /maxBy\.xs 40 is over the xs island's plant limit 32/.test(p)))
    assert.ok(run({ max: 50, maxBy: { xs: 0 } }).some(p => /maxBy\.xs needs an integer >= 1/.test(p)))
    assert.ok(run({ max: 10, maxBy: { xs: 6, s: 5 } }).some(p => /fake: maxBy\.xs 6 is over its maxBy\.s 5/.test(p)))
    assert.deepEqual(run({ max: 10, maxBy: { xs: 5, s: 5, l: 10 } }), [], 'xs equal to s is fine')
    assert.deepEqual(run({ max: 50, maxBy: undefined }), [], 'a small max with no maxBy is fine')
    // GĐ4a Task 4 carry: the small island holds no more than the medium one, the large one no fewer
    assert.ok(run({ max: 10, maxBy: { s: 12 } }).some(p => /fake: maxBy\.s 12 is over its max 10/.test(p)))
    assert.ok(run({ max: 10, maxBy: { l: 8 } }).some(p => /fake: max 10 is over its maxBy\.l 8/.test(p)))
    assert.deepEqual(run({ max: 10, maxBy: { s: 10, l: 10 } }), [], 'equal to max either way is fine')
  } finally {
    resetCatalogForTest()
    Catalog.register(all)
  }
  assert.deepEqual(Catalog.problems(), [])
})

// the cells where one more desk would fit the draft, scanning the land
function room(doc, d, from = 0) {
  const built = LayoutBuild.build(doc)
  const out = []
  for (let y = -6; y < 44; y += 3)
    for (let x = -6; x < 50; x += 3) {
      const bad = LayoutRules.fits(built, { d, x, y, f: 0 }).filter(q => q.cls === 'reject' && !/^limit\./.test(q.code))
      if (!bad.length) out.push([x, y])
    }
  return out.slice(from)
}
// a draft of size z holding n of d, put down one op at a time on the free cells
function fill(z, d, n) {
  let doc = LayoutDefault.blank(z)
  const spots = room(doc, d)
  assert.ok(spots.length >= n, `${spots.length} places for ${n} ${d} on ${z}`)
  for (const [x, y] of spots) {
    if (doc.items.filter(it => it.d === d).length >= n) break
    try {
      doc = LayoutOps.addItem(doc, { d, x, y, f: 0 }).doc
    } catch {
      /* a place another one took */
    }
  }
  assert.equal(doc.items.filter(it => it.d === d).length, n)
  return doc
}

for (const [z, cap] of [['xs', 8], ['s', 16], ['l', 38]]) {
  test(`${z}: desk ${cap} passes, the next is a limit.desk (max ${cap}) in fits and check; the op, the card, the counter`, () => {
    const doc = fill(z, 'desk', cap)
    assert.equal(doc.size, z)
    const built = LayoutBuild.build(doc)
    assert.equal(built.limits, Catalog.limitsOf(z))
    assert.deepEqual(LayoutRules.check(doc, built, { before: null }).filter(q => /^limit\./.test(q.code)), [])
    const spot = room(doc, 'desk')[0]
    assert.ok(spot, 'a free cell for the next')
    const cand = { d: 'desk', x: spot[0], y: spot[1], f: 0 }
    const f = LayoutRules.fits(built, cand).filter(q => q.code === 'limit.desk')
    assert.equal(f.length, 1)
    assert.equal(f[0].args.max, cap)
    const own = LayoutRules.fits(built, cand).filter(q => q.code === 'limit.item')
    assert.deepEqual(own.map(q => q.args.max), [cap], "the desk's own max follows the size too")
    // check: a document with one more
    const over = { ...doc, items: [...doc.items, { id: 'z1', ...cand }] }
    const issues = LayoutRules.check(over, LayoutBuild.build(over), { before: null }).filter(q => q.code === 'limit.desk')
    assert.equal(issues.length, 1)
    assert.equal(issues[0].args.max, cap)
    assert.throws(() => LayoutOps.addItem(doc, cand), e => /limit/.test(e.code || e.message))
    // the card
    const g = EditInventory.groups({ doc, events: [] })
    const card = g.flatMap(q => q.items).find(q => q.def.id === 'desk')
    assert.deepEqual([card.n, card.off, card.why.code, card.why.args.max], [cap, true, 'limit.desk', cap])
    assert.equal(card.max, Catalog.maxOf('desk', z), 'the card says its max by size')
    // the counter 16/16 in red
    const s = EditState.init({ base: doc, baseRev: 1, draft: null, events: [], rebuild: real() })
    const host = { building: true, agents: [], renders: 0, edit: s, buildDo() {}, buildUi() {}, leaveBuild() {},
      buildSay() {}, buildAnswer() {}, buildKeysShow() {} }
    const spans = []
    const walk = n => {
      if (!n || typeof n !== 'object') return
      if (Array.isArray(n)) return n.forEach(walk)
      if (n.props && n.props.style && n.props.style.whiteSpace === 'nowrap') spans.push(n)
      ;(n.kids || []).forEach(walk)
    }
    walk(EditPanel.panel(host))
    const text = n => (n.kids || []).join('')
    const mine = spans.find(n => text(n).includes(`${cap}/${cap}`) && text(n).startsWith(CatalogNames.limit('desk')))
    assert.ok(mine, spans.map(text).join('|'))
    assert.notEqual(mine.props.style.color, 'var(--muted)', 'red at the cap')
  })
}

test('the bench: the 6th on the small island puts place back to select (the owner rule); the 12th on medium', () => {
  for (const [z, n] of [['xs', 3], ['s', 6], ['m', 12], ['l', 14]]) {
    let s = EditState.init({ base: LayoutDefault.blank(z), baseRev: 1, draft: null, events: [], rebuild: real() })
    const run = (...a) => a.reduce(EditState.reduce, s)
    let placed = 0
    const spots = room(s.draft, 'bench')
    s = run({ type: 'pick', d: 'bench' })
    for (const [x, y] of spots) {
      if (placed >= n) break
      s = run({ type: 'move', tile: T(x, y) })
      if (!s.placing || !s.placing.ok) continue
      s = run({ type: 'down', tile: T(x, y) })
      placed = s.draft.items.filter(it => it.d === 'bench').length
      if (placed < n) {
        assert.equal(s.tool, 'place', `${z}: still placing at ${placed}`)
        assert.ok(s.placing)
      }
    }
    assert.equal(placed, n, z)
    assert.equal(s.tool, 'select', `${z}: select after the ${n}th`)
    assert.equal(s.placing, null)
    assert.equal(EditState.atMax(s.draft, 'bench'), true)
  }
})

test('atMax and the op follow the size: the 7th bench is refused on s but there was room on m', () => {
  const s = fill('s', 'bench', 6)
  assert.equal(EditState.atMax(s, 'bench'), true)
  assert.equal(EditState.atMax({ ...s, size: 'm' }, 'bench'), false)
  const [x, y] = room(s, 'bench')[0]
  assert.throws(() => LayoutOps.addItem(s, { d: 'bench', x, y, f: 0 }), e => /limit/.test(e.code || e.message))
  assert.doesNotThrow(() => LayoutOps.addItem({ ...s, size: 'm' }, { d: 'bench', x, y, f: 0 }))
})

test('medium is as GĐ3: the default holds its numbers, atMax and whyOff read the medium table', () => {
  const doc = LayoutDefault.make()
  assert.equal(doc.size, 'm')
  const built = LayoutBuild.build(doc)
  assert.equal(built.limits, Catalog.LIMITS)
  assert.equal(built.size, 'm')
  const card = EditInventory.groups({ doc, events: [] }).flatMap(q => q.items).find(q => q.def.id === 'desk')
  assert.equal(card.max, 32)
  assert.equal(EditState.atMax(doc, 'desk'), false)
  for (const d of Catalog.all()) assert.equal(Catalog.maxOf(d, 'm'), Catalog.maxOf(d), d.id)
})

// GĐ4a Task 4 carries (the Task 3 review)
test('fits on a Built with no limits (one made before limits went by size) reads its size\'s', () => {
  const doc = fill('s', 'desk', 16)
  const built = LayoutBuild.build(doc)
  const bare = { ...built, limits: undefined }
  const [x, y] = room(doc, 'desk')[0]
  const f = LayoutRules.fits(bare, { d: 'desk', x, y, f: 0 }).filter(q => q.code === 'limit.desk')
  assert.deepEqual(f.map(q => q.args.max), [16])
  assert.deepEqual(
    LayoutRules.fits({ ...LayoutBuild.build(LayoutDefault.blank('l')), limits: undefined }, { d: 'desk', x, y, f: 0 })
      .filter(q => q.code === 'limit.desk'),
    [],
    'the large island has room for a desk',
  )
})

test('Ctrl+D (dup) at the small island\'s desk cap: back to select at the 16th, the 17th refused', () => {
  const doc = fill('s', 'desk', 15)
  // the last desk put down: on the last row, so a copy (2, 2) along is clear of the others
  const desk = doc.items.filter(it => it.d === 'desk').at(-1)
  let s = EditState.init({ base: doc, baseRev: 1, draft: null, events: [], rebuild: real() })
  const run = (...a) => a.reduce(EditState.reduce, s)
  // a desk selected, then the desk picked to place (the selection kept), then copied
  s = run({ type: 'select', ids: [desk.id] }, { type: 'pick', d: 'desk' })
  assert.equal(s.tool, 'place')
  assert.deepEqual(s.sel, [desk.id])
  s = run({ type: 'dup' })
  assert.equal(s.status, null, JSON.stringify(s.status))
  assert.equal(LayoutRules.counts(s.draft).desk, 16)
  assert.equal(s.tool, 'select', 'the copy left the desk at its cap: place is left')
  assert.equal(s.placing, null)
  const at16 = s.draft,
    past = s.past.length
  s = run({ type: 'dup' })
  assert.equal(s.draft, at16, 'the 17th: refused, no command')
  assert.equal(s.past.length, past)
  assert.match(s.status.code, /^limit\.(item|desk)$/)
  assert.equal(LayoutRules.counts(s.draft).desk, 16)
})

// US-13 / G4 (GĐ4a fix wave): the stairs by size (s 3, m 6, l 6 since GĐ4a Task 12; were s 4, l 8), so a raised
// building can be added beside the default office, whose two flights stand already
test('the stairs: 3 on the small island, 6 on the medium and the large; the default leaves room for more', () => {
  assert.deepEqual(['s', 'm', 'l'].map(z => Catalog.maxOf('stairs', z)), [3, 6, 6])
  const D = LayoutDefault.make(), B = LayoutBuild.build(D)
  assert.equal(D.items.filter(it => it.d === 'stairs').length, 2)
  assert.ok(!LayoutRules.fits(B, { d: 'stairs', x: 30, y: 2 }).some(q => q.code === 'limit.item'), 'a third flight')
  assert.deepEqual(LayoutRules.check(D, B).filter(q => q.cls === 'reject' || q.cls === 'pending'), [])
})

// GĐ4a Task 12 M1: a large island saved before its caps fell (Task 4's town: 48 desks, 4 of them off today's land, so
// 44 after the migration) loads over them;
// the refusal names the group, its count against the cap and how many to take away, in the status line and in the
// counter's tooltip
test('over the caps after Task 12: "Desks: 44 / 38 — remove 6" in the status line and the counter tooltip', async () => {
  const { readFileSync } = await import('node:fs')
  const { LayoutMigrate } = loadWeb('layout-migrate')
  const { EditText } = loadWeb('edit-text')
  const old = JSON.parse(readFileSync(new URL('./fixtures/town-l-task4.json', import.meta.url), 'utf8'))
  const doc = LayoutMigrate.up(old).doc
  const B = LayoutBuild.build(doc)
  const desk = LayoutRules.check(doc, B).find(q => q.code === 'limit.desk')
  assert.deepEqual(desk.args, { max: 38, n: 44, over: 6 })
  assert.equal(EditText.issue(desk), 'Desks: 44 / 38 — remove 6')
  const plant = LayoutRules.check(doc, B).find(q => q.code === 'limit.plant')
  assert.match(EditText.issue(plant), /^Greenery: \d+ \/ 144 — remove \d+$/)
  // a placement past the cap (fits: no over) keeps its line
  assert.equal(EditText.issue({ code: 'limit.desk', args: { max: 38, n: 39 } }), 'Too many of this kind (at most 38)')
  const s = EditState.init({ base: doc, baseRev: 1, draft: null, events: [], rebuild: real() })
  const host = { building: true, agents: [], renders: 0, edit: s, buildDo() {}, buildUi() {}, leaveBuild() {},
    buildSay() {}, buildAnswer() {}, buildKeysShow() {} }
  const all = []
  const walk = n => {
    if (!n || typeof n !== 'object') return
    if (Array.isArray(n)) return n.forEach(walk)
    all.push(n)
    ;(n.kids || []).forEach(walk)
  }
  walk(EditPanel.panel(host))
  const counter = all.find(n => n.props['data-count'] === 'desk')
  assert.equal(counter.props.title, 'Desks: 44 / 38 — remove 6')
  assert.equal(all.find(n => n.props['data-count'] === 'lamp').props.title, undefined, 'at or under its cap: none')
  // (R9: the foot's "N to fix" says the first in its tooltip; its page lists them)
  const issues = all.find(n => n.props['data-action'] === 'issues')
  assert.match(issues.props.title, /^\d+ to fix before Done · .* — remove \d+$/)
  EditPanel.openPage(host, 'issues')
  const listed = []
  const walk2 = n => {
    if (!n || typeof n !== 'object') return
    if (Array.isArray(n)) return n.forEach(walk2)
    if (n.props && n.props['data-page'] === 'issues') listed.push(n)
    ;(n.kids || []).forEach(walk2)
  }
  walk2(EditPanel.panel(host))
  const said = []
  const words = n =>
    n && typeof n === 'object' ? (n.kids || []).forEach(k => (typeof k === 'string' ? said.push(k) : words(k))) : 0
  words(listed[0])
  assert.ok(said.some(t => / — remove \d+$/.test(t)), said.join('|'))
})

// ---- GĐ4b Task 8 (docs/plans/2026-11-24-island-builder-gd4b-plan.md, Q3): the scenery's caps by size ----

const LAKE_CAP = { xs: 1, s: 2, m: 3, l: 4 }
test('the scenery by size (Q3, R5): lakes 1 / 2 / 3 / 4, mountains and falls 1 / 1 / 2 / 2; a definition up to its group', () => {
  const t = k => ['xs', 's', 'm', 'l'].map(z => Catalog.limitsOf(z)[k])
  assert.deepEqual(t('lake'), [1, 2, 3, 4])
  assert.deepEqual(t('mountain'), [1, 1, 2, 2])
  assert.deepEqual(t('falls'), [1, 1, 2, 2])
  assert.deepEqual([Catalog.LIMITS.lake, Catalog.LIMITS.mountain, Catalog.LIMITS.falls], [3, 2, 2], 'medium: R§4')
  // each scenery definition may be as many as its group's cap (max the medium one, maxBy the others: problems() has
  // the rule), the pavilion and the fishing chair as many as the size's lakes
  for (const z of ['xs', 's', 'm', 'l']) {
    const L = Catalog.limitsOf(z)
    for (const d of ['scenery.lake.l', 'scenery.lake.s']) assert.equal(Catalog.maxOf(d, z), L.lake, `${d} ${z}`)
    for (const d of ['scenery.mountain.l', 'scenery.mountain.s']) assert.equal(Catalog.maxOf(d, z), L.mountain, d + z)
    assert.equal(Catalog.maxOf('scenery.falls', z), L.falls, 'falls ' + z)
    for (const d of ['pavilion', 'fishing-chair']) assert.equal(Catalog.maxOf(d, z), L.lake, `${d} ${z}`)
  }
  assert.deepEqual(Catalog.problems(), [])
})

// the first anchor (rows of the grid, two by two) where one more d is refused by nothing but a limit: no reject, no
// pending, under the mouse and in check (a lake's water at the sea, lake.spill, is check's alone)
function sceneryRoom(doc, d) {
  const built = LayoutBuild.build(doc, { own: true }),
    g = built.grid,
    open = q => (q.cls === 'reject' || q.cls === 'pending') && !/^limit\./.test(q.code)
  for (let y = g.y0; y < g.y0 + g.h; y += 2)
    for (let x = g.x0; x < g.x0 + g.w; x += 2) {
      if (LayoutRules.fits(built, { d, x, y, f: 0 }).some(open)) continue
      const more = { ...doc, items: [...doc.items, { id: 'room', d, x, y }] }
      if (!LayoutRules.check(more, LayoutBuild.build(more, { own: true })).some(open)) return [x, y]
    }
  return null
}
// (on the "Lakes & mountains" tab: the scenery's counters show there only, GĐ4b Task 10)
const panelOf = s => {
  const host = { building: true, agents: [], renders: 0, edit: s, buildDo() {}, buildUi() {}, leaveBuild() {},
    buildSay() {}, buildAnswer() {}, buildKeysShow() {}, buildTab: 'scenery' }
  const all = []
  const walk = n => {
    if (!n || typeof n !== 'object') return
    if (Array.isArray(n)) return n.forEach(walk)
    all.push(n)
    ;(n.kids || []).forEach(walk)
  }
  walk(EditPanel.panel(host))
  return all
}
const own = () => (doc, prev) => {
  const built = LayoutBuild.build(doc, { own: true, prev: prev ? prev.built : null })
  return { built, issues: LayoutRules.check(doc, built, { before: null }) }
}

for (const [z, cap] of Object.entries(LAKE_CAP))
  test(`${z}: the small lake from the tab up to ${cap} lakes, Select again at the last; the next is limit.lake in ` +
    'the rules, the op, the card (grey) and the counter (red)', () => {
    let s = EditState.init({ base: LayoutDefault.blank(z), baseRev: 1, draft: null, events: [], rebuild: own() })
    const run = (...a) => a.reduce(EditState.reduce, s)
    s = run({ type: 'pick', d: 'scenery.lake.s' })
    for (let n = 1; n <= cap; n++) {
      const at = sceneryRoom(s.draft, 'scenery.lake.s')
      assert.ok(at, `${z}: room for lake ${n}`)
      s = run({ type: 'move', tile: T(...at) })
      assert.equal(s.placing.ok, true, `${z} lake ${n} at ${at}: ${s.placing.why && s.placing.why.code}`)
      s = run({ type: 'down', tile: T(...at) })
      assert.equal(s.built.island.lakes.length, n)
      if (n < cap) assert.equal(s.tool, 'place', `${z}: still placing at ${n} of ${cap}`)
    }
    assert.equal(s.tool, 'select', `${z}: the ${cap}th lake puts Select back`)
    assert.equal(s.placing, null)
    assert.equal(EditState.atMax(s.draft, 'scenery.lake.s'), true)
    assert.equal(EditState.atMax(s.draft, 'scenery.lake.l'), true, 'the two sizes share the cap')
    assert.deepEqual(s.issues.filter(q => q.cls === 'reject' || q.cls === 'pending'), [], 'all of them stand')
    const doc = s.draft,
      built = s.built,
      at = sceneryRoom(doc, 'scenery.lake.s')
    assert.ok(at, `${z}: room for one more`)
    // the rules: under the mouse and in check
    const cand = { d: 'scenery.lake.s', x: at[0], y: at[1], f: 0 }
    const f = LayoutRules.fits(built, cand).filter(q => q.code === 'limit.lake')
    assert.deepEqual(f.map(q => [q.cls, q.args.max]), [['reject', cap]])
    const over = { ...doc, items: [...doc.items, { id: 'z1', ...cand }] }
    const issues = LayoutRules.check(over, LayoutBuild.build(over, { own: true }), { before: null })
    const lake = issues.filter(q => q.code === 'limit.lake')
    assert.deepEqual(lake.map(q => q.args), [{ max: cap, n: cap + 1, over: 1 }])
    assert.equal(lake[0].cls, 'reject')
    // the op
    assert.throws(() => LayoutOps.addItem(doc, cand), e => /limit/.test(e.code || e.message))
    // the cards: both lakes grey, for the group's limit
    const tab = EditInventory.groups({ doc, events: [] }).find(g => g.id === 'scenery')
    for (const d of ['scenery.lake.l', 'scenery.lake.s']) {
      const c = tab.items.find(q => q.def.id === d)
      assert.deepEqual([c.off, c.why.code, c.why.args.max], [true, 'limit.lake', cap], d)
    }
    assert.equal(tab.items.find(q => q.def.id === 'scenery.mountain.l').off, false, 'a mountain still goes')
    // the counter: Lakes cap/cap, red
    const counter = panelOf(s).find(n => n.props['data-count'] === 'lake')
    assert.equal((counter.kids || []).join(''), `${CatalogNames.limit('lake')} ${cap}/${cap}`)
    assert.notEqual(counter.props.style.color, 'var(--muted)', 'red at the cap')
    // one fewer: muted
    const fewer = EditState.init({ base: LayoutDefault.blank(z), baseRev: 1, draft: null, events: [], rebuild: own() })
    assert.equal(panelOf(fewer).find(n => n.props['data-count'] === 'lake').props.style.color, 'var(--muted)')
  })

test('the medium default: Lakes 1/3, Mountains 1/2, Waterfalls 1/2 in the counters, none red', () => {
  const s = EditState.init({ base: LayoutDefault.make(), baseRev: 1, draft: null, events: [], rebuild: real() })
  const all = panelOf(s)
  for (const [k, v] of [['lake', '1/3'], ['mountain', '1/2'], ['falls', '1/2']]) {
    const c = all.find(n => n.props['data-count'] === k)
    assert.equal((c.kids || []).join(''), `${CatalogNames.limit(k)} ${v}`)
    assert.equal(c.props.style.color, 'var(--muted)')
  }
})
