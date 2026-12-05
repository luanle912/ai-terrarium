// "What can be placed shows" (GĐ3 Task 15b): every definition the builder's inventory offers, put down where the
// rules take it on a user's island, and the island drawn with it and without it at a moment: an item that draws
// changes the frame's calls or the island's bakes (tests/placed-drawn.test.mjs).
//   placements(at)   [{ d, doc, base? } | { d, skip }]: each inventory definition at the first place the builder takes
//                    it (EditState's own commit rules: fits, its ghost not red, then the whole check with no new
//                    refusal) on BASE; the falls (GĐ4b Task 5), which stands only on a lake's lip over the sea, on the
//                    lake of its size's place put down first (base: BASE with that lake, what it is drawn against);
//                    the pavilion and the fishing chair (Task 6) likewise, on that lake as the default has them
//   drawnAt(at, docs, bases?)  in a worker: per doc drawn at `at` (no people, no animals), the painting calls it makes
//                    that BASE (or its own base) does not (added), and how far the scene's calls reach past the frame
//                    (over, logical px: tests/scene-sizes.mjs reach, the season's fall not counted)
//   tallestOn(size, at)  in a worker: the tallest pieces (the church, a tree) and every lake and mountain (TALL) at
//                    the cell highest on the screen of a blank island of that size that the rules take: drawn
//                    inside the frame, nothing past it
//   BASE             a user's island: the blank one with a flat building A walled whole on its back sides, a raised
//                    building B, a desk and a kitchen island in A (hosts for the counter-top pieces), no animals; on
//                    the small island all a cell further right and down (its land starts at 2,2's corner)
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { loadWeb } from './web.mjs'
import { loadPage, recordingCanvas, runScene, sceneOptions, mulberry32, startOf } from './scene-oplog.mjs'
import { clockShim } from '../tools/cdp.mjs'
import { reach, skipFall } from './scene-sizes.mjs'

export const MOMENTS = ['2026-07-20T12:00:00', '2026-12-20T12:00:00']
const PAINTS = /^(fill|fillRect|stroke|strokeRect|drawImage|fillText|putImageData)\(/,
  MOVERS = /drawDog|drawPerson|drawSleeper|drawBear|drawCritter|drawBird|walkActor/
const eventsAt = at => (at.slice(5, 7) === '12' ? ['christmas'] : [])
const one = r => (r && r.doc ? r.doc : r)

const SHIFT = { s: [1, 1], m: [0, 0], l: [0, 0] }
export function base(size = 'm') {
  const { LayoutOps } = loadWeb('layout-ops')
  const { LayoutDefault } = loadWeb('layout-default')
  const [dx, dy] = SHIFT[size]
  let D = size === 'm' ? LayoutOps.reset(LayoutDefault.make(), 'blank') : LayoutDefault.blank(size)
  D = LayoutOps.paintFloor(D, [2 + dx, 2 + dy, 9 + dx, 8 + dy], { st: 'wood-light', c: 0, lv: 0 })
  D = LayoutOps.drawWall(D, `${2 + dx},${2 + dy},n`, 7, { k: 'wall', st: 'white', c: 0 })
  D = LayoutOps.drawWall(D, `${2 + dx},${2 + dy},w`, 6, { k: 'wall', st: 'white', c: 0 })
  D = LayoutOps.paintFloor(D, [13 + dx, 2 + dy, 18 + dx, 6 + dy], { st: 'tile', c: 0, lv: 1 })
  D = LayoutOps.setCritters(D, { dogs: 0, bears: 0, birds: false })
  const { Catalog } = loadWeb('catalog')
  for (const d of ['desk', 'pantry.island']) D = placeOn(D, Catalog.get(d), [])
  return D
}

// What the builder's op on doc gives (null: refused): as EditState's commit, the op, one build, no reject the document
// did not have.
function taker(doc, events) {
  const { LayoutBuild } = loadWeb('layout-build')
  const { LayoutRules } = loadWeb('layout-rules')
  const built = LayoutBuild.build(doc, { events, own: true })
  const had = new Set(LayoutRules.check(doc, built, {}).filter(q => q.cls === 'reject').map(q => q.code + '|' + q.id))
  const take = op => {
    let next
    try { next = one(op(doc)) } catch (e) { return null }
    const b = LayoutBuild.build(next, { events, own: true, prev: built })
    return LayoutRules.check(next, b, {}).some(q => q.cls === 'reject' && !had.has(q.code + '|' + q.id)) ? null : next
  }
  return { built, take }
}
// the pending codes that still turn the ghost red (web/edit-state.js RED)
const red = q => q.cls === 'reject' || q.code === 'falls.shore' || q.code === 'chair.water'
// The first place the builder takes d on doc (null: none); fs the ways tried at each cell: a flip f (0, 1), or an
// item's turn as the builder writes it ({ r } or { f: 1 }: LayoutOps.turnOf, the 4-direction rotation's Task 11: [w]
// puts it down so, a top piece too).
const way = f => (typeof f === 'object' ? f : { f })
function placeOn(doc, def, events, fs = [0, 1]) {
  const { LayoutOps } = loadWeb('layout-ops')
  const { LayoutRules } = loadWeb('layout-rules')
  const { LayoutDefault } = loadWeb('layout-default')
  const { built, take } = taker(doc, events)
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
          const got = take(D => LayoutOps.addItem(D, { d, on: [p.it.id], slot, ...way(fs.length === 1 ? fs[0] : 0) }))
          if (got) return got
        }
    return null
  }
  for (let y = 0; y < 44; y++)
    for (let x = 0; x < 44; x++)
      for (const f of fs) {
        if (LayoutRules.fits(built, { d, x, y, ...way(f) }).some(red)) continue
        const got = take(D => LayoutOps.addItem(D, { d, x, y, ...way(f) }))
        if (got) return got
      }
  return null
}

