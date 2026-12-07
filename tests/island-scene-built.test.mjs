// An island of the hub with a layout of its own (GĐ6b Task 7): drawn on the 'one' view (web/world-draw.js drawOne) at
// its own frame's size and largest render scale (LayoutFrame.kMax of its Built, not the medium island's 4), its dogs on
// its own places from the moment its Built is known (IslandScene.dogWorld), and its bake kept while other islands are
// opened (SCENE_ISLAND_CACHE drops its oldest entry when full, never all). An island with no layout of its own draws
// what it drew before this task, call for call (tests/fixtures/island-scene-built.json, written from the code before;
// UPDATE_ISLAND_BUILT=1 writes it again, only when a change in the picture is meant).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { loadWeb } from './web.mjs'
import { STAGE, DT, loadPage, mulberry32, recordingCanvas, runScene, startOf } from './scene-oplog.mjs'
import { clockShim } from '../tools/cdp.mjs'
import { town } from '../tools/fixtures/town-layout.js'

const AT = '2026-07-20T12:00:00'
const FIXTURE = new URL('./fixtures/island-scene-built.json', import.meta.url)
const SESSIONS = [
  { id: 's1', status: 'working', cwd: '/w/acme-web', name: 'web' },
  { id: 's2', status: 'thinking', cwd: '/w/api-gateway', name: 'api' },
]

const clock = clockShim(globalThis, startOf(AT))
Math.random = mulberry32(1)
loadPage()
const scene = loadWeb('office-scene'),
  { SceneLayout } = loadWeb('scene-layout'),
  { LayoutDefault } = loadWeb('layout-default'),
  { LayoutFrame } = loadWeb('layout-frame'),
  { IslandScene, SCENE_ISLAND_CACHE } = loadWeb('island-scene'),
  { SkyRender } = loadWeb('sky-render'),
  Office = loadWeb('office').ClaudeOffice
const cv = { scene: recordingCanvas(), back: recordingCanvas(), front: recordingCanvas() }
cv.scene.clientWidth = scene.LW
const host = runScene(Office, cv, clock, {
  agents: 0, steps: 4, dt: DT, sleigh: false, fly: -1, fall: -1, flyNow: () => {}, stage: STAGE,
  LW: scene.LW, LH: scene.LH,
})
// the hub's page: pinned to the default, one island on the 'one' view, the islands' Builts handed out by id
host.hubPin(true)
const builts = new Map()
host.worldLayouts = { builtFor: id => builts.get(id) || null, eventsChanged() {} }
host.world = {
  focus: null, scenes: new Map(), rows: new Map(), link: { phase: 'live' }, oneR: null, sw: 0, sh: 0,
  sheetOpen: false, confirm: null, report: null,
}
host.state.selIsland = null
// the island bakes (renderIsland), counted
const bakes = { n: 0 }
const renderIsland = SkyRender.renderIsland
SkyRender.renderIsland = (...a) => (bakes.n++, renderIsland(...a))

let now = 1000
// The island `id` opened on a stage sw × sh and drawn once (drawOne), its IslandScene new unless kept.
function openOne(id, sw = 1600, sh = 1200, keep = false) {
  const w = host.world
  let sc = keep && w.scenes.get(id)
  if (!sc) {
    sc = new IslandScene(host, id)
    sc.sync(SESSIONS)
    w.scenes.set(id, sc)
  }
  w.focus = id
  w.oneR = null
  w.sw = sw
  w.sh = sh
  const ctx = recordingCanvas().getContext('2d')
  now += 50
  host.drawOne(ctx, 2, DT, sw, sh, now)
  return { sc, ctx }
}
const moved = n => {
  const d = LayoutDefault.make()
  d.items.find(it => it.id === 'desk.0').x += n
  return d
}

test('an island with no layout of its own draws as before, call for call', () => {
  Math.random = mulberry32(7)
  const a = openOne('plain')
  for (let i = 0; i < 20; i++) {
    Math.random = mulberry32(i)
    openOne('plain', 1600, 1200, true)
  }
  Math.random = mulberry32(99)
  const b = openOne('plain', 1600, 1200, true)
  const got = {
    lodK: a.sc.lodK,
    size: [a.sc.canvas.width, a.sc.canvas.height],
    first: { island: a.sc.canvas.rec.digest(), world: a.ctx.canvas.rec.digest() },
    later: { island: b.sc.canvas.rec.digest(), world: b.ctx.canvas.rec.digest() },
    rect: host.world.oneR,
  }
  if (process.env.UPDATE_ISLAND_BUILT) writeFileSync(FIXTURE, JSON.stringify(got, null, 1) + '\n')
  assert.deepEqual(got, JSON.parse(readFileSync(FIXTURE, 'utf8')))
})

test("a large island takes its own frame's kMax and shape, not the medium island's 4", () => {
  const big = SceneLayout.island(LayoutDefault.blank('l'), [])
  builts.set('large', big)
  const f = big.frame, kMax = LayoutFrame.kMax(f)
  assert.ok(kMax < 4)
  // a stage wide enough for any k
  const { sc } = openOne('large', 6000, 5000)
  assert.equal(sc.lodK, kMax)
  assert.deepEqual([sc.canvas.width, sc.canvas.height], [Math.round(f.LW * kMax), Math.round(f.LH * kMax)])
  const r = host.world.oneR
  assert.ok(Math.abs(r.h / r.w - f.LH / f.LW) < 1e-9, "the island's own shape")
  assert.ok(Math.abs(r.fh / r.w - f.FH / f.LW) < 1e-9)
  // the medium one on the same stage: 4, as before
  const { sc: m } = openOne('medium', 6000, 5000)
  assert.equal(m.lodK, 4)
  // a small stage: the scale the screen asks for, under kMax
  const small = openOne('large', 800, 600, true).sc
  assert.ok(small.lodK < kMax)
  assert.equal(small.lodK, Math.max(0.5, (host.world.oneR.w * 2) / f.LW))
})

