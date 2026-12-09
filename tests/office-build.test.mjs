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
import v8 from 'node:v8'

// ---- in the worker ----
function fakeServer() {
  const srv = { rev: 0, layout: null, draft: null, log: [], gen: 0, slow: false, release: null, stale: null,
    holdDel: false, releaseDel: null }
  const res = (status, b) => ({ ok: status === 200, status, json: async () => b })
  // the lock fresh by the server's steady clock (lib/layout-store.js): by `at`, unless the server holds it on after a
  // restart (srv.restart: a draft first read by a new server, fresh for 60 s whatever its age)
  const fresh = d => srv.restart || Date.now() - d.at < 60000
  srv.fetch = async (url, opts = {}) => {
    const m = opts.method || 'GET', body = opts.body ? JSON.parse(opts.body) : null
    srv.log.push({ m, url, body })
    // GĐ5 Task 9: the island before the last Done (lib/layout-store.js prev()), asked once per Build mode
    if (m === 'GET' && url.endsWith('/prev')) return res(200, srv.prev === undefined ? null : srv.prev)
    if (m === 'GET')
      return res(200, { rev: srv.rev, layout: srv.layout, ...(srv.draft ? { draft: { ...srv.draft, fresh: fresh(srv.draft) } } : {}) })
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
      const held = srv.draft && srv.draft.editor !== body.tab && fresh(srv.draft)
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
    const held = srv.draft && srv.draft.editor !== body.tab && fresh(srv.draft)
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

  // ---- GĐ4b Task 10 (Q15): the one-time hint by the Build button, before Build mode is first entered ----
  const { EditUi } = loadWeb('edit-ui')
  const hintStore = new Map()
  o.storage = { getItem: k => hintStore.get(k) ?? null, setItem: (k, v) => hintStore.set(k, String(v)) }
  o.canBuild = () => true // (the page's own check wants a mounted page; the hint follows the Build button's)
  // (the page's h() makes nothing in node: whether it shows; its element: tests/edit-panel.test.mjs)
  const hintOf = p => (EditUi.hintShown(p) ? 'build-hint' : null)
  out.hint = { first: hintOf(o) }
  // (G6) the island bobs outside Build mode: its wrapper's top over 120 frames
  const tops = () => {
    const seen = new Set()
    for (let i = 0; i < 120; i++) {
      o.frame((ts += 50))
      log.length = 0 // (the recording canvas keeps every call: not 120 frames' worth)
      seen.add(o.wrapTop || 0)
    }
    return [...seen].sort((a, b) => a - b)
  }
  out.bobBefore = tops()

  // ---- enter: paused, sessions wait ----
  const presetsBefore = loadWeb('preset-store').PresetStore.status()
  out.entered = await o.enterBuild()
  await tick()
  out.prevNone = { asked: srv.log.filter(l => l.url.endsWith('/prev')).length, prev: o.edit.prev }
  // the island templates (web/preset-store.js): asked for once Build opens (node has no file fetch: failed is asked)
  out.presets = { before: presetsBefore, after: loadWeb('preset-store').PresetStore.status() }
  out.stillWhileBuilding = tops()
  out.hint.whileBuilding = hintOf(o)
  out.hint.stored = hintStore.size === 1 && [...hintStore.values()][0] === '1'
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
  srv.prev = { layout: null, savedAt: 42 }
  await o.enterBuild()
  await tick()
  out.prevSome = { asked: srv.log.filter(l => l.url.endsWith('/prev')).length, prev: o.edit.prev }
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

  // ---- a day-old draft of another tab the server still holds (it restarted, Kiet 25/11): asked, never opened and
  // closed again ----
  srv.draft = { editor: 'gone-tab', at: Date.now() - 36_000_000, baseRev: srv.rev, layout: srv.layout }
  srv.restart = true
  o.buildNote = null
  const opened = await o.enterBuild()
  for (let i = 0; i < 20 && o.buildSaving; i++) await tick()
  await tick()
  out.restart = { opened, ask: o.buildAsk && o.buildAsk.kind, building: o.building, note: o.buildNote && o.buildNote.key }
  o.buildAnswer(false)
  srv.restart = false
  srv.draft = null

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

  // (G6) out of Build mode: it bobs again; (Q15) the hint never again, on this page or a reload of it
  out.bobAfter = tops()
  out.hint.after = hintOf(o)
  const reload = office()
  Object.assign(reload, { storage: o.storage, canBuild: () => true })
  out.hint.reload = hintOf(reload)
  // a storage that throws (blocked site data): the hint shows; entered once, gone for this visit all the same
  const thrower = office()
  const boom = () => {
    throw new Error('storage off')
  }
  Object.assign(thrower, { storage: { getItem: boom, setItem: boom }, canBuild: () => true })
  out.hint.throwsFirst = hintOf(thrower)
  EditUi.hinted(thrower)
  out.hint.throwsAfter = hintOf(thrower)

  // ---- the wallpaper never builds ----
  const n = srv.log.length
  const wp = office('?wallpaper=1')
  LayoutSync.start(wp, { adopt: scene.adopt, fetch: srv.fetch, storage })
  out.wallpaper = { entered: await wp.enterBuild(), asked: srv.log.length - n, building: !!wp.building }
  wp.storage = { getItem: () => null, setItem() {} }
  out.hint.wallpaper = hintOf(wp)
  return out
}
if (!isMainThread && workerData?.officeBuild) run().then(r => parentPort.postMessage(r))

// The untouched default at 12-20 (Christmas on): the big tree and the cathedral join the draft as items, stay
// standing, and are the user's after Done.
// R6 fix round 1: with { at, leave }, another moment (07-20: summer, no event) or Cancel instead of Done; the default's
// own snowmen join the draft as snowman items while they show, on today's tiles in today's looks.
// leave 'reload' (R6 fix round 2, M1): Build opened and left as it was, the draft saved at once, then a reload of the
// tab (buildStop, buildResume with that draft): the draft equals the base Build opened on, so it is dropped and Build
// stays closed.
async function runEvent({ at = '2026-12-20T12:00:00', leave = 'done' } = {}) {
  const { clockShim } = await import('../tools/cdp.mjs')
  const clock = clockShim(globalThis, new Date(at).getTime())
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
  // the default's own snowmen as the island shows them before Build: [x, y, look]
  const Sky = loadWeb('sky-island')
  const before = SceneLayout.built()
  const block = { W: before.legacy.W, H: before.legacy.H, own: false }
  out.autoBefore = Sky.snowmenOf(before.island, block).map(m => [m.x, m.y, m.look % 3])
  const men = items => items.filter(it => it.d === 'event.snowman').map(it => [it.x, it.y, (it.c && it.c[0]) || 0])
  // (PO 01/12/2026: the reindeer items, and the homes of the reindeer about)
  const deer = items => items.filter(it => it.d === 'event.reindeer').map(it => [it.x, it.y])
  const about = () => (o.critters || []).filter(c => c.kind === 'reindeer').map(c => c.home)
  out.deerBefore = about()
  await o.enterBuild()
  out.baseDeer = deer(o.edit.base.items)
  out.baseSnowmen = men(o.edit.base.items)
  out.draftSnowmen = men(o.edit.draft.items)
  out.rejects = (o.edit.issues || []).filter(q => q.cls === 'reject').map(q => q.code)
  // GĐ5 final review I2: Clear all, then Back to default (and Restore previous with no island before): the base a fresh
  // Build open gives now, its seeded pieces kept, and Done saves them
  if (leave === 'reset') {
    const { LayoutEqual } = loadWeb('layout-equal')
    const same = () => LayoutEqual.equal({ ...o.edit.draft, nextId: 0 }, { ...o.edit.base, nextId: 0 })
    const yes = how => (o.buildDo({ type: 'reset', how }), o.buildDo({ type: 'confirmYes' }))
    yes('blank')
    out.cleared = men(o.edit.draft.items).length + deer(o.edit.draft.items).length
    yes('default')
    out.resetSame = same()
    out.resetSnowmen = men(o.edit.draft.items)
    out.resetDeer = deer(o.edit.draft.items)
    out.resetPieces = o.edit.draft.items.filter(it => /big-tree|church/.test(it.d)).map(it => it.d).sort()
    yes('blank')
    o.buildDo({ type: 'prevLoaded', prev: { layout: null, savedAt: null } })
    yes('prev')
    out.restoreSame = same()
    out.resetRejects = o.edit.issues.filter(q => q.cls !== 'warn').map(q => q.code)
    await o.leaveBuild('done')
    out.savedSnowmen = srv.layout ? men(srv.layout.items) : []
    out.savedDeer = srv.layout ? deer(srv.layout.items) : []
    clock.restore()
    return out
  }
  if (leave === 'reload') {
    for (let i = 0; i < 20 && (o.buildSaving || !srv.draft); i++) await new Promise(r => setTimeout(r, 0))
    out.draftSaved = !!srv.draft
    const d = srv.draft
    o.buildStop()
    o.buildResumed = false
    o.buildResume(d)
    for (let i = 0; i < 20; i++) await new Promise(r => setTimeout(r, 0))
    out.reopened = o.building
    out.draftAfter = srv.draft
    clock.restore()
    return out
  }
  const ds = new Set(o.edit.draft.items.map(it => it.d))
  out.inDraft = ['event.big-tree', 'block.church'].filter(d => ds.has(d))
  // (the event's pieces: the big tree, and the church the game places in the default, no event's since GĐ3 Task 12)
  const piece = p => p.def.event || p.def.id === 'block.church'
  out.standing = o.edit.built.items.filter(piece).map(p => p.def.id).sort()
  out.dirtyFree = o.edit.draft === o.edit.base
  await o.leaveBuild(leave)
  out.savedSnowmen = srv.layout ? men(srv.layout.items) : []
  out.savedDeer = srv.layout ? deer(srv.layout.items) : []
  for (let i = 0; i < 3; i++) { clock.tick(50); o.frame((ts += 50)) }
  out.deerAfter = about()
  out.saved = srv.layout ? srv.layout.items.filter(it => ds.has(it.d) && /event|church/.test(it.d)).map(it => it.d) : []
  out.own = SceneLayout.own()
  out.standingAfter = (scene.currentScene().items || []).filter(piece).map(p => p.def.id).sort()
  // what the island shows after: the snowman items standing, and the game's own (none on the user's own island)
  const after = SceneLayout.built()
  out.shownAfter = men((after.items || []).map(p => p.it))
  out.autoAfter = Sky.snowmenOf(after.island, { W: after.legacy.W, H: after.legacy.H, own: !!after.legacy.own }).length
  clock.restore()
  return out
}
if (!isMainThread && workerData?.event) runEvent(workerData.event === true ? {} : workerData.event)
  .then(r => parentPort.postMessage(r))

// ---- GĐ4a Task 6: the camera by island size, and the edge-slide while dragging ----
// A canvas that draws nothing and allocates nothing (every method one shared function).
function quietCanvas() {
  const noop = () => {}
  const ctx = { fillStyle: '#000', strokeStyle: '#000', globalAlpha: 1, lineWidth: 1, font: '',
    globalCompositeOperation: '', imageSmoothingEnabled: true, textAlign: 'start', textBaseline: 'alphabetic' }
  for (const k of ['save', 'restore', 'scale', 'rotate', 'translate', 'transform', 'setTransform', 'resetTransform',
    'beginPath', 'closePath', 'moveTo', 'lineTo', 'bezierCurveTo', 'quadraticCurveTo', 'arc', 'arcTo', 'ellipse',
    'rect', 'roundRect', 'clip', 'setLineDash', 'fill', 'stroke', 'fillRect', 'strokeRect', 'clearRect', 'fillText',
    'strokeText', 'drawImage', 'putImageData'])
    ctx[k] = noop
  const grad = { addColorStop: noop }
  ctx.createLinearGradient = ctx.createRadialGradient = () => grad
  ctx.getImageData = () => ({ width: 1, height: 1, data: new Uint8ClampedArray(4) })
  ctx.measureText = () => ({ width: 6 })
  const cv = { width: 0, height: 0, clientWidth: 0, clientHeight: 0, style: {}, getContext: () => ctx }
  ctx.canvas = cv
  return cv
}
// The page in node with a stage SW x SH whose wrapper is laid out, as a browser would, from the style written on it
// (width, aspectRatio: the frame's LW, LH, FH; the bob's top; the camera's transform in its box on the screen).
// React's commit after forceUpdate lands before the next frame, as on the page.
async function runSlide() {
  v8.setFlagsFromString('--no-turbo-inlining')
  v8.setFlagsFromString('--no-maglev-inlining')
  const { clockShim } = await import('../tools/cdp.mjs')
  const clock = clockShim(globalThis, new Date('2026-07-20T12:00:00').getTime())
  globalThis.requestAnimationFrame = f => setTimeout(() => f(0), 0)
  globalThis.cancelAnimationFrame = id => clearTimeout(id)
  loadPage()
  const { ClaudeOffice } = loadWeb('office')
  const { LayoutSync } = loadWeb('layout-sync')
  const { LayoutBuild } = loadWeb('layout-build')
  const { CameraLogic } = loadWeb('camera-logic')
  const { SkyRender } = loadWeb('sky-render')
  const scene = loadWeb('office-scene')
  const { town } = await import('../tools/fixtures/town-layout.js')
  const tick = () => new Promise(r => setTimeout(r, 0))
  const SW = 1600, SH = 900 // (height-bound: the wrapper's width follows the frame's LW / FH)
  const page = (search = '') => {
    globalThis.location.search = search
    const o = new ClaudeOffice({})
    o.setState = (p, cb) => {
      Object.assign(o.state, typeof p === 'function' ? p(o.state, o.props) : p)
      if (cb) cb()
    }
    const style = { setProperty(k, v) { this[k] = v }, ...CameraLogic.fitStyle(scene.LW, scene.LH, scene.FH) }
    const lay = () => {
      const [lw, lh] = style.aspectRatio.split(' / ').map(Number),
        fh = Number(/ \/ (\d+)\)\)$/.exec(style.width)[1]),
        cw = Math.min(SW, (SH * lw) / fh)
      const oy = (SH - (cw * fh) / lw) / 2 + (parseFloat(style.top) || 0)
      return { cw, h: (cw * lh) / lw, ox: (SW - cw) / 2, oy }
    }
    o.wrapEl = {
      style, appendChild() {}, removeChild() {},
      get offsetWidth() { return lay().cw }, get offsetHeight() { return lay().h },
      get offsetLeft() { return lay().ox }, get offsetTop() { return lay().oy },
      getBoundingClientRect() {
        const l = lay(), c = o.cam
        return { left: l.ox + c.tx, top: l.oy + c.ty, width: l.cw * c.z, height: l.h * c.z }
      },
    }
    o.canvas = quietCanvas()
    Object.defineProperty(o.canvas, 'clientWidth', { get: () => lay().cw })
    o.backCanvas = quietCanvas()
    o.frontCanvas = quietCanvas()
    o.stageEl = { clientWidth: SW, clientHeight: SH, addEventListener() {}, removeEventListener() {},
      getBoundingClientRect: () => ({ left: 0, top: 0 }), setPointerCapture() {} }
    // React's render after forceUpdate commits the wrapper's style before the next frame (frames() below)
    o.forced = 0
    o.forceUpdate = () => (o.forced++, (o.commit = () => Object.assign(style,
      CameraLogic.fitStyle(scene.LW, scene.LH, scene.FH))))
    Object.assign(o.state, { dataSource: 'sim', agentCount: 0 })
    o.localBoot = true
    o.startSource()
    return o
  }
  const o = page()
  const srv = fakeServer()
  const store = new Map()
  LayoutSync.start(o, { adopt: scene.adopt, fetch: srv.fetch,
    storage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } })
  let ts = 1000
  const frames = n => {
    for (let i = 0; i < n; i++) {
      if (o.commit) (o.commit(), (o.commit = null))
      clock.tick(16)
      o.frame((ts += 16))
    }
  }
  frames(3)
  const out = { m: { cam: { ...o.cam }, kZoom: o.kZoom, forced: o.forced } }
  // ---- the large island arrives: one bake, the wrapper laid out on that frame, the camera home ----
  let bakes = 0, builds = 0
  const renderIsland = SkyRender.renderIsland
  SkyRender.renderIsland = (...a) => (bakes++, renderIsland(...a))
  srv.layout = town('l')
  srv.rev = 1
  LayoutSync.receive(o, { layoutRev: 1 }, '/api/layout')
  for (let i = 0; i < 20 && scene.LW !== 1232; i++) await tick()
  bakes = 0
  frames(4)
  const b = o.camBox(), sh = scene.ISLAND.shape, [lx, ly] = scene.PG(sh.cx, sh.cy)
  const s = (o.cam.z * b.cw) / scene.LW
  out.l = {
    LW: scene.LW, bakes, forced: o.forced - out.m.forced, z: o.cam.z, kZoom: o.kZoom, k: o.k,
    width: o.wrapEl.style.width, home: CameraLogic.home({ LW: scene.LW, LH: scene.LH, FH: scene.FH }, b, lx, ly),
    cam: { ...o.cam }, mid: [b.ox + o.cam.tx + s * lx, b.oy + o.cam.ty + s * ly], stage: [SW, SH],
    transform: o.wrapEl.style.transform,
  }
  // ---- the hub's round trip ends on the frame it left: the user's camera stays, on a wrapper mounted again ----
  o.setCam(CameraLogic.panBy(o.cam, 40, -30, o.camBox()))
  const kept = { ...o.cam }
  o.hubPin(true)
  o.hubPin(false)
  const w0 = o.wrapEl, w2 = { ...w0, style: { ...w0.style } }
  for (const k of ['offsetWidth', 'offsetHeight', 'offsetLeft', 'offsetTop'])
    Object.defineProperty(w2, k, Object.getOwnPropertyDescriptor(w0, k))
  w2.style.transform = ''
  o.setWrap(w2)
  const onMount = w2.style.transform
  frames(2)
  out.hub = { kept, cam: { ...o.cam }, onMount, now: w2.style.transform }
  o.setWrap(w0)
  // ---- Build mode on the large island: an item dragged to the right edge and held there ----
  const LB = LayoutBuild.build
  LayoutBuild.build = (...a) => (builds++, LB(...a))
  out.entered = await o.enterBuild()
  o.onScene = () => true
  const ev = (x, y) => ({ button: 0, pointerId: 9, isPrimary: true, clientX: x, clientY: y, target: o.canvas,
    stopPropagation() {}, preventDefault() {} })
  // a movable item near the middle of the view, pressed where the pick finds it
  let press = null
  for (const it of o.edit.built.items) {
    if (it.it.fixed) continue
    const r = o.wrapEl.getBoundingClientRect(), k = r.width / scene.LW,
      [px, py] = scene.PG(it.it.x + 0.5, it.it.y + 0.5, 0), x = r.left + k * px, y = r.top + k * py
    if (x < 400 || x > SW - 400 || y < 300 || y > SH - 300) continue
    if (o.buildPoint(ev(x, y)).id === it.it.id) { press = { id: it.it.id, x, y }; break }
  }
  out.press = !!press
  o.buildPointerDown(ev(press.x, press.y))
  const edge = ev(SW - 4, press.y)
  o.buildPointerMove(edge)
  out.dragKind = o.edit.drag && o.edit.drag.kind
  const cam0 = { ...o.cam }, to0 = { ...o.edit.drag.to }
  builds = 0
  let moved = 0, last = o.cam
  const slide = o.buildSlide
  o.buildSlide = function () { slide.call(this); if (this.cam !== last) (moved++, (last = this.cam)) }
  frames(120)
  o.buildSlide = slide
  const under = o.buildPoint(edge).tile
  out.drag = {
    builds, moved, dx: o.cam.tx - cam0.tx, dy: o.cam.ty - cam0.ty, z: o.cam.z === cam0.z,
    to0, to: { ...o.edit.drag.to }, under: { x: under.x, y: under.y, z: under.z },
    shore: o.cam.tx === CameraLogic.panBy(o.cam, -12, 0, o.camBox()).tx,
  }
  // the slide's own allocations, frame after frame while it moves the camera: back to the home, held at the edge
  const { Session } = await import('node:inspector/promises')
  const profile = async (n, fn) => {
    for (let i = 0; i < 20; i++) fn()
    const ses = new Session()
    ses.connect()
    await ses.post('HeapProfiler.enable')
    await ses.post('HeapProfiler.startSampling', { samplingInterval: 1, includeObjectsCollectedByMajorGC: true,
      includeObjectsCollectedByMinorGC: true })
    for (let i = 0; i < n; i++) fn()
    const { profile } = await ses.post('HeapProfiler.stopSampling')
    ses.disconnect()
    // (self: allocated in the slide's own code, office-build-pan.js and camera-logic.js; under: anything allocated
    // while buildSlide runs, its callees' too; a boxed number, 16 bytes, is no object)
    const OWN = /\/web\/(office-build-pan|camera-logic)\.js$/
    const self = new Map(), where = new Map()
    let under = 0
    const walk = (nd, inSlide) => {
      const f = nd.callFrame, here = inSlide || f.functionName === 'buildSlide'
      if (here)
        where.set(nd.id, OWN.test(f.url) ? `${f.functionName} ${f.url.split('/').pop()}:${f.lineNumber + 1}` : '')
      for (const c of nd.children) walk(c, here)
    }
    walk(profile.head, false)
    for (const { size, nodeId } of profile.samples) {
      if (!where.has(nodeId) || size <= 16) continue
      under++
      const k = where.get(nodeId)
      if (k) self.set(k, (self.get(k) || 0) + 1)
    }
    return { self: [...self], under }
  }
  o.setCam(CameraLogic.home({ LW: scene.LW, LH: scene.LH, FH: scene.FH }, o.camBox(), lx, ly))
  let slid = 0
  out.alloc = await profile(30, () => { const c = o.cam; o.buildSlide(); if (o.cam !== c) slid++ })
  out.alloc.slid = slid
  // let go: hovering at the edge with no button held slides nothing
  o.buildPointerUp(edge)
  o.buildPointerMove(ev(SW - 2, press.y))
  const cam1 = o.cam
  frames(120)
  out.idle = { same: o.cam === cam1, drag: o.edit.drag }
  out.idleAlloc = await profile(120, () => o.buildSlide())
  // ---- back to the medium island: home is the whole island at zoom 1 ----
  o.leaveBuild('cancel')
  if (o.edit && o.edit.confirm) o.buildDo({ type: 'confirmYes' })
  await tick()
  o.setCam(CameraLogic.zoomAt(o.cam, 800, 700, 1.5, o.camBox()))
  frames(2)
  // (at zoom 1 k is the screen's own, not in half steps: a wrapper laid out a frame late would bake a second time)
  bakes = 0
  LayoutSync.use(o, null, 2)
  frames(3)
  out.back = { LW: scene.LW, cam: { ...o.cam }, kZoom: o.kZoom, transform: o.wrapEl.style.transform, bakes }
  // ---- the wallpaper on the large island: zoom 1, the whole island ----
  LayoutSync.use(o, town('l'), 3)
  const wp = page('?wallpaper=1')
  wp.frame((ts += 16))
  wp.frame((ts += 16))
  const kMax = loadWeb('layout-frame').LayoutFrame.kMax(scene)
  out.wallpaper = { LW: scene.LW, cam: { ...wp.cam }, k: wp.k, kMax }
  SkyRender.renderIsland = renderIsland
  LayoutBuild.build = LB
  clock.restore()
  return out
}
if (!isMainThread && workerData?.slide) runSlide().then(r => parentPort.postMessage(r))

