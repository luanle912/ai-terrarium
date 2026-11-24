// The animals by kind and count (docs/plans/2026-11-20-island-builder-gd2-plan.md, Task 17; web/office-critters-sync.js,
// LayoutBuild's built.critters): as many dogs as the document asks for, each keeping its kennel by the kennel's item
// id; dogs without a kennel sleep at the den, all one pack (GĐ5 Q8; tests/critters-one-pack.test.mjs); bears only with
// an igloo (B5: no stand-in place); birds off: no flock.
// A host as the page has it (the office's methods over a fake), each layout adopted as the page adopts one.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import './page-env.mjs'
import { loadWeb } from './web.mjs'
import { mulberry32, recordingCanvas } from './scene-oplog.mjs'

// h() as the office's (React.createElement, read once as office-scene loads), keeping what it is given
globalThis.React.createElement = (type, props, ...kids) => ({ type, props: props || {}, kids: kids.flat(Infinity) })
const S = loadWeb('office-scene')
const { ClaudeOffice } = loadWeb('office')
loadWeb('office-agents')
loadWeb('office-draw-critters')
loadWeb('office-draw-bears')
const { CritterSync } = loadWeb('office-critters-sync')
const { DogLogic } = loadWeb('dog-logic')
const { PolarBears } = loadWeb('polar-bears')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutOps } = loadWeb('layout-ops')
const { LayoutRules } = loadWeb('layout-rules')
const { IslandLife } = loadWeb('island-life')
const { EditState } = loadWeb('edit-state')
const { EditProps } = loadWeb('edit-props')

const DEFAULT = LayoutDefault.make()
const docWith = (edit = {}, drop = () => false) => ({
  ...DEFAULT,
  items: DEFAULT.items.filter(it => !drop(it)),
  critters: { ...DEFAULT.critters, ...edit },
})
const noKennel = it => it.d === 'block.kennel'
const noIgloo = it => it.d === 'igloo'

// the office's dogs on today's island, then the document adopted (the page: LayoutSync, then layoutAdopted)
function host({ paused = true } = {}) {
  S.adopt(LayoutBuild.build(DEFAULT))
  const h = Object.create(ClaudeOffice.prototype)
  Object.assign(h, {
    state: { paused },
    agents: [],
    dogWorld: { ...S.DOG_PLACES, agents: [], hour: 12, snow: 0, calm: false, now: 0, rand: mulberry32(7) },
  })
  h.dogs = DogLogic.create(h.dogWorld)
  h.syncCritters()
  return h
}
const use = (h, doc) => {
  const b = LayoutBuild.build(doc, { own: true })
  S.adopt(b.legacy)
  h.layoutAdopted()
  return b
}
// steps the dogs as stepDogs does, at hour `hour`, for `secs` seconds
function run(h, secs, hour = 12) {
  const w = h.dogWorld
  w.hour = hour
  for (let t = 0; t < secs; t += 0.1) {
    w.now += 0.1
    h.dogsStep(w, 0.1)
  }
}
const ids = h => h.dogs.map(d => d.id).sort()
const cell = d => Math.floor(d.x) + ',' + Math.floor(d.y)

test('dogs: 1 -> one dog (the corgi); 3 again -> three', () => {
  const h = host()
  assert.deepEqual(ids(h), [0, 1, 2], "today's three")
  use(h, docWith({ dogs: 1 }))
  assert.deepEqual(ids(h), [0])
  use(h, docWith({ dogs: 0 }))
  assert.deepEqual(ids(h), [])
  use(h, docWith({ dogs: 3 }))
  assert.deepEqual(ids(h), [0, 1, 2])
  for (const d of h.dogs) assert.ok(S.DOG_ROAM.has(cell(d)), 'each new dog on the lawn')
})

test('a dog taken off while the island runs fades out where it stands; one added fades in; nothing throws', () => {
  const h = host({ paused: false })
  // the husky and the dalmatian playing together, the corgi chasing the husky
  const [a, b, c] = h.dogs
  Object.assign(b, { act: 'play', partner: c, lead: true })
  Object.assign(c, { act: 'play', partner: b })
  Object.assign(a, { act: 'chase', partner: b, rounds: 2, roundEnd: 1e9, repath: 0 })
  use(h, docWith({ dogs: 1 }))
  assert.equal(h.dogs.length, 3, 'still drawn while they fade')
  assert.ok(h.dogs.filter(d => d.id > 0).every(d => d.fadeTo === 0 && d.fade === 1 && !d.path.length))
  assert.equal(a.partner, null, 'the corgi lets go of the husky')
  run(h, 0.6)
  const f = h.dogs.find(d => d.id === 2).fade
  assert.ok(f > 0 && f < 1, String(f))
  // wanted again half way out: it fades back in and goes on with its day (not left standing for good)
  use(h, docWith({ dogs: 2 }))
  assert.equal(b.fadeTo, 1)
  assert.ok(b.until < Infinity)
  run(h, CritterSync.FADE)
  assert.equal(b.fade, undefined)
  use(h, docWith({ dogs: 1 }))
  run(h, CritterSync.FADE)
  assert.deepEqual(ids(h), [0])
  use(h, docWith({ dogs: 2 }))
  const n = h.dogs.find(d => d.id === 1)
  assert.notEqual(n, b, 'gone for good: a new husky')
  assert.equal(n.fade, 0)
  run(h, CritterSync.FADE + 0.2)
  assert.equal(n.fade, undefined, 'faded in')
  assert.deepEqual(ids(h), [0, 1])
})