test("the dogs' places follow the island's Built each time it changes", () => {
  const big = SceneLayout.island(LayoutDefault.blank('l'), []),
    other = SceneLayout.island(moved(2), [])
  builts.set('dogs', big)
  const sc = new IslandScene(host, 'dogs')
  sc.layoutBuilt()
  assert.equal(sc.dogWorld.roam, big.legacy.DOG_PLACES.roam, "the large island's lawn")
  assert.equal(sc.dogWorld.houses, big.legacy.DOG_PLACES.houses)
  const roam = new Set(big.legacy.DOG_PLACES.roamList.map(c => c.join()))
  for (const d of sc.dogs) assert.ok(roam.has([Math.floor(d.x), Math.floor(d.y)].join()), 'each dog on its lawn')
  builts.set('dogs', other)
  sc.layoutBuilt()
  assert.equal(sc.dogWorld.roam, other.legacy.DOG_PLACES.roam, 'the next Built')
  builts.delete('dogs')
  sc.layoutBuilt()
  assert.equal(sc.dogWorld.roam, scene.DOG_PLACES.roam, 'none: the default the page is pinned to')
})

test("opening 7 islands of 7 layouts in turn keeps the last 6 islands' bakes", () => {
  const ids = []
  for (let i = 0; i < 7; i++) {
    const id = 'seven' + i
    builts.set(id, SceneLayout.island(moved(i + 3), []))
    ids.push(id)
    openOne(id)
  }
  assert.ok(SCENE_ISLAND_CACHE.size <= 6)
  // back to each of the last six (the one shown first): none baked again
  bakes.n = 0
  for (const id of ids.slice(1).reverse()) openOne(id, 1600, 1200, true)
  assert.equal(bakes.n, 0)
  // the first, the oldest, was let go
  openOne(ids[0], 1600, 1200, true)
  assert.equal(bakes.n, 1)
})

test('a layout as the hub keeps it (zones without their project names) is taken for an island', () => {
  const { LayoutSchema } = loadWeb('layout-schema')
  const doc = LayoutSchema.strip(town('l'), { zoneProjects: false })
  assert.ok(doc.zones.length && doc.zones.every(z => !('project' in z)))
  const v = SceneLayout.vetIsland(doc)
  assert.ok(v, 'vetted')
  assert.equal(SceneLayout.island(v, []).frame.LW, LayoutFrame.of('l').LW)
  assert.ok(doc.zones.every(z => !('project' in z)), 'what came is left as it was')
  assert.equal(SceneLayout.vetIsland({ v: 1, size: 'q' }), null, 'a bad one is still refused')
  // the page's own: as before
  assert.equal(SceneLayout.vet(doc), null)
})

// ---- the fix wave (GĐ6b final review): I-1, I-2 ----
const seatOf = d => [d.gx + 1, d.gy + 1.45] // (office-agents.js: a seated person at desk d, deskX / deskY 1, 1.45)
const seatedAt = (sc, DESKS) => {
  const a = sc.agents.filter(x => x.seated)
  assert.ok(a.length === SESSIONS.length, 'everyone seated')
  for (const x of a) assert.deepEqual([x.x, x.y], seatOf(DESKS[x.desk]), x.sid + ' at desk ' + x.desk)
}

test("I-1: people synced before the island's Built sit at its desks once it comes, and at the default's after", () => {
  const sc = new IslandScene(host, 'seats')
  host.world.scenes.set('seats', sc)
  sc.sync(SESSIONS) // the first frame: the Built not loaded yet
  seatedAt(sc, scene.DESKS)
  const b = SceneLayout.island(town('l'), [])
  builts.set('seats', b)
  openOne('seats', 1600, 1200, true)
  seatedAt(sc, b.legacy.DESKS)
  // a frame of the island while its Built is known: synced in its scene too
  sc.sync(SESSIONS)
  seatedAt(sc, b.legacy.DESKS)
  builts.delete('seats')
  openOne('seats', 1600, 1200, true)
  seatedAt(sc, scene.DESKS)
})

test('I-2: a click on a person of a large island of its own hits that person', () => {
  const b = SceneLayout.island(town('l'), [])
  builts.set('click', b)
  const { sc } = openOne('click')
  sc.sync(SESSIONS)
  openOne('click', 1600, 1200, true)
  const w = host.world,
    r = w.oneR
  w.view = 'one'
  assert.ok(sc.agents.length && sc.k != null)
  for (const a of sc.agents) {
    const [sx, sy, LW, LH] = SceneLayout.withBuilt(b, () => [...scene.P(a.x, a.y, 11.5), scene.LW, scene.LH])
    const px = r.x + (sx / LW) * r.w,
      py = r.y + ((sy - 10) / LH) * r.h
    const got = host.oneHit(px, py)
    assert.equal(got && got.sid, a.sid, a.sid)
  }
  w.view = undefined
})

test('T6: a world being replaced (stopWorld) clears its islands’ layouts and their retries', () => {
  let cleared = 0
  const keep = host.worldLayouts
  host.worldLayouts = { ...keep, clear: () => cleared++ }
  try {
    loadWeb('world-link-ui')
    host.stopWorld({ es: null })
    assert.equal(cleared, 1)
  } finally {
    host.worldLayouts = keep
    host.hubPin(true)
  }
})