// The falls on doc: the lake of its size's place (the default's on the medium island, LayoutShrink.AT's on the others)
// put down, then the falls at that place's own; { doc, base: doc with the lake } or null.
const SEA = { m: { lake: [28, 17], falls: [41, 29] } }
function fallsOn(doc, events) {
  const { LayoutOps } = loadWeb('layout-ops')
  const { LayoutRules } = loadWeb('layout-rules')
  const { LayoutShrink } = loadWeb('layout-shrink')
  const at = SEA[doc.size] || { lake: LayoutShrink.AT[doc.size]['scenery.lake.l'],
    falls: LayoutShrink.AT[doc.size]['scenery.falls'] }
  const lake = taker(doc, events).take(D => LayoutOps.addItem(D, { d: 'scenery.lake.l', x: at.lake[0], y: at.lake[1] }))
  if (!lake) return null
  const { built, take } = taker(lake, events), [x, y] = at.falls
  if (LayoutRules.fits(built, { d: 'scenery.falls', x, y, f: 0 }).some(red)) return null
  const got = take(D => LayoutOps.addItem(D, { d: 'scenery.falls', x, y }))
  return got ? { doc: got, base: lake } : null
}
// The pavilion and the fishing chair (GĐ4b Task 6) on doc: the lake of its size's place put down (as for the falls),
// then the piece where the default has it on its lake (the pavilion on its pillar, the chair on the bank facing it);
// { doc, base: doc with the lake } or null.
const ON_LAKE = { pavilion: [7, 6], 'fishing-chair': [0, 3] }
function onLake(doc, events, d) {
  const { LayoutOps } = loadWeb('layout-ops')
  const { LayoutRules } = loadWeb('layout-rules')
  const { LayoutShrink } = loadWeb('layout-shrink')
  const at = (SEA[doc.size] || { lake: LayoutShrink.AT[doc.size]['scenery.lake.l'] }).lake
  const lake = taker(doc, events).take(D => LayoutOps.addItem(D, { d: 'scenery.lake.l', x: at[0], y: at[1] }))
  if (!lake) return null
  const { built, take } = taker(lake, events), x = at[0] + ON_LAKE[d][0], y = at[1] + ON_LAKE[d][1]
  if (LayoutRules.fits(built, { d, x, y, f: 0 }).some(red)) return null
  const got = take(D => LayoutOps.addItem(D, { d, x, y }))
  return got ? { doc: got, base: lake } : null
}

