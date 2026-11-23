// "What can be placed shows" (GĐ3 Task 15b): every definition the builder's inventory offers, put down where the
// rules take it on a user's island, and the island drawn with it and without it at a moment: an item that draws
// changes the frame's calls or the island's bakes (tests/placed-drawn.test.mjs).
//   placements(at)   [{ d, doc } | { d, skip }]: each inventory definition at the first place the builder takes it
//                    (EditState's own commit rules: fits, then the whole check with no new refusal) on BASE
//   drawnAt(at, docs)  in a worker: the hashes of BASE and of each doc drawn at `at` (no people, no animals)
//   BASE             a user's island: the blank one with a flat building A walled whole on its back sides, a raised
//                    building B, a desk and a kitchen island in A (hosts for the counter-top pieces), no animals
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { loadWeb } from './web.mjs'
import { loadPage, recordingCanvas, runScene, sceneOptions, mulberry32, startOf } from './scene-oplog.mjs'
import { clockShim } from '../tools/cdp.mjs'

export const MOMENTS = ['2026-07-20T12:00:00', '2026-12-20T12:00:00']
const PAINTS = /^(fill|fillRect|stroke|strokeRect|drawImage|fillText|putImageData)\(/,
  MOVERS = /drawDog|drawPerson|drawSleeper|drawBear|drawCritter|drawBird|walkActor/
const eventsAt = at => (at.slice(5, 7) === '12' ? ['christmas'] : [])
const one = r => (r && r.doc ? r.doc : r)

export function base() {
  const { LayoutOps } = loadWeb('layout-ops')
  const { LayoutDefault } = loadWeb('layout-default')
  let D = LayoutOps.reset(LayoutDefault.make(), 'blank')
  D = LayoutOps.paintFloor(D, [2, 2, 9, 8], { st: 'wood-light', c: 0, lv: 0 })
  D = LayoutOps.drawWall(D, '2,2,n', 7, { k: 'wall', st: 'white', c: 0 })
  D = LayoutOps.drawWall(D, '2,2,w', 6, { k: 'wall', st: 'white', c: 0 })
  D = LayoutOps.paintFloor(D, [13, 2, 18, 6], { st: 'tile', c: 0, lv: 1 })
  D = LayoutOps.setCritters(D, { dogs: 0, bears: 0, birds: false })
  const { Catalog } = loadWeb('catalog')
  for (const d of ['desk', 'pantry.island']) D = placeOn(D, Catalog.get(d), [])
  return D
}

// The first place the builder takes d on doc (null: none): as EditState's commit, the op, one build, no reject the
// document did not have.
function placeOn(doc, def, events) {
  const { LayoutOps } = loadWeb('layout-ops')
  const { LayoutBuild } = loadWeb('layout-build')
  const { LayoutRules } = loadWeb('layout-rules')
  const { LayoutDefault } = loadWeb('layout-default')
  const built = LayoutBuild.build(doc, { events, own: true })
  const had = new Set(LayoutRules.check(doc, built, {}).filter(q => q.cls === 'reject').map(q => q.code + '|' + q.id))
  const take = op => {
    let next
    try { next = one(op(doc)) } catch (e) { return null }
    const b = LayoutBuild.build(next, { events, own: true, prev: built })
    return LayoutRules.check(next, b, {}).some(q => q.cls === 'reject' && !had.has(q.code + '|' + q.id)) ? null : next
  }
  const d = def.id
  if (def.event && !def.movable) {
    const at = LayoutDefault.eventItems(def.event).find(e => e.d === d)
    return at ? take(D => LayoutOps.addItem(D, { d, x: at.x, y: at.y, f: at.f || 0 })) : null
  }
  if (def.layer === 'mount') {
    for (const e of [...built.shell.strips.flatMap(s => Array.from({ length: s.n }, (_, k) =>
      s.side === 'n' ? `${s.x + k},${s.y},n` : `${s.x},${s.y + k},w`))]) {
      const got = take(D => LayoutOps.addItem(D, { d, at: e }))
      if (got) return got
    }
    return null
  }
  if (def.layer === 'top') {
    for (const p of built.items)
      if (p.def.surface)
        for (let slot = 0; slot < 8; slot++) {
          const got = take(D => LayoutOps.addItem(D, { d, on: [p.it.id], slot }))
          if (got) return got
        }
    return null
  }
  for (let y = 0; y < 44; y++)
    for (let x = 0; x < 44; x++)
      for (const f of [0, 1]) {
        if (LayoutRules.fits(built, { d, x, y, f }).some(q => q.cls === 'reject')) continue
        const got = take(D => LayoutOps.addItem(D, { d, x, y, f }))
        if (got) return got
      }
  return null
}

export function placements(at, doc = base()) {
  const { EditInventory } = loadWeb('edit-inventory')
  const events = eventsAt(at)
  const out = []
  for (const g of EditInventory.groups({ doc, events }))
    for (const c of g.items) {
      if (c.off) { out.push({ d: c.def.id, skip: c.why.code }); continue }
      const got = placeOn(doc, c.def, events)
      out.push(got ? { d: c.def.id, doc: got } : { d: c.def.id, skip: 'nowhere' })
    }
  return out
}

export const drawnAt = (at, docs) =>
  new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { placedAt: at, docs } })
    w.once('message', resolve)
    w.once('error', reject)
  })