test('the 3 kennels removed with 3 dogs: 3 dogs, and at night all three sleep at the den', () => {
  const h = host()
  use(h, docWith({ dogs: 3 }, noKennel))
  assert.equal(h.dogs.length, 3)
  assert.equal(S.DOG_HOUSES.length, 0)
  run(h, 240, 23)
  const den = new Set(h.dogWorld.den.map(c => c.join(',')))
  for (const d of h.dogs) {
    assert.equal(d.act, 'sleep', JSON.stringify({ id: d.id, act: d.act }))
    assert.ok(den.has(cell(d)), `dog ${d.id} at the den (${cell(d)})`)
  }
})

test('kennel.0 removed: the husky and the dalmatian keep theirs by id, the corgi sleeps out at the den', () => {
  const h = host()
  use(h, docWith({}, it => it.id === 'kennel.0'))
  const by = id => h.dogs.find(d => d.id === id)
  assert.deepEqual([0, 1, 2].map(i => by(i).homeId), [null, 'kennel.1', 'kennel.2'])
  assert.deepEqual([0, 1, 2].map(i => by(i).house), [-1, 0, 1], 'their index in DOG_HOUSES')
  // one pack (GĐ5 Q8, was two): the two with a kennel by it in the one world, the corgi with none there
  assert.equal(h.dogWorld.houses[0], undefined)
  assert.deepEqual([h.dogWorld.houses[1], h.dogWorld.houses[2]], [S.DOG_HOUSES[0], S.DOG_HOUSES[1]])
  assert.equal(h.dogWorldOut, undefined, 'no world of its own for the dogs without a kennel')
  run(h, 240, 23)
  assert.equal(by(1).act, 'inside')
  assert.equal(by(2).act, 'inside')
  const h1 = S.DOG_HOUSES[0]
  assert.deepEqual([by(1).x, by(1).y], h1.front, "in kennel.1, the husky's own")
  assert.equal(by(0).act, 'sleep')
  assert.ok(h.dogWorld.den.some(c => c.join(',') === cell(by(0))), 'the corgi at the den')
  // kennel.0 back (a new one, another id): the corgi takes it, nobody else moves house
  const back = docWith({}, it => it.id === 'kennel.0')
  back.items.push({ id: 'k9', d: 'block.kennel', x: 33, y: 0 })
  use(h, back)
  assert.deepEqual([0, 1, 2].map(i => by(i).homeId), ['k9', 'kennel.1', 'kennel.2'])
  run(h, 240, 23)
  assert.ok(h.dogs.every(d => d.act === 'inside'))
})

test('a kennel moved while its dog is in it: the dog comes out and goes into it where it stands now', () => {
  const h = host()
  run(h, 240, 23)
  const d = h.dogs.find(x => x.id === 2)
  assert.equal(d.act, 'inside')
  const doc = docWith()
  doc.items = doc.items.map(it => (it.id === 'kennel.2' ? { ...it, x: 30, y: -3 } : it))
  use(h, doc)
  assert.notEqual(d.act, 'inside')
  run(h, 240, 23)
  assert.equal(d.act, 'inside')
  assert.deepEqual([d.x, d.y], S.DOG_HOUSES[d.house].front)
  assert.equal(S.DOG_HOUSES[d.house].x, 30)
})

test('a dog on a cell the new lawn lacks is put on the nearest lawn cell', () => {
  const h = host()
  const d = h.dogs[0],
    [x, y] = S.DOG_PLACES.roamList.find(([cx, cy]) => cx > 30 && cy > 16)
  Object.assign(d, { x: x + 0.5, y: y + 0.5, path: [], act: 'idle' })
  const doc = docWith()
  doc.items.push({ id: 'rock.t', d: 'rock', x, y })
  use(h, doc)
  assert.ok(!S.DOG_ROAM.has(x + ',' + y), 'the rock takes the cell')
  assert.ok(S.DOG_ROAM.has(cell(d)), cell(d))
  assert.ok(Math.hypot(d.x - x - 0.5, d.y - y - 0.5) < 2, 'next to where it stood')
})