export function placements(at, doc = base()) {
  const { EditInventory } = loadWeb('edit-inventory')
  const events = eventsAt(at)
  const out = []
  for (const g of EditInventory.groups({ doc, events }))
    for (const c of g.items) {
      if (c.off) { out.push({ d: c.def.id, skip: c.why.code }); continue }
      if (c.def.id === 'scenery.falls') {
        const got = fallsOn(doc, events)
        out.push(got ? { d: c.def.id, ...got } : { d: c.def.id, skip: 'nowhere' })
        continue
      }
      if (ON_LAKE[c.def.id]) {
        const got = onLake(doc, events, c.def.id)
        out.push(got ? { d: c.def.id, ...got } : { d: c.def.id, skip: 'nowhere' })
        continue
      }
      const got = placeOn(doc, c.def, events)
      out.push(got ? { d: c.def.id, doc: got } : { d: c.def.id, skip: 'nowhere' })
    }
  return out
}

export const drawnAt = (at, docs, bases = []) =>
  new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { placedAt: at, docs, bases } })
    w.once('message', resolve)
    w.once('error', reject)
  })

if (!isMainThread && workerData?.placedAt) {
  const { placedAt: at, docs, bases } = workerData
  const clock = clockShim(globalThis, startOf(at, 4))
  Math.random = mulberry32(1)
  loadPage()
  // every canvas's calls, with who made them: the scene's, the island's bakes and their sprites
  const log = []
  globalThis.document.createElement = () => recordingCanvas(log)
  // the scene canvas's calls past the frame (its k: 2 at zoom 1, the canvas as wide as the frame; the large island's
  // home zooms in, GĐ4a Task 6, and k follows it)
  let scn = null
  const R = reach({ get width() { return scn.width }, get height() { return scn.height } })
  skipFall(R.over)
  const { LayoutBuild } = loadWeb('layout-build')
  const S = loadWeb('office-scene')
  const Office = loadWeb('office').ClaudeOffice
  const events = eventsAt(at)
  // the painting calls of one picture of doc, by text (who moves aside: the animals and the people walk where the
  // items let them, so their calls are no item's), counted
  let k = 2
  const draw = doc => {
    log.length = 0
    clock.set(startOf(at, 4))
    Math.random = mulberry32(1)
    S.adopt(LayoutBuild.build(doc, { events, own: true }).legacy)
    R.over.reset()
    const cv = { scene: recordingCanvas(log, R.tap), back: recordingCanvas(), front: recordingCanvas() }
    cv.scene.clientWidth = S.LW
    scn = cv.scene
    k = runScene(Office, cv, clock, { ...sceneOptions({ agents: 0, sleigh: false }, S.LW, S.LH), steps: 4,
      flyNow: () => {} }).k
    const out = new Map()
    for (const l of log)
      if (PAINTS.test(l) && !MOVERS.test(l)) out.set(l, (out.get(l) || 0) + 1)
    return out
  }
  draw(base()) // the sprites made once (the mist's) made here, not counted as a new item's
  const was = draw(base())
  // per doc: how many painting calls it makes that the base does not
  const over = [],
    added = docs.map((doc, i) => {
      const own = bases[i] ? draw(bases[i]) : was
      let n = 0
      for (const [k, v] of draw(doc)) if (v > (own.get(k) || 0)) n += v - (own.get(k) || 0)
      over.push(Math.max(R.over.left, R.over.top, R.over.right, R.over.bottom) / k)
      return n
    })
  parentPort.postMessage({ added, over })
}

