// GĐ5 fix wave FW3 (.superpowers/sdd/2026-11-24-island-builder-gd5-plan/po-fixwave.md, "## FW3"): the people.
//   B3  a leaver whose exitAt names a door walks out of it first (to its outer cell), then on to the fate's spot: the
//       walk never leaves by a building's open side while a door is nearer. One with no door (the dock) as before.
//   B4  places to stand never on a doorway's cells (a door's inner or outer cell); one person a cell; one bubble a
//       standing group at a time.
// The office cases run in a process of their own each (tests/fixtures/exits-run.mjs).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const exec = promisify(execFile)
const RUNNER = new URL('./fixtures/exits-run.mjs', import.meta.url).pathname
const env = { ...process.env }
delete env.TERRARIUM_SCENE_INJECT
async function run(opts) {
  const { stdout } = await exec(process.execPath, [RUNNER, JSON.stringify(opts)], { env, maxBuffer: 1 << 26 })
  return JSON.parse(stdout)
}
const cellOf = p => [Math.floor(p[0]), Math.floor(p[1])]
const same = (a, b) => a[0] === b[0] && a[1] === b[1]

test('B3: standing by door 0 inside, a lawn fate: out of door 0 first (its outer cell within 3 steps), then never ' +
  'back on the building\'s floor', async () => {
  for (const fate of ['rocket', 'balloon', 'ufo']) {
    const r = await run({ kase: 'via', doc: 'b3', at: [0.7, -4.3], fate })
    assert.equal(r.exitAt.door, 0, fate)
    assert.equal(r.goal, 'fate', fate)
    const d = r.doors[0], cells = r.path.map(cellOf)
    const k = cells.findIndex(c => same(c, d.outer))
    assert.ok(k >= 0 && k <= 3, `${fate}: the door's outer cell at step ${k} of ${JSON.stringify(cells.slice(0, 8))}`)
    for (let i = k + 1; i < r.bld.length; i++)
      assert.notEqual(r.bld[i], d.bld, `${fate}: back on the floor at ${JSON.stringify(r.path[i])}`)
  }
})

test('B3 review 12: a second leg with no way (the spot on the door\'s own building) walks straight there, not to the ' +
  'door alone', async () => {
  const r = await run({ kase: 'viaEmpty', doc: 'b3' })
  assert.ok(r.tile && r.first.length > 0 && r.direct.length > 1, JSON.stringify(r))
  assert.deepEqual(r.path, r.direct)
  assert.deepEqual(r.path[r.path.length - 1], r.tile)
})

test('B3: the door itself (exit) goes to the door as before; a fate along the way stays on the way', async () => {
  const r = await run({ kase: 'via', doc: 'b3', at: [0.7, -4.3], fate: 'exit' })
  assert.equal(r.goal, 'exit')
  assert.deepEqual(cellOf(r.path[r.path.length - 2] || r.path[0]), r.exitAt.tile)
  const w = await run({ kase: 'via', doc: 'b3', at: [10.5, 10.5], fate: 'hole' })
  assert.equal(w.goal, 'fate')
  // (a spot on the way to the door, inside: no door first)
  assert.ok(w.bld.every(b => b === w.doors[0].bld), JSON.stringify(w.path))
})

test('B3: no door reached (blank(\'s\'), the dock): a lawn fate walks straight to its spot as before', async () => {
  const r = await run({ kase: 'via', doc: 'blank-s', at: [10.5, 8.5], fate: 'rocket' })
  assert.equal(r.exitAt.door, -1)
  assert.equal(r.goal, 'fate')
  assert.ok(r.path.length > 0)
})

const STAND = new URL('./fixtures/stand-run.mjs', import.meta.url).pathname
async function stand(opts) {
  const { stdout } = await exec(process.execPath, [STAND, JSON.stringify(opts)], { env, maxBuffer: 1 << 26 })
  return JSON.parse(stdout)
}
const key = c => c[0] + ',' + c[1]

test('B4: places to stand are never a door\'s inner or outer cell (QA\'s island: three doors on the north wall)',
  async () => {
    const { loadWeb } = await import('./web.mjs')
    const { b3doc } = await import('./fixtures/fw3-docs.mjs')
    const { LayoutBuild } = loadWeb('layout-build')
    const B = LayoutBuild.build(b3doc(), { own: true })
    const door = new Set(B.shell.doors.flatMap(d => [key(d.inner), key(d.outer)]))
    assert.equal(door.size, 6)
    const on = B.places.stand.filter(p => door.has(key(p.tile))).map(p => key(p.tile))
    assert.deepEqual(on, [])
    assert.ok(B.places.stand.length > 400)
  })

