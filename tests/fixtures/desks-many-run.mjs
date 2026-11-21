// A layout with any number of desks, some outside every zone (tests/layout-desks-many.test.mjs), in a process of its
// own (tests/scene-oplog.mjs recordScene: one scene per process). `node tests/fixtures/desks-many-run.mjs '<case>'`,
// case { layout: 'none' | 'one' | 'heavy' | 'outside', agents, at }: the layout is adopted once the page's modules
// are loaded, the scene runs and is drawn once (every call checked for NaN); then everyone with a desk is seated at it
// and PropUse marks what they use. The result as JSON on stdout.
import { recordScene, SEED } from '../scene-oplog.mjs'
import { loadWeb } from '../web.mjs'
import { heavy } from '../../tools/fixtures/heavy-layout.js'

const c = JSON.parse(process.argv[2])
// the desk standing outside every zone, off the office floor, east of the pantry
export const OUT = [30, 20]
function layout() {
  const { LayoutDefault } = loadWeb('layout-default')
  const doc = LayoutDefault.make()
  if (c.layout === 'heavy') return heavy()
  if (c.layout === 'none') doc.items = doc.items.filter(it => it.d !== 'desk')
  if (c.layout === 'one') doc.items = doc.items.filter(it => it.d !== 'desk' || it.id === 'desk.0')
  if (c.layout === 'outside') doc.items.push({ id: 'desk.out', d: 'desk', x: OUT[0], y: OUT[1] })
  return doc
}
let office = null
const nan = []
const tap = { put: s => s.includes('NaN') && nan.length < 5 && nan.push(s), wipe() {} }
const afterLoad = () => {
  const { adopt } = loadWeb('office-scene')
  const { SceneLayout } = loadWeb('scene-layout')
  adopt(SceneLayout.use(layout()).legacy)
}
recordScene({ at: c.at, agents: c.agents, seed: SEED, sleigh: false }, {
  afterLoad, tap, each: (i, o) => (office = o),
})
const S = loadWeb('office-scene')
const { PropUse } = loadWeb('prop-use')
const { DESK_AT } = loadWeb('office-draw-xmas')
const built = loadWeb('scene-layout').SceneLayout.built()
// everyone at a desk of their own, seated, then what PropUse marks lit
const sitting = office.agents.filter(a => !a.parent && !a.leaving && !a.gone && S.DESKS[a.desk])
for (const a of sitting) Object.assign(a, { seated: true, sleeping: false, moving: false, status: 'working' })
const on = PropUse.mark(new Uint8Array(PropUse.size(S.DESKS.length)), office.agents, S.IDLE_SPOTS)
const deskLights = new Set(S.DESKS.map((_, i) => PropUse.deskProp(i)))
process.stdout.write(JSON.stringify({
  desks: S.DESKS.length,
  zones: S.ZONES.length,
  // (the pantry: one past the desk zones, zoneAt's)
  pantry: S.ZONES.length,
  own: office.colOwners(),
  zoneOut: S.zoneAt(...OUT),
  zonePantry: S.zoneAt(22, 5),
  builtZoneOut: built.zoneAt(...OUT),
  builtDesks: built.desks,
  sitting: sitting.map(a => a.desk),
  lit: [...on.keys()].filter(i => on[i] && deskLights.has(i)),
  litIds: S.DESKS.map((_, i) => built.props.index(built.desks[i].id, 'monitor')),
  dark: PropUse.DARK.length,
  size: PropUse.size(S.DESKS.length),
  deskAt: DESK_AT.length,
  nan,
}))
