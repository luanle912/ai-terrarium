// The world view's islands across an adopt() (tests/scene-captures.test.mjs): every IslandScene shares the scene's
// module bindings, so adopting a scene again (the same layout, phase 1) must not make an island flicker or lose a
// picture. In a worker of its own: the page's modules as tests/scene-oplog.mjs loads them, a host office stepped as
// runScene steps it (for the moment, the look and the light every island reads), then two islands. recordHubPinned:
// the same islands with a user's own layout and the hub pinned to the default (tests/scene-with-built.test.mjs).
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { loadWeb } from './web.mjs'
import { STAGE, DT, loadPage, mulberry32, recordingCanvas, runScene, startOf } from './scene-oplog.mjs'
import { clockShim } from '../tools/cdp.mjs'

const SESSIONS = [
  { id: 's1', status: 'working', cwd: '/w/acme-web', name: 'web' },
  { id: 's2', status: 'thinking', cwd: '/w/api-gateway', name: 'api' },
  { id: 's3', status: 'idle', cwd: '/w/mobile-app', name: 'mob' },
]

// Draws both islands at time t with Math.random seeded alike: their canvases' digests, and how many canvases were made
// meanwhile outside the island's bake and inside it.
function drawBoth(islands, t, made) {
  made.other = made.bake = 0
  return islands.map(sc => {
    Math.random = mulberry32(7)
    sc.draw(t)
    return sc.canvas.rec.digest()
  })
}

export function recordHub(at) {
  const random = Math.random, clock = clockShim(globalThis, startOf(at))
  Math.random = mulberry32(1)
  try {
    loadPage()
    const scene = loadWeb('office-scene'), { buildLegacy } = loadWeb('layout-build')
    const { IslandScene } = loadWeb('island-scene'), { SkyRender } = loadWeb('sky-render')
    const Office = loadWeb('office').ClaudeOffice
    const cv = { scene: recordingCanvas(), back: recordingCanvas(), front: recordingCanvas() }
    cv.scene.clientWidth = scene.LW
    const host = runScene(Office, cv, clock, {
      agents: 0, steps: 4, dt: DT, sleigh: false, fly: -1, fall: -1, flyNow: () => {}, stage: STAGE,
      LW: scene.LW, LH: scene.LH,
    })
    // every canvas made from here on is counted, and whether it was made inside the island's bake
    const made = { other: 0, bake: 0 }
    let baking = 0
    const create = document.createElement
    document.createElement = (...a) => ((baking ? made.bake++ : made.other++), create(...a))
    for (const k of ['renderIsland', 'renderProps']) {
      const f = SkyRender[k]
      SkyRender[k] = (...a) => {
        baking++
        try { return f(...a) } finally { baking-- }
      }
    }
    const islands = ['a', 'b'].map(id => new IslandScene(host, id))
    for (const sc of islands) {
      sc.lodK = 2
      sc.sync(SESSIONS)
      for (let i = 0; i < 40; i++) sc.frame(DT)
    }
    const t = 40 * DT
    const first = drawBoth(islands, t, made), firstMade = { ...made }
    const again = drawBoth(islands, t, made), againMade = { ...made }
    const before = scene.currentScene()
    scene.adopt(buildLegacy())
    const adopted = scene.currentScene() !== before
    const after = drawBoth(islands, t, made), afterMade = { ...made }
    // a step later each island's dogs and critters roam the adopted scene's places
    for (const sc of islands) sc.frame(DT)
    const follows = islands.map(sc =>
      sc.dogWorld.houses === scene.DOG_PLACES.houses && sc.critterWorld.drop === scene.CRITTER_PLACES.drop)
    return { first, again, after, adopted, follows, made: { first: firstMade, again: againMade, after: afterMade } }
  } finally {
    Math.random = random
    clock.restore()
  }
}

