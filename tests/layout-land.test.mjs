// Off-land paths and flowers in documents saved before surface.land (GĐ4a fix wave, after 316bbc4; the ruling in the
// ledger "Off-island bug"): LayoutLand.off(doc) is the land the rule reads (web/layout-rules-shell.js offLand), cell
// for cell (since GĐ4b Task 3 by the document's scenery items over its size's bare land, off(size)); LayoutMigrate drops a saved document's path tiles and flowers off its size's land (a run cut round them),
// so no user is stuck with planks in the sky and a disabled Done; and the build never draws such a cell (the
// document handed straight to the build: the bake skips the tile, the land's decor leaves the flower out).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadWeb } from './web.mjs'
import { oldBlank } from './gd4a-docs.mjs'

globalThis.React ??= { createElement: () => null, Component: class {} }
const nop = new Proxy(function () {}, {
  get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'data' ? new Uint8ClampedArray(4) : nop),
  apply: () => nop,
  set: () => true,
})
globalThis.document ??= {
  documentElement: {},
  addEventListener() {},
  createElement: () => ({ width: 0, height: 0, getContext: () => nop }),
}

const { LayoutLand } = loadWeb('layout-land')
const { LayoutMigrate } = loadWeb('layout-migrate')
const { LayoutSchema } = loadWeb('layout-schema')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutRules } = loadWeb('layout-rules')

const OFF = JSON.parse(readFileSync(new URL('./fixtures/offisland-s.json', import.meta.url), 'utf8'))
// each size: the bare island, GĐ4a's blank one (its lake, mountain and falls where that land had them), the default
const docsOf = size => [LayoutDefault.blank(size), oldBlank(size), ...(size === 'm' ? [LayoutDefault.make()] : [])]

test('LayoutLand.off(doc) is the cells surface.land refuses, on every size; off(size) the bare land', () => {
  for (const size of ['s', 'm', 'l'])
    for (const doc of docsOf(size)) {
      const { minX, maxX, minY, maxY } = LayoutBuild.build(doc, { own: true }).island.bounds,
        cover = []
      for (let y = minY - 2; y < maxY + 2; y++)
        for (let x = minX - 2; x < maxX + 2; x++) cover.push({ x, y, k: 'flower' })
      const d2 = { ...doc, cover }, B = LayoutBuild.build(d2, { own: true })
      const rule = new Set(LayoutRules.check(d2, B).find(q => q.code === 'surface.land').cells.map(c => c + ''))
      const off = LayoutLand.off(doc), at = `${size} ${doc.items.length} items`
      assert.equal(off, LayoutLand.off({ ...doc }), at + ': made once for its scenery')
      const wrong = cover.filter(c => off(c.x, c.y) !== rule.has(c.x + ',' + c.y))
      assert.deepEqual(wrong, [], at)
      if (!doc.items.length) assert.equal(off, LayoutLand.off(size), at + ': no scenery, the bare land')
    }
})

test('clean: a run cut round its off-land cells (the later pieces fresh ids), off-land flowers dropped', () => {
  const off = LayoutLand.off(LayoutDefault.make())
  // a run along y = 7 from the lawn west past the shore into the sky
  let x0 = 5
  while (!off(x0 - 1, 7)) x0--
  const doc = {
    ...LayoutDefault.make(),
    paths: [...LayoutDefault.make().paths, { id: 'r', k: 'tiles', y: 7, x: x0 - 3, n: 6, st: 'wood' }],
    cover: [{ x: x0 - 2, y: 7, k: 'flower' }, { x: x0 + 1, y: 7, k: 'flower' }],
    nextId: 9,
  }
  const c = LayoutLand.clean(doc)
  const run = c.paths.filter(p => p.k === 'tiles')
  assert.deepEqual(run, [{ id: 'r', k: 'tiles', y: 7, x: x0, n: 3, st: 'wood' }])
  assert.deepEqual(c.cover, [{ x: x0 + 1, y: 7, k: 'flower' }])
  assert.equal(c.nextId, 9)
  assert.equal(LayoutLand.clean(c), c, 'clean already: the same doc')
  const D = LayoutDefault.make()
  assert.equal(LayoutLand.clean(D), D, 'the default: nothing off its land')
  // a run with land, sky, land: two pieces, the second a fresh id past nextId
  const cut = []
  for (let x = -40; x < 60 && !cut.length; x++)
    if (!off(x, 2) && off(x + 1, 2) && !off(x + 2, 2)) cut.push(x)
  if (cut.length) {
    const d = { ...oldBlank('m'), paths: [{ id: 'q', k: 'tiles', y: 2, x: cut[0], n: 3, st: 'stone' }], nextId: 4 }
    const p = LayoutLand.clean(d).paths
    assert.deepEqual(p.map(q => [q.x, q.n]), [[cut[0], 1], [cut[0] + 2, 1]])
    assert.equal(p[0].id, 'q')
    assert.notEqual(p[1].id, 'q')
  }
})

