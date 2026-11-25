// People with no desk stand and work in groups of four, two or one, holding a laptop lit by their status (GĐ5 Task 5;
// docs/plans/2026-11-24-island-builder-gd5-plan.md Q5, Q7, Q18). The groups are BuildStand.groups (pure, once per
// Built); who takes which place is web/office-rebuilt.js standGoal (rules a–d, nothing allocated while the place stays);
// the pose is web/office-draw-stand.js drawStander. The office cases run in processes of their own
// (tests/fixtures/stand-run.mjs).
import './page-env.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { loadWeb } from './web.mjs'

const { BuildStand } = loadWeb('build-stand')
const cells = list => list.map(([x, y]) => ({ tile: [x, y], pt: [x + 0.5, y + 0.5] }))
const block = (w, h, x0 = 0, y0 = 0) => {
  const out = []
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) out.push([x, y])
  return cells(out)
}
const members = g => [...g.at].filter(i => i >= 0)
// every place in exactly one group
const partition = (stand, groups) => {
  const seen = new Array(stand.length).fill(0)
  for (const g of groups) for (const i of members(g)) seen[i]++
  assert.deepEqual(seen, new Array(stand.length).fill(1))
}

test('groups: a 4 × 4 block of floor is four groups of four, each a 2 × 2 block, in the places\' order', () => {
  const stand = block(4, 4), groups = BuildStand.groups(stand)
  assert.equal(groups.length, 4)
  partition(stand, groups)
  for (const g of groups) {
    assert.ok(g.at instanceof Int16Array && g.at.length === 4)
    const t = members(g).map(i => stand[i].tile), xs = new Set(t.map(c => c[0])), ys = new Set(t.map(c => c[1]))
    assert.deepEqual([t.length, xs.size, ys.size], [4, 2, 2])
    assert.deepEqual(g.mid, [Math.min(...xs) + 1, Math.min(...ys) + 1])
  }
  // the groups in the order of their first place; each group's places in the list's order
  const firsts = groups.map(g => g.at[0])
  assert.deepEqual(firsts, [...firsts].sort((a, b) => a - b))
  for (const g of groups) assert.deepEqual([...g.at], [...g.at].sort((a, b) => a - b))
  assert.ok(Object.isFrozen(groups) && Object.isFrozen(groups[0]))
})

test('groups: a row of five is two pairs side by side and one alone; a column pairs up and down', () => {
  const row = block(5, 1), g = BuildStand.groups(row)
  assert.deepEqual(g.map(x => [...x.at]), [[0, 1, -1, -1], [2, 3, -1, -1], [4, -1, -1, -1]])
  partition(row, g)
  assert.deepEqual(g.map(x => x.mid), [[1, 0.5], [3, 0.5], [4.5, 0.5]])
  const col = block(1, 3), c = BuildStand.groups(col)
  assert.deepEqual(c.map(x => [...x.at]), [[0, 1, -1, -1], [2, -1, -1, -1]])
  // across, first: an L of three is the pair across and one alone
  const L = cells([[0, 0], [1, 0], [0, 1]])
  assert.deepEqual(BuildStand.groups(L).map(x => [...x.at]), [[0, 1, -1, -1], [2, -1, -1, -1]])
  assert.deepEqual(BuildStand.groups([]), [])
})

test('groups: any order of places (the lawn by the door, nearest first) still finds the blocks', () => {
  const stand = cells([[3, 3], [2, 2], [3, 2], [2, 3], [5, 5]])
  const g = BuildStand.groups(stand)
  partition(stand, g)
  assert.deepEqual(g.map(x => members(x).length), [4, 1])
  assert.deepEqual(g[0].mid, [3, 3])
})

