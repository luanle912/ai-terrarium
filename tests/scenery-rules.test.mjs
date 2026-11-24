// GĐ4b Task 3 (docs/plans/2026-11-24-island-builder-gd4b-plan.md, Q4, Q5, Q7, Q8): the big scenery's rules
// (web/layout-rules-scenery.js), run by LayoutRules.check() and fits() and by the server's checker alike:
// scenery.clear, fit.shadow, pavilion.stones, pavilion.one (reject); lake.spill, falls.shore, chair.water (pending);
// a lake's ghost beside a floor says floor.margin at once. The default and the bare islands pass every one.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { loadWeb } from './web.mjs'

const require = createRequire(import.meta.url)
const { createChecker } = require('../lib/layout-check.js')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutRules } = loadWeb('layout-rules')
const { LayoutRulesScenery } = loadWeb('layout-rules-scenery')
const { LayoutOps } = loadWeb('layout-ops')
const { SceneryStamp } = loadWeb('scenery-stamp')
const { BuildGrid } = loadWeb('build-grid')
const { IslandLand } = loadWeb('island-land')
const { stonesOf } = loadWeb('island-lake')

const OWN = { own: true }
const build = doc => LayoutBuild.build(doc, OWN)
const check = doc => LayoutRules.check(doc, build(doc))
const fits = (doc, cand) => LayoutRules.fits(build(doc), { f: 0, ...cand })
const codes = (list, id) => list.filter(q => id === undefined || q.id === id).map(q => q.code)
// (a second lake or pavilion was over its definition's max, 1 until phase 4b's Task 8: limit.item, not looked at here)
const open = list => list.filter(q => (q.cls === 'reject' || q.cls === 'pending') && q.code !== 'limit.item')
const add = (doc, ...items) => ({ ...doc, items: [...doc.items, ...items] })
const L = () => LayoutDefault.blank('l')
const lake = (id, x, y) => ({ id, d: 'scenery.lake.l', x, y })
const mountain = (id, x, y) => ({ id, d: 'scenery.mountain.l', x, y })
const LAND_L = IslandLand.landOf('l').cells

test('the scenery codes and their classes, in LayoutRules.RULES too', () => {
  assert.deepEqual(LayoutRulesScenery.RULES, {
    'scenery.clear': 'reject',
    'fit.shadow': 'reject',
    'pavilion.stones': 'reject',
    'pavilion.one': 'reject',
    'lake.spill': 'pending',
    'falls.shore': 'pending',
    'chair.water': 'pending',
  })
  for (const [c, cls] of Object.entries(LayoutRulesScenery.RULES)) assert.equal(LayoutRules.RULES[c], cls, c)
})

test('the default (the event on or off) and the bare islands pass every rule; the default\'s ghosts in place too', () => {
  for (const events of [[], ['christmas']]) {
    const D = LayoutDefault.make(), B = LayoutBuild.build(D, { events })
    assert.deepEqual(open(LayoutRules.check(D, B)), [], events.join())
    for (const it of D.items.filter(it => /^scenery\.|^pavilion$|^fishing-chair$/.test(it.d)))
      assert.deepEqual(open(LayoutRules.fits(B, { id: it.id, d: it.d, x: it.x, y: it.y, f: 0 })), [], it.id)
  }
  for (const z of ['s', 'm', 'l']) assert.deepEqual(open(check(LayoutDefault.blank(z))), [], z)
})

