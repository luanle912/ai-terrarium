// People hold their desk and spot by id across layouts, and with no desk they stand and work
// (docs/plans/2026-11-20-island-builder-gd2-plan.md, Task 5; web/office-rebuilt.js, web/build-stand.js). Each case runs
// the 16-person scene (20 for every desk removed) in a process of its own (tests/fixtures/rebuilt-run.mjs), adopts a
// layout through LayoutSync at step AT and runs on.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { SEED } from './scene-oplog.mjs'
import { loadWeb } from './web.mjs'

const run = promisify(execFile)
const RUNNER = new URL('./fixtures/rebuilt-run.mjs', import.meta.url).pathname
const env = { ...process.env }
delete env.TERRARIUM_SCENE_INJECT
const AT = '2026-07-20T12:00:00'
// every case at once, each in its own process
const CASES = ['desk3-zone', 'desk3-any', 'desk3-none', 'all', 'move5', 'spots', 'sub', 'pot', 'xmas', 'wake']
const results = Object.fromEntries(CASES.map(kase => [kase, (async () => {
  const scene = { at: AT, agents: kase === 'all' ? 20 : 16, seed: SEED, sleigh: false }
  const { stdout } = await run(process.execPath, [RUNNER, JSON.stringify({ scene, kase })], { env, maxBuffer: 1 << 26 })
  return JSON.parse(stdout)
})()]))
const of = (list, id) => list.find(a => a.id === id)
const STAND = /^stand:-?\d+,-?\d+$/
// someone arrived at their place to stand: there (at its group's spot, GĐ5 Q5: 0.2 in toward the group's middle),
// still, holding it
const { BuildStand } = loadWeb('build-stand')
const spotsOf = r => (r.spots ??= BuildStand.spots(r.stand, BuildStand.groups(r.stand)))
const standsAt = (r, a) => {
  assert.match(String(a.goalKey), STAND, JSON.stringify(a))
  const i = r.stand.findIndex(p => p.tile.join(',') === a.standAt), s = r.stand[i], pt = s && spotsOf(r).pt[i]
  assert.ok(s && !a.moving && a.x === pt[0] && a.y === pt[1], JSON.stringify(a))
  return s
}
const nobodyLeft = r => {
  assert.deepEqual(r.now.filter(a => a.leaving), [], 'nobody leaves')
  assert.deepEqual(r.after.filter(a => a.why === 'no-desk'), [])
  assert.deepEqual(r.warned, [])
}

test('desk.3 removed while its owner sits: a free desk in the same zone first', async () => {
  const r = await results['desk3-zone'], o = r.setup.owner
  nobodyLeft(r)
  assert.equal(of(r.now, o).deskId, 'desk.2', 'desk.2 is in desk.3\'s zone, desk.15 is not')
  const a = of(r.after, o), d = r.desks[a.desk]
  assert.ok(a.seated && a.x === d.gx + 1 && a.y === d.gy + 1.45, 'walked there and sat down')
})

test('desk.3 removed, no free desk in its zone: any free desk', async () => {
  const r = await results['desk3-any'], o = r.setup.owner
  nobodyLeft(r)
  assert.equal(of(r.now, o).deskId, 'desk.15')
  assert.ok(of(r.after, o).seated)
})

test('desk.3 removed, no desk free: the owner stands and works', async () => {
  const r = await results['desk3-none'], o = r.setup.owner
  nobodyLeft(r)
  assert.equal(of(r.now, o).deskId, null)
  assert.equal(of(r.now, o).desk, -1)
  const a = of(r.after, o)
  assert.equal(a.status, 'working')
  standsAt(r, a)
  assert.equal(r.after.length, r.now.length)
})

test('every desk removed with 20 people: 20 stand and work on 20 different cells, nobody leaves', async () => {
  const r = await results.all
  assert.equal(r.standersBefore, 4, 'four had no desk from the start, and were not turned away')
  assert.equal(r.now.length, r.count)
  assert.equal(r.after.length, r.count, 'nobody gone')
  nobodyLeft(r)
  const owners = r.after.filter(a => !a.parent)
  assert.equal(owners.length, 20)
  const cells = new Set(r.after.map(a => standsAt(r, a).tile.join(',')))
  assert.equal(cells.size, r.after.length, 'each on a cell of their own')
  // none on a seat, a spot, the door's cells or the stairs (BuildStand), so nobody stands in another's way there
  for (const k of ['0,7', '-1,7', '27,7', '22,14']) assert.ok(!cells.has(k), k)
})

test('desk.5 moved to (30, 20): its owner keeps it, and sits at it where it stands now', async () => {
  const r = await results.move5, o = r.setup.owner
  nobodyLeft(r)
  for (const a of [of(r.now, o), of(r.after, o)]) {
    assert.equal(a.deskId, 'desk.5')
    const d = r.desks[a.desk]
    assert.deepEqual([d.gx, d.gy], [30, 20])
  }
  const a = of(r.now, o)
  assert.ok(a.seated && a.x === 31 && a.y === 21.45)
  // everyone else kept their desk too
  for (const b of r.now.filter(b => !b.parent && b.id !== o)) assert.equal(r.desks[b.desk] && b.deskId, b.deskId)
})