// The inventory's pictures (web/edit-thumb.js) on doc's island, in a worker: per definition the inventory offers, how
// many of its picture's painting calls land inside the card (n; 0: an empty card) and the share of the art's whole box
// that lies on it (on: 1 all of it; the clock framed from its height alone showed a sliver, GĐ3 Task 15b review I3).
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
  // each canvas counts its painting calls that land inside it (a picture's url says how many): a call's box (a path's
  // points, a rect's or an image's corners, under the transform it is drawn with) meets the canvas
  globalThis.document.createElement = () => {
    let cv = null
    const tap = { n: 0, box: null, all: null, wipe: () => ((tap.n = 0), (tap.box = tap.all = null)) }
    const grow = (b, m, x, y) => {
      const X = m[0] * x + m[2] * y + m[4],
        Y = m[1] * x + m[3] * y + m[5]
      return b ? [Math.min(b[0], X), Math.min(b[1], Y), Math.max(b[2], X), Math.max(b[3], Y)] : [X, Y, X, Y]
    }
    const rectBox = (m, x, y, w, h) => [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]
      .reduce((b, [px, py]) => grow(b, m, px, py), null)
    const join = (b, c) => (b ? [Math.min(b[0], c[0]), Math.min(b[1], c[1]), Math.max(b[2], c[2]),
      Math.max(b[3], c[3])] : c)
    // (each painted box joins `all`: the art's whole box)
    const meets = b => {
      if (!b) return false
      tap.all = join(tap.all, b)
      return b[2] > 0 && b[3] > 0 && b[0] < cv.width && b[1] < cv.height
    }
    tap.put = (s, m) => {
      const op = s.slice(0, s.indexOf('(')),
        img = /^drawImage\((?:cv\((\d+)x(\d+):\w*\)|[^,]*),([^)|]*)\)/.exec(s),
        a = img ? img[3].split(',').map(Number) : s.slice(op.length + 1, s.indexOf(')')).split(',').map(Number)
      if (op === 'beginPath') tap.box = null
      else if (op === 'moveTo' || op === 'lineTo') tap.box = grow(tap.box, m, a[0], a[1])
      else if (op === 'rect') tap.box = join(tap.box, rectBox(m, ...a))
      else if (op === 'arc' || op === 'ellipse') {
        const rx = a[2], ry = op === 'arc' ? a[2] : a[3]
        tap.box = join(tap.box, rectBox(m, a[0] - rx, a[1] - ry, 2 * rx, 2 * ry))
      } else if ((op === 'fill' || op === 'stroke') && meets(tap.box)) tap.n++
      else if ((op === 'fillRect' || op === 'strokeRect') && meets(rectBox(m, ...a))) tap.n++
      else if (op === 'drawImage') {
        const box = a.length >= 8 ? rectBox(m, a[4], a[5], a[6], a[7])
          : a.length >= 4 ? rectBox(m, a[0], a[1], a[2], a[3]) : rectBox(m, a[0], a[1], +img[1] || 1, +img[2] || 1)
        if (meets(box)) tap.n++
      }
    }
    cv = recordingCanvas(null, tap)
    // the url: the calls inside, and the share of the art's whole box that lies on the card
    cv.toDataURL = () => {
      const a = tap.all,
        on = a ? Math.max(0, Math.min(a[2], cv.width) - Math.max(a[0], 0)) * Math.max(0, Math.min(a[3], cv.height) -
          Math.max(a[1], 0)) : 0,
        all = a ? Math.max(1e-9, (a[2] - a[0]) * (a[3] - a[1])) : 1
      return 'data:image/png;base64,' + tap.n + ',' + (on / all).toFixed(3)
    }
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
      out[c.def.id] = url ? { n: Number(url.split(',')[1]), on: Number(url.split(',')[2]) } : { n: 0, on: 0 }
    }
  parentPort.postMessage(out)
}

// The builder's ghost of the first restroom, smoking corner and kennel on doc's island (none on it): per definition,
// whether its picture is the stand-in (EditThumb.standIn), the painting calls of that picture, whether the overlay
// stamps it (a drawImage of it), and the canvases made for it over two ghosts (the picture made once).
export const ghostsOn = doc =>
  new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { ghostDoc: doc } })
    w.once('message', resolve)
    w.once('error', reject)
  })
