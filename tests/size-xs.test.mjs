// R5 (PO 2026-11-25): the extra-small island ('xs', "Rất nhỏ"), a fourth size about half the small one's land
// (.superpowers/sdd/2026-11-24-island-builder-gd5-plan/xs-brief.md). Its land (IslandLand.SHAPES.xs: R 11, K 15.5,
// 476 cells), its limits (Catalog.SIZE_LIMITS.xs, every maxBy's xs), the schema, blank('xs') and its build, an island
// built up to its caps, the Build panel's size row, the i18n tables, a size change keeping the animals (keptCritters),
// the page's layout cache and the server's store. The other sizes' per-size tests take xs into their loops
// (limits-size, layout-sizes, island-land-sizes, dock, arrive, edit-panel).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'

import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'
import { landBox, derive } from './frame-derive.mjs'

globalThis.React ??= { createElement: () => null, Component: class {} }
globalThis.React.createElement = (type, props, ...kids) => ({ type, props: props || {}, kids: kids.flat(Infinity) })
loadI18n('vi')

const require = createRequire(import.meta.url)
const { IslandLand } = loadWeb('island-land')
const { BuildLand } = loadWeb('build-land')
const { BuildGrid } = loadWeb('build-grid')
const { Catalog } = loadWeb('catalog')
const { LayoutSchema } = loadWeb('layout-schema')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutRules } = loadWeb('layout-rules')
const { LayoutOps } = loadWeb('layout-ops')
const { LayoutFrame } = loadWeb('layout-frame')
const { LayoutSync } = loadWeb('layout-sync')
const { SceneLayout } = loadWeb('scene-layout')
const { EditState } = loadWeb('edit-state')
const { EditPanel } = loadWeb('edit-panel')

const K = (x, y) => x + ',' + y
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const open = q => (q.cls === 'reject' || q.cls === 'pending') && !/^limit\./.test(q.code)
const bad = (doc, B) => LayoutRules.check(doc, B).filter(q => q.cls === 'reject' || q.cls === 'pending')

test('the land: a hexagon of R 11, K 15.5 round the others\' middle, 476 cells (484 ± 3 %), bare', () => {
  assert.deepEqual({ ...IslandLand.SHAPES.xs }, { cx: 18.5, cy: 7, R: 11, K: 15.5 })
  assert.ok(Object.isFrozen(IslandLand.SHAPES.xs))
  assert.deepEqual(Object.keys(IslandLand.SHAPES), ['xs', 's', 'm', 'l'])
  const I = IslandLand.landOf('xs')
  assert.equal(I.cells.size, 476)
  assert.ok(Math.abs(I.cells.size - 484) <= 0.03 * 484)
  assert.ok(I.cells.size < IslandLand.landOf('s').cells.size)
  assert.equal(IslandLand.landOf('xs'), I, 'made once')
  assert.ok(Object.isFrozen(I))
  const bare = IslandLand.buildIsland({ shape: IslandLand.SHAPES.xs })
  assert.deepEqual(I.cells, bare.cells)
  assert.deepEqual([I.lakes, I.mountains, I.falls, I.pavilions, I.spots, I.decor, I.lamps], [[], [], [], [], [], [], []])
  assert.deepEqual(I.rest, { bench: null, fish: null })
})

test('SIZE_LIMITS.xs: the small island\'s halved, rounded, at least 1; the rest the medium one\'s', () => {
  const X = Catalog.limitsOf('xs')
  assert.equal(X, Catalog.SIZE_LIMITS.xs)
  assert.ok(Object.isFrozen(X))
  assert.deepEqual(
    [X.total, X.desk, X.plant, X.lamp, X.lake, X.mountain, X.falls],
    [100, 8, 32, 5, 1, 1, 1],
  )
  for (const k of ['restroom', 'smoking', 'church', 'kennel']) assert.equal(X[k], Catalog.LIMITS[k], k)
  assert.deepEqual(Object.keys(Catalog.SIZE_LIMITS), ['xs', 's', 'm', 'l'])
})

test('every maxBy has xs: its s halved, rounded, at least 1 (so xs <= s); problems() is empty', () => {
  const by = Catalog.all().filter(d => d.maxBy)
  assert.ok(by.length >= 15, String(by.length))
  for (const d of by) {
    assert.equal(d.maxBy.xs, Math.max(1, Math.round(d.maxBy.s / 2)), d.id)
    assert.ok(d.maxBy.xs <= d.maxBy.s, d.id)
    assert.equal(Catalog.maxOf(d, 'xs'), d.maxBy.xs, d.id)
  }
  assert.deepEqual(Catalog.problems(), [])
})

