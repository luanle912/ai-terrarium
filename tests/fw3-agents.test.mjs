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

test('B4: one bubble a standing group: the one who last spoke; rotating as another speaks; the selected, hovered, ' +
  'asking or failing first; desks and those alone untouched', async () => {
  const { loadBubbleLogic } = await import('./load-bubble-logic.mjs')
  const B = loadBubbleLogic()
  const ag = (id, status, group, extra = {}) =>
    ({ id, status, tool: ['Edit', 'a.ts'], actNow: null, target: null, pinned: true, group, first: false, ...extra })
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
  // b asks for approval (first): b, whoever spoke last
  list[1] = ag('b', 'permission', 0, { first: true })
  B.step(mem, list, 2500)
  list[0] = ag('a', 'thinking', 0)
  B.step(mem, list, 3000)
  assert.deepEqual([...B.quiet(mem, list)].sort(), ['a', 'c', 'd'])
  // no group anywhere: nobody quiet
  assert.equal(B.quiet(mem, list.map(x => ({ ...x, group: -1 }))).size, 0)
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