test('a second lake over the first: scenery.clear (US-L1), in check() and under the mouse', () => {
  const doc = add(L(), lake('a', 12, 0), lake('b', 14, 2))
  const out = check(doc)
  assert.deepEqual(codes(out, 'a'), [], 'the first stands')
  const b = out.find(q => q.id === 'b' && q.code === 'scenery.clear')
  assert.ok(b && b.cls === 'reject', JSON.stringify(out))
  assert.deepEqual(b.args.with, ['a'])
  assert.deepEqual(codes(open(fits(add(L(), lake('a', 12, 0)), { d: 'scenery.lake.l', x: 14, y: 2 }))),
    ['scenery.clear'])
  // apart: both stand
  assert.deepEqual(open(check(add(L(), lake('a', 12, 0), lake('b', 12, 14)))), [])
  // (GĐ4b Task 8: the large island holds four lakes, two of them large ones and more: nothing over a limit)
  assert.deepEqual(codes(check(add(L(), lake('a', 12, 0), lake('b', 12, 14)))).filter(c => /^limit\./.test(c)), [],
    'two lakes on the large island (cap 4)')
})

test('a lake on a floor is refused; one beside a floor says floor.margin under the mouse at once', () => {
  // the lake at (12, 0) holds (12, 5) and not (11, 5)
  const on = LayoutOps.paintFloor(L(), [14, 5, 16, 6], { st: 'wood-light', lv: 0 }),
    by = LayoutOps.paintFloor(L(), [11, 5, 12, 6], { st: 'wood-light', lv: 0 })
  assert.ok(codes(check(add(on, lake('a', 12, 0))), 'a').includes('scenery.clear'))
  assert.ok(codes(fits(on, { d: 'scenery.lake.l', x: 12, y: 0 })).includes('scenery.clear'))
  const g = fits(by, { d: 'scenery.lake.l', x: 12, y: 0 })
  assert.deepEqual(codes(g), ['floor.margin'])
  assert.deepEqual(g[0].cells, [[11, 5]])
  assert.equal(g[0].cls, 'reject')
  // placed anyway, the floor is at fault (the shell's floor.margin)
  assert.ok(codes(check(add(by, lake('a', 12, 0)))).includes('floor.margin'))
})

test("a lake on the size's landing is refused", () => {
  const g = fits(L(), { d: 'scenery.lake.l', x: -9, y: 2 })
  const q = g.find(q => q.code === 'scenery.clear')
  // (the landing: the boat dock since GĐ5 Task 1, [-7, 7] on the large island; [-4, 7] before; fit.dock names it too)
  assert.ok(q && q.cells.some(([x, y]) => x === -7 && y === 7), JSON.stringify(g))
  assert.ok(g.some(q => q.code === 'fit.dock'), JSON.stringify(g))
  assert.ok(codes(check(add(L(), lake('a', -9, 2))), 'a').includes('scenery.clear'))
})

test("a mountain's shadow: nothing may stand there, neither under a mountain put down nor a tree put in", () => {
  const S = SceneryStamp.of('scenery.mountain.l'),
    [dx, dy] = S.clear.find(([a, b]) => LAND_L.has(8 + a + ',' + (-10 + b))),
    tree = { id: 't', d: 'tree', x: 8 + dx, y: -10 + dy }
  // a mountain whose shadow covers a tree
  const out = check(add(L(), tree, mountain('m', 8, -10)))
  assert.ok(codes(out, 'm').includes('fit.shadow'), JSON.stringify(out))
  assert.equal(out.find(q => q.code === 'fit.shadow').cls, 'reject')
  assert.ok(codes(fits(add(L(), tree), { d: 'scenery.mountain.l', x: 8, y: -10 })).includes('fit.shadow'))
  // a tree into the shadow
  const g = fits(add(L(), mountain('m', 8, -10)), { d: 'tree', x: tree.x, y: tree.y })
  assert.deepEqual(codes(g), ['fit.shadow'])
  assert.deepEqual(g[0].args, { with: 'm' })
  // a shadow cell people still walk (Q13): people only, never a piece (the GĐ4b fix wave, M2: the rock is drawn
  // under every sprite, so a tree there would stand over it); the mountain's own check names the piece
  const [wx, wy] = S.walkable[0]
  for (const d of ['tree', 'bench', 'lamp']) {
    const w = fits(add(L(), mountain('m', 8, -10)), { d, x: 8 + wx, y: -10 + wy })
    assert.deepEqual(codes(open(w)), ['fit.shadow'], d)
    assert.deepEqual(w.find(q => q.code === 'fit.shadow').args, { with: 'm' })
    const on = check(add(L(), { id: 'p', d, x: 8 + wx, y: -10 + wy }, mountain('m', 8, -10)))
    const q = on.find(q => q.code === 'fit.shadow')
    assert.ok(q && q.id === 'm' && q.cls === 'reject', d + ' ' + JSON.stringify(on))
    assert.deepEqual(q.args, { with: ['p'], ds: [d] })
  }
  assert.ok(build(add(L(), mountain('m', 8, -10))).grid.has(8 + wx + ',' + (-10 + wy), BuildGrid.PERSON), 'walked')
  // the mountain alone, its shadow on the bare lawn: fine
  assert.deepEqual(open(check(add(L(), mountain('m', 8, -10)))), [])
})

