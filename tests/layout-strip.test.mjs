// LayoutSchema.strip / texts (GĐ6b Task 1): the hub rebuilds a stored layout from the fields clean knows only.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadWeb } from './web.mjs'
import { snapshotValue } from './scene-snapshot.mjs'
import { town } from '../tools/fixtures/town-layout.js'
import { heavy } from '../tools/fixtures/heavy-layout.js'

const { LayoutSchema } = loadWeb('layout-schema')
const { Catalog } = loadWeb('catalog')
const { Rot } = loadWeb('rot')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutMigrate } = loadWeb('layout-migrate')

const json = f => JSON.parse(readFileSync(new URL('./fixtures/' + f, import.meta.url), 'utf8'))
const SIZES = ['xs', 's', 'm', 'l']
const FIXTURES = [
  ['default', LayoutDefault.make()],
  ['christmas', LayoutDefault.make({ events: ['christmas'] })],
  ...SIZES.map(z => [`blank ${z}`, LayoutDefault.blank(z)]),
  ...['s', 'm', 'l'].map(z => [`town ${z}`, town(z)]),
  ['heavy', heavy()],
  ['offisland-s', json('offisland-s.json')],
  ['town-l-task4', LayoutMigrate.up(json('town-l-task4.json')).doc],
]
const cleaned = doc => {
  const r = LayoutSchema.clean(doc)
  return r.ok ? r.doc : null
}
const PASSING = FIXTURES.map(([n, d]) => [n, cleaned(d)]).filter(([, d]) => d)

test('strip of the default layout equals the default layout', () => {
  const d = LayoutDefault.make()
  assert.deepEqual(LayoutSchema.strip(cleaned(d)), cleaned(d))
  for (const z of SIZES) {
    const b = cleaned(LayoutDefault.blank(z))
    assert.deepEqual(LayoutSchema.strip(b), b, z)
  }
})

test('strip of every fixture layout that passes clean builds to the same Built', () => {
  assert.ok(PASSING.length >= 8, 'fixtures that pass: ' + PASSING.map(f => f[0]))
  for (const [name, doc] of PASSING) {
    const s = LayoutSchema.strip(doc)
    assert.deepEqual(s, doc, name)
    assert.deepEqual(snapshotValue(LayoutBuild.build(s).legacy), snapshotValue(LayoutBuild.build(doc).legacy), name)
  }
})

const junk = () => ({ evil: 'x', ['__proto__x']: 1 })
function withJunk(doc) {
  const d = JSON.parse(JSON.stringify(doc))
  Object.assign(d, junk())
  for (const k of ['floors', 'paths', 'cover', 'walls', 'items', 'zones']) {
    if (!d[k]) d[k] = []
    if (k === 'zones' && !d[k].length) d[k].push({ cell: [0, 0], project: 'p' })
    for (const e of d[k]) Object.assign(e, junk())
  }
  d.critters = { ...(d.critters || {}), ...junk() }
  for (const it of d.items) if (it.o) Object.assign(it.o, junk())
  return d
}

test('an unknown key at the top level and inside one entry of every list is gone', () => {
  for (const [name, fx] of PASSING) {
    const doc = withJunk({ ...fx, zones: [{ cell: [1, 1], project: 'p' }] })
    assert.ok(LayoutSchema.clean(doc).ok, name)
    const s = JSON.stringify(LayoutSchema.strip(doc))
    assert.ok(!s.includes('evil') && !s.includes('__proto__x'), name)
  }
})

test('an own __proto__ key does not reach the copy', () => {
  const item = '{"id":"a","d":"desk","x":1,"y":1,"__proto__":{"x":2}}'
  const doc = JSON.parse(`{"v":1,"size":"m","items":[${item}],"__proto__":{"y":1}}`)
  const s = LayoutSchema.strip(doc)
  assert.equal(Object.keys(s).includes('__proto__'), false)
  assert.equal(Object.keys(s.items[0]).includes('__proto__'), false)
})

test('strip does not change its input', () => {
  const doc = withJunk(cleaned(town('m')))
  const before = JSON.stringify(doc)
  const s = LayoutSchema.strip(doc, { zoneProjects: false })
  assert.equal(JSON.stringify(doc), before)
  s.items[0].x = 99
  s.floors[0].n = 99
  assert.equal(JSON.stringify(doc), before)
})