// The hub pinned to the default (GĐ2 Task 8, web/world-draw.js hubPin) with a user's own layout whose first desk is
// moved: two fresh islands drawn (each time alike: Math.random seeded, the same clock) with the default, with the
// user's layout, in the hub, with the hub left, and in the hub again. Returns their digests, the canvases baked for
// each, and what the page held meanwhile.
export function recordHubPinned(at) {
  const random = Math.random, clock = clockShim(globalThis, startOf(at))
  Math.random = mulberry32(1)
  try {
    loadPage()
    const scene = loadWeb('office-scene'), { SceneLayout } = loadWeb('scene-layout')
    const { LayoutDefault } = loadWeb('layout-default'), { LayoutSync } = loadWeb('layout-sync')
    const { IslandScene } = loadWeb('island-scene'), { SkyRender } = loadWeb('sky-render')
    const Office = loadWeb('office').ClaudeOffice
    const cv = { scene: recordingCanvas(), back: recordingCanvas(), front: recordingCanvas() }
    cv.scene.clientWidth = scene.LW
    const host = runScene(Office, cv, clock, {
      agents: 0, steps: 4, dt: DT, sleigh: false, fly: -1, fall: -1, flyNow: () => {}, stage: STAGE,
      LW: scene.LW, LH: scene.LH,
    })
    // as web/office.js starts it: the hub's guard is LayoutSync.use's own
    LayoutSync.start(host, { adopt: scene.adopt, fetch: () => null, warn: () => {} })
    const made = { other: 0, bake: 0 }
    let baking = 0
    const create = document.createElement
    document.createElement = (...a) => ((baking ? made.bake++ : made.other++), create(...a))
    for (const k of ['renderIsland', 'renderProps']) {
      const f = SkyRender[k]
      SkyRender[k] = (...a) => {
        baking++
        try { return f(...a) } finally { baking-- }
      }
    }
    const t = 40 * DT
    let islands = null
    const fresh = () => {
      Math.random = mulberry32(3)
      islands = ['a', 'b'].map(id => new IslandScene(host, id))
      for (const sc of islands) {
        sc.lodK = 2
        sc.sync(SESSIONS)
        for (let i = 0; i < 40; i++) sc.frame(DT)
      }
      const r = drawBoth(islands, t, made)
      return { digests: r, bake: made.bake }
    }
    const moved = () => {
      const d = LayoutDefault.make()
      d.items.find(it => it.id === 'desk.0').x += 1
      return d
    }
    const deskOf = () => [scene.DESKS[0].gx, scene.DESKS[0].gy]
    const plain = fresh()
    // the user's own layout comes (as the server's would: LayoutSync), and shows
    const user = LayoutSync.use(host, moved(), 1)
    const own = { ...fresh(), desk: deskOf() }
    host.hubPin(true)
    const pinned = SceneLayout.defaultBuilt()
    const hub = {
      ...fresh(),
      desk: deskOf(),
      current: scene.currentScene() === pinned.legacy,
      userKept: SceneLayout.built() === user,
    }
    // a layout of the server's while in the hub: taken, not shown
    const inHub = LayoutSync.use(host, moved(), 2)
    const hubAfter = { ...fresh(), desk: deskOf(), taken: SceneLayout.built() === inHub }
    host.hubPin(false)
    const left = { ...fresh(), desk: deskOf(), current: scene.currentScene() === inHub.legacy }
    host.hubPin(true)
    made.bake = 0
    const again = drawBoth(islands, t, made)
    const back = {
      digests: again,
      bake: made.bake,
      same: SceneLayout.defaultBuilt() === pinned && scene.currentScene() === pinned.legacy,
    }
    return { plain, own, hub, hubAfter, left, back, made: made.other }
  } finally {
    Math.random = random
    clock.restore()
  }
}

