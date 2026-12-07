// The scene on islands of every size (GĐ4a Task 5, tests/scene-sizes.test.mjs), each run in a worker of its own (the
// page's modules are loaded once per process, tests/scene-oplog.mjs).
//   followRun(docs)     one office, drawn on today's island, then on each doc's build in turn: per draw the scene
//                       canvas's size, k, the camera, the island bake's size (the frame follows the Built)
//   framedRun(scene, doc)  one scene (tests/scene-oplog.mjs SCENES) drawn on doc's build: its calls, and how far the
//                       painting calls reach past the frame on each side (logical px), with the furthest call
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { loadWeb } from './web.mjs'
import { loadPage, recordingCanvas, recordScene, runScene, sceneOptions, mulberry32, startOf } from './scene-oplog.mjs'
import { clockShim } from '../tools/cdp.mjs'

const eventsAt = at => (at.slice(5, 7) === '12' ? ['christmas'] : [])
const inWorker = data =>
  new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: data })
    w.once('message', resolve)
    w.once('error', reject)
  })

export const followRun = docs => inWorker({ followDocs: docs })
export const framedRun = (scene, doc) => inWorker({ framedScene: scene, doc })

if (!isMainThread && workerData?.followDocs) {
  const { followDocs: docs } = workerData
  const at = '2026-07-20T12:00:00', clock = clockShim(globalThis, startOf(at, 4))
  Math.random = mulberry32(1)
  loadPage()
  const S = loadWeb('office-scene'), { LayoutBuild, buildLegacy } = loadWeb('layout-build')
  const Office = loadWeb('office').ClaudeOffice
  const cv = { scene: recordingCanvas(), back: recordingCanvas(), front: recordingCanvas() }
  cv.scene.clientWidth = S.LW
  const o = runScene(Office, cv, clock, { ...sceneOptions({ agents: 0, sleigh: false }, S.LW, S.LH), steps: 4,
    flyNow: () => {} })
  o.wrapEl.style.setProperty = () => {}
  // the page re-renders (forceUpdate) and sizes the canvas (its width and height set), counted
  let renders = 0,
    sized = 0
  o.forceUpdate = () => renders++
  const real = cv.scene
  o.canvas = {
    get width() { return real.width },
    set width(v) { sized++, (real.width = v) },
    get height() { return real.height },
    set height(v) { sized++, (real.height = v) },
    get clientWidth() { return real.clientWidth },
    getContext: () => real.getContext('2d'),
    style: real.style,
  }
  const shot = () => {
    const ic = o.islandCache
    return { LW: S.LW, LH: S.LH, FH: S.FH, k: o.k, w: real.width, h: real.height, cam: { ...o.cam }, kZoom: o.kZoom,
      bake: [ic.img.width, ic.img.height], renders, sized }
  }
  const out = [{ size: 'm', ...shot() }]
  for (const doc of docs) {
    // the user zoomed in and panned before the island's size changed
    o.cam = { z: 2.5, tx: -120, ty: -40 }
    o.kZoom = 2.5
    S.adopt(doc ? LayoutBuild.build(doc, { own: true }).legacy : buildLegacy())
    // the same k as before: the canvas shown as wide (CSS px) as the new frame is (scene px), at dpr 2
    real.clientWidth = S.LW
    renders = sized = 0
    o.draw(1)
    const r = { size: doc ? doc.size : 'm', ...shot() }
    // the next frame sizes nothing
    sized = 0
    o.draw(1.05)
    r.again = shot()
    // zoomed in all the way: k as far as the frame's kMax
    o.kZoom = 4
    o.draw(1.1)
    r.zoomed = shot()
    out.push(r)
  }
  parentPort.postMessage(out)
}