test('spots: 0.2 of a cell in toward the middle; the back half faces front, the front half faces in', () => {
  const stand = block(2, 2), groups = BuildStand.groups(stand), s = BuildStand.spots(stand, groups)
  assert.deepEqual(s.pt.map(p => p.map(v => Math.round(v * 100) / 100)), [[0.7, 0.7], [1.3, 0.7], [0.7, 1.3],
    [1.3, 1.3]])
  // back half (smaller x + y, then smaller y): (0,0) and (1,0) face front; (0,1) and (1,1) face in
  assert.deepEqual([...s.front], [1, 1, 0, 0])
  assert.deepEqual([...s.group], [0, 0, 0, 0])
  const pair = block(2, 1), p = BuildStand.spots(pair, BuildStand.groups(pair))
  assert.deepEqual(p.pt.map(q => q.map(v => Math.round(v * 100) / 100)), [[0.7, 0.5], [1.3, 0.5]])
  assert.deepEqual([...p.front], [1, 0])
  const one = cells([[4, 4]]), o = BuildStand.spots(one, BuildStand.groups(one))
  assert.deepEqual([o.pt[0], [...o.front]], [[4.5, 4.5], [1]])
})

test('places.groups: the build\'s own, made from places.stand once per Built', () => {
  const { LayoutBuild } = loadWeb('layout-build')
  const { LayoutDefault } = loadWeb('layout-default')
  for (const doc of [LayoutDefault.make(), LayoutDefault.blank('s'), LayoutDefault.blank('m')]) {
    const b = LayoutBuild.build(doc)
    assert.deepEqual(b.places.groups, BuildStand.groups(b.places.stand))
    partition(b.places.stand, b.places.groups)
  }
})

// ---- the office (each case a process of its own) ----
const exec = promisify(execFile)
const RUNNER = new URL('./fixtures/stand-run.mjs', import.meta.url).pathname
const env = { ...process.env }
delete env.TERRARIUM_SCENE_INJECT
const run = async opts => JSON.parse((await exec(process.execPath, [RUNNER, JSON.stringify(opts)], { env,
  maxBuffer: 1 << 26 })).stdout)

test('blank(\'m\'), no desk: ten people of two projects stand in groups of 4, 4 and 2, each project together', async () => {
  const r = await run({ kase: 'ten' })
  assert.equal(r.people.length, 10)
  const by = new Map()
  for (const p of r.people) {
    assert.ok(p.ix >= 0, JSON.stringify(p))
    assert.match(p.goal, /^stand:/)
    by.set(p.group, [...(by.get(p.group) || []), p])
  }
  assert.deepEqual([...by.values()].map(g => g.length).sort((a, b) => b - a), [4, 4, 2])
  // (rules b–d: the five of p1 came first, then the five of p2) one group mixes the two, the others are one project
  const mixed = [...by.values()].filter(g => new Set(g.map(p => p.dept)).size > 1)
  assert.equal(mixed.length, 1)
  // each stands at their group's spot (0.2 in toward the middle), facing as their half of the group does
  for (const p of r.people) {
    assert.deepEqual([p.x, p.y], r.spots.pt[p.ix])
    assert.equal(p.front, !!r.spots.front[p.ix])
    assert.equal(p.dirFront, p.front)
  }
  // nobody holds another's place, and the table says who holds each
  assert.equal(new Set(r.people.map(p => p.ix)).size, 10)
  for (const p of r.people) assert.equal(r.held[p.ix], p.id)
})

test('a sub-agent of someone standing stands in its parent\'s group', async () => {
  const r = await run({ kase: 'sub' })
  assert.equal(r.sub.group, r.parent.group)
  assert.notEqual(r.sub.ix, r.parent.ix)
})

test('one leaves: their place is free, the next to stand takes it, nobody else moves', async () => {
  const r = await run({ kase: 'leave' })
  assert.equal(r.freed, 0, 'the place is let go of as they leave')
  assert.equal(r.next.ix, r.left.ix)
  assert.deepEqual(r.after.filter(p => p.id !== r.next.id), r.before.filter(p => p.id !== r.left.id))
})

test('layoutAdopted with one desk added: the first standing sits there, the rest keep their places', async () => {
  const r = await run({ kase: 'desk' })
  assert.equal(r.first.desk >= 0, true)
  assert.equal(r.first.ix, -1)
  assert.deepEqual(r.after.filter(p => p.id !== r.first.id).map(p => [p.id, p.ix, p.standAt]),
    r.before.filter(p => p.id !== r.first.id).map(p => [p.id, p.ix, p.standAt]))
  assert.equal(r.held.filter(id => id === r.first.id).length, 0)
})