test("the schema takes size 'xs' and still refuses 'xxs'; LayoutSchema.SIZES in order", () => {
  assert.deepEqual([...LayoutSchema.SIZES], ['xs', 's', 'm', 'l'])
  assert.equal(LayoutSchema.clean(LayoutDefault.blank('xs')).ok, true)
  const r = LayoutSchema.clean({ ...LayoutDefault.blank('xs'), size: 'xxs' })
  assert.equal(r.ok, false)
  assert.ok(r.errors.some(e => /size/.test(e) && /'xs'/.test(e)), JSON.stringify(r.errors))
  assert.throws(() => LayoutDefault.blank('xxs'), /no island size xxs/)
})

test("blank('xs') builds as itself: its frame, the dock on its -x shore, the den on the land, nothing wrong", () => {
  const doc = LayoutDefault.blank('xs')
  assert.deepEqual(doc.items, [])
  for (const own of [true, false]) {
    const B = LayoutBuild.build(doc, { own })
    assert.equal(B.size, 'xs')
    assert.deepEqual(B.frame, LayoutFrame.of('xs'))
    assert.equal(B.limits, Catalog.limitsOf('xs'))
    assert.deepEqual(B.issues, [])
    assert.deepEqual(bad(doc, B), [])
    // the dock (BuildLand.LANDING): a shore cell people stand on, the sea off its -x side
    const [x, y] = B.landing, I = IslandLand.landOf('xs')
    assert.deepEqual(B.landing, [7, 9])
    assert.equal(I.list.find(c => c.x === x && c.y === y).shore, 0)
    assert.ok(!I.cells.has(K(x - 1, y)))
    assert.ok(B.grid.flags[B.grid.idx(x, y)] & BuildGrid.PERSON)
    assert.deepEqual(B.legacy.DOOR.tile, [7, 9], 'no door: the way in is the dock')
    assert.ok(I.cells.has(K(...BuildLand.DEN.xs)), 'the den on the land')
    assert.ok(B.places.stand.length > 0, 'people have somewhere to stand')
  }
})

test('the xs frame: its land with the margin round it, a falls at its bottom point and the sky over a peak', () => {
  const I = IslandLand.landOf('xs'),
    low = I.list.reduce((a, c) => (c.x + c.y > a.x + a.y ? c : a)),
    // (a peak as high as sceneFrame lets one raise the top: landBox caps it)
    island = { ...I, waterfall: { x: low.x, y: low.y }, mountain: { peaks: [{ x: 18, y: 0, h: 5000 }] } }
  assert.deepEqual(LayoutFrame.of('xs'), derive(island))
  const b = landBox(island)
  assert.deepEqual([b.x0, b.x1, b.y0, b.y1, b.top], [-96, 464, -24, 521, 384])
  assert.equal(LayoutFrame.kMax(LayoutFrame.of('xs')), 4)
})

// the anchors (step by step over the grid) where d stands refused by nothing, under the mouse and in check: the
// first, or every one (all)
function room(doc, d, step = 2, all = false) {
  const built = LayoutBuild.build(doc, { own: true }),
    g = built.grid,
    out = []
  for (let y = g.y0; y < g.y0 + g.h; y += step)
    for (let x = g.x0; x < g.x0 + g.w; x += step) {
      if (LayoutRules.fits(built, { d, x, y, f: 0 }).some(q => q.cls === 'reject' || q.cls === 'pending')) continue
      const more = { ...doc, items: [...doc.items, { id: 'room', d, x, y }] }
      if (LayoutRules.check(more, LayoutBuild.build(more, { own: true })).some(open)) continue
      if (!all) return [x, y]
      out.push([x, y])
    }
  return all ? out : null
}
const add = (doc, d, at) => LayoutOps.addItem(doc, { d, x: at[0], y: at[1], f: 0 }).doc
// a falls on the lake (anchor at): one cell of its water whose +y side is the sea (Task 5, plan Q4); the lake alone
// spills there (lake.spill, pending) until the falls stands. The island with both, or null.
function withFalls(doc, at) {
  const lake = Catalog.footprint(Catalog.get('scenery.lake.s')).cells
  for (const [dx, dy] of lake)
    try {
      const next = add(doc, 'scenery.falls', [at[0] + dx, at[1] + dy])
      if (!bad(next, LayoutBuild.build(next, { own: true })).length) return next
    } catch {
      /* refused there */
    }
  return null
}