test('bears: 2 with no igloo -> 0 bears and warn.bears; the igloo placed -> 2; bears: 1 -> the mother alone', () => {
  const h = host()
  assert.equal(h.bears.length, 2, "today's mother and cub")
  const doc = docWith({ bears: 2 }, noIgloo),
    b = use(h, doc)
  assert.deepEqual({ ...b.critters, why: { ...b.critters.why } }, {
    dogs: 3, bears: 0, birds: true, why: { bears: 'need-igloo' },
  })
  assert.equal(b.legacy.critters, b.critters)
  assert.ok(LayoutRules.check(doc, b).some(q => q.code === 'warn.bears'))
  assert.deepEqual(h.bears, [])
  // B5: the default with no igloo has no bears either (no stand-in at (7, -10))
  const plain = LayoutBuild.build(docWith({}, noIgloo))
  assert.equal(plain.legacy.BEARS.igloo, null)
  assert.equal(plain.critters.bears, 0)
  // the igloo placed somewhere else (winter's)
  const ig = { id: 'igloo.9', d: 'igloo', x: 9, y: -11 }
  const withIg = { ...doc, items: [...doc.items, ig] }
  const b2 = use(h, withIg)
  assert.equal(b2.critters.why.bears, null)
  assert.equal(h.bears.length, 2)
  assert.deepEqual(h.bears.map(x => x.kind), ['bear', 'cub'])
  assert.ok(h.bears.every(x => Math.hypot(x.x - 11, x.y + 10) < 3), 'by the new igloo')
  assert.ok(!LayoutRules.check(withIg, b2).some(q => q.code === 'warn.bears'))
  const kept = h.bears
  use(h, { ...withIg, items: [...withIg.items] })
  assert.equal(h.bears, kept, 'the same igloo and count: the same bears')
  use(h, { ...withIg, critters: { ...withIg.critters, bears: 1 } })
  assert.deepEqual(h.bears.map(x => x.kind), ['bear'])
  const w = { bears: true, night: false, calm: false, now: 0, rand: mulberry32(3) }
  for (let i = 0; i < 400; i++) PolarBears.step(h.bears, S.BEARS, w, 0.1)
  assert.ok(S.BEARS.zoneSet.has(Math.floor(h.bears[0].x) + ',' + Math.floor(h.bears[0].y)), 'the mother walks alone')
})

test('birds: false -> no flock is drawn (drawLife leaves drawBirds out); the build says so', () => {
  assert.equal(LayoutBuild.build(docWith({ birds: false }), { own: true }).critters.birds, false)
  assert.equal(LayoutBuild.build(DEFAULT).critters.birds, true)
  let t = 0
  while (!IslandLife.creatures(t, 1, 7).birds.length) t += 1
  const env = { df: 1, fx: { cloud: 0, rain: 0, snow: 0, storm: 0, fog: 0 }, reduced: false, season: 'summer' }
  const draw = birds => {
    const log = [],
      cv = recordingCanvas(log),
      make = document.createElement
    document.createElement = () => recordingCanvas()
    try {
      IslandLife.drawLife(cv.getContext('2d'), S.ISLAND, S.PG, t, env, birds)
    } finally {
      document.createElement = make
    }
    return log.filter(l => l.includes('drawBirds')).length
  }
  assert.ok(draw(true) > 0, 'a flock is up at t ' + t)
  assert.equal(draw(false), 0)
})

test('the animals panel: nothing selected; each change is one setCritters command; bears off without an igloo', () => {
  {
    const rebuild = doc => ({ built: LayoutBuild.build(doc, { own: true }), issues: [] })
    let s = EditState.init({ base: docWith({ dogs: 0, bears: 0 }, noIgloo), baseRev: 0, rebuild })
    const host = { edit: s, buildDo: a => (host.edit = s = EditState.reduce(s, a)) }
    const btns = () => {
      const out = {}
      const walk = n => {
        if (!n || typeof n !== 'object') return
        if (n.props && n.props['data-critter']) out[n.props['data-critter']] = n.props
        ;(n.kids || []).forEach(walk)
      }
      walk(EditProps.panel(host, { thumb: () => null }))
      return out
    }
    let b = btns()
    assert.deepEqual(Object.keys(b).sort(), ['bears:0', 'bears:1', 'bears:2', 'birds', 'dogs:0', 'dogs:1', 'dogs:2',
      'dogs:3'])
    assert.equal(b['dogs:0']['aria-pressed'], true)
    assert.equal(b['bears:1'].disabled, true, 'no igloo: no bears')
    assert.equal(b['bears:0'].disabled, false)
    assert.equal(EditProps.animals(s).needIgloo, true)
    b['dogs:3'].onClick()
    assert.equal(s.draft.critters.dogs, 3)
    assert.equal(s.past.length, 1, 'one command')
    btns()['dogs:3'].onClick()
    assert.equal(s.past.length, 1, 'the same count: no command')
    btns().birds.onChange()
    assert.equal(s.draft.critters.birds, false)
    assert.equal(s.past.length, 2)
    s = host.edit = EditState.reduce(s, { type: 'add', d: 'igloo', x: 9, y: -11 })
    assert.equal(s.draft.items.at(-1).d, 'igloo', String(s.status && s.status.code))
    s = host.edit = EditState.reduce(s, { type: 'esc' })
    assert.equal(EditProps.animals(s).needIgloo, false)
    b = btns()
    assert.equal(b['bears:2'].disabled, false)
    b['bears:2'].onClick()
    assert.equal(s.built.critters.bears, 2)
    s = host.edit = EditState.reduce(s, { type: 'undo' })
    assert.equal(s.draft.critters.bears, 0)
  }
})