test('a lake meeting the sea with no falls spills (pending); a falls on its edge mends it', () => {
  const doc = add(L(), lake('lake', 31, 20))
  const out = check(doc)
  assert.deepEqual(codes(open(out)), ['lake.spill'])
  assert.equal(out.find(q => q.code === 'lake.spill').cls, 'pending')
  assert.deepEqual(open(fits(L(), { d: 'scenery.lake.l', x: 31, y: 20 })), [], 'not under the mouse: falls come after')
  const mended = add(doc, { id: 'falls', d: 'scenery.falls', x: 44, y: 32 })
  assert.deepEqual(open(check(mended)), [])
  assert.deepEqual(build(mended).island.falls, [{ id: 'falls', x: 44, y: 32 }])
})

test('a falls in the grass: falls.shore (pending, its ghost red), not built', () => {
  const doc = add(L(), { id: 'f', d: 'scenery.falls', x: 20, y: 5 })
  const out = check(doc)
  assert.deepEqual(codes(open(out)), ['falls.shore'])
  assert.equal(out[0].cls, 'pending')
  assert.deepEqual(codes(fits(L(), { d: 'scenery.falls', x: 20, y: 5 })), ['falls.shore'])
  assert.deepEqual(build(doc).island.falls, [])
  // on a lake's water but not over the sea: the same
  const inner = add(L(), lake('lake', 12, 0), { id: 'f', d: 'scenery.falls', x: 18, y: 6 })
  assert.deepEqual(codes(open(check(inner)), 'f'), ['falls.shore'])
})

test('a pavilion by the bank: pavilion.stones; a second one on the lake: pavilion.one', () => {
  const D = LayoutDefault.make(),
    moved = { ...D, items: D.items.map(it => (it.id === 'pavilion' ? { ...it, x: 33, y: 17 } : it)) }
  assert.ok(codes(check(moved), 'pavilion').includes('pavilion.stones'))
  assert.ok(codes(fits(D, { id: 'pavilion', d: 'pavilion', x: 33, y: 17 })).includes('pavilion.stones'))
  // a second place on the default lake a pavilion's stones would reach the shore from, its 3 x 3 water
  const I = build(D).island, W = I.lakes[0].cells,
    water = (x, y) => [-1, 0, 1].every(a => [-1, 0, 1].every(b => W.has(x + a + ',' + (y + b))))
  const spot = [...W].map(k => k.split(',').map(Number)).find(([x, y]) =>
    water(x, y) && Math.abs(x - 35) + Math.abs(y - 23) > 3 && stonesOf(W, { x, y }, I.lakes[0].baths) &&
    !I.pavilions[0].path.some(p => p.x === x && p.y === y))
  assert.ok(spot)
  const two = add(D, { id: 'pav2', d: 'pavilion', x: spot[0], y: spot[1] })
  assert.deepEqual(codes(open(check(two))), ['pavilion.one'])
  assert.equal(check(two).find(q => q.code === 'pavilion.one').id, 'pav2')
  assert.deepEqual(codes(open(fits(D, { d: 'pavilion', x: spot[0], y: spot[1] }))), ['pavilion.one'])
  // the build stands the first one only
  assert.deepEqual(build(two).island.pavilions.map(p => p.id), ['pavilion'])
})