test('B4: the default island\'s places are today\'s (its one door, EXIT, was left out already)', async () => {
  const { loadWeb } = await import('./web.mjs')
  const { createHash } = await import('node:crypto')
  const { LayoutBuild } = loadWeb('layout-build')
  const { LayoutDefault } = loadWeb('layout-default')
  const fp = own => {
    const s = LayoutBuild.build(LayoutDefault.make(), { own }).places.stand
    return [s.length, createHash('sha1').update(JSON.stringify(s.map(p => p.tile))).digest('hex')]
  }
  assert.deepEqual(fp(false), [285, 'a51aae073693d92f2a36982089c24a7a53d29a1c'])
  assert.deepEqual(fp(true), [286, 'b60725955884b6899007c7cf7a9836698fc86627'])
})

test('B4: 16 stand on QA\'s island: none on a doorway, one a cell', async () => {
  const r = await stand({ kase: 'many', doc: 'b3', n: 16 })
  const door = new Set(r.doors.flat().map(key))
  const cells = r.people.map(p => key([Math.floor(p.x), Math.floor(p.y)]))
  for (const c of cells) assert.ok(!door.has(c), 'on a doorway: ' + c)
  assert.equal(new Set(cells).size, 16, JSON.stringify(cells))
})

test('B4: more people than places (3): the rest spread over the free cells nearest the floor, one a cell, never ' +
  'stacked; the same goal every frame', async () => {
  const r = await stand({ kase: 'many', doc: 'tiny', n: 9 })
  assert.equal(r.places.length, 3)
  const cells = r.people.map(p => [Math.floor(p.x), Math.floor(p.y)])
  assert.equal(new Set(cells.map(key)).size, 9, JSON.stringify(cells))
  for (const p of r.people) assert.equal(p.moving, false)
  // the floor's three held; the others within two steps of it
  const placed = new Set(r.places.map(key))
  assert.equal(cells.filter(c => placed.has(key(c))).length, 3)
  for (const c of cells) {
    const d = Math.min(...r.places.map(t => Math.abs(t[0] - c[0]) + Math.abs(t[1] - c[1])))
    assert.ok(d <= 2, `${key(c)} is ${d} from the floor`)
  }
  assert.ok(r.same.every(Boolean), 'a goal made again: ' + JSON.stringify(r.same))
})

test('B4: one bubble a standing group: the one who last spoke; rotating as another speaks; the selected or ' +
  'hovered first; asking or failing always shown besides (review 2); desks and those alone untouched', async () => {
  const { loadBubbleLogic } = await import('./load-bubble-logic.mjs')
  const B = loadBubbleLogic()
  const ag = (id, status, group, extra = {}) => ({ id, status, tool: ['Edit', 'a.ts'], actNow: null, target: null,
    pinned: true, group, urgent: status === 'permission' || status === 'error', pick: false, ...extra })
  const mem = new Map()
  let list = [ag('a', 'working', 0), ag('b', 'working', 0), ag('c', 'working', 0), ag('d', 'working', 0),
    ag('e', 'working', 1), ag('f', 'working', -1), ag('g', 'working', -1)]
  B.step(mem, list, 0)
  // nobody has spoken yet: the first of each group
  assert.deepEqual([...B.quiet(mem, list)].sort(), ['b', 'c', 'd'])
  // c changes what it does: c speaks for its group
  list[2] = ag('c', 'thinking', 0)
  B.step(mem, list, 1000)
  assert.deepEqual([...B.quiet(mem, list)].sort(), ['a', 'b', 'd'])
  // then d
  list[3] = ag('d', 'talking', 0)
  B.step(mem, list, 2000)
  assert.deepEqual([...B.quiet(mem, list)].sort(), ['a', 'b', 'c'])
  // b asks for approval: always shown, and besides it the group's speaker (a spoke last)
  list[1] = ag('b', 'permission', 0)
  B.step(mem, list, 2500)
  list[0] = ag('a', 'thinking', 0)
  B.step(mem, list, 3000)
  assert.deepEqual([...B.quiet(mem, list)].sort(), ['c', 'd'])
  // a second asking or failing in the group is never hidden either (review 2)
  list[2] = ag('c', 'error', 0)
  B.step(mem, list, 3500)
  assert.deepEqual([...B.quiet(mem, list)].sort(), ['d'])
  // the selected (pick) speaks for the group before whoever spoke last
  list[3] = ag('d', 'talking', 0, { pick: true })
  assert.deepEqual([...B.quiet(mem, list)].sort(), ['a'])
  // no group anywhere: nobody quiet
  assert.equal(B.quiet(mem, list.map(x => ({ ...x, group: -1 }))).size, 0)
})

