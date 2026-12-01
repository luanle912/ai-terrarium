// The shell's edits (web/layout-ops-shell.js, through LayoutOps; GĐ3 Task 8): floors, paths, cover, walls, doors, what
// hangs on the walls and the zones' projects. Every edit gives a document the schema takes and leaves the one handed
// in (deep-frozen here) as it was; floors and walls go through LayoutRuns, so the same shape is the same document; a
// door and its opening are one edit; a blank island saves.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'

const { LayoutOps } = loadWeb('layout-ops')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutSchema } = loadWeb('layout-schema')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutRules } = loadWeb('layout-rules')
const { LayoutRuns } = loadWeb('layout-runs')
const { BuildZones } = loadWeb('build-zones')
const { Catalog } = loadWeb('catalog')
const O = LayoutOps

const freeze = o => {
  if (o && typeof o === 'object') Object.values(Object.freeze(o)).forEach(freeze)
  return o
}
const D = () => freeze(LayoutDefault.make())
// The edit's result passes the schema, and the input is what it was.
function edit(doc, fn) {
  const before = structuredClone(doc)
  const out = fn(doc)
  const next = out.doc || out
  const r = LayoutSchema.clean(next)
  assert.ok(r.ok, JSON.stringify(r.errors))
  assert.deepEqual(doc, before)
  return out
}
const refused = (fn, code) => assert.throws(fn, e => e instanceof O.OpError && e.code === code, code)
const get = (doc, id) => doc.items.find(it => it.id === id)
const opens = doc => doc.walls.filter(w => w.open === 'door')

test("LayoutRuns: the default's floors and walls are their own runs; cells and edges round trip", () => {
  const d = D()
  assert.deepEqual(LayoutRuns.floors(LayoutRuns.cells(d.floors)), d.floors)
  assert.deepEqual(LayoutRuns.walls(LayoutRuns.edges(d.walls)), d.walls)
  // overlapping and split runs come back as one run each
  const m = LayoutRuns.edges([
    { e: '0,0,n', n: 3, k: 'wall', st: 'white' },
    { e: '3,0,n', n: 2, k: 'wall', st: 'white' },
    { e: '1,0,n', n: 1, k: 'wall', st: 'white', open: 'door' },
  ])
  assert.deepEqual(LayoutRuns.walls(m), [
    { e: '0,0,n', n: 1, k: 'wall', st: 'white' },
    { e: '1,0,n', n: 1, k: 'wall', st: 'white', open: 'door' },
    { e: '2,0,n', n: 3, k: 'wall', st: 'white' },
  ])
  // a run longer than the schema's RUN is cut at it
  const long = new Map()
  for (let x = -64; x <= 64; x++) long.set(`${x},3`, { st: 'tile', c: 0, lv: 0 })
  assert.deepEqual(LayoutRuns.floors(long).map(f => [f.x, f.n]), [[-64, 128], [64, 1]])
})

test('every shell edit gives a document the schema takes and leaves the one handed in', () => {
  let d = D()
  d = edit(d, x => O.paintFloor(x, [30, 2, 33, 5], { st: 'tile', c: 1 }))
  d = edit(freeze(d), x => O.eraseFloor(x, [31, 3, 32, 4]))
  d = edit(freeze(d), x => O.setLevel(x, [30, 2], 1))
  d = edit(freeze(d), x => O.paintPath(x, [30, 10, 34, 12], { st: 'stone' }))
  d = edit(freeze(d), x => O.erasePath(x, [31, 10, 32, 12]))
  d = edit(freeze(d), x => O.removePath(x, 'p0'))
  d = edit(freeze(d), x => O.paintCover(x, [30, 14, 32, 15], 'flower'))
  d = edit(freeze(d), x => O.drawWall(x, '30,2,n', 3, { k: 'wall', st: 'brick', c: 2 }))
  d = edit(freeze(d), x => O.addDoor(x, { d: 'door.plain', at: '31,2,n' })).doc
  d = edit(freeze(d), x => O.addMount(x, { d: 'clock', at: '32,2,n' })).doc
  d = edit(freeze(d), x => O.moveMount(x, 'exit', '0,10,w'))
  d = edit(freeze(d), x => O.eraseWall(x, '30,2,n', 3))
  d = edit(freeze(d), x => O.setZone(x, [2, 2], 'alpha'))
  d = edit(freeze(d), x => O.removeItems(x, ['exit']))
  assert.equal(opens(d).length, 0, 'no opening left without its door')
})