// how many of doc's pieces count as plants (the limit's)
const plants = doc => doc.items.filter(it => (Catalog.get(it.d) || {}).limit === 'plant').length
// An xs island built up to its caps: its one lake with its falls, its mountain, its 8 desks, a bench, an igloo, its
// 5 desk lamps and 32 plants (mushrooms, low on the lawn, in nobody's way: GĐ5 Task 14, R5 review L1), the dogs and the
// bears (made once: the search takes a second)
let BUILT = null
function builtUp() {
  if (BUILT) return structuredClone(BUILT)
  // the lake where its falls can pour into the sea: the first place, from the back of the island, the op takes it at
  // and nothing but its spill is wrong with (a place whose water is not all on the land, or none of it at the sea's
  // edge, passed over before a build: none of those is that place, R5 review L2)
  const blank = LayoutDefault.blank('xs'),
    B0 = LayoutBuild.build(blank, { own: true }),
    g = B0.grid,
    land = B0.island.cells,
    water = Catalog.footprint(Catalog.get('scenery.lake.s')).cells,
    shore = (x, y) =>
      water.every(([dx, dy]) => land.has(K(x + dx, y + dy))) &&
      water.some(([dx, dy]) => !land.has(K(x + dx, y + dy + 1)))
  let doc = null
  for (let y = g.y0; y < g.y0 + g.h && !doc; y++)
    for (let x = g.x0; x < g.x0 + g.w && !doc; x++) {
      if (!shore(x, y)) continue
      let lake
      try {
        lake = add(blank, 'scenery.lake.s', [x, y])
      } catch {
        continue
      }
      const B = LayoutBuild.build(lake, { own: true })
      if (bad(lake, B).every(q => q.code === 'lake.spill')) doc = withFalls(lake, [x, y])
    }
  assert.ok(doc, 'a lake with a falls on it, pouring into the sea')
  const hill = room(doc, 'scenery.mountain.s')
  assert.ok(hill, 'room for the mountain')
  doc = add(doc, 'scenery.mountain.s', hill)
  // the igloo where its bears have the most lawn round it (the first free place may be a corner between the lake and
  // the sea, with none: PolarBears.layout's zone is the dogs' roam within ZONE_R)
  const bearsAt = at => {
      const next = { ...add(doc, 'igloo', at), critters: { dogs: 0, bears: 2, birds: false } }
      return LayoutBuild.build(next, { own: true }).legacy.BEARS.zone.length
    },
    igloo = room(doc, 'igloo', 2, true).map(at => [bearsAt(at), at]).sort((a, b) => b[0] - a[0])[0]
  assert.ok(igloo, 'room for the igloo')
  doc = add(doc, 'igloo', igloo[1])
  const bench = room(doc, 'bench')
  assert.ok(bench, 'room for the bench')
  doc = add(doc, 'bench', bench)
  for (let n = 0; n < 8; n++) {
    const at = room(doc, 'desk', 1)
    assert.ok(at, 'room for desk ' + (n + 1))
    doc = add(doc, 'desk', at)
  }
  // a lamp on each of five desks
  for (const it of doc.items.filter(q => q.d === 'desk').slice(0, 5))
    doc = LayoutOps.addItem(doc, { d: 'lamp.desk', on: [it.id] }).doc
  // the plants, each on a lawn cell its own rules take and the island's check still passes with (every third cell
  // tried, so they stand apart)
  const B = LayoutBuild.build(doc, { own: true }),
    more = Catalog.limitsOf('xs').plant - plants(doc)
  for (let i = 0, n = 0; i < g.w * g.h && n < more; i += 3) {
    const x = g.x0 + (i % g.w), y = g.y0 + Math.floor(i / g.w)
    if (!B.legacy.LAWN_WALK.has(K(x, y)) || LayoutRules.fits(B, { d: 'mushroom', x, y, f: 0 }).some(open)) continue
    const next = add(doc, 'mushroom', [x, y])
    if (bad(next, LayoutBuild.build(next, { own: true })).length) continue
    doc = next
    n++
  }
  BUILT = { ...doc, critters: { dogs: 3, bears: 2, birds: true } }
  return structuredClone(BUILT)
}