test('zoneProjects false leaves zones with cell only', () => {
  const zones = [{ cell: [1, 2], project: 'secret', more: 1 }, { cell: [3, 4], project: 'b' }]
  const doc = { v: 1, size: 'm', items: [], zones }
  assert.deepEqual(LayoutSchema.strip(doc, { zoneProjects: false }).zones, [{ cell: [1, 2] }, { cell: [3, 4] }])
  assert.equal(LayoutSchema.strip(doc).zones[0].project, 'secret')
  assert.ok(!JSON.stringify(LayoutSchema.strip(doc, { zoneProjects: false })).includes('secret'))
})

test('texts lists every free string and no style or kind id', () => {
  const doc = {
    v: 1, size: 'm',
    floors: [{ y: 0, x: 0, n: 2, st: 'wood-light', lv: 0 }],
    walls: [{ e: '0,0,n', n: 2, k: 'wall', st: 'brick' }],
    paths: [{ id: 'p1', k: 'whatever' }],
    cover: [{ x: 0, y: 0, k: 'flower' }],
    items: [
      { id: 'w', d: 'floor.word', x: 2, y: 2, o: { text: 'PANTRY', dx: 0.3, dy: 0.2 } },
      { id: 'a', d: 'floor.aisle', x: 3, y: 3, o: { n: 4, mid: 0.5 } },
    ],
    zones: [{ cell: [1, 1], project: 'alpha' }, { cell: [2, 2], project: 'beta' }],
  }
  assert.ok(LayoutSchema.clean(doc).ok)
  assert.deepEqual(LayoutSchema.texts(doc), ['alpha', 'beta', 'PANTRY'])
  assert.deepEqual(LayoutSchema.texts(LayoutDefault.make()), ['PANTRY'], "the default's floor word")
})

test('strip keeps the fields added after v1: size xs, item o, hide, wn, holiday, door u', () => {
  const d = LayoutDefault.make()
  const c = cleaned(d)
  assert.ok(c.items.some(it => it.hide === true), 'default has hide')
  assert.ok(c.items.some(it => it.wn === 1), 'default has wn')
  assert.ok(c.items.some(it => it.holiday === true), 'default has holiday')
  const s = LayoutSchema.strip(c)
  const late = it => 'hide' in it || 'wn' in it || 'holiday' in it
  assert.deepEqual(s.items.filter(late), c.items.filter(late))
  assert.equal(LayoutSchema.strip(cleaned(LayoutDefault.blank('xs'))).size, 'xs')
  const t = c
  const doors = t.items.filter(it => it.d.startsWith('door.') && 'u' in it)
  assert.ok(doors.length, 'default has door u')
  assert.deepEqual(LayoutSchema.strip(t).items.filter(it => 'u' in it), t.items.filter(it => 'u' in it))
  const o = { v: 1, size: 'm', items: [
    { id: 'l', d: 'scenery.lake.l', x: 0, y: 0, o: { ducks: false, fish: true, evil: 1 } },
    { id: 'w', d: 'floor.word', x: 2, y: 2, o: { text: 'HI', dx: 0.3, dy: 0.2, evil: 1 } },
  ] }
  const want = [{ ducks: false, fish: true }, { text: 'HI', dx: 0.3, dy: 0.2 }]
  assert.deepEqual(LayoutSchema.strip(o).items.map(i => i.o), want)
})