// ---- GĐ5 Task 10 (Q13): the arrows and Enter place and move; WASD pan; the camera follows the keys' cell ----
async function runKeys() {
  const { clockShim } = await import('../tools/cdp.mjs')
  const clock = clockShim(globalThis, new Date('2026-07-20T12:00:00').getTime())
  globalThis.requestAnimationFrame = f => setTimeout(() => f(0), 0)
  globalThis.cancelAnimationFrame = id => clearTimeout(id)
  loadPage()
  const { ClaudeOffice } = loadWeb('office')
  const { LayoutSync } = loadWeb('layout-sync')
  const { LayoutDefault } = loadWeb('layout-default')
  const { EditPick } = loadWeb('edit-pick')
  const { CameraLogic } = loadWeb('camera-logic')
  const scene = loadWeb('office-scene')
  const tick = () => new Promise(r => setTimeout(r, 0))
  const SW = 1600, SH = 900
  const o = new ClaudeOffice({})
  o.setState = (p, cb) => {
    Object.assign(o.state, typeof p === 'function' ? p(o.state, o.props) : p)
    if (cb) cb()
  }
  // the wrapper laid out at the stage's middle, the camera's transform in its box on the screen
  const lay = () => {
    const cw = Math.min(SW, (SH * scene.LW) / scene.FH), h = (cw * scene.LH) / scene.LW
    return { cw, h, ox: (SW - cw) / 2, oy: (SH - (cw * scene.FH) / scene.LW) / 2 }
  }
  o.wrapEl = {
    style: { setProperty() {} }, appendChild() {}, removeChild() {},
    get offsetWidth() { return lay().cw }, get offsetHeight() { return lay().h },
    get offsetLeft() { return lay().ox }, get offsetTop() { return lay().oy },
    getBoundingClientRect() {
      const l = lay(), c = o.cam
      return { left: l.ox + c.tx, top: l.oy + c.ty, width: l.cw * c.z, height: l.h * c.z }
    },
  }
  o.canvas = quietCanvas()
  Object.defineProperty(o.canvas, 'clientWidth', { get: () => lay().cw })
  o.backCanvas = quietCanvas()
  o.frontCanvas = quietCanvas()
  const attrs = {}, focused = []
  o.stageEl = { clientWidth: SW, clientHeight: SH, addEventListener() {}, removeEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0 }), setPointerCapture() {},
    setAttribute: (k, v) => (attrs[k] = v), removeAttribute: k => delete attrs[k],
    focus: opts => focused.push(opts), closest: () => null }
  Object.assign(o.state, { dataSource: 'sim', agentCount: 0 })
  o.localBoot = true
  o.startSource()
  const srv = fakeServer()
  srv.layout = LayoutDefault.blank('m')
  srv.rev = 1
  const store = new Map()
  LayoutSync.start(o, { adopt: scene.adopt, fetch: srv.fetch,
    storage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } })
  let ts = 1000
  const frames = n => { for (let i = 0; i < n; i++) (clock.tick(16), o.frame((ts += 16))) }
  frames(3)
  for (let i = 0; i < 20 && !srv.log.length; i++) await tick()
  await tick()
  const out = {}
  out.entered = await o.enterBuild()
  for (let i = 0; i < 20 && o.buildSaving; i++) await tick()
  out.tabindex = [attrs.tabindex, attrs['data-build-stage']]
  o.setCam = c => (o.cam = c) // (the wrapper's transform left out)
  const ground = { tagName: 'CANVAS', closest: () => null }
  const button = { tagName: 'BUTTON', closest: () => button }
  const input = { tagName: 'INPUT', type: 'text', closest: () => null }
  const key = (k, target = ground, more = {}) => {
    const e = { key: k, target, prevented: false, preventDefault() { this.prevented = true }, ...more }
    o.buildKey(e, true)
    return e.prevented
  }
  const cam = () => [o.cam.tx, o.cam.ty]
  const to = () => o.edit.placing && o.edit.placing.to && [o.edit.placing.to.x, o.edit.placing.to.y]
  // nothing placed, nothing selected (fix round 1): ↑ moves the cell cursor from the middle of the view, the camera
  // still; Enter picks under it (the bare lawn: nothing)
  const c0 = cam(), mid0 = o.buildMid()
  out.idle = { up: key('ArrowUp'), kcur: o.edit.kcur && [o.edit.kcur.x - mid0.x, o.edit.kcur.y - mid0.y],
    still: String(cam()) === String(c0), enter: key('Enter'), sel: o.edit.sel.length, past: o.edit.past.length }
  o.cam = { z: 1, tx: 0, ty: 0 }
  // a tree picked (the inventory's card, by the keyboard: Enter on the card, the focus on it)
  o.buildDo({ type: 'pick', d: 'tree' })
  const mid = o.buildMid()
  out.first = { prevented: key('ArrowLeft', button), focused: focused.length && focused[0], to: to(),
    want: [mid.x - 1, mid.y], cam: cam() }
  // Enter on the card is the card's (not prevented, nothing placed); W A S D pan, the ghost stays
  out.cardEnter = { prevented: key('Enter', button), past: o.edit.past.length }
  const w0 = cam(), t0 = to()
  out.wasd = { prevented: ['w', 'a', 's', 'd'].map(k => key(k)), ghost: String(to()) === String(t0),
    moved: String(cam()) !== String(w0) }
  o.cam = { z: 1, tx: 0, ty: 0 }
  // a text entry keeps its keys; a dialog open (the shortcuts) takes none
  key('ArrowRight', input)
  out.textEntry = String(to()) === String(t0)
  o.buildKeysShow(true)
  key('ArrowRight')
  key('Enter')
  out.dialog = { ghost: String(to()) === String(t0), past: o.edit.past.length }
  o.buildKeysShow(false)
  // Enter places; held down (repeat) it places nothing more
  key('ArrowDown')
  out.placed = { prevented: key('Enter'), past: o.edit.past.length, repeat: key('Enter', ground, { repeat: true }) }
  out.placed.after = o.edit.past.length
  // the keys' cell walked off the view's right: the camera follows it (it stays PAN_PX in from the side)
  const view = () => {
    const V = o.buildPickView(), t = o.edit.placing.to,
      [x, y] = EditPick.tileToScreen(t.x + 0.5, t.y + 0.5, t.z, V)
    return [x, y]
  }
  for (let i = 0; i < 60; i++) key('ArrowRight')
  const b = o.camBox(), [vx, vy] = view()
  out.follow = { cam: cam(), x: vx, y: vy, w: b.stageW, h: b.stageH }
  o.buildDo({ type: 'esc' })
  o.cam = { z: 1, tx: 0, ty: 0 }
  // a desk added (selected): → picks it up; a nudge of the mouse moves nothing; → Enter: one command (+2, 0)
  o.buildDo({ type: 'add', d: 'desk', x: mid.x, y: mid.y })
  const id = o.edit.sel[0], at = o.edit.draft.items.find(it => it.id === id), past = o.edit.past.length
  key('ArrowRight')
  out.drag = { kind: o.edit.drag && o.edit.drag.kind, keyDrag: o.buildKeyDrag }
  o.onScene = () => true
  o.buildPointerMove({ clientX: 100, clientY: 100, pointerId: 3, pointerType: 'mouse', target: o.canvas })
  out.drag.nudged = o.edit.drag.to.x - o.edit.drag.from.x
  key('ArrowRight')
  key('Enter')
  const moved = o.edit.draft.items.find(it => it.id === id)
  out.move = { commands: o.edit.past.length - past, d: [moved.x - at.x, moved.y - at.y], drag: o.edit.drag }
  // Esc in the middle of a keyboard move: no command, the desk where it was
  key('ArrowDown')
  key('Escape')
  out.esc = { drag: o.edit.drag, commands: o.edit.past.length - past }
  // the shortcuts' existing keys still theirs: R flips, Ctrl+D copies, Delete deletes, Ctrl+Z undoes
  // (since GĐ5 Q15 a desk flips, as its mirror image: R is one command)
  out.others = { r: (key('r'), o.edit.status && o.edit.status.code), rPast: o.edit.past.length - past }
  key('d', ground, { ctrlKey: true })
  out.others.dup = o.edit.sel.length === 1 && o.edit.sel[0] !== id
  key('Delete')
  out.others.del = !o.edit.draft.items.some(it => it.id === o.edit.past.at(-1).sel[0])
  key('z', ground, { ctrlKey: true })
  out.others.undo = o.edit.past.length - past
  key('h')
  out.others.h = o.edit.tool
  // the pan tool: the arrows pan (by PAN_PX, as far as the camera's clamp lets it: what panBy itself gives)
  {
    const c1 = cam(), want = CameraLogic.panBy(o.cam, 0, 48, o.camBox()).ty - c1[1]
    out.others.panArrow = key('ArrowUp') && cam()[1] - c1[1] === want && want > 0
  }
  key('Escape')
  o.cam = { z: 1, tx: 0, ty: 0 }
  // ---- fix round 1: a desk selected with the cursor and moved; Esc clears the selection, the cursor stays ----
  {
    o.buildDo({ type: 'add', d: 'desk', x: mid.x + 3, y: mid.y + 2 })
    const desk = o.edit.sel[0], d0 = o.edit.draft.items.find(it => it.id === desk)
    key('Escape')
    const walk = (dx, dy) => {
      for (let i = 0; i < Math.abs(dx); i++) key(dx > 0 ? 'ArrowRight' : 'ArrowLeft')
      for (let i = 0; i < Math.abs(dy); i++) key(dy > 0 ? 'ArrowDown' : 'ArrowUp')
    }
    const k0 = o.edit.kcur
    walk(d0.x - k0.x, d0.y - k0.y)
    out.cursor = { at: [o.edit.kcur.x - d0.x, o.edit.kcur.y - d0.y], sel0: o.edit.sel.length }
    out.cursor.enter = key('Enter')
    out.cursor.sel = o.edit.sel.join() === desk
    const past = o.edit.past.length
    key('ArrowRight')
    key('Enter')
    const d1 = o.edit.draft.items.find(it => it.id === desk)
    out.cursor.moved = [d1.x - d0.x, d1.y - d0.y, o.edit.past.length - past]
    key('Escape')
    out.cursor.esc = { sel: o.edit.sel.length, kcur: [o.edit.kcur.x - d1.x, o.edit.kcur.y - d1.y],
      mode: loadWeb('edit-keys').EditKeys.modeOf(o.edit) }
    // the cursor walked off the view's right: the camera follows (zoomed in: the grid's edge, where it stops since
    // GĐ5 Task 11, is out of the view)
    o.cam = { z: 3, tx: 0, ty: 0 }
    for (let i = 0; i < 80; i++) key('ArrowRight')
    out.cursor.follow = cam()[0] < 0
    // (GĐ5 Task 11) held at the grid's edge; the mouse over the island hides it, the next arrow shows it from there
    const g = o.edit.built.grid
    out.cursor.edge = o.edit.kcur.x === g.x0 + g.w - 1
    const kx = o.edit.kcur.x
    o.buildPointerMove({ clientX: 120, clientY: 110, pointerId: 3, pointerType: 'mouse', target: o.canvas })
    out.cursor.mouse = o.edit.kcurOff
    key('ArrowLeft')
    out.cursor.back = [o.edit.kcurOff, o.edit.kcur.x - kx]
    o.cam = { z: 1, tx: 0, ty: 0 }
  }
  // ---- fix round 1: a card picked by the keyboard (buildGhostMid): the ghost in the middle at once, and again ----
  {
    o.buildDo({ type: 'pick', d: 'tree' })
    o.buildGhostMid()
    const m = o.buildMid()
    out.ghostMid = { first: String(to()) === String([m.x, m.y]) }
    key('ArrowLeft')
    key('ArrowLeft')
    o.buildGhostMid()
    out.ghostMid.again = String(to()) === String([m.x, m.y])
    key('Escape')
  }
  // ---- fix round 1: the shortcuts take the focus and hand it back; the keyboard drag's flag never goes stale ----
  {
    const doc = globalThis.document, was = Object.getOwnPropertyDescriptor(doc, 'activeElement')
    const back = []
    const opener = { focus: o2 => back.push(o2), isConnected: true }
    Object.defineProperty(doc, 'activeElement', { value: opener, configurable: true, writable: true })
    key('?')
    doc.activeElement = { inDialog: true }
    out.dialogFocus = { open: o.buildKeys, kept: o.buildKeysFrom === opener }
    key('Escape')
    out.dialogFocus.back = back
    out.dialogFocus.open2 = o.buildKeys
    if (was) Object.defineProperty(doc, 'activeElement', was)
    else delete doc.activeElement
    o.buildDo({ type: 'add', d: 'desk', x: mid.x - 3, y: mid.y + 2 })
    key('ArrowLeft')
    const on = o.buildKeyDrag
    key('Escape')
    const esc = o.buildKeyDrag
    key('ArrowLeft')
    const on2 = o.buildKeyDrag
    o.buildDo({ type: 'cancelDrag' })
    out.keyDrag = { on, esc, on2, cancel: o.buildKeyDrag }
  }
  delete o.onScene
  o.buildStop()
  out.tabindexAfter = !Object.keys(attrs).length
  clock.restore()
  return out
}
if (!isMainThread && workerData?.keys) runKeys().then(r => parentPort.postMessage(r))