test('an xs island built up to its caps passes check(); its people, dogs and bears have their places', () => {
  const doc = builtUp()
  assert.equal(LayoutSchema.clean(doc).ok, true)
  const B = LayoutBuild.build(doc, { own: true })
  assert.deepEqual(bad(doc, B), [])
  const n = d => doc.items.filter(it => it.d === d).length
  assert.deepEqual([n('scenery.lake.s'), n('scenery.mountain.s'), n('scenery.falls'), n('desk')], [1, 1, 1, 8])
  assert.deepEqual([n('lamp.desk'), plants(doc)], [5, 32])
  assert.deepEqual([B.island.lakes.length, B.island.mountains.length, B.island.falls.length], [1, 1, 1])
  // every limit at its cap or under it; one more desk or lake is a limit
  assert.deepEqual(LayoutRules.check(doc, B).filter(q => /^limit\./.test(q.code)), [])
  for (const d of ['desk', 'scenery.lake.s', 'scenery.mountain.s', 'mushroom'])
    assert.throws(() => LayoutOps.addItem(doc, { d, x: 18, y: 7, f: 0 }), e => /limit/.test(e.code || e.message), d)
  const free = doc.items.find(it => it.d === 'desk' && !doc.items.some(q => q.on && q.on[0] === it.id))
  assert.throws(() => LayoutOps.addItem(doc, { d: 'lamp.desk', on: [free.id] }), e => /limit/.test(e.code || e.message))
  // people: seated at the desks, standing and arriving at the dock
  assert.equal(B.seats.length, 8)
  assert.ok(B.places.stand.length > 0)
  assert.deepEqual(B.places.arrive.dock, [7, 9])
  assert.ok(B.legacy.LAWN_WALK.has(K(7, 9)))
  // the animals: on the land, off the water
  const I = B.island
  assert.deepEqual([B.critters.dogs, B.critters.bears], [3, 2])
  const roam = [...B.legacy.DOG_ROAM]
  assert.ok(roam.length > 20, String(roam.length))
  assert.deepEqual(roam.filter(k => !I.cells.has(k) || I.pond.cells.has(k)), [], 'the dogs roam the land')
  // (their zone: the open lawn round the igloo they walk; keep is the ring kept clear, sea and all)
  const bears = B.legacy.BEARS.zone.map(c => K(...c))
  assert.ok(bears.length > 4, String(bears.length))
  assert.deepEqual(bears.filter(k => !I.cells.has(k) || I.pond.cells.has(k)), [], 'the bears on the land')
})

test('the Build panel: four size buttons in one row, xs s m l, each with its cap', () => {
  const s = EditState.init({ base: LayoutDefault.blank('xs'), baseRev: 1, draft: null, events: [],
    rebuild: d => { const built = LayoutBuild.build(d, { own: true }); return { built, issues: [] } } })
  const host = { building: true, agents: [], renders: 0, edit: s, buildDo() {}, buildUi() {}, leaveBuild() {},
    buildSay() {}, buildAnswer() {}, buildKeysShow() {} }
  EditPanel.openPage(host, 'island') // (R9: on the Island page)
  const all = []
  const walk = n => {
    if (!n || typeof n !== 'object') return
    if (Array.isArray(n)) return n.forEach(walk)
    all.push(n)
    ;(n.kids || []).forEach(walk)
  }
  walk(EditPanel.panel(host))
  const sizes = all.filter(n => /^size-/.test(n.props['data-action'] || ''))
  assert.deepEqual(sizes.map(n => n.props['data-action']), ['size-xs', 'size-s', 'size-m', 'size-l'])
  assert.deepEqual(sizes.map(n => n.kids.join('')), ['Rất nhỏ', 'Nhỏ', 'Vừa', 'Lớn'])
  assert.deepEqual(sizes.map(n => !!n.props.disabled), [true, false, false, false], 'xs in use')
  const row = all.find(n => n.props.role === 'group' && n.kids.some(k => k && k.kids && k.kids.includes(sizes[0])))
  assert.ok(row && row.props.style.display === 'flex', 'one row')
})

test('build.size.xs in all 7 tables, as the brief names it; the limit lines name xs', () => {
  const want = { vi: 'Rất nhỏ', en: 'Tiny', es: 'Muy pequeña', ja: '極小', ko: '아주 작게', zh: '极小', th: 'เล็กมาก' }
  for (const [l, v] of Object.entries(want)) {
    const src = fs.readFileSync(new URL(`../web/i18n/${l}.js`, import.meta.url), 'utf8')
    assert.ok(src.includes(`"build.size.xs":"${v}",`), l)
    assert.ok(/"assets\.place\.limit\.sizes":"[^"]*\{xs\}/.test(src), l + ' limit.sizes')
    assert.ok(/"assets\.place\.limit\.item":"[^"]*\{xs\}/.test(src), l + ' limit.item')
  }
})