test('B4 review 6: the speaker is one of those whose bubble is drawn: quiet is handed only those, and a group ' +
  'whose latest speaker has nothing to show still shows one', async () => {
  const { loadBubbleLogic } = await import('./load-bubble-logic.mjs')
  const B = loadBubbleLogic()
  const ag = (id, status) => ({ id, status, tool: ['Edit', 'a.ts'], actNow: null, target: null, pinned: false,
    group: 0, urgent: false, pick: false })
  const mem = new Map()
  B.step(mem, [ag('a', 'working'), ag('b', 'working')], 0)
  B.step(mem, [ag('a', 'working'), ag('b', 'idle')], 1000)
  // b spoke last but its line has faded (not handed in): a is the group's bubble
  assert.deepEqual([...B.quiet(mem, [ag('a', 'working')])], [])
})

test('B4 review 11, at bubblesNow: a group whose latest speaker\'s line has faded shows the other\'s bubble', async () => {
  const r = await stand({ kase: 'hush' })
  // b speaking: its line is the group's; once it faded, a's (not none)
  assert.deepEqual(r.spoke, [[2, 'show']], JSON.stringify(r))
  assert.deepEqual(r.later, [[1, 'show']], JSON.stringify(r))
})

test('B4: the bubble\'s group of each (standGroupOf): their group to stand in while at their place, -1 for one who ' +
  'spilt (no group: their own bubble)', async () => {
  const r = await stand({ kase: 'many', doc: 'b3', n: 8 })
  for (const p of r.people) assert.equal(p.bubbleGroup, p.group, JSON.stringify(p))
  // (one sits at the desk; seven stand, in groups by project)
  assert.equal(r.people.filter(p => p.bubbleGroup >= 0).length, 7)
  const t = await stand({ kase: 'many', doc: 'tiny', n: 6 })
  assert.equal(t.people.filter(p => p.bubbleGroup >= 0).length, 3)
  assert.ok(t.people.filter(p => p.bubbleGroup < 0).length === 3)
})

// FW3 review 1 (High): the door first only where it can be walked through and the walk is not much longer
test('B3 review 1: the default island (its EXIT is a drop door): rocket, balloon and ufo leavers walk the path ' +
  'they walked before FW3, 36 cells to (24, 20); no via', async () => {
  for (const fate of ['rocket', 'balloon', 'ufo']) {
    const r = await run({ kase: 'via', doc: 'default', at: [3.5, 8.5], fate })
    assert.equal(r.goal, 'fate', fate)
    assert.deepEqual(r.fateTile, [24, 20], fate)
    assert.equal(r.via, null, fate)
    assert.equal(r.path.length, 36, fate)
  }
})

test('B3 review 1: a door whose outer cell is off the island is never the way out first; the walk never steps ' +
  'off the island or back across the floor', async () => {
  const r = await run({ kase: 'via', doc: 'edge', at: [3.5, -15.5], fate: 'rocket' })
  assert.equal(r.exitAt.door, 0)
  assert.equal(r.via, null)
  assert.ok(!r.path.some(p => Math.floor(p[1]) <= -17), JSON.stringify(r.path.slice(0, 6)))
})

test('B3 review 1: the door first only while it is not much longer than the straight walk (at most x 1.25 + 4)',
  async () => {
    // QA's island, someone by door 0 whose fate spot lies far east: through the door is about as short (kept)
    const r = await run({ kase: 'via', doc: 'b3', at: [0.7, -4.3], fate: 'rocket' })
    assert.ok(r.via)
    // the same island, someone deep in the south-east of the floor: its nearest door is far north; the door first
    // would be much longer than straight out the open side, so straight it is
    const f = await run({ kase: 'via', doc: 'b3', at: [21.5, 15.5], fate: 'rocket' })
    const cells = f.path.map(cellOf)
    assert.ok(!cells.some(c => f.doors.some(d => same(c, d.outer))), JSON.stringify(cells.slice(0, 10)))
  })