test('spots removed while in use: those people let go and leave not all at once; the others keep theirs by key', async () => {
  const r = await results.spots, { gone, kept } = r.setup
  nobodyLeft(r)
  const holds = gone.map(id => of(r.now, id))
  for (const a of holds) {
    assert.equal(a.idleSpot, null)
    assert.equal(a.spotKey, null)
    assert.equal(a.goalKey, 'hold')
    assert.ok(a.hold >= 0 && a.hold < 3, String(a.hold))
  }
  assert.equal(new Set(holds.map(a => a.hold)).size, 3, 'staggered (LookChange.stagger)')
  const k = of(r.now, kept)
  assert.equal(k.spotKey, 'bench#0')
  assert.equal(r.spotKeys[k.idleSpot], 'bench#0', 'its index follows its key')
  assert.notEqual(k.idleSpot, r.setup.at[kept].index, 'the bench\'s number moved')
  assert.equal(k.goalKey, 'idle' + k.idleSpot, 'and nobody at it starts over')
  assert.ok(!r.spotKeys.includes('pantry.fridge#0'))
  // a few seconds on, those sent off have gone on to another spot
  for (const id of gone) {
    const a = of(r.after, id)
    assert.notEqual(a.goalKey, 'hold')
    assert.ok(a.spotKey && !a.spotKey.startsWith('pantry.fridge') && !a.spotKey.startsWith('pantry.island#'), a.spotKey)
  }
})

test('a standing parent: its sub-agent stands beside it, in its group', async () => {
  const r = await results.sub, p = of(r.after, r.setup.parent), s = of(r.after, r.setup.sub)
  nobodyLeft(r)
  const ps = standsAt(r, p).tile, ss = standsAt(r, s).tile
  const far = Math.hypot(ps[0] - ss[0], ps[1] - ss[1])
  // (GĐ5 Q5 rule a) a place of its parent's group; that full (here: the parent's three neighbours in the list took it
  // before the sub-agent's turn), the nearest place nobody else holds
  const ix = a => r.stand.findIndex(c => c.tile.join(',') === a.standAt), { group } = spotsOf(r)
  const mates = r.after.filter(a => a.id !== s.id && a.standAt != null && group[ix(a)] === group[ix(p)])
  if (group[ix(s)] !== group[ix(p)]) {
    assert.equal(mates.length, BuildStand.groups(r.stand)[group[ix(p)]].at.filter(i => i >= 0).length, 'full')
    const others = new Set(r.after.filter(a => a.id !== s.id).map(a => a.standAt))
    const near = Math.min(...r.stand.map(c => (others.has(c.tile.join(',')) ? Infinity
      : Math.hypot(c.tile[0] - ps[0], c.tile[1] - ps[1]))))
    assert.equal(far, near)
    // (the groups pack the standing two rows deep, so the nearest free place may be two cells off)
    assert.ok(far <= 2, 'beside it: ' + far)
  } else assert.ok(far <= 1.5, 'next to it: ' + far)
})

test('someone on a cell a new item takes is put on the nearest cell people stand on', async () => {
  const r = await results.pot, a = of(r.now, r.setup.who), [x, y] = r.setup.cell
  assert.ok(Math.floor(a.x) !== x || Math.floor(a.y) !== y, 'off the pot')
  assert.ok(Math.hypot(a.x - (x + 0.5), a.y - (y + 0.5)) <= 1, 'beside it')
})

test('standers while the event comes and goes: none left on the big tree\'s cells, never two on one cell', async () => {
  const r = await results.xmas
  nobodyLeft(r)
  assert.deepEqual([r.on.event, r.off.event], [true, false])
  assert.ok(r.on.places < r.off.places, 'the event\'s scene has fewer places to stand')
  for (const phase of [r.on, r.off]) {
    const standing = phase.who.filter(a => a.standAt != null && !a.parent && a.desk < 0)
    assert.ok(standing.length >= 16, String(standing.length))
    const at = standing.map(a => a.standAt)
    assert.equal(new Set(at).size, at.length, 'never two on one cell')
    for (const a of phase.who) if (STAND.test(String(a.goalKey)) && !a.moving) {
      assert.ok(!a.blocked && !a.tree, JSON.stringify(a))
      assert.equal(a.cell, a.standAt, 'on the cell they hold')
    }
  }
  const a = of(r.on.who, r.setup.who)
  assert.notEqual(a.standAt, r.setup.tree, 'the one on the tree\'s cell moved off it')
  assert.notEqual(a.cell, r.setup.tree)
})

test('B14: the wake branch of updateAgent with no desk does not throw', async () => {
  const r = await results.wake
  assert.equal(r.setup.threw, null)
  assert.equal(r.setup.a.sleeping, false)
  assert.equal(r.setup.a.seated, false)
})

