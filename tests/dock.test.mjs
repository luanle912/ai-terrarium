// GĐ5 Task 1 (docs/plans/2026-11-24-island-builder-gd5-plan.md, Q2): the boat dock takes the landing's place. Each
// size's BuildLand.LANDING is now a shore cell with the sea on its -x side (DOCK_SEA), kept clear by fit.dock: no
// piece, floor cell or path tile on it (a flower, a garden trail and a wall edge are fine: pre-flight ruling M3, the
// loose reading). built.places.arrive { dock, lawn } is where people will arrive (Task 3). The dock draws nothing
// outside the builder: the default scene stays as the fixture froze it.
//   The small island's dock is [2, 9], not the plan's [3, 7]: town('s') lays a path of tiles down x 3 from y 5 to 9,
//   and [2, 9] is the nearest -x shore cell clear on blank('s'), town('s') and terrain('s') (Task 1's ruling R1).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'
import { snapshotScene } from './scene-snapshot.mjs'
import { town } from '../tools/fixtures/town-layout.js'
import { terrain } from '../tools/fixtures/terrain-layout.js'

loadI18n('vi')
globalThis.React ??= { createElement: () => null }
const { BuildLand } = loadWeb('build-land')
const { BuildGrid } = loadWeb('build-grid')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutRules } = loadWeb('layout-rules')
const { LayoutSchema } = loadWeb('layout-schema')
const { LayoutMigrate } = loadWeb('layout-migrate')
const { EditText } = loadWeb('edit-text')
const { I18n } = loadWeb('i18n')

const json = f => JSON.parse(readFileSync(new URL('./fixtures/' + f, import.meta.url), 'utf8'))
// (the medium island's [-5, 12] since GĐ5 Task 3, M8: [-4, 7] stood behind the office's west wall on screen)
const DOCK = { xs: [7, 9], s: [2, 9], m: [-5, 12], l: [-7, 7] }
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const K = (x, y) => x + ',' + y
const docks = list => list.filter(q => q.code === 'fit.dock')
// check() says it of a whole document as a warning (GĐ5 final review M1: warn-not-reject, as warn.behind)
const warned = list => list.filter(q => q.code === 'warn.dock' && q.cls === 'warn')
// the documents the phase's islands are made of
const NAMED = [
  ['make()', () => LayoutDefault.make(), {}],
  ["blank('xs')", () => LayoutDefault.blank('xs'), { own: true }],
  ["blank('s')", () => LayoutDefault.blank('s'), { own: true }],
  ["blank('m')", () => LayoutDefault.blank('m'), { own: true }],
  ["blank('l')", () => LayoutDefault.blank('l'), { own: true }],
  ["town('s')", () => town('s'), { own: true }],
  ["town('m')", () => town('m'), { own: true }],
  ["town('l')", () => town('l'), { own: true }],
  ["terrain('s')", () => terrain('s'), { own: true }],
  ["terrain('l')", () => terrain('l'), { own: true }],
]

test('LANDING is each size\'s dock, a standing shore cell with the sea off its -x side (DOCK_SEA)', () => {
  assert.deepEqual(BuildLand.LANDING, DOCK)
  assert.deepEqual(BuildLand.DOCK_SEA, [-1, 0])
  assert.ok(Object.isFrozen(BuildLand.LANDING) && Object.isFrozen(BuildLand.DOCK_SEA))
  // (GĐ5 Task 3: people appear at the dock when no door says; the old landing, WAY_IN, is gone)
  assert.equal(BuildLand.WAY_IN, undefined)
  for (const z of ['xs', 's', 'm', 'l']) {
    const B = LayoutBuild.build(LayoutDefault.blank(z), { own: true }),
      [x, y] = B.landing,
      [sx, sy] = BuildLand.DOCK_SEA
    assert.deepEqual(B.landing, DOCK[z], z)
    assert.ok(B.island.cells.has(K(x, y)), z + ' the dock on the land')
    assert.ok(B.grid.flags[B.grid.idx(x, y)] & BuildGrid.PERSON, z + ' people stand on it')
    assert.ok(!B.island.cells.has(K(x + sx, y + sy)), z + ' the sea off it')
  }
})