// FW3 fix round: the bubbles drawn each frame are moved apart in screen space (BubbleLogic.spread)
test('bubbles\' de-overlap: an overlapping bubble moves up by its height and a gap, later ones stacking above ' +
  'earlier ones; the first keep their place; a move is at most 3 heights; apart ones stay', async () => {
  const { loadBubbleLogic } = await import('./load-bubble-logic.mjs')
  const B = loadBubbleLogic()
  const set = rows => {
    const n = rows.length, F = () => new Float64Array(n)
    const o = { n, x: F(), y: F(), w: F(), h: F() }
    rows.forEach(([x, y, w, h], i) => ((o.x[i] = x), (o.y[i] = y), (o.w[i] = w), (o.h[i] = h)))
    return o
  }
  // three on one spot: the first stays, the second above it, the third above the second
  let s = set([[100, 200, 80, 14], [110, 200, 80, 14], [95, 201, 60, 14]])
  B.spread(s.n, s.x, s.y, s.w, s.h, 2, 3)
  assert.deepEqual([...s.y], [200, 184, 169])
  // apart (side by side, not touching): nobody moves
  s = set([[100, 200, 80, 14], [190, 200, 80, 14]])
  B.spread(s.n, s.x, s.y, s.w, s.h, 2, 3)
  assert.deepEqual([...s.y], [200, 200])
  // six on one spot: none moves more than 3 heights and a gap each (48)
  s = set(Array.from({ length: 6 }, () => [100, 200, 80, 14]))
  B.spread(s.n, s.x, s.y, s.w, s.h, 2, 3)
  for (let i = 0; i < 6; i++) assert.ok(200 - s.y[i] <= 3 * 16, `${i}: ${s.y[i]}`)
  assert.deepEqual([...s.y].slice(0, 4), [200, 184, 168, 152])
})

test('bubbles\' de-overlap allocates nothing (2,000,000 runs over 12 bubbles: the heap grows by a fixed few kB, not with the runs)', async () => {
  const { stdout } = await exec(process.execPath, ['--expose-gc',
    new URL('./fixtures/spread-alloc.mjs', import.meta.url).pathname], { env })
  // (one object a run would be 2,000,000 x 16 bytes at least, 32 MB; what the engine keeps for itself is under 1 MB)
  assert.ok(+stdout < 1e6, 'heap grew by ' + stdout)
})

test('B4 review 10: the render\'s bubbles (bubblesNow): a group of four at work shows one; asking and failing show ' +
  'besides the speaker', async () => {
  const r = await stand({ kase: 'bubbles' })
  assert.equal(new Set(r.groups).size, 1)
  assert.ok(r.groups[0] >= 0)
  assert.equal(r.first.length, 1, JSON.stringify(r.first))
  const [a, b, c] = r.ids
  assert.deepEqual([...r.urgent].sort(), [a, b, c].sort())
})

test('bubbles\' de-overlap each frame (placeBubbles): four bubbles of one group move apart, the one asking keeps ' +
  'its place at its head, none moves more than 3 heights and gaps; the buffers are kept from frame to frame',
async () => {
  const r = await stand({ kase: 'place' })
  const box = r.at.map(b => ({ x: parseFloat(b.left) / 100 * r.LW, y: parseFloat(b.top) / 100 * r.LH }))
  const head = r.at.map(b => ({ x: Math.min(0.92 * r.LW, Math.max(0.08 * r.LW, b.head[0])), y: b.head[1] - 12 }))
  const overlaps = list => {
    let n = 0
    for (let i = 0; i < list.length; i++)
      for (let j = 0; j < i; j++)
        if (Math.abs(list[i].x - list[j].x) * 2 < 120 && Math.abs(list[i].y - list[j].y) < 14) n++
    return n
  }
  // the one asking (the fourth) at its head
  assert.ok(Math.abs(box[3].y - head[3].y) < 1e-6, JSON.stringify(box[3]))
  for (let i = 0; i < 4; i++) {
    assert.equal(box[i].x, head[i].x)
    assert.ok(head[i].y - box[i].y >= 0 && head[i].y - box[i].y <= 3 * 16 + 1e-6, JSON.stringify([box, head]))
  }
  assert.ok(overlaps(head) >= 3, 'they overlap at their heads: ' + overlaps(head))
  assert.ok(overlaps(box) < overlaps(head) / 2, JSON.stringify(box))
  assert.ok(r.sameBuf)
})

test('B4 review 3: a scene from elsewhere (sent through SceneWire): more people than places still spread one a ' +
  'cell over spare cells near the floor, never stacked', async () => {
  const r = await stand({ kase: 'many', doc: 'tiny', n: 9, foreign: true })
  assert.equal(r.places.length, 3)
  const cells = r.people.map(p => key([Math.floor(p.x), Math.floor(p.y)]))
  assert.equal(new Set(cells).size, 9, JSON.stringify(cells))
  assert.ok(r.same.every(Boolean))
})

test('B4 review 9: spare cells are ranked by walking from the places, not across a wall: a walled room\'s ' +
  'overflow stands outside its door, never just behind its north wall', async () => {
  const r = await stand({ kase: 'many', doc: 'room', n: 6 })
  const placed = new Set(r.places.map(key))
  const out = r.people.map(p => [Math.floor(p.x), Math.floor(p.y)]).filter(c => !placed.has(key(c)))
  assert.equal(out.length, 6 - r.places.length)
  assert.equal(new Set(out.map(key)).size, out.length)
  for (const c of out) assert.ok(c[1] >= 6, 'behind the wall: ' + key(c) + ' of ' + JSON.stringify(out))
})
