// People sit in their project's zone and come in by their building's door (docs/plans/2026-11-20-island-builder-gd3-
// plan.md, Task 10; web/office-zones.js, web/build-entries.js). Each case runs in a process of its own
// (tests/fixtures/zones-run.mjs): its layout adopted before the office is made, what it tests done at step AT, then the
// scene drawn once.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { SEED } from './scene-oplog.mjs'
import { loadWeb } from './web.mjs'
import { town } from '../tools/fixtures/town-layout.js'

const run = promisify(execFile)
const RUNNER = new URL('./fixtures/zones-run.mjs', import.meta.url).pathname
const env = { ...process.env }
delete env.TERRARIUM_SCENE_INJECT
const AT = '2026-07-20T12:00:00'
// people at the start (seated, the sim's), and how many steps (the stand case runs 600 frames past its step 101)
const SETUP = { town: [0], nodoor: [0], default: [0], build: [16], stand: [20, 703], counts: [0], carry: [0],
  readopt: [0], rotate: [0], reload: [0], reloadSub: [0] }
const results = Object.fromEntries(Object.entries(SETUP).map(([kase, [agents, steps]]) => [kase, (async () => {
  const scene = { at: AT, agents, seed: SEED, sleigh: false, ...(steps ? { steps } : {}) }
  const { stdout } = await run(process.execPath, [RUNNER, JSON.stringify({ scene, kase })], { env, maxBuffer: 1 << 26 })
  return JSON.parse(stdout)
})()]))
const near = (p, q) => Math.abs(p[0] - q[0]) < 1e-9 && Math.abs(p[1] - q[1]) < 1e-9

test('town: p1 (A\'s west zone) sits there while it has room; full, the rest go by today\'s rule', async () => {
  const r = await results.town
  assert.deepEqual(r.zones.map(z => z.project), ['p1', null, 'p2', 'p3'])
  const of = dk => r.people.filter(p => p.dept === dk)
  const p1 = of('p1')
  assert.equal(p1.length, 10)
  assert.deepEqual(p1.slice(0, 8).map(p => p.zone), [0, 0, 0, 0, 0, 0, 0, 0], 'the first eight fill A1')
  // A1 full: a zone p1 holds the most of (none other), then one nobody holds: A's east zone (no project)
  assert.deepEqual(p1.slice(8).map(p => p.zone), [1, 1])
  // p2 and p3 in their own zones, never in A's east zone while it was free (today's rule alone would send p2 there)
  assert.deepEqual(of('p2').map(p => p.zone), Array(7).fill(2))
  assert.deepEqual(of('p3').map(p => p.zone), Array(7).fill(3))
  assert.deepEqual(r.owners, ['p1', 'p1', 'p2', 'p3'])
  assert.equal(new Set(r.people.map(p => p.desk)).size, 24, 'one desk each')
})

test('town: someone at a desk in B appears at B\'s door and walks in from its inner cell', async () => {
  const r = await results.town
  // one flood per door: every desk's door is its own building's
  const doorOf = Object.fromEntries(r.doors.map((d, i) => [d.bld, i]))
  for (const p of r.people) {
    const d = r.doors[doorOf[p.bld]]
    assert.equal(r.entries[p.desk], doorOf[p.bld], `desk ${p.desk}`)
    assert.deepEqual([p.x, p.y], d.pt, `${p.dept} appears at ${d.id}'s point`)
    assert.equal(p.goal, 'seat')
    // the first route is worked out from the door's inner cell (not from wherever ⌊pt⌋ maps to)
    assert.ok(p.fromInner.length > 0)
    assert.deepEqual(p.route.slice(0, p.fromInner.length - 1), p.fromInner.slice(0, -1), `${p.id}'s route`)
    assert.ok(Math.abs(p.route[0][0] - 0.5 - d.inner[0]) + Math.abs(p.route[0][1] - 0.5 - d.inner[1]) <= 1,
      'its first step is next to the inner cell')
  }
  const B = r.doors.find(d => d.id === 'door.B')
  for (const p of r.people.filter(p => p.dept === 'p2')) assert.deepEqual([p.x, p.y], B.pt)
  // and goes out by the door nearest to them (GĐ5 Q4: from just inside it, the one they came in by)
  assert.deepEqual(r.exit.goal, { key: 'exit', tile: B.inner, pt: B.pt })
})