test('BuildStand: floor cells but seats, spots, the door and the stairs, in (y, x); with no floor the lawn by the door', () => {
  const { LayoutBuild } = loadWeb('layout-build')
  const { LayoutDefault } = loadWeb('layout-default')
  const { BuildGrid } = loadWeb('build-grid')
  const b = LayoutBuild.build(LayoutDefault.make()), L = b.legacy, list = b.places.stand
  assert.equal(L.stand, list)
  // a scene from elsewhere without the build's list (its enumerable keys only) gets the same one from its own sets
  assert.deepEqual(loadWeb('scene-layout').SceneLayout.standOf({ ...L }), list)
  const keys = list.map(s => s.tile.join(','))
  assert.equal(new Set(keys).size, keys.length)
  for (const s of list) {
    assert.ok(b.grid.has(s.tile.join(','), BuildGrid.FLOOR) && b.grid.has(s.tile.join(','), BuildGrid.PERSON))
    assert.deepEqual(s.pt, [s.tile[0] + 0.5, s.tile[1] + 0.5])
  }
  const sorted = [...list].sort((p, q) => p.tile[1] - q.tile[1] || p.tile[0] - q.tile[0])
  assert.deepEqual(list, sorted)
  const off = new Set([...b.seats.map(s => s.tile.join(',')), ...L.IDLE_SPOTS.map(s => s.tile.join(',')), '0,7', '-1,7',
    ...L.WC.floor])
  assert.deepEqual(keys.filter(k => off.has(k)), [])
  // no floor: grass within 6 cells of the door, nearest first
  const d = LayoutDefault.make()
  d.floors = []
  const n = LayoutBuild.build(d).places.stand, far = c => Math.hypot(c.tile[0] - 0, c.tile[1] - 7)
  assert.ok(n.length > 0)
  for (let i = 1; i < n.length; i++) assert.ok(far(n[i - 1]) <= far(n[i]))
  assert.ok(n.every(c => Math.abs(c.tile[0]) <= 6 && Math.abs(c.tile[1] - 7) <= 6))
})

// C28 (GĐ3 Task 11): the idle spots stay in document order, each block's where its item is, when the restroom and the
// smoking corner move or go (each kept, moved or removed, all nine together): exactly the spots of the user's own
// default less the removed block's, in the same order, the moved one's shifted with it; spotKeys (what people hold a
// spot by, web/office-rebuilt.js) the same list, and nobody's spot index points at another's key.
test('C28: the spots\' order is the document\'s when the restroom or the smoking corner moves or goes (move x remove)',
  () => {
    const { LayoutBuild } = loadWeb('layout-build')
    const { LayoutDefault } = loadWeb('layout-default')
    const { LayoutOps } = loadWeb('layout-ops')
    const D = LayoutDefault.make(), base = LayoutBuild.build(D, { own: true })
    const keys = b => b.spots.map(s => s.key)
    const STEP = { wc: [1, 2], smoke: [-2, 3] }
    for (const wc of ['kept', 'moved', 'removed'])
      for (const smoke of ['kept', 'moved', 'removed']) {
        let doc = D
        const how = { wc, smoke }
        for (const id of ['wc', 'smoke']) {
          if (how[id] === 'moved') doc = LayoutOps.moveItems(doc, [id], ...STEP[id])
          if (how[id] === 'removed') doc = LayoutOps.removeItems(doc, [id])
        }
        const b = LayoutBuild.build(doc, { own: true }), label = `restroom ${wc}, smoking corner ${smoke}`
        const gone = id => how[id] === 'removed'
        const want = keys(base).filter(k => !['wc', 'smoke'].some(id => gone(id) && k.startsWith(id + '#')))
        assert.deepEqual(keys(b), want, label)
        assert.deepEqual(b.legacy.spotKeys, want, label + ': spotKeys')
        // document order: each item's spots where the item stands in the document (no block's after the items; the
        // arcades' and the sofa's late spots after them all, GĐ5 Task 6: tests/subagent-desk.test.mjs)
        const at = id => doc.items.findIndex(it => it.id === id),
          late = new Set(b.items.filter(p => p.def.spots.some(s => s.late)).map(p => p.it.id))
        const order = b.spots.map(s => s.key.slice(0, s.key.lastIndexOf('#')))
          .filter(id => at(id) >= 0 && !late.has(id)).map(at)
        assert.deepEqual(order, [...order].sort((p, q) => p - q), label + ': in document order')
        for (const id of ['wc', 'smoke']) {
          const was = base.spots.filter(s => s.key.startsWith(id + '#')),
            now = b.spots.filter(s => s.key.startsWith(id + '#'))
          if (gone(id)) assert.deepEqual(now, [], label)
          else {
            const [dx, dy] = how[id] === 'moved' ? STEP[id] : [0, 0]
            assert.deepEqual(now.map(s => s.tile), was.map(s => [s.tile[0] + dx, s.tile[1] + dy]), label + ' ' + id)
          }
        }
        assert.equal(b.legacy.IDLE_SPOTS.some(s => s.act === 'wc'), !gone('wc'), label)
        assert.equal(b.legacy.IDLE_SPOTS.some(s => s.act === 'smoke'), !gone('smoke'), label)
      }
  })
