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
import { createRequire } from 'node:module'

// ---- in the worker ----
function fakeServer() {
  const srv = { rev: 0, layout: null, draft: null, log: [], gen: 0, slow: false, release: null, stale: null,
    holdDel: false, releaseDel: null }
  const res = (status, b) => ({ ok: status === 200, status, json: async () => b })
  srv.fetch = async (url, opts = {}) => {
    const m = opts.method || 'GET', body = opts.body ? JSON.parse(opts.body) : null
    srv.log.push({ m, url, body })
    if (m === 'GET') return res(200, { rev: srv.rev, layout: srv.layout, ...(srv.draft ? { draft: srv.draft } : {}) })
    if (url.endsWith('/draft')) {
      if (m === 'PUT' && srv.stale !== null) {
        // one refusal as the store gives it: { stale, rev } (rev moved on, or a put/drop raced the rules)
        const rev = srv.stale
        srv.stale = null
        return res(409, { ok: false, stale: true, rev })
      }
      if (m === 'PUT' && srv.slow) {
        // the rules still running (lib/layout-store.js vet): the answer waits, then is checked again as the store does
        const began = srv.gen
        await new Promise(r => (srv.release = r))
        if (began !== srv.gen || body.baseRev !== srv.rev) {
          srv.log.push({ m: 'END', url })
          return res(409, { ok: false, stale: true, rev: srv.rev })
        }
      }
      if (m === 'PUT' && body.baseRev !== srv.rev) return res(409, { ok: false, stale: true, rev: srv.rev })
      const held = srv.draft && srv.draft.editor !== body.tab && Date.now() - srv.draft.at < 60000
      if (held && !body.take) return res(409, { editor: srv.draft.editor, at: srv.draft.at })
      if (m === 'DELETE' && srv.holdDel) {
        await new Promise(r => (srv.releaseDel = r))
        srv.log.push({ m: 'END-DEL', url })
      }
      if (m === 'DELETE') { srv.draft = null; srv.gen++; return res(200, { ok: true }) }
      srv.draft = { editor: body.tab, at: Date.now(), baseRev: body.baseRev, layout: body.layout }
      srv.log.push({ m: 'END', url })
      return res(200, { ok: true, at: srv.draft.at })
    }
    if (body.baseRev !== srv.rev) return res(409, { rev: srv.rev })
    const held = srv.draft && srv.draft.editor !== body.tab && Date.now() - srv.draft.at < 60000
    if (held) return res(409, { rev: srv.rev, editor: srv.draft.editor, at: srv.draft.at })
    srv.rev++
    srv.layout = body.layout
    srv.draft = null
    srv.gen++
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
  const out = { lockMs: loadWeb('office-build').OfficeBuild.LOCK_MS }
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
    o.localBoot = true // (web/world-local.js boot: the local page)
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

  // ---- a draft save in flight, then Done / then Cancel: the draft lands first, then the PUT / the DELETE ----
  const idx = (pred, from = 0) => srv.log.findIndex((l, i) => i >= from && pred(l))
  for (const how of ['done', 'cancel']) {
    srv.draft = null
    await o.enterBuild()
    for (let i = 0; i < 20 && o.buildSaving; i++) await tick()
    const it = o.edit.draft.items.find(i => i.d === 'desk')
    o.buildDo({ type: 'down', tile: { x: it.x, y: it.y, z: 8 }, id: it.id, shift: false })
    o.buildDo({ type: 'up' })
    o.buildDo({ type: 'delete' })
    const from = srv.log.length
    srv.slow = true
    const saving = o.buildSaveDraft()
    await tick()
    srv.slow = false
    let left
    if (how === 'done') left = o.leaveBuild('done')
    else { o.leaveBuild('cancel'); o.buildDo({ type: 'confirmYes' }) }
    for (let i = 0; i < 5; i++) await tick()
    const early = how === 'done' ? idx(l => l.m === 'PUT' && !l.url.endsWith('/draft'), from)
      : idx(l => l.m === 'DELETE', from)
    srv.release()
    await saving
    await left
    for (let i = 0; i < 10; i++) await tick()
    const end = idx(l => l.m === 'END', from)
    const write = how === 'done' ? idx(l => l.m === 'PUT' && !l.url.endsWith('/draft'), from)
      : idx(l => l.m === 'DELETE', from)
    out['inflight_' + how] = {
      waited: early === -1, order: end >= 0 && write > end, draft: srv.draft, building: o.building,
    }
  }

  // ---- Space on a control (Done, Cancel, Take over): neither keydown nor keyup prevented; on the island both are ----
  srv.draft = null
  const shown = []
  const addEv = globalThis.document.addEventListener
  globalThis.document.addEventListener = (type, f) => type === 'visibilitychange' && shown.push(f)
  await o.enterBuild()
  globalThis.document.addEventListener = addEv
  for (let i = 0; i < 20 && o.buildSaving; i++) await tick()
  const key = (target, down) => {
    const e = { key: ' ', code: 'Space', target, prevented: false, preventDefault() { this.prevented = true } }
    o.buildKey(e, down)
    return e.prevented
  }
  const button = { tagName: 'BUTTON', closest: () => button }
  const ground = { tagName: 'CANVAS', closest: () => null }
  o.buildSpace = true // a pan held, let go over a button: cleared, not prevented
  out.space = {
    controlDown: key(button, true), controlUp: key(button, false), panLetGo: o.buildSpace,
    groundDown: key(ground, true), held: o.buildSpace, groundUp: key(ground, false),
  }
  // ---- the shell tools' keys: F, L, T, Z; W still pans; Esc back to select. Alt at the press: an erasing stroke ----
  const press = k => {
    o.buildKey({ key: k, target: ground, preventDefault() {} }, true)
    return o.edit.tool
  }
  const setCam = o.setCam
  let panned = 0
  o.setCam = () => panned++
  out.toolKeys = { f: press('f'), l: press('l'), t: press('t'), z: press('z'), w: press('w'), esc: press('Escape') }
  o.setCam = setCam
  out.toolKeys.panned = panned
  press('f')
  const hadWrap = !!o.wrapEl,
    wrap = o.wrapEl || (o.wrapEl = {}),
    gbr = wrap.getBoundingClientRect,
    rect = { left: 0, top: 0, width: 800, height: 600 }
  wrap.getBoundingClientRect = () => rect
  {
    const ev = { button: 0, pointerId: 7, clientX: rect.left + 20, clientY: rect.top + 20, altKey: true,
      stopPropagation() {}, preventDefault() {}, target: o.canvas }
    o.onScene = () => true
    o.buildPointerDown(ev)
    out.altErase = !!(o.edit.drag && o.edit.drag.kind === 'rect' && o.edit.drag.erase)
    o.buildDo({ type: 'esc' })
    o.buildPtr = null
    delete o.onScene
  }
  if (gbr) wrap.getBoundingClientRect = gbr
  else delete wrap.getBoundingClientRect
  if (!hadWrap) delete o.wrapEl
  press('Escape')
  // ---- the pan tool (GĐ3 Task 15b): H; the left button drags the camera (30 moves), no box; ? shows the shortcuts ----
  {
    o.onScene = () => true
    o.setCam = c => (o.cam = c) // (the wrapper's transform left out: a node page has no style.setProperty)
    press('h')
    const tool = o.edit.tool,
      cam0 = { ...o.cam },
      sel0 = o.edit.sel,
      ev = (x, y) => ({ button: 0, pointerId: 9, isPrimary: true, clientX: x, clientY: y, target: o.canvas,
        stopPropagation() {}, preventDefault() {} })
    o.buildPointerDown(ev(300, 300))
    for (let i = 1; i <= 30; i++) {
      const e = ev(300 + i * 4, 300 + i * 2)
      o.buildPointerMove(e)
      o.onDrag(e)
    }
    const moved = o.cam.tx !== cam0.tx || o.cam.ty !== cam0.ty
    o.onUp(ev(420, 360))
    out.pan = { tool, moved, box: o.edit.drag, sel: o.edit.sel === sel0, cursor: o.canvas.style.cursor }
    press('?')
    out.pan.keys = o.buildKeys
    press('Escape')
    out.pan.keysEsc = o.buildKeys
    out.pan.tool2 = o.edit.tool
    press('Escape')
    out.pan.esc = o.edit.tool
    o.cam = { z: 1, tx: 0, ty: 0 }
    o.setCam = setCam
    delete o.onScene
  }
  // ---- Task 15 review M2: a zone picked and a snapshot of the sessions waiting: the builder's tick renders again ----
  {
    o.buildDo({ type: 'tool', tool: 'zone' })
    const z = o.edit.built.zones.find(q => q.work)
    o.buildDo({ type: 'down', tile: { x: z.seed[0], y: z.seed[1], z: 8 }, id: null, shift: false })
    o.buildTick()
    const t0 = o.state.buildTick
    o.buildTick()
    const idle = o.state.buildTick - t0
    o.pendingSnap = { sessions: [S('A'), S('D')] }
    o.buildTick()
    o.buildTick()
    out.zoneSnap = { picked: !!o.edit.zonePick, idle, renders: o.state.buildTick - t0 - idle }
    o.pendingSnap = null
    press('Escape')
    press('Escape')
  }
  // ---- a hidden (or shown) tab saves the draft at once ----
  let puts = srv.log.filter(l => l.m === 'PUT' && l.url.endsWith('/draft')).length
  for (const f of shown) f()
  for (let i = 0; i < 20 && o.buildSaving; i++) await tick()
  await tick()
  out.visibilitySaved = shown.length === 1 && srv.log.filter(l => l.m === 'PUT' && l.url.endsWith('/draft')).length
    === puts + 1
  // ---- a stale refusal: build.conflict only when the revision moved on; a race is saved again quietly ----
  const rev0 = o.edit.baseRev
  srv.stale = srv.rev
  o.buildSay(null)
  clearTimeout(o.buildDraftT)
  o.buildDraftT = null
  await o.buildSaveDraft()
  out.staleRace = { note: o.buildNote && o.buildNote.key, baseRev: o.edit.baseRev === rev0, queued: !!o.buildDraftT }
  srv.stale = srv.rev + 5
  await o.buildSaveDraft()
  out.staleMoved = { note: o.buildNote && o.buildNote.key, baseRev: o.edit.baseRev }
  o.buildStop()
  out.staleMoved.expect = srv.rev + 5

  // ---- the leave prompt: edit, saved, undone to the base: the server's draft is still the edited one ----
  srv.draft = null
  await o.enterBuild()
  for (let i = 0; i < 20 && o.buildSaving; i++) await tick()
  const unload = () => {
    const e = { prevented: false, returnValue: undefined, preventDefault() { this.prevented = true } }
    o.buildH.unload(e)
    return e.prevented
  }
  const pre = unload()
  const dsk = o.edit.draft.items.find(i => i.d === 'desk')
  o.buildDo({ type: 'down', tile: { x: dsk.x, y: dsk.y, z: 8 }, id: dsk.id, shift: false })
  o.buildDo({ type: 'up' })
  o.buildDo({ type: 'delete' })
  const queued = unload()
  await o.buildSaveDraft()
  const savedEdit = { dirty: o.edit.dirty, prompt: unload() }
  o.buildDo({ type: 'undo' })
  const undone = { dirty: o.edit.dirty, base: o.edit.draft === o.edit.base, prompt: unload() }
  await o.buildSaveDraft()
  out.leave = { pre, queued, savedEdit, undone, settled: unload() }
  o.buildStop()

  // ---- a draft equal to its base: dropped on resume, Build mode not reopened; opened fresh when asked for ----
  srv.draft = { editor: LayoutSync.tab(o), at: Date.now(), baseRev: srv.rev, layout: structuredClone(SceneLayout.doc()) }
  const at = srv.log.length
  out.sameResume = { entered: await o.enterBuild({ resume: true }), building: !!o.building }
  await tick()
  out.sameResume.deleted = srv.log.slice(at).some(l => l.m === 'DELETE')
  out.sameResume.draft = srv.draft
  srv.draft = { editor: LayoutSync.tab(o), at: Date.now(), baseRev: srv.rev, layout: structuredClone(SceneLayout.doc()) }
  // (the DELETE held: the draft PUT of the open waits for it, Task 0 minor (b))
  srv.holdDel = true
  const at2 = srv.log.length,
    opening = o.enterBuild()
  for (let i = 0; i < 10 && !srv.releaseDel; i++) await tick()
  const putEarly = srv.log.slice(at2).some(l => l.m === 'PUT')
  srv.holdDel = false
  srv.releaseDel()
  srv.releaseDel = null
  out.sameOpen = { entered: await opening, building: !!o.building }
  for (let i = 0; i < 20 && o.buildSaving; i++) await tick()
  const after = srv.log.slice(at2), endDel = after.findIndex(l => l.m === 'END-DEL')
  out.sameOpen.order = !putEarly && endDel >= 0 && after.findIndex(l => l.m === 'PUT') > endDel
  o.buildStop()
  // a draft that differs from its base is kept
  srv.draft = { editor: LayoutSync.tab(o), at: Date.now(), baseRev: srv.rev, layout: mine }
  out.diffResume = { entered: await o.enterBuild({ resume: true }), kept: !!srv.draft }
  o.buildStop()

  // ---- an answer below the revision seen: Build mode is not opened over it, seen is not lowered ----
  const seen = o.layoutSync.seen
  const was = srv.rev
  srv.rev = seen - 1
  out.below = { entered: await o.enterBuild(), seen: o.layoutSync.seen === seen, below: o.layoutSync.below === seen - 1,
    building: !!o.building, note: o.buildNote && o.buildNote.key }
  srv.rev = was
  o.layoutSync.below = null
  o.buildSay(null)

  // ---- C18: a draft refused as stale over the same revision, again and again: 1.5, 3, 6, 12, 24 s; one that lands
  // puts the wait back to 1.5 s. The clock is a fake one: the timer's function is run by hand. ----
  srv.draft = null
  await o.enterBuild()
  for (let i = 0; i < 20 && o.buildSaving; i++) await tick()
  {
    const realST = globalThis.setTimeout, waits = []
    let due = null
    globalThis.setTimeout = (f, ms, ...a) => {
      if (ms >= 1000) return waits.push(ms), (due = f), 0
      return realST(f, ms, ...a)
    }
    const fire = async () => {
      const f = due
      due = null
      f()
      await o.buildSavingP
    }
    try {
      srv.stale = srv.rev
      await o.buildSaveDraft()
      for (let i = 0; i < 4; i++) {
        srv.stale = srv.rev
        await fire()
      }
      const stale = waits.slice()
      await fire() // this one lands
      srv.stale = srv.rev
      await o.buildSaveDraft()
      out.backoff = { stale, landed: waits.length === 6 && waits[5], spins: waits.length }
    } finally {
      globalThis.setTimeout = realST
    }
  }
  o.buildStop()

  // ---- C16: Done meets a newer revision: asked; keep mine saves over it; take theirs opens the server's ----
  const editOne = () => {
    const it = o.edit.draft.items.find(i => i.d === 'desk')
    o.buildDo({ type: 'down', tile: { x: it.x, y: it.y, z: 8 }, id: it.id, shift: false })
    o.buildDo({ type: 'up' })
    o.buildDo({ type: 'delete' })
  }
  srv.draft = null
  await o.enterBuild()
  for (let i = 0; i < 20 && o.buildSaving; i++) await tick()
  editOne()
  srv.rev++ // a Done elsewhere
  await o.leaveBuild('done')
  out.conflict = { ask: o.buildAsk && o.buildAsk.kind, building: o.building, baseRev: o.edit.baseRev === srv.rev }
  const newRev = srv.rev
  o.buildAnswer('keep')
  for (let i = 0; i < 20 && o.building; i++) await tick()
  const keepPut = srv.log.filter(l => l.m === 'PUT' && !l.url.endsWith('/draft')).pop()
  out.conflict.keep = { building: o.building, baseRev: keepPut.body.baseRev === newRev, rev: srv.rev === newRev + 1 }
  srv.draft = null
  await o.enterBuild()
  for (let i = 0; i < 20 && o.buildSaving; i++) await tick()
  editOne()
  srv.rev++
  srv.layout = { ...srv.layout, items: srv.layout.items.filter(it => it.d !== 'plant') }
  const theirs = srv.layout.items.map(it => it.id).join()
  await o.leaveBuild('done')
  const at3 = srv.log.length
  out.conflict.theirsAsk = o.buildAsk && o.buildAsk.kind
  await o.buildAnswer('theirs')
  for (let i = 0; i < 20 && o.buildSaving; i++) await tick()
  out.conflict.theirs = {
    building: o.building,
    shown: o.edit.draft.items.map(it => it.id).join() === theirs,
    history: o.edit.past.length,
    baseRev: o.edit.baseRev === srv.rev,
    dropped: srv.log.slice(at3).some(l => l.m === 'DELETE'),
    held: !!srv.draft && srv.draft.baseRev === srv.rev,
  }
  o.buildStop()

  // ---- the wallpaper never builds ----
  const n = srv.log.length
  const wp = office('?wallpaper=1')
  LayoutSync.start(wp, { adopt: scene.adopt, fetch: srv.fetch, storage })
  out.wallpaper = { entered: await wp.enterBuild(), asked: srv.log.length - n, building: !!wp.building }
  return out
}
if (!isMainThread && workerData?.officeBuild) run().then(r => parentPort.postMessage(r))

// The untouched default at 12-20 (Christmas on): the big tree and the cathedral join the draft as items, stay
// standing, and are the user's after Done.
async function runEvent() {
  const { clockShim } = await import('../tools/cdp.mjs')
  const clock = clockShim(globalThis, new Date('2026-12-20T12:00:00').getTime())
  globalThis.requestAnimationFrame = f => setTimeout(() => f(0), 0)
  globalThis.cancelAnimationFrame = id => clearTimeout(id)
  loadPage()
  const { ClaudeOffice } = loadWeb('office')
  const { LayoutSync } = loadWeb('layout-sync')
  const { SceneLayout } = loadWeb('scene-layout')
  const scene = loadWeb('office-scene')
  const o = new ClaudeOffice({})
  o.setState = (p, cb) => { Object.assign(o.state, typeof p === 'function' ? p(o.state, o.props) : p); if (cb) cb() }
  o.canvas = recordingCanvas()
  o.canvas.clientWidth = scene.LW
  o.backCanvas = recordingCanvas()
  o.frontCanvas = recordingCanvas()
  o.stageEl = { clientWidth: 1600, clientHeight: 1400, addEventListener() {}, removeEventListener() {} }
  o.wrapEl = { offsetLeft: 0, offsetTop: 60, offsetWidth: scene.LW, offsetHeight: scene.LH, style: {},
    appendChild() {}, removeChild() {} }
  Object.assign(o.state, { dataSource: 'sim', agentCount: 0 })
  o.localBoot = true
  o.startSource()
  const srv = fakeServer()
  const store = new Map()
  LayoutSync.start(o, { adopt: scene.adopt, fetch: srv.fetch,
    storage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } })
  let ts = 1000
  for (let i = 0; i < 3; i++) { clock.tick(50); o.frame((ts += 50)) }
  const out = { events: SceneLayout.events(), defaultShown: !SceneLayout.own() }
  await o.enterBuild()
  const ds = new Set(o.edit.draft.items.map(it => it.d))
  out.inDraft = ['event.big-tree', 'block.church'].filter(d => ds.has(d))
  // (the event's pieces: the big tree, and the church the game places in the default, no event's since GĐ3 Task 12)
  const piece = p => p.def.event || p.def.id === 'block.church'
  out.standing = o.edit.built.items.filter(piece).map(p => p.def.id).sort()
  out.dirtyFree = o.edit.draft === o.edit.base
  await o.leaveBuild('done')
  out.saved = srv.layout ? srv.layout.items.filter(it => ds.has(it.d) && /event|church/.test(it.d)).map(it => it.d) : []
  out.own = SceneLayout.own()
  out.standingAfter = (scene.currentScene().items || []).filter(piece).map(p => p.def.id).sort()
  clock.restore()
  return out
}
if (!isMainThread && workerData?.event) runEvent().then(r => parentPort.postMessage(r))