test('a desk no door reaches: the foot of its building\'s stairs; no stairs, the landing (the dock)', async () => {
  const r = await results.nodoor
  const [p1, p2, p3] = r.people
  assert.equal(r.entries[p1.desk], -1)
  assert.ok(near([p1.x, p1.y], [18.5, 0.5]) || near([p1.x, p1.y], [19.5, 0.5]), 'below stairs.A: ' + [p1.x, p1.y])
  assert.equal(r.entries[p2.desk], -1)
  // (GĐ5 Task 3: the landing, the boat dock: [-5, 12] on the medium island)
  assert.deepEqual(r.landing, [-5, 12])
  assert.deepEqual([p2.x, p2.y], [r.landing[0] + 0.5, r.landing[1] + 0.5])
  assert.deepEqual([p3.x, p3.y], [6, 17.1], 'C keeps its door')
})

test('the default: everyone (sub-agents and the deskless too) appears at [-0.9, 7] as in GĐ2', async () => {
  const r = await results.default
  assert.deepEqual(r.door, { tile: [0, 7], pt: [-0.9, 7] })
  assert.deepEqual(r.entries, Array(16).fill(0))
  for (const e of r.entryFor) assert.deepEqual(e, r.door)
  assert.equal(r.people.length, 21)
  assert.equal(r.people.filter(p => p.desk < 0).length, 4, 'four with no desk')
  for (const p of r.people) assert.deepEqual([p.x, p.y], [-0.9, 7], `${p.id}`)
  assert.equal(r.sub.parent, r.people[0].id)
})

test('C15: building, a desk taken out while its owner sits there: the draw neither throws nor puts them elsewhere',
  async () => {
    const r = await results.build, { sitter, sleeper, next, d5 } = r.setup
    assert.equal(r.stations.length, 15, 'every desk of the draft drawn')
    assert.ok(!r.stations.some(s => s.id === 'desk.3'))
    assert.ok(!r.stations.some(s => s.owner === sitter), 'desk.3\'s owner owns no other desk')
    assert.equal(r.stations.find(s => s.id === 'desk.4').owner, next, 'desk.4 (now the third) keeps its owner')
    assert.deepEqual(r.sleepers, [{ id: sleeper, at: d5 }], 'the sleeper is drawn at desk.5, where it still stands')
  })

test('C17: 600 frames with 20 people standing: standGoal makes no new string (its key kept on them)', async () => {
  const r = await results.stand
  assert.equal(r.people, 20)
  assert.equal(r.calls, 20, 'all 20 stand (standGoal each frame)')
  assert.deepEqual(r.sets, Array(20).fill(0), 'a.standKey never set again')
  assert.deepEqual(r.goals, Array(20).fill(1), 'one goal object each, the same every frame')
  for (const [key, at] of r.keys) assert.equal(key, 'stand:' + at)
})

test('colOwners and freeDeskFor with no work zone, and with five, do not throw', async () => {
  const r = await results.counts
  assert.deepEqual(r.none, { owners: [], free: -1 })
  assert.equal(r.work, 5)
  assert.equal(r.five.owners.length, 5)
  assert.ok(r.five.free >= 0)
})

test('sign.zone: the project\'s name (cut as the floor\'s word) in a work zone with one; a blank board elsewhere',
  async () => {
    const r = await results.town
    const signs = r.signs
    assert.deepEqual(signs.find(s => s.x === 15 && s.y === -7), { x: 15, y: -7, text: 'P1', dk: 'p1' })
    const lawn = signs.filter(s => !(s.x === 15 && s.y === -7))
    assert.ok(lawn.length >= 1)
    for (const s of lawn) assert.deepEqual([s.text, s.dk], ['', null])
  })

test('built.entries: one flood per door, cheap on town() (median of 20)', () => {
  const { LayoutBuild } = loadWeb('layout-build'), { BuildEntries } = loadWeb('build-entries')
  const b = LayoutBuild.build(town(), { own: true })
  assert.equal(b.entries.length, b.desks.length)
  assert.deepEqual([...b.entries], [...BuildEntries.make(b.shell, b.grid, b.desks)])
  for (const d of b.desks) assert.equal(b.desks[b.deskIndex.get(d.id)], d)
  const t = []
  for (let i = 0; i < 20; i++) {
    const s = performance.now()
    BuildEntries.make(b.shell, b.grid, b.desks)
    t.push(performance.now() - s)
  }
  t.sort((p, q) => p - q)
  assert.ok(t[10] < 2, `entries ${t[10].toFixed(3)} ms`)
})

