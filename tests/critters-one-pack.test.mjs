// GĐ5 Task 7 (docs/plans/2026-11-24-island-builder-gd5-plan.md, Q8, Q9, Q10): the dogs are one pack, kennel or not
// (one DogLogic.step a frame; each dog goes to its own kennel, or to the den without one); the bears keep who they are
// when their count or their igloo changes (a cub fades in beside its mother or out where it stands; an igloo moved:
// they fade out where they are and in again at its door, CritterSync.FADE later); one way in for the scene's animals
// (critterScene: the places, then syncCritters, once a scene, never round again); each lake's ducks, fish and duckweed
// keep their own time (the hash salted by the lake's index, the first lake's as before). The allocation traps run in
// processes of their own (tests/fixtures/critters-run.mjs).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import './page-env.mjs'
import { loadWeb } from './web.mjs'
import { mulberry32 } from './scene-oplog.mjs'
import { terrain } from '../tools/fixtures/terrain-layout.js'

globalThis.React.createElement = (type, props, ...kids) => ({ type, props: props || {}, kids: kids.flat(Infinity) })
const S = loadWeb('office-scene')
const { ClaudeOffice } = loadWeb('office')
loadWeb('office-agents')
loadWeb('office-draw-critters')
loadWeb('office-draw-bears')
const { CritterSync } = loadWeb('office-critters-sync')
const { DogLogic } = loadWeb('dog-logic')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { IslandLakeLife } = loadWeb('island-lake-life')
const { IslandScenery } = loadWeb('island-scenery')
const { hash } = loadWeb('island-grid')

const DEFAULT = LayoutDefault.make()
const docWith = (edit = {}, drop = () => false, move = it => it) => ({
  ...DEFAULT,
  items: DEFAULT.items.filter(it => !drop(it)).map(move),
  critters: { ...DEFAULT.critters, ...edit },
})
const noKennel0 = it => it.id === 'kennel.0'

// the office's animals on today's island (tests/critters-layout.test.mjs's host), winter's look: the bears out
function host({ paused = false, seed = 7 } = {}) {
  S.adopt(LayoutBuild.build(DEFAULT))
  const h = Object.create(ClaudeOffice.prototype)
  Object.assign(h, {
    state: { paused },
    agents: [],
    env: { reduced: false },
    look: { extras: new Set(['bear', 'igloo']) },
    dogWorld: { ...S.DOG_PLACES, agents: [], hour: 12, snow: 0, calm: false, now: 0, rand: mulberry32(seed) },
  })
  h.dogs = DogLogic.create(h.dogWorld)
  h.critterScene()
  h.stepBears(0)
  return h
}
const use = (h, doc) => {
  const b = LayoutBuild.build(doc, { own: true })
  S.adopt(b.legacy)
  h.layoutAdopted()
  return b
}
const by = (h, id) => h.dogs.find(d => d.id === id)
const cell = d => Math.floor(d.x) + ',' + Math.floor(d.y)
function run(h, secs, hour = 12, each = () => {}) {
  const w = h.dogWorld
  w.hour = hour
  for (let i = 0, n = Math.round(secs * 10); i < n; i++) {
    w.now += 0.1
    h.dogsStep(w, 0.1)
    each()
  }
}
const bearsFor = (h, secs, dt = 0.1) => {
  for (let i = 0, n = Math.round(secs / dt); i < n; i++) h.stepBears(dt)
}

// ---- Q8: one pack ----
test('kennel.0 removed: the corgi (no kennel) and the kenneled dogs play together, one pack', () => {
  const h = host()
  use(h, docWith({}, noKennel0))
  assert.deepEqual([0, 1, 2].map(i => by(h, i).house), [-1, 0, 1])
  let mixed = 0
  run(h, 200, 12, () => {
    for (const d of h.dogs)
      if (d.partner && d.house >= 0 !== d.partner.house >= 0 && /^(play|chase|flee|bow)$/.test(d.act)) mixed++
  })
  assert.ok(mixed > 0, 'a game across kennel and no kennel within 2,000 steps')
})