// The box (canvas px) of each painting call, from the calls' text and the transform each is drawn under; the furthest
// any reaches past each side of the canvas (cv: its width and height), with the call (over.worst); over.reset().
export function reach(cv) {
  const over = { left: 0, top: 0, right: 0, bottom: 0, worst: {}, off: false }
  let box = null
  const grow = (b, m, x, y) => {
    const X = m[0] * x + m[2] * y + m[4],
      Y = m[1] * x + m[3] * y + m[5]
    return b ? [Math.min(b[0], X), Math.min(b[1], Y), Math.max(b[2], X), Math.max(b[3], Y)] : [X, Y, X, Y]
  }
  const rect = (b, m, x, y, w, h) => [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]
    .reduce((q, [px, py]) => grow(q, m, px, py), b)
  const meet = (b, s) => {
    if (!b || over.off) return
    const W = cv.width, H = cv.height,
      d = { left: -b[0], top: -b[1], right: b[2] - W, bottom: b[3] - H }
    for (const k of ['left', 'top', 'right', 'bottom'])
      if (d[k] > over[k]) {
        over[k] = d[k]
        over.worst[k] = s.slice(0, 100)
      }
  }
  const tap = {
    wipe() {},
    put(s, m) {
      const op = s.slice(0, s.indexOf('(')),
        img = /^drawImage\((?:cv\((\d+)x(\d+):\w*\)|[^,]*),([^)|]*)\)/.exec(s),
        a = img ? img[3].split(',').map(Number) : s.slice(op.length + 1, s.indexOf(')')).split(',').map(Number)
      if (op === 'beginPath') box = null
      else if (op === 'moveTo' || op === 'lineTo') box = grow(box, m, a[0], a[1])
      else if (op === 'rect') box = rect(box, m, ...a)
      else if (op === 'arc' || op === 'ellipse') {
        const rx = a[2], ry = op === 'arc' ? a[2] : a[3]
        box = rect(box, m, a[0] - rx, a[1] - ry, 2 * rx, 2 * ry)
      } else if (op === 'fill' || op === 'stroke') meet(box, s)
      else if (op === 'fillRect' || op === 'strokeRect') meet(rect(null, m, ...a), s)
      else if (op === 'drawImage')
        meet(a.length >= 8 ? rect(null, m, a[4], a[5], a[6], a[7]) : a.length >= 4 ? rect(null, m, ...a.slice(0, 4))
          : rect(null, m, a[0], a[1], +img[1] || 1, +img[2] || 1), s)
    },
  }
  over.reset = () => {
    Object.assign(over, { left: 0, top: 0, right: 0, bottom: 0, worst: {} })
    box = null
  }
  return { tap, over }
}
// The season's petals, leaves and snow (IslandSeasonLife.drawFall) drift over a band wider than the frame, on today's
// island too (169 px past each side of the medium one): not counted (over.off while they are drawn).
export function skipFall(over) {
  const { IslandSeasonLife } = loadWeb('island-season-life'), fall = IslandSeasonLife.drawFall
  IslandSeasonLife.drawFall = (...a) => {
    over.off = true
    try {
      return fall(...a)
    } finally {
      over.off = false
    }
  }
}

if (!isMainThread && workerData?.framedScene) {
  const { framedScene: scene, doc } = workerData
  // the scene canvas at its k (recordScene: a 2x screen, the canvas as wide as the frame: k 2 at zoom 1; the large
  // island's home zooms in, GĐ4a Task 6, and k follows it): reach measures past the canvas, in logical px over k
  let office = null
  const S = () => loadWeb('office-scene'),
    R = reach({ get width() { return office.canvas.width }, get height() { return office.canvas.height } })
  const afterLoad = () => {
    const { LayoutBuild } = loadWeb('layout-build')
    S().adopt(LayoutBuild.build(doc, { events: eventsAt(scene.at), own: true }).legacy)
  }
  skipFall(R.over)
  try {
    const r = recordScene(scene, { afterLoad, tap: R.tap, each: (i, o) => (office = o) })
    const over = Object.fromEntries(['left', 'top', 'right', 'bottom'].map(k => [k, R.over[k] / office.k]))
    parentPort.postMessage({ count: r.count, LW: S().LW, LH: S().LH, k: office.k, over, worst: R.over.worst })
  } catch (e) {
    parentPort.postMessage({ threw: String((e && e.stack) || e) })
  }
}

// The builder's overlay (web/edit-overlay.js, which reads built.frame) on doc's island, every item selected: its
// canvas's size at rk 2, and how many painting calls it made.
export const overlayRun = doc => inWorker({ overlayDoc: doc })
if (!isMainThread && workerData?.overlayDoc) {
  const doc = workerData.overlayDoc, at = '2026-07-20T12:00:00', clock = clockShim(globalThis, startOf(at, 4))
  Math.random = mulberry32(1)
  loadPage()
  const S = loadWeb('office-scene'), { LayoutBuild } = loadWeb('layout-build')
  const { LayoutRules } = loadWeb('layout-rules'), { EditState } = loadWeb('edit-state')
  const { EditOverlay } = loadWeb('edit-overlay'), Office = loadWeb('office').ClaudeOffice
  S.adopt(LayoutBuild.build(doc, { own: true }).legacy)
  const cv = { scene: recordingCanvas(), back: recordingCanvas(), front: recordingCanvas() }
  cv.scene.clientWidth = S.LW
  const o = runScene(Office, cv, clock, { ...sceneOptions({ agents: 0, sleigh: false }, S.LW, S.LH), steps: 4,
    flyNow: () => {} })
  let paints = 0
  const tap = { put: t => (paints += /^(fill|stroke|drawImage)/.test(t) ? 1 : 0), wipe() {} }
  const wrap = { ownerDocument: { createElement: () => recordingCanvas(null, tap) }, appendChild() {},
    removeChild() {} }
  const queue = []
  const ov = EditOverlay.create(wrap, { raf: f => queue.push(f), caf() {} })
  const rebuild = d => {
    const built = LayoutBuild.build(d, { own: true })
    return { built, issues: LayoutRules.check(d, built, { before: null }) }
  }
  let s = EditState.init({ base: doc, baseRev: 1, rebuild })
  // every item selected: each one's pick box drawn
  s = { ...s, sel: s.draft.items.map(it => it.id) }
  ov.draw(s, { rk: 2, host: o, t: 10 })
  for (const f of queue.splice(0)) f(0)
  parentPort.postMessage({ w: ov.canvas.width, h: ov.canvas.height, frame: s.built.frame, paints })
}
