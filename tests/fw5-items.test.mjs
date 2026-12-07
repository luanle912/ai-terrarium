// GĐ5 fix wave FW5, R4 (.superpowers/sdd/2026-11-24-island-builder-gd5-plan/po-fixwave.md, FW5; fw5-brief.md): every
// inventory piece's art sits on its own cells (the contact sheets, fw5-report.md). The misfits fixed:
//   - the double planter ("Plants", 2 x 2, three pots on three of its four cells) is split: the inventory offers its
//     three plants one to a cell (plant.fern, plant.grass, plant.tree), each with the old one's max; the old kind
//     stays in the catalogue (old documents load and draw it) but is offered no more (the default never had one)
//   - the bookshelf (1.2 tiles of art on a 2 x 1 footprint, straddling its cells) is offered as bookshelf.one: one
//     cell, its art moved 2 px back so it sits on that cell either way round; the old kind stays for old documents
//   - the island bar (B16: 3.5 x 0.95 tiles of art on the back row of a 4 x 2 footprint, its front row bare) is offered
//     as island-bar: 4 x 1, its art centred on its row, the seats on the row in front; the default's own
//     pantry.island stays as it is (the medium island bit-exact)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'

loadI18n('en')
globalThis.React ??= { createElement: () => null, Component: class {} }
globalThis.document ??= { documentElement: {} }
const { Catalog } = loadWeb('catalog')
for (const f of ['office', 'pantry', 'outdoor', 'blocks', 'scenery', 'event', 'build']) loadWeb('catalog-' + f)
const { EditInventory } = loadWeb('edit-inventory')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutOps } = loadWeb('layout-ops')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutRules } = loadWeb('layout-rules')
const { LayoutMigrate } = loadWeb('layout-migrate')
const { ItemPaint } = loadWeb('item-paint')
loadWeb('decor-furniture')
loadWeb('pantry-items')
const { CatalogNames } = loadWeb('catalog-names')

const DEFAULT = LayoutDefault.make()
const offered = () => EditInventory.groups({ doc: DEFAULT, events: [] }).flatMap(g => g.items.map(c => c.def.id))
const NEW = ['plant.fern', 'plant.grass', 'plant.tree', 'bookshelf.one', 'island-bar']
const OLD = ['plants', 'bookshelf', 'pantry.island']

test('the inventory offers the new pieces, not the old misfits', () => {
  const ids = offered()
  for (const d of NEW) assert.ok(ids.includes(d), d + ' offered')
  for (const d of OLD) assert.ok(!ids.includes(d), d + ' no longer offered')
  assert.ok(EditInventory.BUILD.includes('bookshelf.one') && !EditInventory.BUILD.includes('bookshelf'))
})

test('the plants: one plant a cell, each with the double planter\'s max and limit', () => {
  const old = Catalog.get('plants')
  for (const id of ['plant.fern', 'plant.grass', 'plant.tree']) {
    const d = Catalog.get(id)
    assert.deepEqual(d.size, [1, 1], id)
    assert.deepEqual(d.mask, ['#'], id)
    assert.equal(d.max, old.max, id)
    assert.equal(d.limit, 'plant', id)
    assert.equal(d.movable, true, id)
    assert.equal(typeof ItemPaint.get(id), 'function', id + ' painter')
    assert.notEqual(CatalogNames.name(id), 'catalog.' + id, id + ' name')
  }
})

test('the bookshelf: one cell, flipping as its mirror image', () => {
  const d = Catalog.get('bookshelf.one')
  assert.deepEqual(d.size, [1, 1])
  assert.equal(d.flip, 'mirror')
  assert.equal(d.max, Catalog.get('bookshelf').max)
  // its top's slots inside its cell
  for (const [x, y] of d.surface.slots) assert.ok(x > 0 && x < 1 && y > 0 && y < 1, `${x},${y}`)
  assert.equal(typeof ItemPaint.get('bookshelf.one'), 'function')
})

