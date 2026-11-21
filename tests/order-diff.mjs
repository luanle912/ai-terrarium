// The scene's draw cut into units (tests/order-diff.test.mjs): what one piece of the drawing drew, call by call, so
// two drawings of a scene can be compared piece by piece and their order told apart from what each piece draws.
// A unit is the calls between two marks: 'pre' (from the start: the island's bake, its life, the plinth, the prints),
// 'floor' (the floor and everything drawn flat; since GĐ3 Task 7 the floor is in the island's bake and 'floor' what
// lies on it this frame), each node and actor of the walk ('n:<node id>', 'a:<actor>'), and
// 'post' (the fall and the storm). Phase 1's drawing (tests/fixtures/oplog-gd1.json) was cut the same way by marks put
// into a copy of it: 'b:<z>' each entry of the strip behind the walls, 'walls', 'floor', 'e:<z>' each entry merged in
// front, 'post'.
import { createHash } from 'node:crypto'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { loadWeb } from './web.mjs'
import { recordScene } from './scene-oplog.mjs'

// A call as 6 base64 characters (36 bits), and a unit's calls as one hash.
export const callHash = s => createHash('sha256').update(s).digest('base64').slice(0, 6)
// Units whose calls are kept one by one (as callHash strings, concatenated): phase 1's walls and mat, the floor, and the walk's
// wall strips and rims (whose calls are checked against those).
const KEEP = /^(walls|mat|floor|n:(wall|door|rim):)/

export function unitTap() {
  const tap = { units: [], cur: null }
  const open = label => {
    tap.cur = { label, h: createHash('sha256'), n: 0, calls: KEEP.test(label) ? [] : null }
    tap.units.push(tap.cur)
  }
  tap.mark = label => open(label)
  tap.put = s => {
    if (!tap.cur) open('pre')
    tap.cur.h.update(s + '\n')
    tap.cur.n++
    if (tap.cur.calls) tap.cur.calls.push(callHash(s))
  }
  tap.wipe = () => {
    tap.units = []
    tap.cur = null
  }
  // [label, hash, count] per unit that drew something, and the kept calls by unit index
  tap.result = () => {
    const units = [],
      calls = {}
    for (const u of tap.units) {
      if (!u.n) continue
      if (u.calls) calls[units.length] = u.calls.join('')
      units.push([u.label, u.h.digest('hex').slice(0, 16), u.n])
    }
    return { units, calls }
  }
  return tap
}

// The labels of the walk's actors (web/office-draw-walk.js): what it is and which one.
const actorLabel = a => {
  const r = a.ref
  if (a.kind === 'entry') return 'a:e' + (r && r.z != null ? Math.round(r.z * 100) / 100 : '')
  return 'a:' + a.kind + (r && r.id != null ? ':' + r.id : '')
}
// The marks in today's drawing: the floor's and the flat pieces' methods and the walk (BuildOrder.walk's callbacks),
// put in from outside.
function markGraph(tap) {
  const { ClaudeOffice } = loadWeb('office')
  const { BuildOrder } = loadWeb('build-order')
  const P = ClaudeOffice.prototype,
    floor = P.shellFlat,
    strip = P.shellStrip,
    flat = P.drawFlatItems,
    walk = BuildOrder.walk,
    own = { walkPiece: P.walkPiece, walkEntry: P.walkEntry }
  let node = null
  // each piece a node draws a unit of its own (a lamp and the candy cane on it, as phase 1 drew them), and each
  // entry drawn with it ('h:<z>')
  for (const [name, f] of Object.entries(own))
    P[name] = function (...a) {
      tap.mark('n:' + node)
      return f.apply(this, a)
    }
  // the walls' ends a block stands at, drawn in the flat pass (ShellPaint: shellStrip with no strip)
  P.shellStrip = function (...a) {
    if (a[1] !== null) return strip.apply(this, a)
    tap.mark('n:wall:ends')
    const r = strip.apply(this, a)
    tap.mark('floor')
    return r
  }
  const withF = P.walkWith
  P.walkWith = function (e) {
    tap.mark('h:' + Math.round(e.z * 100) / 100)
    return withF.call(this, e)
  }
  // the flat pass's floor (since GĐ3 Task 7 what lies on the floor this frame; the floor itself is in the island's image)
  P.shellFlat = function (...a) {
    tap.mark('floor')
    return floor.apply(this, a)
  }
  P.drawFlatItems = function (...a) {
    tap.mark('flat')
    return flat.apply(this, a)
  }
  BuildOrder.walk = (draw, actors, n, drawNode, drawActor) => {
    walk(
      draw,
      actors,
      n,
      (nd, i) => {
        node = nd.id
        tap.mark('n:' + nd.id)
        drawNode(nd, i)
      },
      a => {
        tap.mark(actorLabel(a))
        drawActor(a)
      },
    )
    tap.mark('post')
  }
}

// One scene cut into units: `gd1` for a copy of phase 1's drawing with its marks (globalThis.__unit), else today's.
export function recordUnits(scene, { gd1 = false } = {}) {
  const tap = unitTap()
  if (gd1) globalThis.__unit = label => tap.mark(label)
  recordScene(scene, { tap, afterLoad: gd1 ? undefined : () => markGraph(tap) })
  return tap.result()
}

// recordUnits in a worker thread of its own (a fresh set of the page's modules).
export function unitsInWorker(scene, opts = {}) {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { units: scene, opts } })
    let done = false
    w.once('message', r => {
      done = true
      resolve(r)
    })
    w.once('error', e => {
      done = true
      reject(e)
    })
    w.once('exit', code => done || reject(new Error(`the worker for ${scene.at} exited (${code}) with no result`)))
  })
}
if (!isMainThread && workerData?.units) parentPort.postMessage(recordUnits(workerData.units, workerData.opts))