if (!isMainThread && workerData?.ghostDoc) {
  const at = MOMENTS[0]
  const clock = clockShim(globalThis, startOf(at, 4))
  Math.random = mulberry32(1)
  loadPage()
  let made = 0
  const paints = new WeakMap()
  globalThis.document.createElement = () => {
    made++
    const tap = { n: 0, images: [], put: s => {
      if (PAINTS.test(s)) tap.n++
      if (s.startsWith('drawImage(cv(')) tap.images.push(s.slice(10, s.indexOf(')')))
    }, wipe: () => ((tap.n = 0), (tap.images.length = 0)) }
    const cv = recordingCanvas(null, tap)
    paints.set(cv, tap)
    return cv
  }
  const { LayoutBuild } = loadWeb('layout-build')
  const { LayoutRules } = loadWeb('layout-rules')
  const { EditState } = loadWeb('edit-state')
  const { EditOverlay } = loadWeb('edit-overlay')
  const { EditThumb } = loadWeb('edit-thumb')
  const { Catalog } = loadWeb('catalog')
  const S = loadWeb('office-scene')
  const Office = loadWeb('office').ClaudeOffice
  const doc = workerData.ghostDoc
  S.adopt(LayoutBuild.build(doc, { own: true }).legacy)
  const cv = { scene: recordingCanvas(), back: recordingCanvas(), front: recordingCanvas() }
  cv.scene.clientWidth = S.LW
  const o = runScene(Office, cv, clock, { ...sceneOptions({ agents: 0, sleigh: false }, S.LW, S.LH), steps: 4,
    flyNow: () => {} })
  const rebuild = (d, prev) => {
    const built = LayoutBuild.build(d, { own: true, prev: prev ? prev.built : null })
    return { built, issues: LayoutRules.check(d, built, {}) }
  }
  const out = {}
  for (const d of ['block.restroom', 'block.smoking', 'block.kennel']) {
    let s = EditState.reduce(EditState.init({ base: doc, baseRev: 0, rebuild }), { type: 'pick', d })
    const ok = []
    for (let y = 0; y < 44 && ok.length < 2; y++)
      for (let x = 0; x < 44 && ok.length < 2; x++) {
        s = EditState.reduce(s, { type: 'move', tile: { x, y, z: 0 } })
        if (s.placing.ok && (!ok.length || Math.abs(ok[0].placing.to.x - x) > 1)) ok.push(s)
      }
    let pending = null
    const ov = EditOverlay.create({ appendChild() {}, removeChild() {} }, { raf: f => ((pending = f), 1), caf() {} })
    const view = { rk: 2, host: o, t: 0, look: o.look, day: 10 }
    const before = made
    ov.draw(ok[0], view)
    pending()
    const spr = EditThumb.sprite(o, Catalog.get(d), 0, 2)
    const stamped = paints.get(ov.canvas).images.some(i => spr && i.startsWith(`cv(${spr.cv.width}x${spr.cv.height}`))
    const first = made - before
    // a second ghost: the next cell it may go, or away and back to the same (a new ghost either way)
    const t0 = ok[0].placing.to
    const next = ok[1] || EditState.reduce(EditState.reduce(ok[0], { type: 'move', tile: { x: 0, y: 0, z: 0 } }),
      { type: 'move', tile: t0 })
    ov.draw(next, view)
    pending()
    out[d] = { standIn: EditThumb.standIn(Catalog.get(d)), cells: ok.length, paints: spr ? paints.get(spr.cv).n : 0,
      stamped, again: made - before - first, same: EditThumb.sprite(o, Catalog.get(d), 0, 2) === spr }
    ov.destroy()
  }
  parentPort.postMessage(out)
}

// The tallest pieces (the church, 48 px; a tree, 40; GĐ4b Task 11 D10: and every lake and mountain, the mountain
// 102 px) on a blank island of `size` with no animals, at `at`: per piece, the cell highest on the screen (least
// x + y, then x) that the rules take outright (ok), that one placed and the island drawn with it and without it:
// how far the scene's calls reach past the frame (over, logical px); the painting calls the piece adds, on any
// canvas (the scene's, the island's image), that land inside their canvas (inside: 0 is a piece drawn nowhere in
// the frame) and how far those it adds reach past their canvas (past, canvas px: a mountain's top cut off the
// island's image); and above it, the cells higher on the screen the rules take but for the frame (top, as before).
export const TALL = ['block.church', 'tree', 'scenery.lake.l', 'scenery.lake.s', 'scenery.mountain.l',
  'scenery.mountain.s']