test('B16: the island bar: 4 x 1, its art centred on its row, its seats on the row in front', () => {
  const d = Catalog.get('island-bar'),
    old = Catalog.get('pantry.island')
  assert.deepEqual(d.size, [4, 1])
  assert.deepEqual(d.mask, ['####'])
  // the art (old.parts' 3.5 x 0.95) moved a quarter cell along x: the same margin both ends
  const [[x, y, w, h]] = d.parts
  assert.equal(x, (4 - old.parts[0][2]) / 2)
  assert.equal(x + w, 4 - x)
  assert.ok(y >= 0 && y + h <= 1)
  for (const s of d.spots) {
    assert.equal(s.tile[1], 1, 'a seat on the row in front')
    assert.equal(Math.floor(s.pt[0]), s.tile[0], 'its point in its cell')
    assert.ok(s.pt[1] >= 1 && s.pt[1] < 2)
  }
  for (const [sx, sy] of d.surface.slots) assert.ok(sx >= x && sx <= x + w && sy >= 0 && sy <= 1)
  assert.equal(typeof ItemPaint.get('island-bar'), 'function')
  assert.deepEqual(Catalog.problems().filter(p => p.startsWith('island-bar') || p.startsWith('plant.') ||
    p.startsWith('bookshelf.one')), [])
})

test('the old kinds still load: a document with plants, a bookshelf and the old bar is sound', () => {
  let doc = LayoutOps.reset(DEFAULT, 'blank')
  doc = LayoutOps.paintFloor(doc, [2, 2, 12, 10], { st: 'wood-light', c: 0, lv: 0 })
  doc = { ...doc, items: [...doc.items, { id: 'p1', d: 'plants', x: 3, y: 3 }, { id: 'b1', d: 'bookshelf', x: 6, y: 3 },
    { id: 'i1', d: 'pantry.island', x: 3, y: 7 }], nextId: Math.max(doc.nextId, 2) }
  const up = LayoutMigrate.up(doc)
  assert.ok(up.doc, JSON.stringify(up.problems || up))
  const built = LayoutBuild.build(up.doc, { own: true })
  for (const id of ['p1', 'b1', 'i1']) assert.ok(built.byId.get(id), id + ' built')
  assert.deepEqual(LayoutRules.check(up.doc, built, {}).filter(q => q.cls === 'reject'), [])
})

test('the new pieces go down on a floor', () => {
  let doc = LayoutOps.reset(DEFAULT, 'blank')
  doc = LayoutOps.paintFloor(doc, [2, 2, 12, 10], { st: 'wood-light', c: 0, lv: 0 })
  const at = { 'plant.fern': [3, 3], 'plant.grass': [4, 3], 'plant.tree': [5, 3], 'bookshelf.one': [7, 3],
    'island-bar': [3, 6] }
  for (const [d, [x, y]] of Object.entries(at)) doc = LayoutOps.addItem(doc, { d, x, y }).doc
  const built = LayoutBuild.build(doc, { own: true })
  assert.deepEqual(LayoutRules.check(doc, built, {}).filter(q => q.cls === 'reject'), [])
  // flipped too
  doc = LayoutOps.addItem(doc, { d: 'bookshelf.one', x: 9, y: 3, f: 1 }).doc
  doc = LayoutOps.addItem(doc, { d: 'island-bar', x: 9, y: 5, f: 1 }).doc
  const b2 = LayoutBuild.build(doc, { own: true })
  assert.deepEqual(LayoutRules.check(doc, b2, {}).filter(q => q.cls === 'reject'), [])
})

test('the default island keeps its own island bar, as it was', () => {
  const bar = DEFAULT.items.filter(it => it.d === 'pantry.island' || it.d === 'island-bar')
  assert.deepEqual(bar, [{ id: 'pantry.island', d: 'pantry.island', x: 22, y: 2, nudge: [-0.45, 0.4] }])
})

// ---- the hung pieces' ghost snaps to the wall pointed at (GĐ5 FW5) ----
const { EditPick } = loadWeb('edit-pick')

