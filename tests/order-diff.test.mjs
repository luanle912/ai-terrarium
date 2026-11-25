// Phase 2 draws by the draw graph (web/build-order.js, web/office-draw-walk.js) where phase 1 drew a strip behind the
// walls, the walls, the floor and a list merged by depth. The twelve scenes of the op-log (tests/scene-oplog.mjs), each
// cut into units (tests/order-diff.mjs), must differ from phase 1's (tests/fixtures/oplog-gd1.json) only in the ways
// tests/fixtures/order-diff.json lists:
//   every unit phase 1 drew in its strip or its merged list is drawn now, the same calls, as a node or actor of the
//   walk (or the flat pass), and nothing else is;
//   floor-before-walls: the floor comes before the walls, which are cut into strips, each drawing phase 1's wall
//   pieces in its own screen columns: together the very calls phase 1's walls made;
//   rim-repaint: the floor cells in front of the walls are left out of it, and each strip's first rim draws them after
//   the strip: the floor and the rims together make the very calls phase 1's floor made (rims: the rims that do);
//   free: two nodes the graph does not order, drawn the other way round (listed by scene);
//   moves: an actor (a person, a dog, an entry of the frame) between other nodes than before (listed by scene).
// Since GĐ3 Task 7 the floor, the plinth and the stairs are baked into the island's image (ShellPaint.bake) and the
// rims stamp it back: 'pre' (the image stamped, the plinth gone from it) and the floor-and-rims set of calls are no
// longer phase 1's by design (tools/fixtures/golden-ruled-gd3.json pins what that does to the picture); every other
// comparison stands.
// `UPDATE_ORDER_DIFF=1 node --test tests/order-diff.test.mjs` writes the lists again; look at the golden diff images of
// what changed first (tools/README.md, "GĐ2: thứ tự chen của nhân vật").
// Ruled by the PO (GĐ5 R8 fix round 1, 2026-11-25): the default's EXIT door was moved onto its opening (its leaf, its
// mat, its sign and its wreath half an edge along the left wall), so the strips no longer draw phase 1's very calls:
// order-diff.json's ruled.walls holds each scene's set of strip calls as drawn since (hashed as phase 1's is), and a
// scene's strips must draw that set or phase 1's; ruled.units the units it draws otherwise (the Christmas wreath on
// the door's leaf: phase 1's entry not drawn, one a little deeper drawn instead), by scene, which may differ so and no
// other. `UPDATE_ORDER_RULED=1` writes both again (golden's base-m diff, only in the EXIT door's box, first:
// hung-report.md).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

import { SCENES, sceneName } from './scene-oplog.mjs'
import { unitsInWorker } from './order-diff.mjs'
import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'

const GD1 = JSON.parse(readFileSync(new URL('./fixtures/oplog-gd1.json', import.meta.url), 'utf8')).scenes
const FILE = new URL('./fixtures/order-diff.json', import.meta.url)
const RULED = JSON.parse(readFileSync(FILE, 'utf8')).ruled || { why: '', walls: {}, units: {} }
const UNIT = /^phase 1's \S+ \(\d+ calls\) is not drawn$|^\S+ draws what phase 1 did not$/

// The draw graph of each scene's build, to tell a free pair from a bound one.
loadI18n('vi')
globalThis.React ??= { createElement: () => null }
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { BuildOrder } = loadWeb('build-order')
const builds = {}
const buildOf = s => {
  const key = s.at.startsWith('2026-12') ? 'christmas' : 'default'
  builds[key] ??= LayoutBuild.build(LayoutDefault.make(), { events: key === 'christmas' ? ['christmas'] : [] })
  return builds[key]
}
const rootOf = n => (n.host ? rootOf(n.host) : n)

// A wall strip's calls inside its clip (web/office-draw-walls.js: save, setTransform, beginPath, rect, clip,
// setTransform ... restore) and a rim's inside its (save, beginPath, moveTo, 3 lineTo, closePath, clip ... restore).
const STRIP = [6, 1],
  RIM = [8, 1]
const callsOf = (s, [a, b]) => {
  const out = []
  for (let k = a * 6; k < s.length - b * 6; k += 6) out.push(s.slice(k, k + 6))
  return out
}
const STRUCT = new Set(['pre', 'floor', 'post', 'walls', 'mat'])
const isWall = l => /^n:(wall|door):/.test(l)