if (!isMainThread && workerData?.placedAt) {
  const { placedAt: at, docs } = workerData
  const clock = clockShim(globalThis, startOf(at, 4))
  Math.random = mulberry32(1)
  loadPage()
  // every canvas's calls, with who made them: the scene's, the island's bakes and their sprites
  const log = []
  globalThis.document.createElement = () => recordingCanvas(log)
  const { LayoutBuild } = loadWeb('layout-build')
  const S = loadWeb('office-scene')
  const Office = loadWeb('office').ClaudeOffice
  const events = eventsAt(at)
  // the painting calls of one picture of doc, by text (who moves aside: the animals and the people walk where the
  // items let them, so their calls are no item's), counted
  const draw = doc => {
    log.length = 0
    clock.set(startOf(at, 4))
    Math.random = mulberry32(1)
    S.adopt(LayoutBuild.build(doc, { events, own: true }).legacy)
    const cv = { scene: recordingCanvas(log), back: recordingCanvas(), front: recordingCanvas() }
    cv.scene.clientWidth = S.LW
    runScene(Office, cv, clock, { ...sceneOptions({ agents: 0, sleigh: false }, S.LW, S.LH), steps: 4,
      flyNow: () => {} })
    const out = new Map()
    for (const l of log)
      if (PAINTS.test(l) && !MOVERS.test(l)) out.set(l, (out.get(l) || 0) + 1)
    return out
  }
  draw(base()) // the sprites made once (the mist's) made here, not counted as a new item's
  const was = draw(base())
  // per doc: how many painting calls it makes that the base does not
  const added = docs.map(doc => {
    let n = 0
    for (const [k, v] of draw(doc)) if (v > (was.get(k) || 0)) n += v - (was.get(k) || 0)
    return n
  })
  parentPort.postMessage(added)
}

// The inventory's pictures (web/edit-thumb.js) on doc's island, in a worker: per definition the inventory offers, how
// many painting calls its picture's canvas holds (0: an empty card).
export const thumbsOn = doc =>
  new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { thumbsDoc: doc } })
    w.once('message', resolve)
    w.once('error', reject)
  })
if (!isMainThread && workerData?.thumbsDoc) {
  const at = MOMENTS[0]
  const clock = clockShim(globalThis, startOf(at, 4))
  Math.random = mulberry32(1)
  loadPage()
  // each canvas counts its painting calls (a picture's url says how many)
  globalThis.document.createElement = () => {
    const tap = { n: 0, put: s => PAINTS.test(s) && tap.n++, wipe: () => (tap.n = 0) }
    const cv = recordingCanvas(null, tap)
    cv.toDataURL = () => 'data:image/png;base64,' + tap.n
    return cv
  }
  const { LayoutBuild } = loadWeb('layout-build')
  const S = loadWeb('office-scene')
  const Office = loadWeb('office').ClaudeOffice
  const { EditThumb } = loadWeb('edit-thumb')
  const { EditInventory } = loadWeb('edit-inventory')
  S.adopt(LayoutBuild.build(workerData.thumbsDoc, { own: true }).legacy)
  const cv = { scene: recordingCanvas(), back: recordingCanvas(), front: recordingCanvas() }
  cv.scene.clientWidth = S.LW
  const o = runScene(Office, cv, clock, { ...sceneOptions({ agents: 0, sleigh: false }, S.LW, S.LH), steps: 4,
    flyNow: () => {} })
  const out = {}
  for (const g of EditInventory.groups({ doc: workerData.thumbsDoc, events: ['christmas'] }))
    for (const c of g.items) {
      const url = EditThumb.of(o, c.def)
      out[c.def.id] = url ? Number(url.split(',')[1]) : 0
    }
  parentPort.postMessage(out)
}
