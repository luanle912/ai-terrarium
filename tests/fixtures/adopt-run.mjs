// One scene recorded in a process of its own (tests/scene-oplog.mjs recordScene), for the tests that adopt a layout
// at runtime. `node tests/fixtures/adopt-run.mjs <how> '<scene json>' [steps] [log]`, the result as JSON on stdout.
//   cold      the layout as the page loads it: today's, or the one TERRARIUM_SCENE_INJECT names, read by
//             web/office-scene.js before any module that reads the scene is loaded
//   adopt     today's layout loaded, then the perturbed one (tests/fixtures/perturb.mjs) adopted before the office is
//             made
//   midway    today's layout, and a second build of it adopted halfway through the steps (MIDWAY): the office, its
//             agents, dogs, critters and bears already made
//   poison    today's layout loaded, a second build of it adopted, then the first poisoned (poison below)
//   poison-midway  the same halfway through the steps (MIDWAY), once the office and all in it are made
//   sizes     the modules loaded once, then each layout document of the JSON file scene.docs (null: today's layout)
//             built and adopted in turn, and each recorded on an office of its own: an array of records (GĐ4a, the
//             islands of other sizes)
//   poison-sizes  the first document of scene.docs built and adopted, then the second, and the first poisoned
// With `log` the scene canvas's calls come back too, each with the functions that made it (slow).
import { readFileSync } from 'node:fs'
import { recordScene } from '../scene-oplog.mjs'
import { loadWeb } from '../web.mjs'
import { perturb } from './perturb.mjs'

// Every Set, Map and Array reachable from the scene emptied and frozen, every plain object frozen (not emptied: its
// keys stay, what they hold is poisoned in turn): a module still holding the old scene reads no list from it, and one
// writing to it throws.
export function poison(root) {
  const seen = new Set()
  const deny = name => () => { throw new Error(`the old scene was written to (${name})`) }
  const go = v => {
    if (typeof v !== 'object' || v === null || seen.has(v)) return
    seen.add(v)
    if (v instanceof Set || v instanceof Map) {
      const inner = [...v].flat()
      v.clear()
      for (const m of ['add', 'set', 'delete', 'clear']) v[m] = deny(m)
      inner.forEach(go)
    } else if (Array.isArray(v)) {
      const inner = [...v]
      v.length = 0
      inner.forEach(go)
    } else Object.values(v).forEach(go)
    Object.freeze(v)
  }
  go(root)
}

export const MIDWAY = 150
// A second build of today's layout adopted; the first poisoned after, when asked.
function swap(poisoned) {
  const { adopt, currentScene } = loadWeb('office-scene'), first = currentScene()
  adopt(loadWeb('layout-build').buildLegacy())
  if (poisoned) poison(first)
}
const [how, json, steps, log] = process.argv.slice(2)
const scene = JSON.parse(json), ops = log ? [] : null
// the documents of scene.docs, and the legacy view of one built (null: today's layout, as buildLegacy builds it)
const docs = scene.docs ? JSON.parse(readFileSync(scene.docs, 'utf8')) : []
const build = doc => {
  const B = loadWeb('layout-build')
  return doc ? B.LayoutBuild.build(doc).legacy : B.buildLegacy()
}
if (log) Error.stackTraceLimit = 40
const afterLoad = {
  cold: null,
  midway: null,
  adopt: () => loadWeb('office-scene').adopt(perturb(loadWeb('layout-build').buildLegacy)),
  poison: () => swap(true),
  'poison-midway': null,
  sizes: null,
  'poison-sizes': () => {
    const { adopt } = loadWeb('office-scene'), [a, b] = docs.map(build)
    adopt(a)
    adopt(b)
    poison(a)
  },
}[how]
if (afterLoad === undefined) throw new Error('adopt-run: how? ' + how)
// The dogs step on the lawn the bears leave them (the winter one while they are out, as stepBears last set it): the
// frames they did not, counted, so a frame that differs only there is seen too.
let office = null, offGround = 0
const { DogLogic } = loadWeb('dog-logic'), dogStep = DogLogic.step
DogLogic.step = (dogs, w, dt) => {
  const S = loadWeb('office-scene'), out = office && office.bearWorld && office.bearWorld.bears
  if (office && w.roam !== (out ? S.DOG_PLACES_WINTER : S.DOG_PLACES).roam) offGround++
  return dogStep(dogs, w, dt)
}
const each = (i, o) => {
  office = o
  if (i === MIDWAY && (how === 'midway' || how === 'poison-midway')) swap(how === 'poison-midway')
}
const n = steps ? +steps : undefined
if (how === 'sizes') {
  const out = docs.map((doc, i) => {
    offGround = 0
    const r = recordScene(scene, { afterLoad: () => loadWeb('office-scene').adopt(build(doc)), each, steps: n,
      again: i > 0 })
    return { ...r, offGround, ops }
  })
  process.stdout.write(JSON.stringify(out))
} else {
  const r = recordScene(scene, { afterLoad, each, steps: n, log: ops })
  process.stdout.write(JSON.stringify({ ...r, offGround, ops }))
}
