// FW3 M6 (tests/fw3-layout-cache.test.mjs): the page's frame while it waits for its first layout
// (host.layoutSync.held: web/office.js frame), in a process of its own (tests/scene-oplog.mjs: one scene per process).
// At step AT the office (16 simulated people) is told it holds: one frame is run with draw, drawSky and updateAgent
// watched; then the hold ends and another frame runs.
import { recordScene } from '../scene-oplog.mjs'

const out = {}
const AT = 20
const each = (i, o) => {
  if (i !== AT) return
  const seen = { draw: 0, sky: 0, moved: 0 }
  const was = { draw: o.draw, drawSky: o.drawSky, updateAgent: o.updateAgent }
  o.draw = () => seen.draw++
  o.drawSky = () => seen.sky++
  o.updateAgent = () => seen.moved++
  const keep = o.layoutSync
  o.layoutSync = { held: true }
  const xy = o.agents.map(a => [a.x, a.y])
  o.frame(o.last + 50)
  out.held = { ...seen, same: o.agents.every((a, k) => a.x === xy[k][0] && a.y === xy[k][1]) }
  o.layoutSync = { held: false }
  Object.assign(seen, { draw: 0, sky: 0, moved: 0 })
  o.frame(o.last + 50)
  out.free = { ...seen }
  o.layoutSync = keep
  Object.assign(o, was)
  for (const k of Object.keys(was)) if (o[k] === Object.getPrototypeOf(o)[k]) delete o[k]
}
recordScene({ at: '2026-07-20T12:00:00', agents: 16, seed: 1, sleigh: false }, { each, steps: AT + 2 })
process.stdout.write(JSON.stringify(out))
