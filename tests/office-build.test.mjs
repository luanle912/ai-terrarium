// The builder's shell (web/office-build.js, GĐ2 Task 14): Build mode entered and left on the real page (ClaudeOffice
// in node over recording canvases, as tests/scene-oplog.mjs loads it, in a worker of its own), against a fake local
// server (GET /api/layout, PUT /api/layout, PUT/DELETE /api/layout/draft with its 60 s lock, as lib/layout-store.js).
//   - building: frame() steps nobody (updateAgent never called), no finished sub-agent swept; the user's pause alone
//   - sessions that come and go while building wait (the newest snapshot), applied on leaving
//   - Cancel: asked first after an edit; the draft dropped; currentScene() the very object shown before
//   - Done: PUT with the base revision, the document shown and adopted, the people seated on it
//   - a draft another tab holds (fresh lock): asked to take it; taken while building: Build mode left, said so
//   - a draft of this tab's (a reload): Build mode again on it
//   - people drawn at 35% while building, as before after
//   - ?wallpaper=1: enterBuild does nothing (no request)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { loadWeb } from './web.mjs'
import { loadPage, recordingCanvas } from './scene-oplog.mjs'

// ---- in the worker ----
function fakeServer() {
  const srv = { rev: 0, layout: null, draft: null, log: [] }
  const res = (status, b) => ({ ok: status === 200, status, json: async () => b })
  srv.fetch = async (url, opts = {}) => {
    const m = opts.method || 'GET', body = opts.body ? JSON.parse(opts.body) : null
    srv.log.push({ m, url, body })
    if (m === 'GET') return res(200, { rev: srv.rev, layout: srv.layout, ...(srv.draft ? { draft: srv.draft } : {}) })
    if (url.endsWith('/draft')) {
      const held = srv.draft && srv.draft.editor !== body.tab && Date.now() - srv.draft.at < 60000
      if (held && !body.take) return res(409, { editor: srv.draft.editor, at: srv.draft.at })
      if (m === 'DELETE') { srv.draft = null; return res(200, { ok: true }) }
      srv.draft = { editor: body.tab, at: Date.now(), baseRev: body.baseRev, layout: body.layout }
      return res(200, { ok: true, at: srv.draft.at })
    }
    if (body.baseRev !== srv.rev) return res(409, { rev: srv.rev })
    const held = srv.draft && srv.draft.editor !== body.tab && Date.now() - srv.draft.at < 60000
    if (held) return res(409, { rev: srv.rev, editor: srv.draft.editor, at: srv.draft.at })
    srv.rev++
    srv.layout = body.layout
    srv.draft = null
    return res(200, { ok: true, rev: srv.rev })
  }
  return srv
}