test('one pack at night: the husky and the dalmatian in their kennels, the corgi asleep at the den', () => {
  const h = host()
  use(h, docWith({}, noKennel0))
  run(h, 240, 23)
  assert.equal(by(h, 1).act, 'inside')
  assert.equal(by(h, 2).act, 'inside')
  assert.deepEqual([by(h, 1).x, by(h, 1).y], S.DOG_HOUSES[0].front)
  assert.deepEqual([by(h, 2).x, by(h, 2).y], S.DOG_HOUSES[1].front)
  assert.equal(by(h, 0).act, 'sleep')
  assert.ok(h.dogWorld.den.some(c => c.join(',') === cell(by(h, 0))), 'the corgi at the den')
})

test('in the rain the kenneled dogs go in, and the one without a kennel is let go of its game', () => {
  const h = host()
  use(h, docWith({}, noKennel0))
  const [c, k] = [by(h, 0), by(h, 1)]
  DogLogic.startChase(c, k, h.dogWorld)
  h.dogWorld.wet = true
  run(h, 30)
  assert.equal(k.act, 'inside')
  assert.notEqual(c.partner, k, 'the corgi no longer chases a dog gone in')
  assert.ok(!/^(chase|flee|bow|play|home|inside)$/.test(c.act), c.act)
})

test('someone on the bench gets a dog lying beside them, a dog without a kennel too', () => {
  const h = host()
  use(h, docWith({}, noKennel0))
  const w = h.dogWorld,
    corgi = by(h, 0)
  assert.ok(w.rest, 'the default has the bench')
  // (only the corgi may come: the others are kept out)
  for (const d of h.dogs) if (d !== corgi) d.noCompany = Infinity
  w.agents = [{ id: 'a1', x: w.rest[0] + 1.5, y: w.rest[1] + 0.5, act: 'bench', at: true }]
  run(h, 1)
  assert.equal(corgi.act, 'company', 'on its way')
  run(h, 120)
  assert.equal(corgi.act, 'company')
  assert.equal(cell(corgi), w.rest.join(','))
})

test('one DogLogic.step a frame, with the same pack and world, kennels or not', () => {
  const real = DogLogic.step,
    calls = []
  DogLogic.step = (dogs, w, dt) => (calls.push([dogs, w, dt]), real(dogs, w, dt))
  try {
    for (const drop of [() => false, noKennel0, it => it.d === 'block.kennel']) {
      const h = host()
      use(h, docWith({}, drop))
      calls.length = 0
      run(h, 5)
      assert.equal(calls.length, 50, 'once a frame')
      for (const [dogs, w, dt] of calls) {
        assert.equal(w, h.dogWorld)
        assert.equal(dt, 0.1)
        assert.deepEqual(dogs.map(d => d.id), [0, 1, 2])
        assert.ok(dogs.every((d, i) => d === by(h, i)))
      }
      assert.equal(h.dogWorldOut, undefined)
    }
  } finally {
    DogLogic.step = real
  }
})

// ---- Q9: the bears ----
test('bears 2 -> 1: the mother is the same bear; the cub fades out where it stands, then is gone', () => {
  const h = host()
  bearsFor(h, 1)
  const [m, c] = h.bears,
    list = h.bears,
    at = [c.x, c.y]
  use(h, docWith({ bears: 1 }))
  assert.equal(h.bears, list, 'the same list')
  assert.equal(h.bears[0], m, 'the same mother')
  assert.equal(h.bears[1], c, 'the cub still drawn while it fades')
  assert.equal(c.fadeTo, 0)
  bearsFor(h, 0.6)
  assert.ok(c.fade > 0 && c.fade < 1, String(c.fade))
  assert.deepEqual([c.x, c.y], at, 'where it stood')
  bearsFor(h, 0.7)
  assert.equal(h.bears.length, 1)
  assert.equal(h.bears[0], m)
  assert.equal(m.fade, undefined, 'the mother was never faded')
})