test('paintFloor: the same shape twice is the same document; painted then erased, the floors are as they were', () => {
  const d = D()
  const once = O.paintFloor(d, [30, 2, 33, 5], { st: 'carpet-blue' })
  assert.deepEqual(O.paintFloor(freeze(once), [30, 2, 33, 5], { st: 'carpet-blue' }), once)
  assert.deepEqual(O.eraseFloor(freeze(once), [30, 2, 33, 5]).floors, d.floors)
  // painting over the office in its own style gives back the office's own runs
  assert.deepEqual(O.paintFloor(d, [0, 0, 20, 14], { st: 'wood-light', lv: 1 }).floors, d.floors)
  assert.equal(O.eraseFloor(d, [40, 40, 41, 41]), d, 'nothing there: the same document')
})

test("paintFloor's level: the first building the rectangle touches, else 0; setLevel raises a whole building", () => {
  const d = D()
  const lvAt = (doc, x, y) => LayoutRuns.cells(doc.floors).get(`${x},${y}`).lv
  // beside the office (x 27 touches its east edge): its level, 1
  assert.equal(lvAt(O.paintFloor(d, [27, 3, 29, 5], { st: 'tile' }), 28, 4), 1)
  // on its own on the lawn: 0; diagonal to the office only is not touching it
  assert.equal(lvAt(O.paintFloor(d, [31, 3, 33, 5], { st: 'tile' }), 31, 3), 0)
  assert.equal(lvAt(O.paintFloor(d, [27, 14, 28, 15], { st: 'tile' }), 27, 14), 0)
  const own = O.paintFloor(d, [31, 3, 33, 5], { st: 'tile' })
  const up = O.setLevel(freeze(own), [32, 4], 1)
  assert.ok([31, 32].every(x => [3, 4].every(y => lvAt(up, x, y) === 1)))
  assert.deepEqual(O.setLevel(freeze(up), [0, 0], 1).floors, up.floors, 'the office is at 1 already')
  refused(() => O.setLevel(d, [40, 40], 1), 'value')
  refused(() => O.setLevel(d, [0, 0], 2), 'value')
})

test('walls: two edit histories that reach the same shape give the same document', () => {
  const d = D()
  // a glass run taken away and drawn again
  const again = O.drawWall(freeze(O.eraseWall(d, '8,0,w', 3)), '8,0,w', 3, { k: 'low', st: 'glass' })
  assert.deepEqual(again, d)
  // two walls drawn in either order, one of them in two halves
  const A = x => O.drawWall(x, '30,2,n', 4, { k: 'wall', st: 'brick' }),
    B = x => O.drawWall(x, '30,2,w', 3, { k: 'low', st: 'glass', c: 1 }),
    B2 = x => O.drawWall(O.drawWall(x, '30,3,w', 2, { k: 'low', st: 'glass', c: 1 }), '30,2,w', 1, { k: 'low',
      st: 'glass', c: 1 })
  const ab = B(A(d)), ba = A(B2(d))
  assert.deepEqual(ab, ba)
  // a door put in, moved and taken down by another route: the same walls
  const one = O.addDoor(ab, { d: 'door.plain', at: '31,2,n' })
  const two = O.addDoor(ba, { d: 'door.plain', at: '33,2,n' })
  assert.deepEqual(O.moveMount(two.doc, two.id, '31,2,n'), one.doc)
  assert.deepEqual(O.removeItems(one.doc, [one.id]).walls, ab.walls)
  // the runs in LayoutRuns' order: n runs by (y, x), then w runs by (x, y)
  const key = w => {
    const [x, y, s] = w.e.split(',')
    return [s === 'n' ? 0 : 1, s === 'n' ? +y : +x, s === 'n' ? +x : +y]
  }
  const keys = ab.walls.map(key)
  for (let i = 1; i < keys.length; i++) {
    const [p, q] = [keys[i - 1], keys[i]]
    assert.ok(p[0] < q[0] || (p[0] === q[0] && (p[1] < q[1] || (p[1] === q[1] && p[2] < q[2]))), ab.walls[i].e)
  }
})