test('the small-island draft that ran off the land: migrated, it builds with no reject and Done is on', () => {
  const B0 = LayoutBuild.build(OFF, { own: true })
  assert.ok(LayoutRules.check(OFF, B0).some(q => q.code === 'surface.land'), 'as saved: refused')
  const m = LayoutMigrate.up(OFF)
  assert.equal(m.from, 1)
  const c = LayoutSchema.clean(m.doc)
  assert.ok(c.ok)
  const B = LayoutBuild.build(c.doc, { own: true })
  const open = LayoutRules.check(c.doc, B).filter(q => q.cls === 'reject' || q.cls === 'pending')
  assert.deepEqual(open, [], 'Done on')
  const off = LayoutLand.off(c.doc)
  for (const p of c.doc.paths.filter(p => p.k === 'tiles'))
    for (let x = p.x; x < p.x + p.n; x++) assert.ok(!off(x, p.y), `${x},${p.y}`)
  // what was on the land is kept: every tile on the land in the saved draft is still there
  const tiles = d => new Set(d.paths.filter(p => p.k === 'tiles').flatMap(p =>
    Array.from({ length: p.n }, (_, i) => `${p.x + i},${p.y},${p.st}`)))
  const kept = tiles(c.doc), was = [...tiles(OFF)].filter(k => !off(+k.split(',')[0], +k.split(',')[1]))
  assert.deepEqual([...kept].sort(), was.sort())
  assert.equal(new Set(c.doc.paths.map(p => p.id)).size, c.doc.paths.length, 'ids unique')
})

test('the build draws no path tile or flower off the land (a document handed straight to it)', () => {
  const { bake } = loadWeb('shell-paint-bake')
  const { BuildArt } = loadWeb('build-art')
  const B = LayoutBuild.build(OFF, { own: true })
  const off = LayoutLand.off(OFF)
  const drawn = []
  const was = BuildArt.pathTile
  BuildArt.pathTile = (ctx, P, x, y) => drawn.push([x, y])
  try {
    const sp = loadWeb('shell-paint').ShellPaint
    bake(nop, (x, y, z = 0) => [x, y - z], B, sp.plan(B), loadWeb('office-scene').THEMES.day,
      { of: () => null }, 1, 0)
  } catch (e) {
    // (the floor's painters may want more of a page than node has: only the tiles drawn before that count)
  } finally {
    BuildArt.pathTile = was
  }
  assert.ok(drawn.length > 0, 'the tiles on the land drawn')
  assert.deepEqual(drawn.filter(([x, y]) => off(x, y)), [], 'none off the land')
  const flowers = { ...OFF, cover: [{ x: -30, y: 2, k: 'flower' }, { x: 15, y: 0, k: 'flower' }] }
  const decor = LayoutBuild.build(flowers, { own: true }).island.decor.filter(d => d.kind === 'flower')
  assert.deepEqual(decor.map(d => [d.x, d.y]).filter(([x, y]) => off(x, y)), [])
})