test('places.arrive: { dock, lawn }, frozen, the lawn the very FATE_PLACES.lawn', () => {
  for (const [name, make, opts] of NAMED) {
    const B = LayoutBuild.build(make(), opts),
      a = B.places.arrive
    assert.deepEqual(Object.keys(a), ['dock', 'lawn'], name)
    assert.ok(Object.isFrozen(a) && Object.isFrozen(a.dock), name)
    assert.deepEqual(a.dock, B.landing, name)
    assert.notEqual(a.dock, B.landing, name + ': its own copy')
    assert.equal(a.lawn, B.legacy.FATE_PLACES.lawn, name)
  }
})

test('the named documents: nothing rejected or pending, nothing on the dock', () => {
  for (const [name, make, opts] of NAMED) {
    const doc = make(),
      out = LayoutRules.check(doc, LayoutBuild.build(doc, opts))
    assert.deepEqual(out.filter(q => q.cls !== 'warn'), [], name)
  }
})

test('fits(): a tree, a bush, a partition, a wall cabinet on the dock: fit.dock; a flower, a wall edge pass', () => {
  for (const z of ['xs', 's', 'm', 'l']) {
    const B = LayoutBuild.build(LayoutDefault.blank(z), { own: true }),
      [x, y] = B.landing
    for (const d of ['tree', 'bush', 'partition', 'pantry.wallcab']) {
      const out = LayoutRules.fits(B, { d, x, y, f: 0 }),
        q = docks(out)
      assert.equal(q.length, 1, `${z} ${d}: ${JSON.stringify(out)}`)
      assert.equal(q[0].cls, 'reject')
      assert.deepEqual(q[0].cells, [[x, y]])
      assert.equal(EditText.issue(q[0]), I18n.tr('rules.fit.dock'))
    }
    // a tree beside it: no fit.dock
    assert.deepEqual(docks(LayoutRules.fits(B, { d: 'tree', x: x + 3, y, f: 0 })), [], z)
    // the shell's strokes: a floor cell, a path tile on the dock refused; a flower, a wall edge on it not
    const rect = [x - 1, y - 1, x + 2, y + 2]
    assert.equal(docks(LayoutRules.fitsShell(B, { kind: 'floor', rect })).length, 1, z + ' floor')
    assert.equal(docks(LayoutRules.fitsShell(B, { kind: 'path', rect })).length, 1, z + ' path')
    assert.deepEqual(docks(LayoutRules.fitsShell(B, { kind: 'path', rect: [x + 1, y, x + 3, y + 1] })), [], z)
    assert.deepEqual(docks(LayoutRules.fitsShell(B, { kind: 'cover', rect })), [], z + ' flowers')
    for (const e of [K(x, y) + ',n', K(x, y) + ',w', K(x + 1, y) + ',w'])
      assert.deepEqual(docks(LayoutRules.fitsShell(B, { kind: 'wall', e, n: 1 })), [], z + ' wall ' + e)
  }
})

// Fix round 1: a shell tool's mount candidate standing on cells (the stairs, a pantry wall piece: x, y) is refused on
// the dock while dragged (fitsShell), as fits() refuses it; one hung at an edge of the dock (at) never counts (M3)
test('fitsShell mount: the stairs or a wall cabinet standing on the dock: fit.dock; hung at its edge: none', () => {
  for (const z of ['xs', 's', 'm', 'l']) {
    const B = LayoutBuild.build(LayoutDefault.blank(z), { own: true }),
      [x, y] = B.landing
    for (const d of ['stairs', 'pantry.wallcab']) {
      for (const f of [0, 1]) {
        const q = docks(LayoutRules.fitsShell(B, { kind: 'mount', d, x, y, f, u: 0, erase: false }))
        assert.equal(q.length, 1, `${z} ${d} f ${f}`)
        assert.deepEqual([q[0].cls, q[0].cells], ['reject', [[x, y]]], `${z} ${d}`)
        assert.equal(q[0].args, undefined, `${z} ${d}: a ghost names nothing`)
        // fits() says the same of the piece
        assert.equal(docks(LayoutRules.fits(B, { d, x, y, f })).length, 1, `${z} ${d} fits`)
      }
      // beside the dock (its footprint off it): none
      assert.deepEqual(docks(LayoutRules.fitsShell(B, { kind: 'mount', d, x: x + 3, y: y + 3, f: 0 })), [], z + d)
    }
    for (const at of [K(x, y) + ',n', K(x, y) + ',w', K(x + 1, y) + ',w', K(x, y + 1) + ',n'])
      for (const d of ['wall.window', 'door.glass', 'wall.decor'])
        assert.deepEqual(docks(LayoutRules.fitsShell(B, { kind: 'mount', d, at, u: 0, erase: false })), [],
          `${z} ${d} at ${at}`)
  }
})