test('a size change xs <-> m keeps the animals the B11 way (keptCritters); the editor asks first', () => {
  const xs = { ...LayoutDefault.blank('xs'), critters: { dogs: 2, bears: 1, birds: true }, nextId: 9 }
  const m = LayoutOps.resize(xs, 'm')
  assert.equal(m.size, 'm')
  assert.deepEqual(m.critters, { dogs: 2, bears: 0, birds: true }, 'no igloo on the fresh island: no bears')
  assert.equal(m.nextId, 9)
  const back = LayoutOps.resize({ ...m, critters: { dogs: 3, bears: 0, birds: false } }, 'xs')
  assert.equal(back.size, 'xs')
  assert.deepEqual(back.critters, { dogs: 3, bears: 0, birds: false })
  assert.deepEqual(back.items, [])
  for (const z of ['s', 'l']) assert.equal(LayoutOps.resize(xs, z).size, z)
  assert.throws(() => LayoutOps.resize(xs, 'xs'), e => e.code === 'size.same')
  assert.throws(() => LayoutOps.resize(xs, 'xxs'), e => e.code === 'reset.kind')
  // the editor: the size button asks, Yes (an empty island asked: spec 2026-12-07 §5) makes the island of that size
  // with the animals kept
  const rebuild = d => { const built = LayoutBuild.build(d, { own: true }); return { built, issues: [] } }
  let s = EditState.init({ base: xs, baseRev: 1, draft: null, events: [], rebuild })
  s = EditState.reduce(s, { type: 'reset', how: 'size', size: 'm', start: 'blank' })
  assert.equal(s.confirm, 'size')
  s = EditState.reduce(s, { type: 'confirmYes' })
  assert.equal(s.draft.size, 'm')
  assert.deepEqual(s.draft.critters, { dogs: 2, bears: 0, birds: true })
  s = EditState.reduce(s, { type: 'reset', how: 'size', size: 'xs' })
  s = EditState.reduce(s, { type: 'confirmStart', start: 'blank' })
  s = EditState.reduce(s, { type: 'confirmYes' })
  assert.equal(s.draft.size, 'xs')
  assert.deepEqual(s.draft.critters, { dogs: 2, bears: 0, birds: true })
})

test("the page's layout cache (LayoutSync.remember) gives an xs island back as it was", () => {
  const doc = builtUp(), m = new Map()
  const cache = { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }
  SceneLayout.use(LayoutDefault.make())
  const host = { adopted: [], layoutAdopted() {}, layoutReleased() {} }
  LayoutSync.start(host, { adopt: L => host.adopted.push(L), fetch: async () => ({ ok: false }), warn() {}, cache })
  LayoutSync.remember(host, 7, doc)
  assert.deepEqual(JSON.parse(m.get('terrarium.layout.last')), { rev: 7, layout: doc })
  // a reload: boot adopts the cached xs island at once
  const h2 = { adopted: [], layoutAdopted() {}, layoutReleased() {} }
  LayoutSync.start(h2, { adopt: L => h2.adopted.push(L), fetch: async () => ({ ok: false }), warn() {}, cache })
  assert.equal(LayoutSync.boot(h2), false, 'no hold: the cache is there')
  assert.equal(SceneLayout.doc().size, 'xs')
  assert.deepEqual(SceneLayout.doc(), doc)
})

test('the server stores an xs island: put checks it (the rules worker) and get serves it as it was', async t => {
  const { createLayoutStore } = require('../lib/layout-store.js')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'terr-xs-'))
  // (its temp dir taken away after: R5 review L3)
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const s = await createLayoutStore(dir)
  const doc = builtUp()
  const put = await s.put(doc, 0)
  assert.deepEqual([put.ok, put.rev], [true, 1])
  // (only warnings: no restroom, no smoking corner...)
  assert.ok((put.issues || []).every(q => q.cls === 'warn'), JSON.stringify(put.issues))
  assert.deepEqual(s.get(), { rev: 1, layout: doc })
  const again = await createLayoutStore(dir)
  assert.deepEqual(again.get(), { rev: 1, layout: doc }, 'read back from the file')
  const r = await s.put({ ...doc, size: 'xxs' }, 1)
  assert.equal(r.status, 422)
})