export const tallestOn = (size, at) =>
  new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { tallSize: size, at } })
    w.once('message', resolve)
    w.once('error', reject)
  })
if (!isMainThread && workerData?.tallSize) {
  const { tallSize: size, at } = workerData
  const clock = clockShim(globalThis, startOf(at, 4))
  Math.random = mulberry32(1)
  loadPage()
  // every canvas's painting calls (but the movers'), each with its box under its transform and its canvas's size
  let paints = []
  const boxOf = (s, m, path) => {
    const grow = (b, x, y) => {
      const X = m[0] * x + m[2] * y + m[4],
        Y = m[1] * x + m[3] * y + m[5]
      return b ? [Math.min(b[0], X), Math.min(b[1], Y), Math.max(b[2], X), Math.max(b[3], Y)] : [X, Y, X, Y]
    }
    const rect = (x, y, w, h) => [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].reduce((q, [a, b]) => grow(q, a, b),
      null)
    const op = s.slice(0, s.indexOf('(')),
      img = /^drawImage\((?:cv\((\d+)x(\d+):\w*\)|[^,]*),([^)|]*)\)/.exec(s),
      a = img ? img[3].split(',').map(Number) : s.slice(op.length + 1, s.indexOf(')')).split(',').map(Number)
    if (op === 'beginPath') return (path.box = null)
    if (op === 'moveTo' || op === 'lineTo') return void (path.box = grow(path.box, a[0], a[1]))
    if (op === 'rect') {
      const r = rect(...a)
      return void (path.box = path.box ? [Math.min(path.box[0], r[0]), Math.min(path.box[1], r[1]),
        Math.max(path.box[2], r[2]), Math.max(path.box[3], r[3])] : r)
    }
    if (op === 'arc' || op === 'ellipse') {
      const rx = a[2], ry = op === 'arc' ? a[2] : a[3], r = rect(a[0] - rx, a[1] - ry, 2 * rx, 2 * ry)
      return void (path.box = path.box ? [Math.min(path.box[0], r[0]), Math.min(path.box[1], r[1]),
        Math.max(path.box[2], r[2]), Math.max(path.box[3], r[3])] : r)
    }
    if (op === 'fill' || op === 'stroke') return path.box
    if (op === 'fillRect' || op === 'strokeRect') return rect(...a)
    if (op === 'drawImage')
      return a.length >= 8 ? rect(a[4], a[5], a[6], a[7]) : a.length >= 4 ? rect(...a.slice(0, 4))
        : rect(a[0], a[1], +img[1] || 1, +img[2] || 1)
  }
  const watched = (scene = null) => {
    let cv = null
    const path = { box: null },
      tap = {
        wipe() {},
        put(s, m) {
          if (scene) scene.put(s, m)
          const b = boxOf(s, m, path)
          if (!b || !PAINTS.test(s) || MOVERS.test(s)) return
          paints.push({ s, W: cv.width, H: cv.height, b, scene: !!scene })
        },
      }
    cv = recordingCanvas(null, tap)
    return cv
  }
  globalThis.document.createElement = () => watched()
  const { LayoutBuild } = loadWeb('layout-build'), { LayoutRules } = loadWeb('layout-rules')
  const { LayoutOps } = loadWeb('layout-ops'), { LayoutDefault } = loadWeb('layout-default')
  const S = loadWeb('office-scene'), Office = loadWeb('office').ClaudeOffice
  // (the scene canvas at its k, as above)
  let scn = null
  const R = reach({ get width() { return scn.width }, get height() { return scn.height } })
  skipFall(R.over)
  const events = eventsAt(at),
    doc = LayoutOps.setCritters(LayoutDefault.blank(size), { dogs: 0, bears: 0, birds: false }),
    built = LayoutBuild.build(doc, { events, own: true }),
    { minX, maxX, minY, maxY } = built.island.bounds
  // one picture of d (the scene and every bake made for it): its painting calls, by text; k
  const draw = d => {
    paints = []
    clock.set(startOf(at, 4))
    Math.random = mulberry32(1)
    S.adopt(LayoutBuild.build(d, { events, own: true }).legacy)
    R.over.reset()
    const cv = { scene: watched(R.tap), back: watched(), front: watched() }
    cv.scene.clientWidth = S.LW
    scn = cv.scene
    const k = runScene(Office, cv, clock, { ...sceneOptions({ agents: 0, sleigh: false }, S.LW, S.LH), steps: 4,
      flyNow: () => {} }).k
    const by = new Map()
    for (const p of paints) {
      const key = p.s + '|' + p.W + 'x' + p.H
      by.set(key, [...(by.get(key) || []), p])
    }
    return { k, by }
  }
  draw(doc) // (the sprites made once made here)
  const bare = draw(doc).by
  const out = {}
  for (const d of TALL) {
    let top = null, ok = null
    const cells = []
    for (let y = minY; y < maxY; y++) for (let x = minX; x < maxX; x++) cells.push([x, y])
    cells.sort((a, b) => a[0] + a[1] - (b[0] + b[1]) || a[0] - b[0])
    for (const [x, y] of cells) {
      const no = LayoutRules.fits(built, { d, x, y, f: 0 }).filter(q => q.cls === 'reject').map(q => q.code)
      if (!top && no.every(c => c === 'fit.frame')) top = { x, y, no }
      if (!no.length) {
        ok = { x, y }
        break
      }
    }
    if (ok) {
      const next = LayoutOps.addItem(doc, { d, x: ok.x, y: ok.y, f: 0 }),
        b = LayoutBuild.build(next.doc || next, { events, own: true })
      ok.stands = b.items.some(p => p.def.id === d && p.it.x === ok.x && p.it.y === ok.y)
      const { k, by } = draw(next.doc || next)
      ok.over = { left: R.over.left / k, top: R.over.top / k, right: R.over.right / k, bottom: R.over.bottom / k }
      ok.worst = R.over.worst
      ok.frame = [S.LW, S.LH]
      // what the piece adds, inside its canvas and past it: the calls of a text whose box (where it lands) the island
      // without the piece has fewer of (GĐ5 Task 15, D18: by the call's box, not by its place in the list: a call the
      // piece makes before one of the island's with the same text is its own, the island's later one is not)
      ok.inside = 0
      ok.past = 0
      const boxKey = p => p.b.map(v => Math.round(v * 100)).join(',')
      for (const [key, ps] of by) {
        const had = new Map()
        for (const q of bare.get(key) || []) had.set(boxKey(q), (had.get(boxKey(q)) || 0) + 1)
        for (const p of ps) {
          const n = had.get(boxKey(p)) || 0
          if (n) {
            had.set(boxKey(p), n - 1)
            continue
          }
          const [x0, y0, x1, y1] = p.b
          if (x1 > 0 && y1 > 0 && x0 < p.W && y0 < p.H) ok.inside++
          // (the scene's own reach is over's, its season's fall left out; a bake laid whole is no piece's call)
          if (p.scene || /^drawImage\(cv\((\d+)x(\d+):/.exec(p.s)?.slice(1).join('x') === p.W + 'x' + p.H) continue
          const o = Math.max(-x0, -y0, x1 - p.W, y1 - p.H)
          if (o > ok.past) ok.pastAt = p.W + 'x' + p.H + ' ' + p.s.slice(0, 120) + ' ' + p.b.map(Math.round)
          ok.past = Math.max(ok.past, o)
        }
      }
    }
    out[d] = { top, ok }
  }
  parentPort.postMessage(out)
}

// GĐ5 Task 12 (Q15, Q16), upgraded by the 4-direction rotation (Task 11, spec §1-§3): each definition the inventory
// offers that turns (Catalog.rotOf > r; on cells: a hung piece turns by its wall), put down at its turn r, written as
// the builder writes it (LayoutOps.turnOf(def, r): { r }, or f 1 for a 2-way kit piece), where the builder takes it
// ([{ d, r, doc, base? } | { d, r, skip }], as placements): a falls (r 1: pouring over its +x side) on the lip of a
// small lake by the east shore, a fishing chair on a bank of the size's lake its front faces (spec §1: SE turned r
// times), every other where placeOn takes it
export function turnedPlacements(at, r, doc = base()) {
  const { EditInventory } = loadWeb('edit-inventory')
  const { Catalog } = loadWeb('catalog')
  const { LayoutOps } = loadWeb('layout-ops')
  const events = eventsAt(at)
  const out = []
  for (const g of EditInventory.groups({ doc, events }))
    for (const c of g.items) {
      if (!(Catalog.rotOf(c.def) > r) || c.def.layer === 'mount') continue
      if (c.off) { out.push({ d: c.def.id, r, skip: c.why.code }); continue }
      const turn = LayoutOps.turnOf(c.def, r)
      const got = c.def.id === 'scenery.falls' ? eastFallsOn(doc, events, turn)
        : c.def.id === 'fishing-chair' ? chairOn(doc, events, r, turn) : placeOn(doc, c.def, events, [turn])
      out.push(got ? { d: c.def.id, r, ...(got.doc ? got : { doc: got }) } : { d: c.def.id, r, skip: 'nowhere' })
    }
  return out
}
// a small lake at the east end of a row of the land, then a falls turned so (turn: it pours over its +x side) on one of
// its cells whose +x side is the sea
function eastFallsOn(doc, events, turn) {
  const { LayoutOps } = loadWeb('layout-ops')
  const { LayoutRules } = loadWeb('layout-rules')
  const { SceneryStamp } = loadWeb('scenery-stamp')
  const d = 'scenery.lake.s', S = SceneryStamp.of(d)
  const { built, take } = taker(doc, events), land = built.island.cells
  for (let y = 0; y < 44; y++) {
    let end = -1
    for (let x = 0; x < 48; x++) if (land.has(x + ',' + y)) end = x
    for (let k = 0; k < 3 && end >= 0; k++) {
      const x = end - S.w + 1 - k
      if (LayoutRules.fits(built, { d, x, y, f: 0 }).some(red)) continue
      const lake = take(D => LayoutOps.addItem(D, { d, x, y }))
      if (!lake) continue
      const t = taker(lake, events)
      for (const [dx, dy] of S.cells) {
        const fx = x + dx, fy = y + dy
        if (land.has(fx + 1 + ',' + fy)) continue
        if (LayoutRules.fits(t.built, { d: 'scenery.falls', x: fx, y: fy, ...turn }).some(red)) continue
        const got = t.take(D => LayoutOps.addItem(D, { d: 'scenery.falls', x: fx, y: fy, ...turn }))
        if (got) return { doc: got, base: lake }
      }
    }
  }
  return null
}
// the size's lake put down, then a fishing chair turned r (turn) on a bank cell whose front (spec §1's table: +x at
// r 0, then +y, -x, -y) is the lake's water
const FRONT = [[1, 0], [0, 1], [-1, 0], [0, -1]]
function chairOn(doc, events, r, turn) {
  const { LayoutOps } = loadWeb('layout-ops')
  const { LayoutRules } = loadWeb('layout-rules')
  const { LayoutShrink } = loadWeb('layout-shrink')
  const at = (SEA[doc.size] || { lake: LayoutShrink.AT[doc.size]['scenery.lake.l'] }).lake
  const lake = taker(doc, events).take(D => LayoutOps.addItem(D, { d: 'scenery.lake.l', x: at[0], y: at[1] }))
  if (!lake) return null
  const { built, take } = taker(lake, events), wet = built.island.lakes[0].cells, [vx, vy] = FRONT[r]
  for (const k of wet) {
    const [cx, cy] = k.split(',').map(Number), x = cx - vx, y = cy - vy
    if (wet.has(x + ',' + y)) continue
    if (LayoutRules.fits(built, { d: 'fishing-chair', x, y, ...turn }).some(red)) continue
    const got = take(D => LayoutOps.addItem(D, { d: 'fishing-chair', x, y, ...turn }))
    if (got) return { doc: got, base: lake }
  }
  return null
}
