// A layout without the bench adopted while someone idles at the last idle spot (tests/layout-idle.test.mjs), in a
// process of its own (tests/scene-oplog.mjs recordScene: one scene per process). `node tests/fixtures/idle-run.mjs
// '<scene json>'`: at step AT one person is put, idle, at the last idle spot of the default layout; then the default
// layout without its bench (one idle spot fewer: spots are numbered again on each build) is adopted through
// LayoutSync; the scene runs AFTER more steps and is drawn. The result as JSON on stdout: the spot counts before and
// after, the index held before, and each person's idle spot after.
import { recordScene } from '../scene-oplog.mjs'
import { loadWeb } from '../web.mjs'

export const AT = 100, AFTER = 300
const scene = JSON.parse(process.argv[2])
let office = null, spots = 0, held = null
const warned = []
const each = (i, o) => {
  office = o
  if (i !== AT) return
  const { LayoutSync } = loadWeb('layout-sync')
  const { LayoutDefault } = loadWeb('layout-default')
  const { adopt, IDLE_SPOTS } = loadWeb('office-scene')
  spots = IDLE_SPOTS.length
  const a = o.agents.find(x => !x.parent && !x.leaving)
  const k = IDLE_SPOTS.length - 1, sp = IDLE_SPOTS[k]
  Object.assign(a, { status: 'idle', idleSpot: k, seated: false, sleeping: false, moving: false, path: [],
    goalKey: 'idle' + k, x: sp.pt[0], y: sp.pt[1], actNow: sp.act, idleT: 0, idleFor: 1e9 })
  held = k
  // the user's own document (GĐ2 Task 7: the game places no event piece in it) holds the event's pieces itself, so
  // its spots are the default's but the bench's (the big tree's spot, the last, goes with the tree)
  const doc = LayoutDefault.make({ events: ['christmas'] })
  doc.items = doc.items.filter(it => it.d !== 'bench')
  LayoutSync.start(o, { adopt, fetch: async () => null, warn: m => warned.push(m) })
  if (!LayoutSync.use(o, doc, 1)) throw new Error('the layout was not adopted: ' + warned.join('; '))
}
recordScene(scene, { each, steps: AT + 1 + AFTER })
const { IDLE_SPOTS } = loadWeb('office-scene')
process.stdout.write(JSON.stringify({
  before: spots,
  held,
  after: IDLE_SPOTS.length,
  spots: office.agents.map(a => a.idleSpot),
  warned,
}))