function inWorker(data = { officeBuild: true }) {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: data })
    w.once('message', resolve)
    w.once('error', reject)
  })
}

if (isMainThread) {
  const slideRun = inWorker({ slide: true })
  const keysRun = inWorker({ keys: true })
  const R = await inWorker()
  test('GĐ4a: the camera by island size: medium as before; large: one bake, home zoom, the land middle centred',
    async () => {
    const S = await slideRun
    assert.deepEqual(S.m, { cam: { z: 1, tx: 0, ty: 0 }, kZoom: 1, forced: 0 })
    const L = S.l
    assert.equal(L.LW, 1232)
    assert.equal(L.bakes, 1, 'the size change bakes the island once (the wrapper laid out on that frame)')
    assert.equal(L.forced, 1)
    assert.equal(L.width, 'min(100cqw, calc(100cqh * 1232 / 930))')
    assert.ok(Math.abs(L.z - 1232 / 1104) < 1e-9, L.z)
    assert.equal(L.kZoom, L.z, 'the canvas follows the home zoom at once')
    assert.deepEqual(L.cam, L.home)
    assert.ok(Math.abs(L.mid[0] - L.stage[0] / 2) < 1e-6 && Math.abs(L.mid[1] - L.stage[1] / 2) < 1e-6, L.mid.join())
    assert.equal(L.transform, `translate(${L.cam.tx}px,${L.cam.ty}px) scale(${L.cam.z})`)
  })
  test('GĐ5 Q13: the arrows place and move a piece a cell, Enter places, Esc backs out, WASD pan', async () => {
    const K = await keysRun
    assert.equal(K.entered, true)
    assert.deepEqual(K.tabindex, ['-1', ''], 'the stage takes the focus while building (its outline)')
    assert.equal(K.tabindexAfter, true, 'and not after')
    assert.deepEqual(K.idle, { up: true, kcur: [0, -1], still: true, enter: true, sel: 0, past: 0 })
    assert.equal(K.first.prevented, true)
    assert.deepEqual(K.first.focused, { preventScroll: true }, 'the focus off the card, to the island')
    assert.deepEqual(K.first.to, K.first.want, 'the first arrow steps from the middle of the view')
    assert.deepEqual(K.first.cam, [0, 0], 'a cell in the view: the camera stays')
    assert.deepEqual(K.cardEnter, { prevented: false, past: 0 }, 'Enter on a button is its click')
    assert.deepEqual(K.wasd, { prevented: [true, true, true, true], ghost: true, moved: true })
    assert.equal(K.textEntry, true, 'a text entry keeps its keys')
    assert.deepEqual(K.dialog, { ghost: true, past: 0 }, 'a dialog open: no key reaches the island')
    assert.deepEqual(K.placed, { prevented: true, past: 1, repeat: false, after: 1 })
    const F = K.follow
    assert.ok(F.cam[0] < 0, 'the camera followed the cell to the right: ' + F.cam)
    // (60 cells along +x run off the island's corner: the camera's clamp, which keeps the island on the stage, holds
    // it down there; across, it keeps the cell PAN_PX in from the side)
    assert.ok(F.x >= 47.9 && F.x <= F.w - 47.9, JSON.stringify(F))
    assert.deepEqual(K.drag, { kind: 'move', keyDrag: true, nudged: 1 }, 'the mouse does not move the keys’ drag')
    assert.deepEqual(K.move, { commands: 1, d: [2, 0], drag: null })
    assert.deepEqual(K.esc, { drag: null, commands: 1 })
    assert.deepEqual(K.others, { r: null, rPast: 2, dup: true, del: true, undo: 3, h: 'pan', panArrow: true })
  })
  test('GĐ5 Task 10 fix round 1: the Select tool’s cell cursor selects a desk and moves it; a keyboard card ' +
    'shows its ghost; "?" takes and hands back the focus; the keyboard drag’s flag clears', async () => {
    const K = await keysRun
    assert.deepEqual(K.cursor, { at: [0, 0], sel0: 0, enter: true, sel: true, moved: [1, 0, 1],
      esc: { sel: 0, kcur: [0, 0], mode: 'cursor' }, follow: true, edge: true, mouse: true, back: [false, -1] })
    assert.deepEqual(K.ghostMid, { first: true, again: true })
    assert.deepEqual(K.dialogFocus, { open: true, kept: true, back: [{ preventScroll: true }], open2: false })
    assert.deepEqual(K.keyDrag, { on: true, esc: false, on2: true, cancel: false })
  })
  test('GĐ4a: back from the hub the camera the user left stays, on the wrapper mounted again', async () => {
    const { hub } = await slideRun
    assert.deepEqual(hub.cam, hub.kept)
    const t = `translate(${hub.kept.tx}px,${hub.kept.ty}px) scale(${hub.kept.z})`
    assert.equal(hub.onMount, t)
    assert.equal(hub.now, t)
  })
  test('GĐ4a: an item held at the right edge for 120 frames slides the view, the ghost follows, no build',
    async () => {
    const S = await slideRun
    assert.equal(S.entered, true)
    assert.equal(S.press, true)
    assert.equal(S.dragKind, 'move')
    const D = S.drag
    assert.equal(D.builds, 0)
    assert.ok(D.moved > 5, `the camera moved on ${D.moved} frames`)
    assert.ok(D.dx < -60 && D.dy === 0 && D.z, `slid ${D.dx}, ${D.dy}`)
    assert.equal(D.shore, true, 'held long enough, the view reaches the shore and stops')
    assert.notDeepEqual(D.to, D.to0, 'the ghost moved')
    assert.deepEqual({ x: D.to.x, y: D.to.y }, { x: D.under.x, y: D.under.y },
      'the ghost is on the cell under the pointer')
  })
  test('GĐ4a: the edge-slide allocates nothing of its own while it slides; let go, it slides nothing', async () => {
    const S = await slideRun
    assert.ok(S.alloc.slid >= 20, `slid on ${S.alloc.slid} of 30 frames`)
    assert.deepEqual(S.alloc.self, [], 'no array, object or closure made by office-build-pan.js or camera-logic.js')
    assert.equal(S.idle.same, true, 'no drag: the camera never moves')
    assert.equal(S.idle.drag, null)
    assert.deepEqual(S.idleAlloc, { self: [], under: 0 })
  })
  test('GĐ4a: back on the medium island the camera is home at zoom 1; the wallpaper never zooms', async () => {
    const S = await slideRun
    assert.deepEqual(S.back, { LW: 1104, cam: { z: 1, tx: 0, ty: 0 }, kZoom: 1, transform: '', bakes: 1 })
    assert.equal(S.wallpaper.LW, 1232)
    assert.deepEqual(S.wallpaper.cam, { z: 1, tx: 0, ty: 0 })
    assert.ok(S.wallpaper.k <= S.wallpaper.kMax)
  })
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
  test('G6 (Q16): the island holds still in Build mode (wrapTop 0 every frame), bobs before and after', () => {
    assert.ok(R.bobBefore.length > 3, 'it bobs: ' + R.bobBefore.join())
    assert.deepEqual(R.stillWhileBuilding, [0], '120 frames in Build mode')
    assert.ok(R.bobAfter.length > 3, 'it bobs again: ' + R.bobAfter.join())
  })
  test('G11 (Q15): a hint by the Build button until Build mode is first entered; never as the wallpaper', () => {
    assert.equal(R.hint.first, 'build-hint', 'storage empty: the hint shows')
    assert.equal(R.hint.whileBuilding, null)
    assert.equal(R.hint.stored, true, 'kept in storage')
    assert.equal(R.hint.after, null)
    assert.equal(R.hint.reload, null, 'a reload: never again')
    assert.equal(R.hint.throwsFirst, 'build-hint', 'a storage that throws: shown, nothing thrown')
    assert.equal(R.hint.throwsAfter, null, 'entered once: gone for this visit')
    assert.equal(R.hint.wallpaper, null)
  })
  test('an edit shows the draft; Cancel asks, drops the draft, and puts back the very scene', () => {
    assert.equal(R.edited, true)
    assert.equal(R.sceneIsDraft, true)
    assert.equal(R.draftSaved, true)
    assert.equal(R.cancelAsks, true)
    assert.deepEqual(R.afterCancel, { building: false, same: true, dropped: true, sids: 'A,C', fadeGone: true })
    assert.ok(R.stepsAfter > 0, 'the island moves again')
  })
  test('GĐ5 Task 9: entering Build mode asks GET /api/layout/prev once; its answer is the state\'s prev', () => {
    assert.deepEqual(R.prevNone, { asked: 1, prev: null })
    assert.equal(R.presets.before, 'idle', 'no template asked for before Build')
    assert.notEqual(R.presets.after, 'idle', 'the templates asked for on entering Build')
    assert.deepEqual(R.prevSome, { asked: 2, prev: { layout: null, savedAt: 42 } })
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
  test("a day-old draft the server still holds after a restart: asked to take it, Build never opened and closed", () => {
    assert.deepEqual(R.restart, { opened: false, ask: 'take', building: false, note: null })
  })
  test('a draft save in flight: Done and Cancel wait for it, so the draft never lands after them', () => {
    for (const how of ['done', 'cancel'])
      assert.deepEqual(R['inflight_' + how], { waited: true, order: true, draft: null, building: false }, how)
  })
  test('12-20, the untouched default: the event pieces join the draft, stand, and are the user\'s after Done',
    async () => {
      const E = await inWorker({ event: true })
      // (and the shown season, winter, which the snowman asks for: SceneLayout.occasions, R6)
      assert.deepEqual(E.events, ['christmas', 'winter'])
      assert.equal(E.defaultShown, true)
      assert.deepEqual(E.inDraft, ['event.big-tree', 'block.church'])
      assert.ok(E.standing.includes('event.big-tree') && E.standing.includes('block.church'), E.standing.join())
      assert.equal(E.dirtyFree, true, 'nothing to throw away: Cancel asks nothing')
      assert.deepEqual(E.saved.sort(), ['block.church', 'event.big-tree', 'event.reindeer', 'event.reindeer',
        'event.reindeer', 'event.snowman', 'event.snowman', 'event.snowman'])
      assert.equal(E.own, true)
      assert.ok(E.standingAfter.includes('event.big-tree') && E.standingAfter.includes('block.church'))
    })
  // R6 fix round 1: the default's own snowmen join the Build base as snowman items while they show
  test('12-20, the untouched default: its three snowmen join the base as items on their tiles, and stay after Done',
    async () => {
      const E = await inWorker({ event: true })
      const TODAY = [[39, 16, 2], [1, 16, 0], [8, 16, 1]]
      assert.deepEqual(E.autoBefore, TODAY, "the game's own three before Build")
      assert.deepEqual(E.baseSnowmen, TODAY, 'in the base, same tiles and looks')
      assert.deepEqual(E.draftSnowmen, TODAY)
      assert.deepEqual(E.rejects, [], 'nothing refused')
      assert.deepEqual(E.savedSnowmen, TODAY, 'saved by Done')
      assert.equal(E.own, true)
      assert.deepEqual(E.shownAfter, TODAY, 'the user\'s own island shows the same three, as its items')
      assert.equal(E.autoAfter, 0, 'and none laid by the game')
    })
  // PO 01/12/2026: the default's own reindeer join the Build base as reindeer items on their homes at Christmas
  test('12-20, the untouched default: its three reindeer join the base on their homes, and stay after Done',
    async () => {
      const E = await inWorker({ event: true })
      const TODAY = [[8, -16], [40, 0], [2, 21]]
      assert.deepEqual(E.deerBefore, TODAY, "the game's own three before Build")
      assert.deepEqual(E.baseDeer, TODAY, 'in the base, on their homes')
      assert.deepEqual(E.rejects, [], 'nothing refused')
      assert.deepEqual(E.savedDeer, TODAY, 'saved by Done')
      assert.equal(E.own, true)
      assert.deepEqual(E.deerAfter, TODAY, 'the user\'s own island: the same three, by its items')
    })
  test('07-20 (summer, no event), the untouched default: no snowman joins the base', async () => {
    const E = await inWorker({ event: { at: '2026-07-20T12:00:00' } })
    assert.deepEqual(E.events, [])
    assert.deepEqual(E.autoBefore.length, 3, '(the default has its tiles; they are not shown in summer)')
    assert.deepEqual(E.baseSnowmen, [])
    assert.deepEqual(E.savedSnowmen, [])
    assert.deepEqual([E.deerBefore, E.baseDeer, E.savedDeer], [[], [], []], 'no reindeer, none seeded')
  })
  // R6 fix round 2 (M4): winter with no event (01-20): the snowmen alone join, no event's piece
  test('01-20 (winter, no event), the untouched default: its three snowmen alone join the base', async () => {
    const E = await inWorker({ event: { at: '2026-01-20T12:00:00' } })
    const TODAY = [[39, 16, 2], [1, 16, 0], [8, 16, 1]]
    assert.deepEqual(E.events, ['winter'])
    assert.deepEqual(E.inDraft, [], 'no big tree, no church')
    assert.deepEqual(E.baseSnowmen, TODAY)
    assert.deepEqual(E.rejects, [])
    assert.deepEqual(E.savedSnowmen, TODAY)
    assert.deepEqual(E.shownAfter, TODAY)
  })
  // R6 fix round 2 (M1): a draft equal to the base Build opened on (seeded) is no draft: a reload leaves Build closed
  for (const at of ['2026-01-20T12:00:00', '2026-12-20T12:00:00'])
    test(`${at.slice(5, 10)}, the untouched default: Build opened, nothing done, a reload: the draft dropped, Build ` +
      'stays closed', async () => {
      const E = await inWorker({ event: { at, leave: 'reload' } })
      assert.equal(E.baseSnowmen.length, 3)
      assert.equal(E.draftSaved, true, 'the draft saved at once (the lock)')
      assert.equal(E.reopened, false, 'not opened again')
      assert.equal(E.draftAfter, null, 'dropped')
    })
  // GĐ5 final review I2: Back to default and Restore previous with no island before give the base a fresh Build open
  // gives in the season and event now: snowmen in winter; reindeer, the big tree and the church at Christmas
  for (const [at, men, deer, pieces] of [
    ['2026-01-20T12:00:00', 3, 0, []],
    ['2026-12-20T12:00:00', 3, 3, ['block.church', 'event.big-tree']],
    ['2026-07-20T12:00:00', 0, 0, []],
  ])
    test(`${at.slice(5, 10)}: Back to default and Restore previous (none before) give the base Build opens on`,
      async () => {
        const E = await inWorker({ event: { at, leave: 'reset' } })
        assert.equal(E.cleared, 0, 'Clear all took them')
        assert.equal(E.resetSame, true, 'Back to default: the base')
        assert.deepEqual([E.resetSnowmen.length, E.resetDeer.length, E.resetPieces], [men, deer, pieces])
        assert.equal(E.restoreSame, true, 'Restore previous with none: the same base')
        assert.deepEqual(E.resetRejects, [], 'nothing to fix')
        assert.deepEqual([E.savedSnowmen.length, E.savedDeer.length], [men, deer], 'saved by Done')
      })
  test('12-20, Cancel: nothing saved, the default shown again with the game\'s own snowmen', async () => {
    const E = await inWorker({ event: { leave: 'cancel' } })
    assert.equal(E.baseSnowmen.length, 3)
    assert.deepEqual(E.savedSnowmen, [])
    assert.equal(E.own, false)
    assert.equal(E.autoAfter, 3)
    assert.deepEqual(E.shownAfter, [])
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