function inWorker(data = { officeBuild: true }) {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: data })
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
  test('a draft save in flight: Done and Cancel wait for it, so the draft never lands after them', () => {
    for (const how of ['done', 'cancel'])
      assert.deepEqual(R['inflight_' + how], { waited: true, order: true, draft: null, building: false }, how)
  })
  test('12-20, the untouched default: the event pieces join the draft, stand, and are the user\'s after Done',
    async () => {
      const E = await inWorker({ event: true })
      assert.deepEqual(E.events, ['christmas'])
      assert.equal(E.defaultShown, true)
      assert.deepEqual(E.inDraft, ['event.big-tree', 'block.church'])
      assert.ok(E.standing.includes('event.big-tree') && E.standing.includes('block.church'), E.standing.join())
      assert.equal(E.dirtyFree, true, 'nothing to throw away: Cancel asks nothing')
      assert.deepEqual(E.saved.sort(), ['block.church', 'event.big-tree'])
      assert.equal(E.own, true)
      assert.ok(E.standingAfter.includes('event.big-tree') && E.standingAfter.includes('block.church'))
    })
  test('Space on a control is left to the browser (keydown and keyup); on the island it pans', () => {
    assert.deepEqual(R.space, { controlDown: false, controlUp: false, panLetGo: false, groundDown: true, held: true,
      groundUp: true })
  })
  test('F, L, T, Z choose the floor, path, wall and zone tools; W still pans; Alt at the press erases', () => {
    assert.deepEqual(R.toolKeys, { f: 'floor', l: 'path', t: 'wall', z: 'zone', w: 'zone', esc: 'select', panned: 1 })
    assert.equal(R.altErase, true)
  })
  test('the pan tool (H): 30 moves of a left-button drag move the camera and draw no box; ? the shortcuts', () => {
    assert.deepEqual(R.pan, { tool: 'pan', moved: true, box: null, sel: true, cursor: 'grab', keys: true,
      keysEsc: false, tool2: 'pan', esc: 'select' })
  })
  test('M2: a zone picked, the sessions changed meanwhile: the panel renders again on the tick, once', () => {
    assert.deepEqual(R.zoneSnap, { picked: true, idle: 0, renders: 1 })
  })
  test('visibilitychange while building saves the draft at once', () => {
    assert.equal(R.visibilitySaved, true)
  })
  test('a stale draft refusal: said only when the revision moved on; a race is saved again quietly', () => {
    assert.deepEqual(R.staleRace, { note: null, baseRev: true, queued: true })
    assert.equal(R.staleMoved.note, 'build.conflict')
    assert.equal(R.staleMoved.baseRev, R.staleMoved.expect)
  })
  test('the leave prompt stays while a draft save is queued: edit, saved, undone to the base, reload at once', () => {
    assert.deepEqual(R.leave, {
      pre: false, queued: true, savedEdit: { dirty: false, prompt: false },
      undone: { dirty: false, base: true, prompt: true }, settled: false,
    })
  })
  test('a draft equal to its base is no draft: dropped on resume, not reopened; a different one is kept', () => {
    assert.deepEqual(R.sameResume, { entered: false, building: false, deleted: true, draft: null })
    assert.deepEqual(R.sameOpen, { entered: true, building: true, order: true })
    assert.deepEqual(R.diffResume, { entered: true, kept: true })
  })
  test('Build mode never opens over a layout answer older than the revision seen', () => {
    assert.deepEqual(R.below, { entered: false, seen: true, below: true, building: false, note: 'build.behind' })
  })
  test('C18: a draft stale over the same revision is tried again after 1.5, 3, 6, 12, 24 s; one landing resets it',
    () => {
      assert.deepEqual(R.backoff, { stale: [1500, 3000, 6000, 12000, 24000], landed: 1500, spins: 6 })
    })
  test('C16: Done meets a newer revision: asked; keep mine saves over it; take theirs opens the server\'s', () => {
    assert.deepEqual(R.conflict, {
      ask: 'conflict', building: true, baseRev: true,
      keep: { building: false, baseRev: true, rev: true },
      theirsAsk: 'conflict',
      theirs: { building: true, shown: true, history: 0, baseRev: true, dropped: true, held: true },
    })
  })
  test("the page's lock is the server's: OfficeBuild.LOCK_MS === lib/layout-store.js LOCK_MS", () => {
    const { LOCK_MS } = createRequire(import.meta.url)('../lib/layout-store.js')
    assert.equal(R.lockMs, LOCK_MS)
  })
  test("a reload with this tab's draft opens it again; the wallpaper never builds", () => {
    assert.equal(R.resumed, true)
    assert.deepEqual(R.wallpaper, { entered: false, asked: 0, building: false })
  })
}