// What one scene's units say against phase 1's: problems (each a string) and the lists order-diff.json pins.
function compare(s, now) {
  const was = GD1[sceneName(s)],
    problems = [],
    { units, calls } = now
  const byLabel = l => units.filter(u => u[0] === l)
  for (const l of ['post']) {
    const a = was.units.filter(u => u[0] === l),
      b = byLabel(l)
    if (JSON.stringify(a.map(u => u.slice(1))) !== JSON.stringify(b.map(u => u.slice(1)))) problems.push(l + ' differs')
  }
  const floorAt = units.findIndex(u => u[0] === 'floor'),
    setHash = set => createHash('sha256').update([...set].sort().join('')).digest('hex').slice(0, 16)
  if (floorAt < 0 || units.findIndex(u => isWall(u[0])) < floorAt) problems.push('a wall strip before the floor')
  // the strips: together the calls phase 1's walls made (its mat with them)
  const walls = new Set()
  units.forEach((u, i) => isWall(u[0]) && callsOf(calls[i], STRIP).forEach(c => walls.add(c)))
  const wallSet = setHash(walls),
    ruledUnits = new Set((!process.env.UPDATE_ORDER_RULED && (RULED.units || {})[sceneName(s)]) || [])
  if (wallSet !== was.wallSet && wallSet !== RULED.walls[sceneName(s)])
    problems.push(`the strips draw ${walls.size} distinct calls, phase 1's ${was.wallCalls}`)
  // the floor and the rims: together the calls phase 1's floor made
  const floor = new Set(),
    rims = []
  units.forEach((u, i) => u[0] === 'floor' && callsOf(calls[i], [0, 0]).forEach(c => floor.add(c)))
  units.forEach((u, i) => {
    if (!u[0].startsWith('n:rim:')) return
    rims.push(u[0].slice(2))
    callsOf(calls[i], RIM).forEach(c => floor.add(c))
  })
  // (the floor and the rims: baked since GĐ3 Task 7, header)
  // every other unit of phase 1's matched with one of today's by what it draws
  const pieces = units.map((u, i) => ({ label: u[0], hash: u[1], i })).filter(p => !STRUCT.has(p.label))
  const byHash = new Map()
  for (const p of pieces)
    if (!isWall(p.label) && !p.label.startsWith('n:rim:')) byHash.set(p.hash, [...(byHash.get(p.hash) || []), p])
  const old = []
  was.units.forEach((u, j) => {
    if (STRUCT.has(u[0])) return
    const list = byHash.get(u[1])
    if (!list || !list.length) return problems.push(`phase 1's ${u[0]} (${u[2]} calls) is not drawn`)
    const p = list.shift()
    p.old = j
    old.push(p)
  })
  for (const list of byHash.values()) for (const p of list) problems.push(`${p.label} draws what phase 1 did not`)
  // the order: node pairs drawn the other way round, and actors between other nodes
  const nodes = old.filter(p => p.label.startsWith('n:')),
    built = buildOf(s),
    byId = new Map(built.draw.nodes.map(n => [n.id, n])),
    free = [],
    bound = []
  for (const a of nodes)
    for (const b of nodes)
      if (a.old < b.old && a.i > b.i) {
        const A = rootOf(byId.get(a.label.slice(2))),
          B = rootOf(byId.get(b.label.slice(2)))
        // drawn the other way round: the graph orders them so (B before A), or leaves them free
        if (A !== B && BuildOrder.precedes(A, B)) problems.push(`${a.label} / ${b.label}: the walk breaks the graph`)
        ;(A !== B && BuildOrder.precedes(B, A) ? bound : free).push(b.label.slice(2) + ' < ' + a.label.slice(2))
      }
  const near = (list, key, p) => {
    const sorted = list.slice().sort((x, y) => x[key] - y[key]),
      k = sorted.indexOf(p)
    let a = k - 1,
      b = k + 1
    while (a >= 0 && !sorted[a].label.startsWith('n:')) a--
    while (b < sorted.length && !sorted[b].label.startsWith('n:')) b++
    return [sorted[a]?.label.slice(2) ?? '^', sorted[b]?.label.slice(2) ?? '$']
  }
  const moves = []
  for (const p of old) {
    if (p.label.startsWith('n:')) continue
    const [a0, b0] = near(old, 'old', p),
      [a1, b1] = near(old, 'i', p)
    if (a0 !== a1 || b0 !== b1) moves.push(`${p.label.slice(2)}: ${a1} < . < ${b1} (was ${a0} < . < ${b0})`)
  }
  return { problems: problems.filter(q => !ruledUnits.has(q)), breaks: breaks(s, units), wallSet,
    pinned: { rims: rims.sort(), bound: bound.sort(), free: free.sort(), moves: moves.sort() } }
}
// The graph's own property, with no reference to phase 1: no two nodes of today's walk drawn against it (the later one
// drawn first where the graph says it precedes the earlier).
function breaks(s, units) {
  const byId = new Map(buildOf(s).draw.nodes.map(n => [n.id, n])),
    drawn = units.map(u => u[0]).filter(l => l.startsWith('n:') && byId.has(l.slice(2))),
    roots = drawn.map(l => rootOf(byId.get(l.slice(2)))),
    out = []
  for (let i = 0; i < roots.length; i++)
    for (let j = i + 1; j < roots.length; j++)
      if (roots[i] !== roots[j] && BuildOrder.precedes(roots[j], roots[i])) out.push(`${drawn[j]} / ${drawn[i]}`)
  return out
}