test('rectangles, styles and colours are checked', () => {
  const d = D()
  for (const r of [[0, 0, 0, 1], [3, 0, 1, 1], [0, 0, 1.5, 2], [-65, 0, 1, 1], [0, 0, 66, 1], [0, 0, 1]])
    refused(() => O.paintFloor(d, r, { st: 'tile' }), 'rect')
  refused(() => O.eraseFloor(d, null), 'rect')
  refused(() => O.paintFloor(d, [0, 0, 1, 1], { st: 'lava' }), 'value')
  refused(() => O.paintFloor(d, [0, 0, 1, 1], { st: 'tile', c: 3 }), 'value')
  refused(() => O.paintPath(d, [0, 0, 1, 1], { st: 'tile' }), 'value')
  refused(() => O.paintCover(d, [0, 0, 1, 1], ''), 'value')
  refused(() => O.paintCover(d, [0, 0, 1, 1], 'lava'), 'value')
  refused(() => O.paintCover(d, [0, 0, 1, 1], 3), 'value')
  refused(() => O.drawWall(d, '30,30,n', 2, { k: 'fence' }), 'value')
  refused(() => O.drawWall(d, '30,30,n', 2, { k: 'wall', st: 'paper' }), 'value')
  refused(() => O.drawWall(d, '30,30,n', 0, { k: 'wall' }), 'value')
  refused(() => O.drawWall(d, '60,30,n', 6, { k: 'wall' }), 'range')
  refused(() => O.drawWall(d, '30,30,x', 2, { k: 'wall' }), 'value')
})

test('paths: a rectangle of tiles is one new run a row; erasing cuts runs, a trail is removed whole', () => {
  const d = D()
  const p = O.paintPath(d, [30, 10, 34, 12], { st: 'gravel' })
  assert.deepEqual(p.paths.slice(-2), [
    { id: 'i1', k: 'tiles', y: 10, x: 30, n: 4, st: 'gravel' },
    { id: 'i2', k: 'tiles', y: 11, x: 30, n: 4, st: 'gravel' },
  ])
  assert.equal(p.nextId, 3)
  // the middle of row 10 erased: its left part keeps i1, its right part a new id; row 11 untouched
  const e = O.erasePath(freeze(p), [31, 10, 33, 11])
  assert.deepEqual(e.paths.slice(-3), [
    { id: 'i1', k: 'tiles', y: 10, x: 30, n: 1, st: 'gravel' },
    { id: 'i3', k: 'tiles', y: 10, x: 33, n: 1, st: 'gravel' },
    { id: 'i2', k: 'tiles', y: 11, x: 30, n: 4, st: 'gravel' },
  ])
  assert.equal(e.nextId, 4)
  // painted over: the old tiles there cut away first
  const over = O.paintPath(freeze(p), [32, 10, 36, 11], { st: 'wood' })
  assert.deepEqual(over.paths.filter(q => q.y === 10).map(q => [q.id, q.x, q.n, q.st]), [
    ['i1', 30, 2, 'gravel'],
    ['i3', 32, 4, 'wood'],
  ])
  const trails = d.paths.filter(q => q.k === 'trail').length
  assert.equal(O.erasePath(d, [-64, -64, 65, 65]), d, 'a trail is never cut')
  assert.equal(O.removePath(d, 'p0').paths.filter(q => q.k === 'trail').length, trails - 1)
  refused(() => O.removePath(d, 'nope'), 'item.unknown')
})

test('cover: the rectangle cleared, then painted', () => {
  const d = D()
  const f = O.paintCover(d, [30, 14, 32, 16], 'flower')
  assert.equal(f.cover.filter(c => c.x >= 30 && c.x < 32 && c.y >= 14 && c.y < 16).length, 4)
  assert.deepEqual(O.paintCover(freeze(f), [30, 14, 32, 16], 'flower'), f)
  assert.equal(O.paintCover(freeze(f), [30, 14, 32, 16], null).cover.length, d.cover.length -
    d.cover.filter(c => c.x >= 30 && c.x < 32 && c.y >= 14 && c.y < 16).length)
})

test("addDoor on the default's '0,3,w': one edit, one opening of one edge, a clean build", () => {
  const d = D()
  const { doc, id } = edit(d, x => O.addDoor(x, { d: 'door.plain', at: '0,3,w' }))
  assert.deepEqual(get(doc, id), { id, d: 'door.plain', at: '0,3,w' })
  const runs = doc.walls.filter(w => w.e.endsWith(',w') && w.e.startsWith('0,'))
  assert.deepEqual(runs.map(w => [w.e, w.n, w.open || null]), [
    ['0,0,w', 3, null],
    ['0,3,w', 1, 'door'],
    ['0,4,w', 3, null],
    ['0,7,w', 1, 'door'],
    ['0,8,w', 6, null],
  ])
  assert.equal(opens(doc).filter(w => w.e === '0,3,w').length, 1, 'exactly one opening holds the new door')
  assert.equal(opens(doc).length, opens(d).length + 1)
  assert.deepEqual(LayoutBuild.build(doc).issues, [])
  assert.deepEqual(LayoutBuild.build(doc, { own: true }).issues, [])
  const shell = LayoutBuild.build(doc).shell
  assert.deepEqual(shell.doors.find(x => x.id === id).inner, [0, 3])
})