test('check(): a floor, a path tile on the dock warned (warn.dock); a trail, a flower, walls round it pass', () => {
  for (const z of ['xs', 's', 'm', 'l']) {
    const base = LayoutDefault.blank(z),
      [x, y] = DOCK[z],
      run = (extra, name) => {
        const doc = { ...base, ...extra }
        const all = LayoutRules.check(doc, LayoutBuild.build(doc, { own: true }))
        assert.deepEqual(docks(all), [], 'no reject')
        return warned(all).map(q => [q.id, q.cells, name])
      }
    const floor = run({ floors: [{ y, x, n: 3, st: 'tile', lv: 0 }] }, 'floor')
    assert.deepEqual(floor, [[null, [[x, y]], 'floor']], z)
    const path = run({ paths: [...base.paths, { id: 'p.dock', k: 'tiles', y, x, n: 2, st: 'stone' }] }, 'path')
    assert.deepEqual(path, [[null, [[x, y]], 'path']], z)
    const trail = { id: 'tr.dock', k: 'trail', pts: [[x + 0.5, y + 0.5], [x + 4.5, y + 0.5]] }
    assert.deepEqual(run({ paths: [...base.paths, trail] }), [], z + ' trail')
    assert.deepEqual(run({ cover: [{ x, y, k: 'flower' }] }), [], z + ' flower')
    const walls = [K(x, y) + ',n', K(x, y) + ',w', K(x + 1, y) + ',w', K(x, y + 1) + ',n']
      .map(e => ({ e, n: 1, k: 'wall', st: 'white' }))
    assert.deepEqual(run({ walls }), [], z + ' walls round it (M3: wall edges never count)')
  }
})

test('a document saved with a piece on the dock loads: clean, built, check() warns, naming the piece (args.with)',
  () => {
  const tree = (doc, [x, y]) => ({ ...doc, items: [...doc.items, { id: 'tree.dock', d: 'tree', x, y }] })
  // town('l') as Task 4 saved it holds nothing on the dock itself (desk.45 and its row's floor stop at x -6): a tree
  // is put there by hand, as on blank('m')
  const t4 = LayoutMigrate.up(json('town-l-task4.json')).doc
  const plain = LayoutSchema.clean(t4)
  assert.ok(plain.ok)
  assert.deepEqual(warned(LayoutRules.check(plain.doc, LayoutBuild.build(plain.doc, { own: true }))), [])
  for (const [name, saved, z] of [['blank(m)', LayoutDefault.blank('m'), 'm'], ['town-l-task4', t4, 'l']]) {
    const c = LayoutSchema.clean(tree(saved, DOCK[z]))
    assert.ok(c.ok, name + ' ' + JSON.stringify(c.errors))
    let B
    assert.doesNotThrow(() => (B = LayoutBuild.build(c.doc, { own: true })), name)
    const all = LayoutRules.check(c.doc, B),
      q = warned(all)
    assert.deepEqual(docks(all), [], name + ': no fit.dock')
    assert.equal(q.length, 1, name)
    assert.equal(q[0].id, 'tree.dock', name)
    assert.deepEqual(q[0].args.with, ['tree.dock'], name)
    assert.deepEqual(q[0].cells, [DOCK[z]], name)
  }
})