test('the hub (Q7): someone standing takes the first free place, at its middle, in no group', async () => {
  const r = await run({ kase: 'hub' })
  assert.deepEqual(r.people.map(p => p.ix), [0, 1, 2, 3, 4])
  for (const p of r.people) {
    assert.deepEqual(p.pt, r.stand[p.ix].pt)
    assert.equal(p.drawn, 'person')
  }
})

test('the pose: a laptop lit by the status (ST.error on error), no seated body; the walker is not drawn so', async () => {
  const r = await run({ kase: 'pose' })
  const { ST } = loadWeb('office-util')
  for (const front of [true, false]) {
    const d = r.pose[front ? 'front' : 'back']
    assert.ok(d.error.some(c => c.name === 'fillRect' && c.fill === ST.error[1]), 'the screen in error red')
    assert.ok(d.working.some(c => c.name === 'fillRect' && c.fill === ST.working[1]))
    assert.ok(!d.error.some(c => c.name === 'fillRect' && c.w === 10 && c.h === 11), 'no seated body')
    assert.ok(d.error.length <= 120, String(d.error.length))
  }
  assert.equal(r.walking, 'person', 'on the way to the place: the usual walker')
  assert.equal(r.standing, 'stander')
})

test('allocation trap: 600 frames, 32 standing: nothing allocated in standGoal, goalFor, drawPerson or drawStander',
  async () => {
  const r = await run({ kase: 'alloc' })
  assert.equal(r.standing, 32)
  assert.deepEqual(r.sites, [])
  // (and the trap bites: a planted array per call is seen)
  const p = await run({ kase: 'alloc', plant: true })
  assert.ok(p.sites.length > 0, 'the planted allocation is found')
})

test('canvas calls: a stander costs at most 80 calls a frame', async () => {
  const r = await run({ kase: 'calls' })
  assert.equal(r.standing, 32)
  assert.ok(r.per <= 80, String(r.per))
})

// ---- fix round 1: the hub as before GĐ5 (Q7), and a live sub-agent at its parent's desk ----
const hyp = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1])
const cellOf = k => k.split(',').map(Number)
test('the hub: a sub-agent stands at the free place nearest its standing parent\'s (no group)', async () => {
  const r = await run({ kase: 'hubSub' })
  const ps = cellOf(r.parent.standAt), ss = cellOf(r.sub.standAt), held = new Set(r.others)
  const near = Math.min(...r.stand.filter(c => !held.has(c.tile.join(','))).map(c => hyp(c.tile, ps)))
  assert.equal(hyp(ss, ps), near)
  assert.ok(near <= 1.5, String(near))
  // at the cell's middle, as before
  assert.deepEqual(r.sub.pt, r.stand[r.sub.ix].pt)
})

test('the hub: someone whose cell another holds takes the free place nearest the cell they had', async () => {
  const r = await run({ kase: 'hubLost' })
  const mine = cellOf(r.now.standAt), free = r.stand.filter((c, i) => !r.held[i] || r.held[i] === r.now.id)
  assert.equal(r.held[r.now.ix], r.now.id)
  assert.notDeepEqual(mine, r.had)
  assert.equal(hyp(mine, r.had), Math.min(...free.map(c => hyp(c.tile, r.had))))
  // not merely the first free place (what the groups' first pass would give the hub), and ties: the first in the list
  assert.notEqual(r.now.ix, r.firstFree)
  assert.equal(r.now.ix, r.stand.findIndex(c => hyp(c.tile, r.had) === hyp(mine, r.had) &&
    (!r.held[r.stand.indexOf(c)] || r.held[r.stand.indexOf(c)] === r.now.id)))
})

test('the hub\'s search for a place allocates nothing (600 frames, 32 people)', async () => {
  const r = await run({ kase: 'alloc', hub: true })
  assert.deepEqual(r.sites, [])
})

test('a live sub-agent that comes to its parent\'s desk lets go of its place to stand', async () => {
  const r = await run({ kase: 'liveSub' })
  assert.equal(r.before.desk, -1)
  assert.ok(r.heldBefore >= 0, 'it stood, holding a place')
  assert.ok(r.dad.desk >= 0)
  assert.equal(r.after.desk, r.dad.desk)
  assert.equal(r.after.ix, -1)
  assert.equal(r.heldAfter, -1, 'its place is free')
})