test('bears 1 -> 2: the mother stays; a cub fades in beside her', () => {
  const h = host()
  use(h, docWith({ bears: 1 }))
  bearsFor(h, 2)
  const m = h.bears[0]
  assert.equal(h.bears.length, 1)
  use(h, docWith({ bears: 2 }))
  assert.equal(h.bears[0], m)
  const c = h.bears[1]
  assert.equal(c.kind, 'cub')
  assert.equal(c.fade, 0)
  assert.equal(c.fadeTo, 1)
  assert.ok(Math.hypot(c.x - m.x, c.y - m.y) < 1.6, 'beside her')
  assert.ok(S.BEARS.zoneSet.has(cell(c)), 'on their lawn')
  bearsFor(h, CritterSync.FADE + 0.1)
  assert.equal(c.fade, undefined, 'faded in')
  assert.equal(h.bears.length, 2)
})

test('the igloo moved: the bears fade out where they are, then in at the new door', () => {
  const h = host()
  bearsFor(h, 1)
  const [m, c] = h.bears,
    was = [m.x, m.y, c.x, c.y]
  const moved = it => (it.d === 'igloo' ? { ...it, x: it.x + 3, y: it.y - 1 } : it)
  use(h, docWith({}, () => false, moved))
  const door = S.BEARS.door
  assert.ok(door, 'the moved igloo has a door')
  h.stepBears(0.1)
  assert.deepEqual([m.x, m.y, c.x, c.y], was, 'not a jump: the next frame they are where they were')
  assert.equal(m.fadeTo, 0)
  assert.ok(m.fade < 1)
  bearsFor(h, 0.6)
  assert.deepEqual([m.x, m.y, c.x, c.y], was, 'fading out where they are')
  bearsFor(h, 0.6)
  assert.deepEqual(h.bears, [m, c], 'the same two bears')
  assert.deepEqual([Math.floor(m.x), Math.floor(m.y)], door, 'the mother at the new door')
  assert.ok(m.fade < 1 && m.fadeTo === 1, 'fading in')
  bearsFor(h, CritterSync.FADE + 0.1)
  assert.equal(m.fade, undefined)
  assert.equal(c.fade, undefined)
})

test('the igloo taken away: the bears fade out where they are and are gone', () => {
  const h = host()
  bearsFor(h, 1)
  const list = h.bears,
    [m] = list,
    was = [m.x, m.y]
  use(h, docWith({}, it => it.d === 'igloo'))
  bearsFor(h, 0.6)
  assert.deepEqual([m.x, m.y], was)
  assert.ok(m.fade > 0 && m.fade < 1)
  bearsFor(h, 0.7)
  assert.equal(h.bears, list)
  assert.equal(h.bears.length, 0)
})

test('while the bears are not out (no winter) a change is at once: the same bears, at the new door', () => {
  const h = host()
  h.look = { extras: new Set() }
  bearsFor(h, 0.2)
  const [m] = h.bears
  use(h, docWith({}, () => false, it => (it.d === 'igloo' ? { ...it, x: it.x + 3, y: it.y - 1 } : it)))
  assert.equal(h.bears[0], m)
  assert.equal(m.fade, undefined)
  assert.deepEqual([Math.floor(m.x), Math.floor(m.y)], S.BEARS.door)
})

test('critterScene: the places, then syncCritters, once a scene; seePlaces never calls syncCritters', () => {
  const h = host()
  const count = { sync: 0, see: 0, depth: 0, deepest: 0 }
  const wrap = (name, k) => {
    const real = ClaudeOffice.prototype[name]
    h[name] = function (...a) {
      count[k]++
      count.deepest = Math.max(count.deepest, ++count.depth)
      try {
        return real.apply(this, a)
      } finally {
        count.depth--
      }
    }
  }
  wrap('syncCritters', 'sync')
  wrap('seePlaces', 'see')
  use(h, docWith({ dogs: 2 }))
  for (let i = 0; i < 10; i++) h.critterScene()
  run(h, 1)
  assert.deepEqual([count.sync, count.see], [1, 1])
  assert.equal(count.deepest, 1, 'no call inside another')
  use(h, docWith({ dogs: 3 }))
  for (let i = 0; i < 10; i++) h.critterScene()
  assert.deepEqual([count.sync, count.see], [2, 2])
  assert.doesNotMatch(String(ClaudeOffice.prototype.seePlaces), /syncCritters/)
})