test('a hung piece points at the wall whose face is under the pointer, not the floor\'s edge behind it', () => {
  const built = LayoutBuild.build(DEFAULT, { own: true })
  const { OX, OY, LW, LH } = built.frame
  const view = { k: 2, OX, OY, LW, LH, cam: { z: 1.5, tx: -40, ty: 25 }, rect: { left: 10, top: 5, width: LW * 2 } }
  const sh = built.shell
  let tried = 0, floorWrong = 0
  for (const [d, side, cells] of [['wall.window-small', 'n', [[2, 0], [5, 0], [8, 0], [12, 0]]],
    ['clock', 'w', [[0, 3], [0, 5], [0, 10], [0, 12]]]]) {
    const m = Catalog.get(d).mount
    for (const [x, y] of cells) {
      const f = sh.edgeLv(x, y, side) >= 1 ? EditPick.FLOOR : 0
      // the middle of the edge, at heights over its band: its foot, its middle, its top
      for (const z of [m[0] + 2, (m[0] + m[1]) / 2, m[1] - 2]) {
        const [px, py] = side === 'n' ? [x + 0.5, y] : [x, y + 0.5]
        const [sx, sy] = EditPick.tileToScreen(px, py, z + f, view)
        const e = EditPick.screenToWallEdge(sx, sy, view, built, Catalog.get(d))
        assert.equal(e && e.e, `${x},${y},${side}`, `${d} at ${x},${y},${side}, ${z} px up`)
        const fl = EditPick.screenToEdge(sx, sy, view, EditPick.raisedOf(built))
        if (!fl || fl.e !== `${x},${y},${side}`) floorWrong++
        tried++
      }
    }
  }
  assert.ok(floorWrong > tried / 2, 'the floor\'s edge under the pointer was elsewhere (the bug)')
})

// ---- FW5 fix round 1 (review F2): the one-cell bookshelf's and the island bar's painters make no kit a frame ----
// A canvas that keeps each painting call's points where they land (its translate applied), and the translate itself.
function recorder() {
  const out = [], T = [0, 0]
  const ctx = {
    fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1,
    translate(x, y) { T[0] += x; T[1] += y },
    save() {}, restore() {}, beginPath() {}, closePath() {}, fill() { out.push(['fill', this.fillStyle]) },
    stroke() { out.push(['stroke', this.strokeStyle]) },
    moveTo(x, y) { out.push(['m', x + T[0], y + T[1]]) }, lineTo(x, y) { out.push(['l', x + T[0], y + T[1]]) },
    fillRect(x, y, w, h) { out.push(['r', x + T[0], y + T[1], w, h, this.fillStyle]) },
    arc(x, y, r) { out.push(['a', x + T[0], y + T[1], r]) }, ellipse(x, y, a, b) { out.push(['e', x + T[0], y + T[1], a, b]) },
    createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }),
    setLineDash() {}, rect(x, y, w, h) { out.push(['rc', x + T[0], y + T[1], w, h]) }, clip() {},
  }
  return { ctx, out, T }
}
// a painter's K (office-draw-paint.js Painted): its kits made once, counted
function fakeK(ctx, ox, oy, made) {
  const { kit } = loadWeb('decor-kit'), { PantryItems } = loadWeb('pantry-items')
  let k = null, pk = null
  return {
    ctx, ox, oy,
    get kit() { return k || (made.n++, (k = kit(ctx, ox, oy))) },
    get pantryKit() { return pk || (made.n++, (pk = PantryItems.kit(ctx, ox, oy))) },
  }
}

test('F2: bookshelf.one and island-bar draw through their K\'s own kit, moved by a translate, the same pixels', () => {
  const { kit } = loadWeb('decor-kit'), { PantryItems } = loadWeb('pantry-items'), { OfficeDecor } = loadWeb('office-decor')
  const ox = 100, oy = 80, inst = { id: '', x: 0, y: 0, flip: false, nudge: [0, 0] }, st = { df: 1 }
  // what each drew before (a kit of its own at the moved origin)
  const want = {
    'bookshelf.one': () => { const r = recorder(); OfficeDecor.F.bookshelf(kit(r.ctx, ox - 2, oy - 1), 0); return r.out },
    'island-bar': () => {
      const r = recorder(), it = PantryItems.I.island, k = PantryItems.kit(r.ctx, ox + 4, oy + 2)
      k.shadow(0, 0, it.size[0], it.size[1], 0.22)
      it.draw(k, 0, { night: false, use: 0, c: 0 })
      return r.out
    },
  }
  for (const id of ['bookshelf.one', 'island-bar']) {
    const r = recorder(), made = { n: 0 }, K = fakeK(r.ctx, ox, oy, made)
    for (let i = 0; i < 3; i++) {
      r.out.length = 0
      ItemPaint.get(id)(K, inst, 0, st)
      assert.deepEqual(r.T, [0, 0], id + ': the translate undone')
    }
    assert.equal(made.n, 1, id + ': one kit, made by K once, not one a draw')
    assert.deepEqual(r.out, want[id](), id + ': the same points as before')
  }
})