test("removeItems of a door: its opening a plain wall again, the walls as before it was put in", () => {
  const d = D()
  const { doc, id } = O.addDoor(d, { d: 'door.glass', at: '0,3,w' })
  const r = edit(freeze(doc), x => O.removeItems(x, [id]))
  assert.deepEqual(r.walls, d.walls)
  assert.deepEqual(r.items, d.items)
  // the way out may be taken down too: the left wall one run again
  const noExit = O.removeItems(d, ['exit'])
  assert.deepEqual(noExit.walls.filter(w => w.e.endsWith(',w') && w.e.startsWith('0,')), [
    { e: '0,0,w', n: 14, k: 'wall', st: 'white' },
  ])
})

test('moveMount: the EXIT door 0,7,w -> 0,10,w and back, the walls and items as they were', () => {
  const d = D()
  const there = edit(d, x => O.moveMount(x, 'exit', '0,10,w'))
  assert.deepEqual(get(there, 'exit'), { id: 'exit', d: 'door.exit', at: '0,10,w' })
  assert.deepEqual(opens(there), [{ e: '0,10,w', n: 1, k: 'wall', st: 'white', open: 'door' }])
  assert.deepEqual(LayoutSchema.clean(there).ok, true)
  const back = edit(freeze(there), x => O.moveMount(x, 'exit', '0,7,w'))
  assert.deepEqual(back.walls, d.walls)
  // (moved, it has no u: back on its edge its leaf stands on its opening's middle, not the default's -0.5, GĐ5 R8)
  const { u, ...exit } = get(d, 'exit')
  assert.equal(u, -0.5)
  assert.deepEqual(back.items, d.items.map(it => (it.id === 'exit' ? exit : it)))
  assert.equal(O.moveMount(back, 'exit', '0,7,w'), back, 'onto its own edge with no u: the same document')
  // a hung piece: moved, u back to 0
  const c = edit(d, x => O.moveMount(x, 'clock', '0,11,w'))
  assert.deepEqual(get(c, 'clock'), { id: 'clock', d: 'clock', at: '0,11,w' })
  refused(() => O.moveMount(d, 'clock', '8,0,w'), 'mount.wall')
  refused(() => O.moveMount(d, 'exit', '8,0,w'), 'door.wall')
  refused(() => O.moveMount(d, 'desk.0', '0,3,w'), 'value')
  refused(() => O.moveMount(d, 'nope', '0,3,w'), 'item.unknown')
})

test('a door needs a plain wall of kind wall; a wall drawn over a door is refused', () => {
  const d = D()
  refused(() => O.addDoor(d, { d: 'door.plain', at: '8,0,w' }), 'door.wall')
  refused(() => O.addDoor(d, { d: 'door.plain', at: '30,30,n' }), 'door.wall')
  refused(() => O.addDoor(d, { d: 'door.plain', at: '0,7,w' }), 'door.wall')
  refused(() => O.addDoor(d, { d: 'door.exit', at: '0,3,w' }), 'limit.item')
  refused(() => O.addDoor(d, { d: 'clock', at: '0,3,w' }), 'value')
  refused(() => O.addMount(d, { d: 'door.plain', at: '0,3,w' }), 'value')
  refused(() => O.drawWall(d, '0,5,w', 4, { k: 'wall', st: 'brick' }), 'edge.door')
  // through addItem: the door and its opening, one edit
  const { doc } = O.addItem(d, { d: 'door.glass', at: '5,0,n' })
  assert.equal(opens(doc).length, 2)
})