async function run() {
  globalThis.requestAnimationFrame = f => setTimeout(() => f(0), 0)
  globalThis.cancelAnimationFrame = id => clearTimeout(id)
  loadPage()
  const { ClaudeOffice } = loadWeb('office')
  const { LayoutSync } = loadWeb('layout-sync')
  const { SceneLayout } = loadWeb('scene-layout')
  const scene = loadWeb('office-scene')
  const out = {}
  const tick = () => new Promise(r => setTimeout(r, 0))
  const store = new Map()
  const storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) }

  // a page as runScene makes one (tests/scene-oplog.mjs), never mounted: setState merges at once
  const log = []
  function office(search = '') {
    globalThis.location.search = search
    const o = new ClaudeOffice({})
    o.setState = (p, cb) => {
      Object.assign(o.state, typeof p === 'function' ? p(o.state, o.props) : p)
      if (cb) cb()
    }
    o.canvas = recordingCanvas(log)
    o.canvas.clientWidth = scene.LW
    o.backCanvas = recordingCanvas()
    o.frontCanvas = recordingCanvas()
    o.stageEl = { clientWidth: 1600, clientHeight: 1400, addEventListener() {}, removeEventListener() {} }
    const kids = []
    o.wrapEl = { offsetLeft: 0, offsetTop: 60, offsetWidth: scene.LW, offsetHeight: scene.LH, style: {},
      appendChild: c => kids.push(c), removeChild: c => kids.splice(kids.indexOf(c), 1), kids }
    Object.assign(o.state, { dataSource: 'sim', agentCount: 0 })
    o.startSource()
    return o
  }
  const srv = fakeServer()
  const o = office()
  LayoutSync.start(o, { adopt: scene.adopt, fetch: srv.fetch, storage })
  let ts = 1000
  const frames = n => { for (let i = 0; i < n; i++) o.frame((ts += 50)) }
  frames(3)
  const S = id => ({ id, status: 'working', cwd: '/w/' + id, name: id })
  o.syncLive({ sessions: [S('A'), S('B')] })
  frames(3)
  let steps = 0
  const step = ClaudeOffice.prototype.updateAgent
  o.updateAgent = function (a, dt) { steps++; return step.call(this, a, dt) }
  const sids = () => o.agents.filter(a => !a.leaving && !a.gone).map(a => a.sid).sort().join(',')
  const before = scene.currentScene()
  const sweep = o.doneSweep
  let swept = 0
  o.doneSweep = function (now) { swept++; return sweep.call(this, now) }

  // ---- enter: paused, sessions wait ----
  out.entered = await o.enterBuild()
  out.building = o.building === true
  out.draftClaimed = srv.log.some(l => l.m === 'PUT' && l.url.endsWith('/draft'))
  out.overlay = o.wrapEl.kids.length
  steps = 0
  swept = 0
  frames(10)
  out.stepsWhileBuilding = steps
  out.sweptWhileBuilding = swept
  out.userPause = o.state.paused
  o.syncLive({ sessions: [S('A'), S('B'), S('C')] })
  frames(2)
  o.syncLive({ sessions: [S('A'), S('C')] })
  frames(2)
  o.syncLive({ sessions: [S('A'), S('C')] })
  frames(2)
  out.sidsWhileBuilding = sids()
  // people at 35%
  log.length = 0
  o.draw(ts / 1000)
  out.fadedPaint = log.some(l => /^fill(Rect)?\(.*\)\|0\.35\|/.test(l))

  // ---- an edit: the draft shown; Cancel asks, then puts back the very scene ----
  const desk = o.edit.draft.items.find(it => it.d === 'desk')
  o.buildDo({ type: 'down', tile: { x: desk.x, y: desk.y, z: 8 }, id: desk.id, shift: false })
  o.buildDo({ type: 'up' })
  o.buildDo({ type: 'delete' })
  out.edited = o.edit.dirty && !o.edit.draft.items.some(it => it.id === desk.id)
  out.sceneIsDraft = scene.currentScene() === o.edit.built.legacy && scene.currentScene() !== before
  await o.buildSaveDraft()
  for (let i = 0; i < 20 && (o.buildSaving || o.edit.dirty); i++) await tick()
  out.draftSaved = !!srv.draft && !srv.draft.layout.items.some(it => it.id === desk.id) && !o.edit.dirty
  o.leaveBuild('cancel')
  out.cancelAsks = o.building && o.edit.confirm === 'cancel'
  o.buildDo({ type: 'confirmYes' })
  await tick()
  out.afterCancel = {
    building: o.building,
    same: scene.currentScene() === before,
    dropped: srv.draft === null && srv.log.some(l => l.m === 'DELETE'),
    sids: sids(),
    fadeGone: !Object.getOwnPropertyDescriptor(o.canvas.getContext('2d'), 'globalAlpha').get,
  }
  steps = 0
  frames(3)
  out.stepsAfter = steps

  // ---- Done: PUT, adopted, the people settled on it ----
  await o.enterBuild()
  const d2 = o.edit.draft.items.find(it => it.d === 'desk' && it.id !== desk.id)
  o.buildDo({ type: 'down', tile: { x: d2.x, y: d2.y, z: 8 }, id: d2.id, shift: false })
  o.buildDo({ type: 'up' })
  o.buildDo({ type: 'delete' })
  await o.leaveBuild('done')
  const put = srv.log.filter(l => l.m === 'PUT' && !l.url.endsWith('/draft')).pop()
  out.done = {
    building: o.building,
    put: !!put && put.body.baseRev === 0 && !put.body.layout.items.some(it => it.id === d2.id),
    rev: srv.rev,
    shown: !SceneLayout.doc().items.some(it => it.id === d2.id) && scene.currentScene() === SceneLayout.built().legacy,
    desks: scene.DESKS.length,
  }

  // ---- another tab's fresh lock: asked; taken; then taken from us ----
  srv.draft = { editor: 'other-tab', at: Date.now(), baseRev: srv.rev, layout: srv.layout }
  out.heldEnter = await o.enterBuild()
  out.ask = o.buildAsk && o.buildAsk.kind
  o.buildAnswer(true)
  for (let i = 0; i < 5 && !o.building; i++) await tick()
  await tick()
  out.took = o.building && srv.log.some(l => l.body && l.body.take === true) && srv.draft.editor === LayoutSync.tab(o)
  srv.draft = { editor: 'third-tab', at: Date.now(), baseRev: srv.rev, layout: srv.layout }
  for (let i = 0; i < 20 && o.buildSaving; i++) await tick()
  await o.buildSaveDraft()
  out.takenLeft = !o.building && o.buildNote && o.buildNote.key

  // ---- a reload with this tab's draft: Build mode again on it ----
  const mine = structuredClone(srv.layout)
  mine.items = mine.items.filter(it => it.d !== 'desk' || it.id === mine.items.find(i => i.d === 'desk').id)
  srv.draft = { editor: LayoutSync.tab(o), at: Date.now(), baseRev: srv.rev, layout: mine }
  o.buildResume(srv.draft)
  for (let i = 0; i < 10 && !o.building; i++) await tick()
  out.resumed = o.building && o.edit.draft.items.length === mine.items.length
  o.buildStop()

  // ---- the wallpaper never builds ----
  const n = srv.log.length
  const wp = office('?wallpaper=1')
  LayoutSync.start(wp, { adopt: scene.adopt, fetch: srv.fetch, storage })
  out.wallpaper = { entered: await wp.enterBuild(), asked: srv.log.length - n, building: !!wp.building }
  return out
}
if (!isMainThread && workerData?.officeBuild) run().then(r => parentPort.postMessage(r))