// The page's own people across the hub (GĐ2 Task 8 fix round 1): 16 simulated agents on a user's own layout whose
// first desk is moved and renamed (desk.mine: no such desk in the default); the hub entered and left. Then, where the
// moment has an event: the event gone before the hub, back while in it, and the user's scene after the next eventNow.
export function recordHubAgents(at) {
  const random = Math.random, clock = clockShim(globalThis, startOf(at))
  Math.random = mulberry32(1)
  try {
    loadPage()
    const scene = loadWeb('office-scene'), { SceneLayout } = loadWeb('scene-layout')
    const { LayoutDefault } = loadWeb('layout-default'), { LayoutSync } = loadWeb('layout-sync')
    const Office = loadWeb('office').ClaudeOffice
    const cv = { scene: recordingCanvas(), back: recordingCanvas(), front: recordingCanvas() }
    cv.scene.clientWidth = scene.LW
    const host = runScene(Office, cv, clock, {
      agents: 16, steps: 60, dt: DT, sleigh: false, fly: -1, fall: -1, flyNow: () => {}, stage: STAGE,
      LW: scene.LW, LH: scene.LH,
    })
    LayoutSync.start(host, { adopt: scene.adopt, fetch: () => null, warn: () => {} })
    const doc = LayoutDefault.make(), desk = doc.items.find(it => it.id === 'desk.0')
    desk.id = 'desk.mine'
    desk.x += 1
    const user = LayoutSync.use(host, doc, 1)
    // a while on it, for whoever got desk.mine to sit down there
    for (let i = 0, ts = 60 * DT * 1000; i < 300; i++) {
      clock.tick(DT * 1000)
      host.frame((ts += DT * 1000))
    }
    const held = () => host.agents.map(a => ({
      id: a.id, deskId: a.deskId ?? null, desk: a.desk, spotKey: a.spotKey ?? null, standAt: a.standAt ?? null,
      x: a.x, y: a.y, seated: !!a.seated, leaving: !!a.leaving, goalKey: a.goalKey ?? null,
    }))
    const before = held(), mine = before.find(a => a.deskId === 'desk.mine')
    host.hubPin(true)
    const inHub = scene.currentScene() === SceneLayout.defaultBuilt().legacy
    host.hubPin(false)
    const after = held(), back = scene.currentScene() === user.legacy
    const at0 = mine && scene.DESKS[mine.desk]
    const out = { before, after, mine: mine || null, desk: at0 && [at0.gx, at0.gy], inHub, back, events: null }
    const e = host.moment && host.moment.event
    if (e) {
      // the event gone (as eventNow sees the moment), the hub entered, the event back while in it, the hub left
      const step = ev => {
        host.moment = { ...host.moment, event: ev }
        host.eventNow()
      }
      step(null)
      const off = SceneLayout.built()
      host.hubPin(true)
      step(e)
      const hubOn = scene.currentScene() === SceneLayout.defaultBuilt().legacy
      host.hubPin(false)
      const stale = scene.currentScene() === off.legacy
      host.eventNow()
      const now = scene.currentScene()
      out.events = {
        hubOn, stale, own: now.own === true, desk: [scene.DESKS[0].gx, scene.DESKS[0].gy],
        // (with the season a piece asks for: winter, SceneLayout.occasions, R6)
        current: SceneLayout.sceneFor(now, SceneLayout.occasions(e.key, host.moment.season)) === null,
        built: SceneLayout.built().legacy === now,
        rebuilt: now !== off.legacy,
      }
    }
    return out
  } finally {
    Math.random = random
    clock.restore()
  }
}

export function recordHubInWorker(at, kind = 'hub') {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { [kind]: at } })
    let done = false
    w.once('message', r => { done = true; resolve(r) })
    w.once('error', e => { done = true; reject(e) })
    w.once('exit', code => done || reject(new Error(`the hub worker for ${at} exited (${code}) with no result`)))
  })
}
if (!isMainThread && workerData?.hub) parentPort.postMessage(recordHub(workerData.hub))
if (!isMainThread && workerData?.pinned) parentPort.postMessage(recordHubPinned(workerData.pinned))
if (!isMainThread && workerData?.agents) parentPort.postMessage(recordHubAgents(workerData.agents))