test('building: a wall splitting a zone carries its project; the page paints and checks that one (I1)', async () => {
  const c = (await results.carry).carry
  assert.equal(c.builds, 1, 'one build for the stroke')
  assert.equal(c.past, 1)
  assert.ok(c.seeds.some(z => z.project === 'p1'), JSON.stringify(c.seeds))
  assert.deepEqual(c.editor, c.fresh, 'the editor: a fresh build of the carried document')
  assert.deepEqual(c.painted, c.fresh, 'painted (floor tint, zone signs): the carried projects')
  assert.deepEqual(c.owners, c.fresh, 'colOwners: the carried projects')
  assert.deepEqual(c.fresh, ['p1', null, null, 'p2', 'p3'], 'A split: p1 on its larger half')
  assert.equal(c.sign, 'P1', "the sign in p1's half says its name")
  assert.deepEqual(c.issues, c.freshIssues, 'the issues: the carried document\'s')
})

test('a new layout adopted under seated people: each takes a desk in their project\'s zone (GĐ3 Task 15)',
  async () => {
    const r = await results.readopt
    assert.deepEqual(r.readopt, [['p3', 'p3'], ['p2', 'p2'], ['p1', 'p1']])
  })

test('I1: a kept desk in a zone now given another project: moved to a free desk of their own; none free, stay',
  async () => {
    const r = await results.rotate
    const zones = list => list.map(([dept, project]) => [dept, project])
    assert.deepEqual(zones(r.rotateBefore), [['p1', 'p1'], ['p2', 'p2'], ['p3', 'p3']])
    assert.deepEqual(zones(r.rotate), [['p1', 'p1'], ['p2', 'p2'], ['p3', 'p3']], 'each moved to their project')
    assert.notDeepEqual(r.rotate.map(p => p[2]), r.rotateBefore.map(p => p[2]), 'to other desks')
    assert.deepEqual(zones(r.backAgain), [['p1', 'p1'], ['p2', 'p2'], ['p3', 'p3']])
    // no free desk in their own zone: nobody shuffled
    assert.deepEqual(r.noFree.map(p => p[2]), r.backAgain.map(p => p[2]))
    assert.equal(r.noFreeHeld, true)
  })

test('US-39: a reload: the first document adopted seats everyone again by the zone rules, at once', async () => {
  const r = await results.reload
  assert.equal(r.freshAfter, false)
  assert.ok(r.reloadBefore.slice(0, 3).every(p => p === null), 'seated on the default first: no project zone')
  for (const p of r.reload.filter(p => p.dept === 'p2')) {
    assert.equal(p.project, 'p2', 'in p2\'s zone')
    assert.equal(p.seated, true, 'still seated: put at the new desk, no walk')
    assert.ok(near(p.at, [1, 1.45]), 'at the new desk: ' + p.at)
  }
  // (GĐ5 Q6: the sub-agent at the free desk of p2's zone nearest its parent's, seated there at once; it stood beside
  // its parent's desk on the default, whose zone had none free)
  assert.equal(r.reloadSub.desk, false)
  assert.equal(r.reloadSub.own, true)
  assert.equal(r.reloadSub.project, 'p2')
  assert.equal(r.reloadSub.seated, true)
  assert.ok(near(r.reloadSub.at, [1, 1.45]), 'at its own desk: ' + r.reloadSub.at)
  assert.equal(r.reloadSub.goal, r.reloadSub.key)
})

// fix-wave re-review m1: on the first adopt a sub-agent no longer holds its parent's old desk against the parent
test('US-39: desks scarce on a reload: the parent gets the one desk its sub-agent used to hold the id of', async () => {
  const r = await results.reloadSub
  assert.equal(r.subWas, true, 'the sub-agent held its parent\'s desk id on the default')
  assert.equal(r.reloadSub.parent, r.reloadSub.kept, 'the parent sits at the one desk')
  assert.ok(r.reloadSub.desk >= 0)
  assert.equal(r.reloadSub.sub, r.reloadSub.kept, 'the sub-agent goes with its parent')
  // no free desk in the zone (none at all): it stands beside the parent's new desk at once, no walk (the first
  // document's sub branch, web/office-rebuilt.js layoutAdopted)
  assert.equal(r.reloadSub.own, false)
  assert.ok(near(r.reloadSub.at, [2.45, 0.55]), 'beside the parent\'s new desk: ' + r.reloadSub.at)
  assert.equal(r.reloadSub.goal, r.reloadSub.key)
  assert.equal(r.reloadSub.path, 0)
})

test('G3: a zone given a project at Done pulls that project\'s seated sessions to its free desks; others stay',
  async () => {
    const r = await results.reload
    assert.equal(r.g3.p1, 'p1')
    assert.equal(r.g3.p1Walks, true, 'a later adopt: they get up and walk')
    assert.equal(r.g3.p2Kept, true)
  })
