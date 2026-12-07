// The scene run with a layout document of the user's own, in a worker of its own (recordScene runs one scene per
// process): simulated agents, the dogs and the bears for `steps` steps; what they did, and whether anyone stood still
// on a route (tests/absent-places.test.mjs: an island without its bench, smoking corner or igloo).
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { loadWeb } from './web.mjs'
import { recordScene } from './scene-oplog.mjs'

export const run = (doc, at, { agents = 16, steps = 1200 } = {}) =>
  new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { placesDoc: doc, at, agents, steps } })
    w.once('message', resolve)
    w.once('error', reject)
  })

if (!isMainThread && workerData?.placesDoc) {
  const { placesDoc: doc, at, agents, steps } = workerData
  const afterLoad = () => {
    const { LayoutBuild } = loadWeb('layout-build')
    loadWeb('office-scene').adopt(LayoutBuild.build(doc, { own: true }).legacy)
  }
  // per agent: its last place, how many steps it has stood there with a route ahead, the longest such run
  const still = new Map(),
    acts = new Set(),
    seen = { bears: 0, dogs: 0 }
  let longest = 0
  const each = (i, o) => {
    for (const a of o.agents || []) {
      if (i % 100 === 50 && !a.leaving) (a.status = 'idle'), (a.until = Infinity), (a.idleSpot = null)
      const sp = a.idleSpot != null && loadWeb('office-scene').IDLE_SPOTS[a.idleSpot]
      if (sp && sp.act) acts.add(sp.act)
      const s = still.get(a.id) || { x: NaN, y: NaN, n: 0 }
      const moving = a.path && a.path.length > 0
      s.n = moving && a.x === s.x && a.y === s.y ? s.n + 1 : 0
      ;(s.x = a.x), (s.y = a.y)
      longest = Math.max(longest, s.n)
      still.set(a.id, s)
    }
    seen.bears = Math.max(seen.bears, (o.bears || []).filter(b => !b.away).length)
    seen.dogs = Math.max(seen.dogs, (o.dogs || []).length)
  }
  const r = recordScene({ at, agents, seed: 1, sleigh: false }, { afterLoad, each, steps })
  parentPort.postMessage({ count: r.count, acts: [...acts].sort(), longest, ...seen })
}