test('drawWall restyles edges and joins them; eraseWall takes the doors and hung pieces on them', () => {
  const d = D()
  const b = edit(d, x => O.drawWall(x, '0,0,n', 27, { k: 'wall', st: 'brick', c: 1 }))
  assert.deepEqual(b.walls[0], { e: '0,0,n', n: 27, k: 'wall', st: 'brick', c: 1 })
  assert.deepEqual(O.drawWall(freeze(b), '0,0,n', 27, { k: 'wall', st: 'brick', c: 1 }), b)
  assert.deepEqual(O.drawWall(freeze(b), '0,0,n', 27, { k: 'wall', st: 'white' }).walls, d.walls)
  const e = edit(d, x => O.eraseWall(x, '0,5,w', 6))
  for (const id of ['exit', 'books']) assert.equal(get(e, id), undefined, id + ' went with its wall')
  for (const id of ['clock', 'board', 'ledges']) assert.ok(get(e, id), id + ' stays')
  assert.equal(opens(e).length, 0)
  assert.equal(O.eraseWall(d, '40,40,n', 3), d, 'no wall there: the same document')
})

test("wall.window-small hangs over one edge (C2); a hung piece needs walls of kind 'wall'", () => {
  const def = Catalog.get('wall.window-small')
  assert.ok(def && def.movable && def.layer === 'mount')
  const d = D()
  const { doc, id } = edit(d, x => O.addMount(x, { d: 'wall.window-small', at: '20,0,n' }))
  assert.deepEqual(O.hungEdges(get(doc, id), def), ['20,0,n'])
  assert.deepEqual(O.hungEdges(get(d, 'window.0'), Catalog.get('wall.window')), ['1,0,n', '2,0,n', '3,0,n', '4,0,n'])
  const b = LayoutBuild.build(doc)
  assert.deepEqual(b.issues, [])
  assert.ok(b.byId.get(id))
  // on the last edge of the back wall: one edge, on a wall; a wide window there would run off it
  assert.ok(O.addMount(d, { d: 'wall.window-small', at: '26,0,n' }))
  refused(() => O.addMount(d, { d: 'wall.window-wide', at: '25,0,n' }), 'mount.wall')
  refused(() => O.addMount(d, { d: 'wall.window-small', at: '8,0,w' }), 'mount.wall')
  refused(() => O.addMount(d, { d: 'wall.window-small', at: '0,7,w' }), 'mount.wall')
  refused(() => O.addMount(d, { d: 'wall.window-small', at: '20,0,n', u: 1 }), 'value')
  refused(() => O.addMount(d, { d: 'pantry.wallcab', at: '20,0,n' }), 'value')
})

// A room of 10 x 6 cells on the lawn's floor, a desk at each end (a work zone), on the blank island.
function room() {
  let d = O.paintFloor(LayoutDefault.blank('m'), [0, 0, 10, 6], { st: 'wood-light' })
  d = O.addItem(d, { d: 'desk', x: 1, y: 1 }).doc
  d = O.addItem(d, { d: 'desk', x: 6, y: 1 }).doc
  return d
}
const zonesOf = doc => LayoutBuild.build(doc, { own: true }).zones
const assigned = doc => BuildZones.assign(zonesOf(doc), doc.zones)

test('setZone: a work zone takes a project, every seed in it replaced; no work zone there: zone.cell', () => {
  const d = room()
  const z = zonesOf(d)
  const a = edit(d, x => O.setZone(x, [2, 2], 'alpha', z))
  assert.deepEqual(a.zones, [{ cell: [2, 2], project: 'alpha' }])
  const b = O.setZone(freeze(a), [7, 4], 'beta', z)
  assert.deepEqual(b.zones, [{ cell: [7, 4], project: 'beta' }], 'one zone, one seed')
  assert.deepEqual(O.setZone(freeze(b), [0, 0], null, z).zones, [])
  refused(() => O.setZone(d, [20, 20], 'x', z), 'zone.cell')
  refused(() => O.setZone(d, [20, 20], 'x'), 'zone.cell')
  refused(() => O.setZone(d, [2, 2], '', z), 'value')
  assert.deepEqual(assigned(b).find(q => q.work).project, 'beta')
})

test('setZone: a project name over LayoutSchema.PROJECT_MAX is cut to it, so the document stays clean', () => {
  const d = room()
  const z = zonesOf(d)
  const a = O.setZone(d, [2, 2], 'q'.repeat(70), z)
  assert.deepEqual(a.zones, [{ cell: [2, 2], project: 'q'.repeat(LayoutSchema.PROJECT_MAX) }])
  assert.ok(LayoutSchema.clean(a).ok)
  assert.equal(O.setZone(d, [2, 2], 'x'.repeat(63) + '😀', z).zones[0].project, 'x'.repeat(63), 'no half pair')
  assert.equal(O.setZone(d, [2, 2], 'y'.repeat(64), z).zones[0].project, 'y'.repeat(64))
})

