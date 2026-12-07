// The animals' allocation traps (tests/critters-one-pack.test.mjs), in a process of their own:
// `node tests/fixtures/critters-run.mjs <kase>` writes { sites, … } as JSON.
//   day          600 frames of dogsStep, the default less kennel.0 (a mixed pack: the corgi has no kennel) by day,
//                someone on the bench; sites: what the per-frame steps made (web/dog-logic.js,
//                office-critters-sync.js),
//                leaving out what a dog's new decision makes when it takes one (a walk's path, a game, a greeting: the
//                DECIDE functions and whatever they call), which is once per decision, not once per frame
//   night        the same pack asleep at night (in their kennels, at the den): nothing made at all, decisions included
//   cub-out      600 frames of stepBears in winter while the cub fades out (bears: 2 -> 1)
//   igloo-moved  600 frames of stepBears while both bears fade out where they stand (the igloo moved)
// The frames are warmed first (3,000), then sampled with the heap's sampling profiler (every object), as
// tests/fixtures/stand-run.mjs does. The test runs it with the compilers off (--no-opt --no-maglev --no-sparkplug):
// the interpreter shows every object the code makes, and none that a compiler makes on finishing its work while
// some frame runs.
import { Session } from 'node:inspector/promises'
import v8 from 'node:v8'
import '../page-env.mjs'
import { loadWeb } from '../web.mjs'
import { mulberry32 } from '../scene-oplog.mjs'

v8.setFlagsFromString('--no-turbo-inlining')
v8.setFlagsFromString('--no-maglev-inlining')
const kase = process.argv[2]
globalThis.React.createElement = (type, props, ...kids) => ({ type, props: props || {}, kids: kids.flat(Infinity) })
const S = loadWeb('office-scene')
const { ClaudeOffice } = loadWeb('office')
loadWeb('office-agents')
loadWeb('office-draw-critters')
loadWeb('office-draw-bears')
loadWeb('office-critters-sync')
const { DogLogic } = loadWeb('dog-logic')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')

const DEFAULT = LayoutDefault.make()
S.adopt(LayoutBuild.build(DEFAULT))
const h = Object.create(ClaudeOffice.prototype)
Object.assign(h, {
  state: { paused: false },
  agents: [],
  env: { reduced: false },
  look: { extras: new Set(['bear', 'igloo']) },
  dogWorld: { ...S.DOG_PLACES, agents: [], hour: 12, snow: 0, calm: false, now: 0, rand: mulberry32(11) },
})
h.dogs = DogLogic.create(h.dogWorld)
h.critterScene()
h.stepBears(0.1)
const use = doc => {
  const b = LayoutBuild.build(doc, { own: true })
  S.adopt(b.legacy)
  h.layoutAdopted()
}
const docWith = (edit = {}, drop = () => false, move = it => it) => ({
  ...DEFAULT,
  items: DEFAULT.items.filter(it => !drop(it)).map(move),
  critters: { ...DEFAULT.critters, ...edit },
})

// what a decision makes: these functions of web/dog-logic.js and polar-bears.js, and everything under them
const DECIDE = new Set(['next', 'wander', 'rest', 'drink', 'startChase', 'round', 'flee', 'bow', 'startPlay', 'zoom',
  'idle', 'arrive', 'shelter', 'toDen', 'goTo', 'path', 'near', 'greetSpot', 'tileOf', 'release'])
const out = { kase }
let frame, OWN
const w = h.dogWorld
if (kase === 'day' || kase === 'night') {
  use(docWith({}, it => it.id === 'kennel.0'))
  w.hour = kase === 'day' ? 12 : 23
  w.agents = [{ id: 'a1', x: w.rest[0] + 1.5, y: w.rest[1] + 0.5, act: 'bench', at: true }]
  let games = 0,
    moving = 0
  // (what they were up to through the sampled frames: frames with a dog in a game, frames with one walking)
  let counting = false
  frame = () => {
    w.now += 0.05
    h.dogsStep(w, 0.05)
    if (!counting) return
    let g = 0,
      m = 0
    for (let i = 0; i < h.dogs.length; i++) (g |= h.dogs[i].partner ? 1 : 0), (m |= h.dogs[i].path.length ? 1 : 0)
    ;(games += g), (moving += m)
  }
  for (let i = 0; i < 3000; i++) frame()
  counting = true
  OWN = /\/web\/(dog-logic|office-critters-sync)\.js$/
  out.after = () => Object.assign(out, { games, moving, acts: h.dogs.map(d => d.act) })
} else {
  h.dogWorld.hour = 12
  for (let i = 0; i < 20; i++) h.stepBears(0.1)
  if (kase === 'cub-out') use(docWith({ bears: 1 }))
  else use(docWith({}, () => false, it => (it.d === 'igloo' ? { ...it, x: it.x + 3, y: it.y - 1 } : it)))
  frame = () => h.stepBears(0.0001)
  for (let i = 0; i < 3000; i++) frame()
  OWN = /\/web\/(polar-bears|office-draw-bears|office-critters-sync|dog-logic)\.js$/
  out.after = () => Object.assign(out, { fading: h.bears.filter(b => b.fadeTo === 0 && b.fade > 0).length })
}
const s = new Session()
s.connect()
await s.post('HeapProfiler.enable')
await s.post('HeapProfiler.startSampling', {
  samplingInterval: 1,
  includeObjectsCollectedByMajorGC: true,
  includeObjectsCollectedByMinorGC: true,
})
for (let i = 0; i < 600; i++) frame()
const { profile } = await s.post('HeapProfiler.stopSampling')
s.disconnect()
const where = new Map()
const walk = (n, parent, decided) => {
  const f = n.callFrame,
    own = OWN.test(f.url),
    dec = decided || (kase !== 'night' && own && DECIDE.has(f.functionName)),
    mine = !dec && (own || (!f.url && parent && OWN.test(parent.url)))
  if (mine)
    where.set(n.id, f.url ? `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber + 1}`
      : `${f.functionName || '(anon)'} < ${parent.functionName} ${parent.url.split('/').pop()}:` +
        (parent.lineNumber + 1))
  for (const c of n.children) walk(c, f, dec)
}
walk(profile.head, null, false)
const sites = new Map()
for (const { size, nodeId } of profile.samples) {
  const k = where.get(nodeId)
  // (a number the engine boxes, 16 bytes, is no array, object, closure or string)
  if (k && size > 16) sites.set(k, (sites.get(k) || 0) + 1)
}
out.after()
delete out.after
out.sites = [...sites]
process.stdout.write(JSON.stringify(out))