const results = {}
const queue = [...SCENES]
await Promise.all(
  [1, 2, 3, 4].map(async () => {
    for (let s; (s = queue.shift()); ) results[sceneName(s)] = compare(s, await unitsInWorker(s))
  }),
)
// Ruled by the controller (GĐ2 Task 5, fix round 1): the idle spots were put in document order once (RANK gone,
// tools/README.md "GĐ2 Task 5"), so in these scenes idle people pick other spots than phase 1's and their units cannot
// match phase 1's op-log. For them only the graph's own property is held (no pair of today's walk drawn against
// the graph); every 0-agent scene, and the other 16-agent ones, stay held to phase 1 as order-diff.json lists.
const SPOTS_MOVED = new Set(['07-20T21h-16', '12-20T21h-16', '12-24T21h-16'])
if (process.env.UPDATE_ORDER_RULED) {
  RULED.why = 'GĐ5 R8 fix round 1 (the PO, 2026-11-25): the default\'s EXIT door on its opening'
  RULED.units = {}
  RULED.walls = Object.fromEntries(SCENES.map(s => [sceneName(s), results[sceneName(s)].wallSet]))
  // (the ruled problem is gone from each scene's list once its set is ruled)
  for (const s of SCENES) {
    const r = results[sceneName(s)]
    r.problems = r.problems.filter(q => !/^the strips/.test(q))
    const units = SPOTS_MOVED.has(sceneName(s)) ? [] : r.problems.filter(q => UNIT.test(q))
    if (units.length) RULED.units[sceneName(s)] = units
    else delete RULED.units[sceneName(s)]
  }
}
if (process.env.UPDATE_ORDER_DIFF || process.env.UPDATE_ORDER_RULED) {
  const scenes = process.env.UPDATE_ORDER_DIFF
    ? Object.fromEntries(SCENES.map(s => [sceneName(s), results[sceneName(s)].pinned]))
    : JSON.parse(readFileSync(FILE, 'utf8')).scenes
  writeFileSync(FILE, JSON.stringify({ scenes, ruled: RULED }, null, 1) + '\n')
}
const pinned = JSON.parse(readFileSync(FILE, 'utf8')).scenes

for (const s of SCENES) {
  const name = sceneName(s)
  if (SPOTS_MOVED.has(name))
    test(`the scene at ${s.at} with ${s.agents} agents: the walk never breaks the draw graph (spots moved)`, () => {
      assert.deepEqual(results[name].breaks, [])
      assert.deepEqual(results[name].problems.filter(p => /breaks the graph|wall strip before the floor/.test(p)), [])
    })
  else
    test(`the scene at ${s.at} with ${s.agents} agents differs from phase 1's only as order-diff.json lists`, () => {
      assert.deepEqual(results[name].problems, [])
      assert.deepEqual(results[name].pinned, pinned[name])
      assert.deepEqual(results[name].breaks, [])
    })
}