// The one write rule (Catalog.turnOf, final review M1): a 2-way kit piece's turn is written f: 1 (its painters and an
// older page read f; Rot.of reads it as r 1), so a stored { stairs, r: 1 } leaves strip and clean as { f: 1 }
test('strip and clean write each turn by the one rule: r kept for rotatable items, r=0 and non-rotatable r dropped, ' +
  'a 2-way kit piece\'s r written f: 1', () => {
  const doc = {
    v: 1, size: 'm',
    items: [
      { id: 'd0', d: 'desk', x: 1, y: 1, r: 0 },
      { id: 'd2', d: 'desk', x: 4, y: 1, r: 2, junk: 1 },
      { id: 'd3', d: 'desk', x: 7, y: 1, r: 3 },
      { id: 's1', d: 'stairs', x: 10, y: 1, r: 1 },
      { id: 't', d: 'tree', x: 12, y: 1, r: 2 },
    ],
  }
  const want = [
    { id: 'd0', d: 'desk', x: 1, y: 1 },
    { id: 'd2', d: 'desk', x: 4, y: 1, r: 2 },
    { id: 'd3', d: 'desk', x: 7, y: 1, r: 3 },
    { id: 's1', d: 'stairs', x: 10, y: 1, f: 1 },
    { id: 't', d: 'tree', x: 12, y: 1 },
  ]
  assert.deepEqual(LayoutSchema.strip(doc).items, want)
  const c = LayoutSchema.clean(doc)
  assert.equal(c.ok, true, String(c.errors))
  assert.deepEqual(c.doc.items, want.map((it, i) => (i === 1 ? { ...it, junk: 1 } : it)))
})

// A document not from LayoutOps (hand-edited, the API, the hub) agrees with itself after clean and strip (final review
// M1): a stale f beside r goes (r is what Rot.of reads, so the turn is r's, 0 here, never f's after r is dropped); a
// lone legacy f: 1 stays (an older page reads it as its flip, this one as its turn); f on a piece that does not flip
// (flip 'none') goes; each item reads the same turn (Rot.of) before and after.
test('clean and strip: a stale f beside r dropped, a lone legacy f: 1 kept, f on a flip-none piece dropped; the turn ' +
  'read (Rot.of) unchanged', () => {
  const doc = {
    v: 1, size: 'm',
    items: [
      { id: 'a', d: 'rug', x: 1, y: 1, r: 2, f: 1 },
      { id: 'b', d: 'desk', x: 4, y: 1, r: 1, f: 1 },
      { id: 'c', d: 'desk', x: 7, y: 1, f: 1 },
      { id: 'e', d: 'floor.aisle', x: 10, y: 1, r: 1 },
      { id: 'g', d: 'stairs', x: 12, y: 1, r: 0, f: 1 },
    ],
  }
  const want = [
    { id: 'a', d: 'rug', x: 1, y: 1 },
    { id: 'b', d: 'desk', x: 4, y: 1, r: 1 },
    { id: 'c', d: 'desk', x: 7, y: 1, f: 1 },
    { id: 'e', d: 'floor.aisle', x: 10, y: 1, f: 1 },
    { id: 'g', d: 'stairs', x: 12, y: 1 },
  ]
  const c = LayoutSchema.clean(doc)
  assert.equal(c.ok, true, String(c.errors))
  assert.deepEqual(c.doc.items, want)
  assert.deepEqual(LayoutSchema.strip(doc).items, want)
  for (const [i, it] of doc.items.entries()) {
    const def = Catalog.get(it.d)
    assert.equal(Rot.of(want[i], def), Rot.of(it, def), it.id)
  }
  // f on a definition that does not flip (flip 'none', a turning one too: the vending machine) is dropped, its r kept
  const v = LayoutSchema.clean({ v: 1, size: 'm', items: [{ id: 'v', d: 'vending', x: 1, y: 1, r: 2, f: 1 }] })
  assert.deepEqual(v.doc.items, [{ id: 'v', d: 'vending', x: 1, y: 1, r: 2 }])
})

// The aisle's bake reads its turn as Rot.of does (final review M1): an aisle a document holds as r 1 (one clean has not
// seen: the API's, a hand-edited one's) bakes turned, as the rules and its footprint have it, exactly as its f 1 twin.
test('an aisle held as r 1 bakes as its f 1 twin (floorPlan), turned', () => {
  globalThis.React ??= { createElement: () => null, Component: class {} }
  const { floorPlan } = loadWeb('shell-paint-floor')
  const D = LayoutDefault.make(),
    a = D.items.find(it => it.d === 'floor.aisle' && it.f === 1)
  assert.ok(a, 'the default has a turned aisle')
  const as = v => ({ ...D, items: D.items.map(it => (it.id === a.id ? { ...(({ f, r, ...o }) => o)(it), ...v } : it)) })
  const plan = v => floorPlan(LayoutBuild.build(as(v))).aisles
  assert.deepEqual(plan({ r: 1 }), plan({ f: 1 }))
  assert.notDeepEqual(plan({ r: 1 }), plan({}))
})
