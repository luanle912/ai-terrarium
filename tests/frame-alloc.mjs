// GĐ5 Task 14 (Q18), for tests/frame-alloc.test.mjs: runs in a worker each (a fresh set of the page's modules).
//   walkOf({ doc, steps, every }) -> [[step, [[id, x, y] per person], [[x, y] per dog]]]: the default's scene (or
//     doc's) with 16 simulated agents, Math.random seeded, run for `steps` frames of the simulation (the drawing left
//     out, as tests/scene-oplog.mjs runScene does), where everyone stands every `every` steps: what the seeded
//     sequence of Math.random gives, which a change that calls it once more or less, or in another order, moves
//   duskOf({ at, agents }) -> { redraws, records, df, lit, kept, mismatch }: 120 frames of town('l') drawn after 42
//     steps, its still pieces from images (web/draw-sprite.js), the clock going on: how many images were drawn again
//     (DrawSprite.STATS.redraws), how many wall pieces' lists recorded (ShellPaint.STATS.records), the frame's df,
//     the df the walls were drawn in (lit) and the last kept list recorded in (kept), and how many window lists were
//     recorded in a light other than their key's night or day (mismatch)
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { loadWeb } from './web.mjs'
import { recordScene } from './scene-oplog.mjs'

const inWorker = (kind, opts) =>
  new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { [kind]: opts } })
    w.once('message', resolve)
    w.once('error', reject)
  })
export const walkOf = opts => inWorker('walkOf', opts)
export const duskOf = opts => inWorker('duskOf', opts)

const adoptOf = (doc, at) => () => {
  if (!doc) return
  const { LayoutBuild } = loadWeb('layout-build')
  const events = at.slice(5, 7) === '12' ? ['christmas'] : []
  loadWeb('office-scene').adopt(LayoutBuild.build(doc, { events, own: true }).legacy)
}

function walkJob({ doc, steps, every }) {
  const at = '2026-07-20T12:00:00', out = []
  const each = (i, o) => {
    if (i % every) return
    out.push([i, o.agents.map(a => [a.id, a.x, a.y]), (o.dogs || []).map(d => [d.x, d.y])])
  }
  recordScene({ at, agents: 16, seed: 1, sleigh: false }, { afterLoad: adoptOf(doc, at), each, steps })
  return out
}

async function duskJob({ at, agents }) {
  const { town } = await import('../tools/fixtures/town-layout.js')
  let DS, SP, proto, out, r0
  const afterLoad = () => {
    adoptOf(town('l'), at)()
    DS = loadWeb('draw-sprite').DrawSprite
    DS.state.force = true
    SP = loadWeb('shell-paint').ShellPaint
    proto = loadWeb('office').ClaudeOffice.prototype
  }
  const each = (i, o) => {
    if (i < 40) return
    if (i === 42) {
      for (const k of Object.keys(DS.STATS)) DS.STATS[k] = 0
      r0 = SP.STATS.records
      SP.STATS.mismatch = 0
    }
    proto.draw.call(o, i * 0.05)
    if (i === 161)
      out = { redraws: DS.STATS.redraws, records: SP.STATS.records - r0, df: o.theme._day, lit: SP.STATS.df,
        kept: SP.STATS.keptDf, mismatch: SP.STATS.mismatch }
  }
  recordScene({ at, agents, seed: 1, sleigh: false }, { afterLoad, each, steps: 162 })
  return out
}

if (!isMainThread && workerData?.walkOf) parentPort.postMessage(walkJob(workerData.walkOf))
if (!isMainThread && workerData?.duskOf) parentPort.postMessage(await duskJob(workerData.duskOf))