test('carryZones: a room split by a wall keeps its project in the larger half; two merged keep the larger one', () => {
  const d = O.setZone(room(), [2, 2], 'alpha')
  const before = assigned(d)
  assert.equal(before.length, 1)
  // a glass wall at x = 4: the left half 4 x 6, the right 6 x 6 (both have a desk)
  const split = O.drawWall(d, '4,0,w', 6, { k: 'low', st: 'glass' })
  const after = zonesOf(split)
  assert.equal(after.filter(z => z.work).length, 2)
  const carried = edit(freeze(split), x => O.carryZones(x, before, after))
  const right = after.find(z => z.x0 === 4)
  // the old seed (2, 2) is in the left half: the right one's own seed is written
  assert.deepEqual(carried.zones, [{ cell: right.seed, project: 'alpha' }])
  assert.equal(BuildZones.assign(after, carried.zones).find(z => z.x0 === 4).project, 'alpha')
  // the halves with a project each, then the wall taken away: the larger half's project
  const two = O.setZone(freeze(carried), [1, 1], 'beta', after)
  const merged = O.eraseWall(freeze(two), '4,0,w', 6)
  const out = O.carryZones(freeze(merged), BuildZones.assign(after, two.zones), zonesOf(merged))
  assert.deepEqual(out.zones, [{ cell: right.seed, project: 'alpha' }])
  // the seed kept where it still is in the zone that takes the project
  const keep = O.setZone(freeze(carried), [7, 3], 'alpha', after)
  const k2 = O.carryZones(freeze(O.eraseWall(freeze(keep), '4,0,w', 6)), BuildZones.assign(after, keep.zones),
    zonesOf(O.eraseWall(keep, '4,0,w', 6)))
  assert.deepEqual(k2.zones, [{ cell: [7, 3], project: 'alpha' }])
  // nothing changed: the same document
  assert.equal(O.carryZones(d, before, zonesOf(d)), d)
})

test('carryZones: equal shares go to the smaller new zone; a zone that is no work zone takes nothing', () => {
  const Z = (i, runs, work = true) => ({ i, runs: Int16Array.from(runs), work, seed: [runs[1], runs[0]] })
  const before = [{ ...Z(0, [0, 0, 4]), project: 'p' }]
  const after = [Z(0, [0, 2, 4]), Z(1, [0, 0, 2])]
  const doc = { zones: [{ cell: [0, 0], project: 'p' }] }
  assert.deepEqual(O.carryZones(doc, before, after).zones, [{ cell: [2, 0], project: 'p' }])
  assert.deepEqual(O.carryZones(doc, before, [Z(0, [0, 0, 4], false)]).zones, [])
})

test("reset(doc, 'blank') saves: no issue of class reject or pending", () => {
  const d = D()
  const blank = O.reset(d, 'blank')
  assert.ok(LayoutSchema.clean(blank).ok)
  const built = LayoutBuild.build(blank, { own: true })
  const bad = LayoutRules.check(blank, built).filter(q => q.cls === 'reject' || q.cls === 'pending')
  assert.deepEqual(bad.map(q => [q.code, q.id]), [])
  assert.equal(O.clear, undefined, 'LayoutOps.clear is gone (C11)')
})

test('ShellPaint lays the small window over its one edge, drawn as the wide one is (BuildArt.window, n 1)', () => {
  globalThis.React ??= { createElement: () => null, Component: class {} }
  const S = loadWeb('office-scene')
  const { ShellPaint } = loadWeb('shell-paint')
  const { ItemPaint } = loadWeb('item-paint')
  const { doc, id } = O.addMount(D(), { d: 'wall.window-small', at: '20,0,n' })
  const b = LayoutBuild.build(doc)
  S.adopt(b.legacy)
  const piece = ShellPaint.plan(b).hung.find(h => h.d === 'wall.window-small')
  assert.deepEqual([piece.kind, piece.n, piece.at, piece.cols], ['wide', 1, '20,0,n', [20, 21]])
  assert.ok(ItemPaint.get('wall.window-small'), 'its painter for the inventory and /assets')
  assert.ok(b.byId.get(id))
  S.adopt(LayoutBuild.build(LayoutDefault.make()).legacy)
})
