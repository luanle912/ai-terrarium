// A layout with fewer desks adopted while people sit at the desks it no longer has (tests/layout-desks.test.mjs), in a
// process of its own (tests/scene-oplog.mjs recordScene: one scene per process). `node tests/fixtures/desks-run.mjs
// '<scene json>'`: at step AT the default layout without its last six desks (16 -> 10) is adopted through LayoutSync,
// the six people at those desks seated (two asleep); the scene then runs STEPS more steps and is drawn. The result as
// JSON on stdout: each person's desk, whether (and why) leaving, their goal, and the desks the layout has.
import { recordScene } from '../scene-oplog.mjs'
import { loadWeb } from '../web.mjs'

export const AT = 100, AFTER = 300
const scene = JSON.parse(process.argv[2])
let office = null, before = null
const warned = []
const each = (i, o) => {
  office = o
  if (i !== AT) return
  const { LayoutSync } = loadWeb('layout-sync')
  const { LayoutDefault } = loadWeb('layout-default')
  const { adopt, DESKS } = loadWeb('office-scene')
  // everyone at a desk, seated; the ones at desks 10 and 11 asleep
  for (const a of o.agents) {
    if (a.parent || a.leaving || !DESKS[a.desk]) continue
    const d = DESKS[a.desk]
    Object.assign(a, { seated: true, moving: false, path: [], goalKey: 'seat', x: d.gx + 1, y: d.gy + 1.45 })
    if (a.desk === 10 || a.desk === 11)
      Object.assign(a, { status: 'idle', sleeping: true, x: d.gx + 0.75, y: d.gy + 0.62 })
  }
  before = o.agents.map(a => ({ desk: a.desk, sleeping: !!a.sleeping, seated: !!a.seated }))
  const doc = LayoutDefault.make()
  const gone = new Set(['desk.10', 'desk.11', 'desk.12', 'desk.13', 'desk.14', 'desk.15'])
  doc.items = doc.items.filter(it => !gone.has(it.id))
  LayoutSync.start(o, { adopt, fetch: async () => null, warn: m => warned.push(m) })
  if (!LayoutSync.use(o, doc, 1)) throw new Error('the layout was not adopted: ' + warned.join('; '))
}
recordScene(scene, { each, steps: AT + 1 + AFTER })
const { DESKS } = loadWeb('office-scene')
process.stdout.write(JSON.stringify({
  desks: DESKS.length,
  before,
  after: office.agents.map(a => ({ desk: a.desk, leaving: !!a.leaving, gone: !!a.gone, parent: a.parent,
    why: a.leftWhy || null, goalKey: a.goalKey })),
  warned,
}))