function inWorker() {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { officeBuild: true } })
    w.once('message', resolve)
    w.once('error', reject)
  })
}

if (isMainThread) {
  const R = await inWorker()
  test('Build mode: the island stands still, the sessions wait, people drawn at 35%', () => {
    assert.equal(R.entered, true)
    assert.equal(R.building, true)
    assert.equal(R.draftClaimed, true, 'the draft is saved at once: the lock')
    assert.equal(R.overlay, 1, 'the overlay canvas is in the wrapper')
    assert.equal(R.stepsWhileBuilding, 0, 'frame() steps nobody')
    assert.equal(R.sweptWhileBuilding, 0, 'no finished sub-agent is swept out')
    assert.equal(R.userPause, false, "the user's pause is left alone")
    assert.equal(R.sidsWhileBuilding, 'A,B', 'C came and B went: nothing changes while building')
    assert.equal(R.fadedPaint, true)
  })
  test('an edit shows the draft; Cancel asks, drops the draft, and puts back the very scene', () => {
    assert.equal(R.edited, true)
    assert.equal(R.sceneIsDraft, true)
    assert.equal(R.draftSaved, true)
    assert.equal(R.cancelAsks, true)
    assert.deepEqual(R.afterCancel, { building: false, same: true, dropped: true, sids: 'A,C', fadeGone: true })
    assert.ok(R.stepsAfter > 0, 'the island moves again')
  })
  test('Done saves over the base revision and shows the saved document', () => {
    assert.equal(R.done.building, false)
    assert.equal(R.done.put, true)
    assert.equal(R.done.rev, 1)
    assert.equal(R.done.shown, true)
    assert.equal(R.done.desks, 15)
  })
  test("another tab's lock: asked, taken; taken from us: Build mode left and said", () => {
    assert.equal(R.heldEnter, false)
    assert.equal(R.ask, 'take')
    assert.equal(R.took, true)
    assert.equal(R.takenLeft, 'build.taken')
  })
  test("a reload with this tab's draft opens it again; the wallpaper never builds", () => {
    assert.equal(R.resumed, true)
    assert.deepEqual(R.wallpaper, { entered: false, asked: 0, building: false })
  })
}