// ---- Q10: each lake its own time ----
test("terrain('l'): each of the four lakes' ducks and duckweed start elsewhere; the first lake's as today", () => {
  const b = LayoutBuild.build(terrain('l'), { own: true })
  const lakes = IslandScenery.of(b.island).lakes
  assert.equal(lakes.length, 4)
  const first = lakes.map((L, k) => {
    const d = { ducks: [], fish: [], weed: [] }
    IslandLakeLife.layLake(L, d, k)
    return d
  })
  // (the two small lakes have no lanes, so no ducks: their first duckweed's phase tells them apart instead)
  const ducked = first.filter(d => d.ducks.length)
  assert.equal(ducked.length, 2)
  const s = first.map(d => d.ducks.length && d.ducks[0].s0 / d.ducks[0].lane.len)
  assert.notEqual(s[0], s[1])
  assert.equal(s[0], hash(0, 3, 71), 'the first lake: hash salt 71, as before')
  assert.equal(s[1], hash(0, 3, 71 + 97))
  const px = first.map(d => d.weed[0].px)
  assert.equal(new Set(px).size, 4, px.join(' '))
  for (let k = 0; k < 4; k++) assert.equal(px[k], hash(0, 3, 74 + 97 * k) * 6.28)
  // the first lake laid out as before, and the island's lists made from the lakes so, in order
  const today = { ducks: [], fish: [], weed: [] }
  IslandLakeLife.layLake(lakes[0], today)
  assert.deepEqual(first[0].ducks.map(q => [q.s0, q.sp, q.dir, q.every, q.d0]),
    today.ducks.map(q => [q.s0, q.sp, q.dir, q.every, q.d0]))
  assert.deepEqual(first[0].fish.map(q => [q.cx, q.cy, q.a0]), today.fish.map(q => [q.cx, q.cy, q.a0]))
  assert.deepEqual(first[0].weed.map(q => [q.wx, q.px]), today.weed.map(q => [q.wx, q.px]))
  S.adopt(b.legacy)
  const all = IslandLakeLife.setup(b.island)
  assert.deepEqual(all.ducks.map(q => q.s0), first.flatMap(d => d.ducks.map(q => q.s0)))
  assert.deepEqual(all.fish.map(q => q.a0), first.flatMap(d => d.fish.map(q => q.a0)))
  assert.deepEqual(all.weed.map(q => q.px), first.flatMap(d => d.weed.map(q => q.px)))
  S.adopt(LayoutBuild.build(DEFAULT))
})

// ---- the allocation traps (a process each) ----
const exec = promisify(execFile)
const RUNNER = new URL('./fixtures/critters-run.mjs', import.meta.url).pathname
// (the interpreter only: every object the code makes shows, and none the compilers make as paths turn hot, which
// the dice decide here and would land in whichever frame was running)
const JIT_OFF = ['--no-opt', '--no-maglev', '--no-sparkplug']
const trap = async kase =>
  JSON.parse((await exec(process.execPath, [...JIT_OFF, RUNNER, kase], { maxBuffer: 1 << 24 })).stdout)

test('allocation trap: 600 frames of dogsStep, a mixed pack by day: nothing made in the per-frame steps', async () => {
  const r = await trap('day')
  assert.ok(r.games > 0 || r.moving > 0, 'the dogs were doing something: ' + JSON.stringify(r))
  assert.deepEqual(r.sites, [])
})

test('allocation trap: 600 frames of dogsStep, a mixed pack asleep at night: nothing made at all', async () => {
  const r = await trap('night')
  assert.deepEqual(r.acts.sort(), ['inside', 'inside', 'sleep'])
  assert.deepEqual(r.sites, [])
})

test('allocation trap (M11): 600 frames of stepBears while the bears fade: nothing made', async () => {
  for (const kase of ['cub-out', 'igloo-moved']) {
    const r = await trap(kase)
    assert.ok(r.fading > 0, kase + ': fading through the frames')
    assert.deepEqual(r.sites, [], kase)
  }
})
