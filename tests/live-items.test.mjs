// No movable definition is invisible (GĐ2 Task 6, fix round 1): the default layout with one more item of every movable
// definition on free lawn (the blocks built once, the smoking corner and the igloo, moved there instead; the counter
// pieces on a cabinet of their own), built once and adopted, then the live frame drawn (tests/scene-oplog.mjs
// recordScene, a December noon so the igloo stands). Every placed item draws at least one canvas call inside its
// screen box: what the walk draws for its node (or its flat entry), or, for what lies in the island's bake (a rock, a
// mushroom), what the bake draws for it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { recordScene, recordingCanvas } from './scene-oplog.mjs'
import { loadWeb } from './web.mjs'

const SCENE = { at: '2026-12-20T12:00:00', agents: 0, seed: 1, sleigh: false }
const PAD = 24 // px round the item's screen box (sprites' feet and shadows reach past their cells)
const CALL = /^(\w+)\((.*?)\)(?:\||$)/
// The points a call names, in its own coordinates.
function points(s) {
  const m = CALL.exec(s)
  if (!m) return []
  const a = m[2].replace(/cv\([^)]*\)|id\([^)]*\)/g, 'IMG').split(',').map(Number)
  switch (m[1]) {
    case 'fillRect': case 'rect': case 'strokeRect':
      return [[a[0], a[1]], [a[0] + a[2], a[1] + a[3]]]
    case 'moveTo': case 'lineTo': case 'arc': case 'ellipse':
      return [[a[0], a[1]]]
    case 'drawImage':
      return a.length === 3 ? [[a[1], a[2]]] : a.length === 5 ? [[a[1], a[2]], [a[1] + a[3], a[2] + a[4]]]
        : [[a[5], a[6]], [a[5] + a[7], a[6] + a[8]]]
    default:
      return []
  }
}
const apply = (m, [x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]

// one run of the scene per batch of pieces (the lawn of the medium default holds only so many: the Places of 07/12/2026
// reach 10 by 7 cells): each batch its own build and its placed items; every movable definition in one of them
const runs = []
let built = null, placed = [], defs = [], left = null, n = 0, patched = false
const drew = new Map() // item id -> [x, y] scene px of its calls
let cur = null, T = null
const tap = {
  wipe() {},
  put(s, m) {
    if (!cur || !T) return
    const list = drew.get(cur) || drew.set(cur, []).get(cur)
    // device px back to the scene's px (the walk's transform, k and its offset)
    for (const p of points(s)) {
      const [dx, dy] = apply(m, p)
      list.push([(dx - T[4]) / T[0], (dy - T[5]) / T[3]])
    }
  },
}

function afterLoad() {
  const { LayoutBuild } = loadWeb('layout-build')
  const { LayoutDefault } = loadWeb('layout-default')
  const { Catalog } = loadWeb('catalog')
  const S = loadWeb('office-scene')
  // (a later batch on the default with its pieces cleared, as Clear all leaves it: its buildings and lawn)
  const D0 = LayoutDefault.make(), D = left === null ? D0 : { ...D0, items: [] }
  const B0 = LayoutBuild.build(D)
  // (the shell's doors and hung pieces are movable from GĐ3 Task 8 but hang on a wall's edge, never on the lawn:
  // ShellPaint draws them, tests/shell-paint.test.mjs; the pantry's wall pieces stand on cells and stay here), and the
  // stairs lie in the island's bake with the floors (shell-paint-bake.js), drawn from the shell's flights; the restroom
  // (movable from GĐ3 Task 11) stands against a floor's edge, never on the lawn: it stays where the default has it
  // (tests/restroom-move.test.mjs moves it against another floor); the church and the big tree (movable from GĐ3 Task
  // 12, the tree a floor's piece) are moved by tests/church-item.test.mjs (the church's bake and lights on its site);
  // the lake and the mountain (movable from GĐ4b Task 4) lie in the island's bake, one of each on the default (their
  // max): tests/move-test.test.mjs draws them moved, tests/scenery-edit.test.mjs moves and places them; the falls
  // (movable from GĐ4b Task 5) pours in the island's life on a lake's lip at the sea, never on the lawn, one on the
  // default (its max): tests/move-test.test.mjs draws it moved, tests/falls-item.test.mjs places, moves and deletes it;
  // the small lake and mountain (GĐ4b Task 7) lie in the bake as the large ones (a lake's group, one lake, the
  // default's): tests/move-test.test.mjs draws them moved, tests/scenery-small.test.mjs places them; the reindeer item
  // (PO 01/12/2026) draws nothing of its own on the island, its reindeer grazing round it does: tests/reindeer-item
  const SELF = ['stairs', 'block.restroom', 'block.church', 'event.big-tree', 'scenery.lake.l', 'scenery.mountain.l',
    'scenery.lake.s', 'scenery.mountain.s', 'scenery.falls', 'event.reindeer']
  const first = left === null
  if (first)
    defs = Catalog.all().filter(d => d.movable && !SELF.includes(d.id) && !(d.layer === 'mount' && d.group !== 'pantry'))
  const todo = first ? defs : left
  left = []
  placed = []
  // free lawn: walkable cells, taken a footprint and a free row and column past it at a time (south and east: with
  // every piece's own, two pieces are a cell apart either way, as the ring all round kept them; it was two cells, and
  // the medium default's lawn has no room for 2 cells round the 58 pieces of 06/12/2026)
  const free = new Set(B0.legacy.LAWN_WALK)
  const cells = [...free].map(k => k.split(',').map(Number)).sort((p, q) => p[1] - q[1] || p[0] - q[0])
  const take = ([w, h]) => {
    for (const [x, y] of cells) {
      let ok = true
      for (let i = 0; i < w + 1 && ok; i++) for (let j = 0; j < h + 1 && ok; j++) ok = free.has(x + i + ',' + (y + j))
      if (!ok) continue
      for (let i = 0; i < w + 1; i++) for (let j = 0; j < h + 1; j++) free.delete(x + i + ',' + (y + j))
      return [x, y]
    }
    return null
  }
  const doc = structuredClone(D)
  // (the cabinet the top pieces stand on, the smoking corner and the igloo moved: the first batch's)
  const host = first ? { id: 'host.' + n++, d: 'pantry.cabinet' } : null
  if (host) {
    ;[host.x, host.y] = take([2, 1])
    doc.items.push(host)
    placed.push(host)
  }
  for (const d of todo) {
    if (d.id === 'pantry.cabinet' && first) continue
    const once = d.id === 'block.smoking' || d.id === 'igloo'
    let it
    if (d.layer === 'top') it = { id: 'top.' + n++, d: d.id, x: host.x, y: host.y, on: [host.id] }
    else {
      const at = take(d.size)
      if (!at) {
        // no room left on this lawn: the next batch's (on a fresh default); one that fits no empty lawn fails below
        left.push(d)
        continue
      }
      const was = once && doc.items.find(i => i.d === d.id)
      it = was || { id: 'it.' + n++, d: d.id }
      ;[it.x, it.y] = at
      if (!was) doc.items.push(it)
    }
    if (d.layer === 'top') doc.items.push(it)
    placed.push(it)
  }
  if (!first && placed.length === 0) throw new Error('no free lawn for ' + left.map(d => d.id).join(' '))
  // (built in winter: the snowman stands only in winter or during an event, R6; no event's pieces join the default)
  built = LayoutBuild.build(doc, { events: ['winter'] })
  S.adopt(built.legacy)
  runs.push({ built, placed })
  // what the walk draws for each node, and each flat entry, is its item's (wrapped once, for every batch's run)
  if (patched) return
  patched = true
  const { ClaudeOffice } = loadWeb('office')
  const walkNode = ClaudeOffice.prototype.walkNode
  ClaudeOffice.prototype.walkNode = function (node, i) {
    const g = this.walkState.G.ctx.getTransform()
    T = [g.a, g.b, g.c, g.d, g.e, g.f]
    cur = node.ref && node.ref.it ? node.ref.it.id : null
    try {
      return walkNode.call(this, node, i)
    } finally {
      cur = null
    }
  }
  const flat = ClaudeOffice.prototype.drawFlatItems
  ClaudeOffice.prototype.drawFlatItems = function (items) {
    const g = this.walkState.G.ctx.getTransform()
    T = [g.a, g.b, g.c, g.d, g.e, g.f]
    for (const e of items)
      if (e.flat && !e.tapped) {
        const f = e.f
        e.f = () => ((cur = e.node), f(), (cur = null))
        e.tapped = true
      }
    return flat.call(this, items)
  }
}

recordScene(SCENE, { afterLoad, steps: 4, tap })
while (left.length) recordScene(SCENE, { afterLoad, steps: 4, tap, again: true })

// An item's screen box in the scene's px: its footprint's corners on the lawn and on the floor, up its height.
function box(it, def) {
  const { PG, P } = loadWeb('office-scene')
  const [w, h] = def.size, hi = def.height + 30
  const pts = []
  for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]])
    for (const pr of [PG, P]) pts.push(pr(it.x + x, it.y + y, 0), pr(it.x + x, it.y + y, hi))
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1])
  return [Math.min(...xs) - PAD, Math.min(...ys) - PAD, Math.max(...xs) + PAD, Math.max(...ys) + PAD]
}
const inside = ([x0, y0, x1, y1], [x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1

// The island's bake for the low layer: the calls a rock's or a mushroom's cell adds to it.
function bakeCalls(built, island) {
  const { renderIsland } = loadWeb('sky-island')
  const { AssetsStage } = loadWeb('assets-stage')
  const out = []
  const make = document.createElement
  document.createElement = () => recordingCanvas(null, { wipe() {}, put: (s, m) => out.push([s, m]) })
  try {
    const env = { ...AssetsStage.envOf({ light: 'day' }), block: { W: 27, H: 14 } }
    renderIsland(island, built.frame, 1, env)
  } finally {
    document.createElement = make
  }
  return out
}

test('every movable definition has an item in the frame, and each draws inside its screen box', () => {
  assert.ok(defs.length >= 40, defs.length + ' movable definitions')
  const ids = new Set(runs.flatMap(r => r.placed.map(it => it.d)))
  for (const d of defs) assert.ok(ids.has(d.id), d.id + ' placed')
  for (const { built, placed } of runs) check(built, placed)
})

function check(built, placed) {
  assert.deepEqual(built.issues.filter(i => placed.some(p => p.id === i.id)), [], 'no placed item is refused')
  const low = placed.filter(it => built.byId.get(it.id).def.layer === 'low')
  let all = null, without = null
  if (low.length) {
    const keep = new Set(low.map(it => it.x + ',' + it.y))
    all = bakeCalls(built, built.island)
    const decor = built.island.decor.filter(d => !keep.has(d.x + ',' + d.y))
    without = new Set(bakeCalls(built, { ...built.island, decor }).map(([s, m]) => s + m))
  }
  for (const it of placed) {
    const def = built.byId.get(it.id).def, b = box(it, def)
    let pts
    if (def.layer === 'low') {
      // logical px at k 1, the frame's own projection: what this cell adds to the bake
      pts = all.filter(([s, m]) => !without.has(s + m)).flatMap(([s, m]) => points(s).map(p => apply(m, p)))
    } else pts = drew.get(it.id) || []
    assert.ok(pts.length > 0, `${it.d} (${it.id}) draws in the frame`)
    assert.ok(pts.some(p => inside(b, p)), `${it.d} (${it.id}) at ${it.x},${it.y} draws inside its box ${b}`)
  }
}
