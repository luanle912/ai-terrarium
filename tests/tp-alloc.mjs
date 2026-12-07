// For tests/tp-alloc.test.mjs (ux4, Teleport 1): teleports drawn frame after frame under the heap's sampling profiler,
// in a worker of their own (a fresh set of the page's modules; tests/scene-oplog.mjs loadPage with teleports on, the
// variant tests/frame-alloc.test.mjs's harness does not use: its scenes pin them off).
//   tpAlloc({ styles, frames, chunk, warm, files, plinth, calm }) -> { byChunk: [[site, [objects per profile]]],
//     seen }: the default
//     island at 20 Jul 12:00 with 16 simulated agents (40 steps), then one person per style in `styles` teleporting
//     from a lounge point to their desk, its clock run through every phase again and again (queued, departure, trip,
//     arrival, the landing ring fading, the lasting marks), and the frame drawn (o.draw, the people held where they
//     are). `warm` frames first, then `frames` in profiles of `chunk` frames, every object sampled; the sites are the
//     functions in `files` (a pattern of web/ paths) that made them, a built-in by the function that called it.
//     seen: how many sampled frames drew each style's trip (TpX.L.trip >= 0) and a mark; plinth: the styles in it
//     leave from the lawn just in front of the office plinth's front face (Kit.plinth, the clip that keeps their
//     floor off the face), seen.plinth how many of them do; calm: reduced motion on (every teleport the circle's).
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { Session } from 'node:inspector/promises'
import v8 from 'node:v8'
import { loadWeb } from './web.mjs'
import { loadPage, mulberry32, recordingCanvas, runScene, sceneOptions, startOf } from './scene-oplog.mjs'
import { quietCanvas } from './draw-cull.mjs'
import { clockShim } from '../tools/cdp.mjs'

export const tpAlloc = opts =>
  new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { tpAlloc: opts } })
    w.once('message', resolve)
    w.once('error', reject)
  })

async function tpAllocJob({ styles, frames = 180, chunk = 60, warm = 240, files, plinth = [], calm = false }) {
  const MINE = new RegExp(files)
  // no inlining: an allocation is put on the frame that makes it
  v8.setFlagsFromString('--no-turbo-inlining')
  v8.setFlagsFromString('--no-maglev-inlining')
  const at = '2026-07-20T12:00:00',
    clock = clockShim(globalThis, startOf(at, 40))
  Math.random = mulberry32(1)
  loadPage({ teleport: 'random' })
  const { LW, LH } = loadWeb('office-scene')
  const { TeleportLogic } = loadWeb('teleport-logic')
  const { TpStyles } = loadWeb('tp-styles')
  const { Kit } = loadWeb('tp-kit')
  const Office = loadWeb('office').ClaudeOffice
  const cv = { scene: quietCanvas(), back: recordingCanvas(), front: recordingCanvas() }
  cv.scene.clientWidth = LW
  const flyNow = loadWeb('event-critters').EventCritters.flyNow
  const o = runScene(Office, cv, clock, { ...sceneOptions({ agents: 16, sleigh: false }, LW, LH), steps: 40, flyNow })
  if (calm) o.env = { ...o.env, reduced: true } // (o.draw reads it; the frame that would work it out again is not run)
  const { H } = loadWeb('office-scene')
  const { T, core, real } = TeleportLogic
  // one person per style, at their desk: a teleport from 4 tiles off (a lounge-ish point) back to where they stand
  const people = o.agents.filter(a => !a.parent && a.desk >= 0).slice(0, styles.length)
  if (people.length < styles.length) throw new Error('not enough people at desks: ' + people.length)
  const tps = people.map((a, k) => {
    const style = styles[k],
      lawn = plinth.includes(style),
      x0 = lawn ? a.x : a.x + 3,
      y0 = lawn ? H + 0.5 : a.y + 2,
      len = Math.hypot(a.x - x0, a.y - y0),
      d = TpStyles.durs(style, len),
      ground = TpStyles.BY_ID[style] && TpStyles.BY_ID[style].kind === 'ground'
    return {
      was: 'idle', u: 0, i: 0, x0, y0, x1: a.x, y1: a.y, hide: false, free: false, stool: false, sw: false, cut: null,
      again: false, style, d, swAt: d[1] > TpStyles.DD[1] ? TeleportLogic.DEP : T.SWITCH, len,
      route: ground ? [[x0, y0], [x0, a.y], [a.x, a.y]] : null, mk: 0, desk: a.desk,
    }
  })
  // each clock runs from a little queued to past its end, offset per person, again and again (no object made)
  const span = tps.map(tp => real(T.END, tp.d) + 0.6)
  let n = 0,
    t = 1
  const seen = Object.fromEntries(styles.map(s => [s, { trip: 0, mark: 0 }]))
  seen.plinth = tps.filter(tp => Kit.plinth(tp.x0, tp.y0) !== 0).length
  const one = sample => {
    n++
    clock.tick(50)
    for (let k = 0; k < tps.length; k++) {
      const tp = tps[k],
        u = ((n * 0.05 + k * 0.41) % span[k]) - 0.3
      if (u < tp.u) tp.mk = 0 // a new round: its marks are born again
      tp.u = u
      tp.sw = core(u, tp.d) >= tp.swAt
      people[k].tp = tp
      if (sample && core(u, tp.d) > TeleportLogic.DEP && core(u, tp.d) < TeleportLogic.ARR) seen[tp.style].trip++
    }
    if (sample && o.tpMarks) for (const m of o.tpMarks) seen[m.id].mark++
    o.draw((t += 0.05))
  }
  for (let i = 0; i < warm; i++) one(false)
  const where = new Map()
  const walk = (node, parent) => {
    const f = node.callFrame,
      own = MINE.test(f.url),
      mine = own || (!f.url && parent && MINE.test(parent.url))
    if (mine)
      where.set(node.id, f.url ? `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber + 1}` :
        `${f.functionName || '(anon)'} < ${parent.functionName || '(anon)'} ${parent.url.split('/').pop()}:` +
          (parent.lineNumber + 1))
    for (const c of node.children) walk(c, f)
  }
  const byChunk = new Map(),
    chunks = Math.ceil(frames / chunk)
  const s = new Session()
  s.connect()
  await s.post('HeapProfiler.enable')
  for (let done = 0, c = 0; done < frames; done += chunk, c++) {
    await s.post('HeapProfiler.startSampling', {
      samplingInterval: 1,
      includeObjectsCollectedByMajorGC: true,
      includeObjectsCollectedByMinorGC: true,
    })
    for (let i = done; i < Math.min(frames, done + chunk); i++) one(true)
    const { profile } = await s.post('HeapProfiler.stopSampling')
    where.clear()
    walk(profile.head, null)
    for (const { size, nodeId } of profile.samples) {
      const k = where.get(nodeId)
      if (!k || size <= 16) continue
      if (!byChunk.has(k)) byChunk.set(k, new Array(chunks).fill(0))
      byChunk.get(k)[c]++
    }
  }
  s.disconnect()
  return { byChunk: [...byChunk], seen }
}

if (!isMainThread && workerData?.tpAlloc) parentPort.postMessage(await tpAllocJob(workerData.tpAlloc))