test('a fishing chair facing the grass: chair.water (pending, its ghost red)', () => {
  const out = check(add(L(), { id: 'c', d: 'fishing-chair', x: 20, y: 5 }))
  assert.deepEqual(codes(open(out)), ['chair.water'])
  assert.equal(out.find(q => q.code === 'chair.water').cls, 'pending')
  assert.deepEqual(codes(fits(L(), { d: 'fishing-chair', x: 20, y: 5 })), ['chair.water'])
  // the default's (hidden) faces its lake
  assert.deepEqual(codes(check(LayoutDefault.make()), 'fish'), [])
})

test("the server's checker says the same codes", async () => {
  const docs = [
    add(L(), lake('a', 12, 0), lake('b', 14, 2)),
    add(L(), lake('lake', 31, 20), { id: 'f', d: 'scenery.falls', x: 20, y: 5 }, { id: 'c', d: 'fishing-chair', x: 20, y: 6 }),
    add(L(), { id: 't', d: 'tree', x: 8 + 11, y: -10 + 1 }, mountain('m', 8, -10)),
  ]
  const c = createChecker()
  try {
    for (const doc of docs) {
      const here = LayoutRules.check(doc, LayoutBuild.build(doc, { events: [], own: true }), { before: null })
      assert.ok(open(here).length > 0)
      assert.deepEqual(await c.check(doc), JSON.parse(JSON.stringify(here)))
    }
  } finally {
    c.close()
  }
})

// GĐ5 Task 11 (g2, GĐ4b US audit): a lake partly off the island, nothing else in its way, says so in plain words
test('g2: a lake partly off the island, nothing else under it: scenery.clear args.off, "rules.scenery.off"', () => {
  const { EditText } = loadWeb('edit-text')
  const { I18n } = loadWeb('i18n')
  const clearOf = (doc, x, y) => fits(doc, { d: 'scenery.lake.l', x, y }).find(q => q.code === 'scenery.clear')
  let at = null
  for (let y = -16; y < 30 && !at; y++)
    for (let x = -16; x < 30 && !at; x++) {
      const q = clearOf(L(), x, y)
      if (q && q.cells.length && q.cells.every(([a, b]) => !LAND_L.has(a + ',' + b))) at = { x, y, q }
    }
  assert.ok(at, 'a place where the lake only hangs off the island')
  assert.deepEqual(at.q.args, { off: true })
  // in check() too
  const placed = check(add(L(), lake('a', at.x, at.y))).find(q => q.id === 'a' && q.code === 'scenery.clear')
  assert.deepEqual(placed.args, { off: true })
  I18n.setLang('en', { persist: false })
  assert.equal(EditText.issue(at.q), I18n.tr('rules.scenery.off'))
  assert.match(EditText.issue(at.q), /island's edge/)
  for (const lang of I18n.CODES) {
    const t = loadWeb('i18n/' + lang).default
    assert.ok(t['rules.scenery.off'] && t['rules.scenery.off'] !== t['rules.scenery.clear'], lang)
  }
  // off the island and on a piece too (a tree on its part on land): the general words, no off
  const { Catalog } = loadWeb('catalog')
  const mask = Catalog.get('scenery.lake.l').mask
  let tree = null
  for (let dy = 0; dy < mask.length && !tree; dy++)
    for (let dx = 0; dx < mask[dy].length && !tree; dx++)
      if (mask[dy][dx] !== '.' && LAND_L.has(at.x + dx + ',' + (at.y + dy)))
        tree = { id: 't', d: 'tree', x: at.x + dx, y: at.y + dy }
  const q = clearOf(add(L(), tree), at.x, at.y)
  assert.deepEqual(q.args, { with: ['t'] })
  assert.equal(EditText.issue(q), I18n.tr('rules.scenery.clear'))
})