// from the dock alone (no door's cell, no stairs seeded), by the walking grid's own steps (grid.canStep), as a route
// reaches a goal: stood on, or stepped onto from a cell stood on
function fromDock(B) {
  const g = B.grid,
    seen = new Uint8Array(g.w * g.h),
    q = [B.landing]
  seen[g.idx(...B.landing)] = 1
  for (let i = 0; i < q.length; i++)
    for (const [dx, dy] of SIDES) {
      const b = [q[i][0] + dx, q[i][1] + dy],
        j = g.idx(b[0], b[1])
      if (j < 0 || seen[j] || !g.canStep(q[i], b)) continue
      seen[j] = 1
      q.push(b)
    }
  return cell => {
    const i = g.idx(cell[0], cell[1])
    if (i >= 0 && seen[i]) return true
    return SIDES.some(([dx, dy]) => {
      const n = [cell[0] - dx, cell[1] - dy],
        j = g.idx(n[0], n[1])
      return j >= 0 && seen[j] && g.canStep(n, cell, cell)
    })
  }
}
test('from the dock every seat of make() and town() is reached', () => {
  for (const [name, make, opts] of NAMED.filter(([n]) => /^(make|town)/.test(n))) {
    const B = LayoutBuild.build(make(), opts),
      reached = fromDock(B),
      missed = B.seats.filter(s => !reached(s.tile)).map(s => s.key)
    assert.ok(B.seats.length > 0, name)
    assert.deepEqual(missed, [], name)
  }
})

test('the bare evals show blank(s) and blank(l)', async () => {
  for (const z of ['s', 'l']) {
    const file = readFileSync(new URL(`../tools/fixtures/bare-${z}-eval.js`, import.meta.url), 'utf8'),
      seen = {},
      __office = { useLayout: d => (seen.doc = d), setState: s => (seen.state = s) }
    await vm.runInContext(file, vm.createContext({ window: { __office }, __office, setTimeout: f => f() }))
    assert.equal(JSON.stringify(seen.doc), JSON.stringify(LayoutDefault.blank(z)), z)
  }
})

// The builder's overlay marks the dock: its cell dashed, its name over it (web/edit-overlay.js); since PO 01/12 only
// when it helps (here: the inventory on the places, draw's places; the rest is tests/edit-overlay.test.mjs's)
test('in the builder the dock is a dashed cell with its name, with the places shown; else none', () => {
  loadI18n('en')
  const { EditOverlay } = loadWeb('edit-overlay')
  const { EditState } = loadWeb('edit-state')
  const said = []
  const ctx = new Proxy(
    {},
    {
      get: (o, k) => (k in o ? o[k] : (...a) => said.push([k, ...a])),
      set: (o, k, v) => ((o[k] = v), said.push(['=' + String(k), v]), true),
    },
  )
  const cv = { style: {}, width: 0, height: 0, getContext: () => ctx }
  const wrap = { ownerDocument: { createElement: () => cv }, appendChild() {} }
  let f = null
  const ov = EditOverlay.create(wrap, { raf: g => ((f = g), 1), caf() {} })
  for (const z of ['xs', 's', 'm', 'l']) {
    const doc = LayoutDefault.blank(z),
      rebuild = d => {
        const built = LayoutBuild.build(d, { own: true })
        return { built, issues: LayoutRules.check(d, built) }
      },
      s0 = EditState.init({ base: doc, baseRev: 1, rebuild }),
      // (the grid off: its diamonds are baked into a canvas of their own, here the same recording one)
      s = { ...s0, view: { ...s0.view, grid: false } }
    said.length = 0
    ov.draw(s, { rk: 2, t: 0 })
    f(0)
    assert.ok(!said.some(c => c[0] === 'fillText' && c[1] === I18n.tr('build.dock')), z + ' no places: no dock')
    said.length = 0
    ov.draw(s, { rk: 2, t: 0 }, true)
    f(0)
    const { OX, OY } = s.built.frame,
      [x, y] = DOCK[z],
      top = said.findIndex(c => c[0] === 'moveTo' && c[1] === OX + (x - y) * 16 && c[2] === OY + (x + y) * 8)
    assert.ok(top >= 0, z + ' its diamond')
    const after = said.slice(top)
    const stroke = after.findIndex(c => c[0] === 'stroke')
    assert.ok(stroke > 0, z)
    assert.deepEqual(said.slice(0, top + stroke).findLast(c => c[0] === 'setLineDash')[1], [3, 2], z + ' dashed')
    assert.ok(after.some(c => c[0] === 'fillText' && c[1] === I18n.tr('build.dock')), z + ' named')
  }
  loadI18n('vi')
})

test('the default scene is as the fixture froze it (the dock draws nothing outside the builder)', () => {
  const fixture = json('scene-default.json')
  assert.deepStrictEqual(snapshotScene(), fixture.exports)
})
