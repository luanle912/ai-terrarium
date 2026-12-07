// A plain-JSON picture of every layout export of web/office-scene.js, so a refactor that moves one tile is caught
// (tests/scene-default.test.mjs compares it with tests/fixtures/scene-default.json; tools/capture-scene.mjs writes it).
import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'
import { behindWallsOf } from './behind-walls.mjs'

// Exports that are functions or interface constants (labels, palettes, themes), not layout; adopt and currentScene are
// the facade's own functions (phase 1), left out so that the frozen list of skipped functions stays as it was.
export const NOT_DATA = new Set([
  'h', 'REAL_WEATHER_EVERY_MS', 'WEATHER_LABEL', 'WEATHER_PREVIEW', 'ACT_TXT', 'DEPT_PAL', 'SIM_DEPTS', 'THEMES',
  'adopt', 'currentScene',
  // GĐ3 Task 3: the shell's ground under a point, a live binding; PA (probed below) is PG lifted by it
  'GROUND',
  // GĐ5 FW1: whether a point is on the shell's floors and the lift there (live bindings, probed through outdoors), and
  // whether the scene is the user's own
  'onFloorAt', 'floorLift', 'OWN',
])
// Functions the fixture froze in `skipped` that the facade no longer exports: addV and addH (phase 1 kept them only
// inside buildLegacy, then in web/scene-legacy.js, now gone: the walls come from the layout document), behindWalls
// (phase 2: the draw graph orders what stands behind the walls; its probe reads tests/behind-walls.mjs). Listed so
// the frozen fixture stays.
export const RETIRED = ['addH', 'addV', 'behindWalls']

// Functions are skipped (their names go to `skipped`); NaN and the infinities become strings; Set and Map keep order.
function encode(v, path, skipped, stack = []) {
  if (typeof v === 'function') { skipped.push(path); return undefined }
  if (typeof v === 'number') return Number.isFinite(v) ? v : String(v)
  if (typeof v !== 'object' || v === null) return v
  if (stack.includes(v)) { skipped.push(path + ' (cycle)'); return undefined }
  const next = [...stack, v]
  const sub = (x, at) => encode(x, path + at, skipped, next)
  if (v instanceof Set) return [...v].map((x, i) => sub(x, `[${i}]`))
  if (v instanceof Map) return [...v].map(([k, x], i) => [sub(k, `[${i}].key`), sub(x, `[${i}]`)])
  if (Array.isArray(v) || ArrayBuffer.isView(v)) return Array.from(v, (x, i) => sub(x, `[${i}]`))
  const out = {}
  for (const k of Object.keys(v)) {
    const e = encode(v[k], `${path}.${k}`, skipped, next)
    if (e !== undefined) out[k] = e
  }
  return out
}

// One value as the fixture holds it (Set and Map in their order), for tests that compare a part of a scene.
export const snapshotValue = v => encode(v, '', [])

export function snapshotScene() {
  loadI18n('vi')
  globalThis.React ??= { createElement: () => null }
  const scene = loadWeb('office-scene')
  const skipped = [], exports = {}
  for (const name of Object.keys(scene).sort()) {
    if (NOT_DATA.has(name)) continue
    const e = encode(scene[name], name, skipped)
    if (e !== undefined) exports[name] = e
  }
  // The look-up functions, as values over the island's bounding box (one cell of margin all round).
  const cells = [...scene.ISLAND.cells].map(k => k.split(',').map(Number))
  const [x0, x1] = [Math.min(...cells.map(c => c[0])) - 1, Math.max(...cells.map(c => c[0])) + 1]
  const [y0, y1] = [Math.min(...cells.map(c => c[1])) - 1, Math.max(...cells.map(c => c[1])) + 1]
  const behind = behindWallsOf(scene)
  const probes = { box: [x0, y0, x1, y1], PG: [], P: [], PA: [], zoneAt: [], behindWalls: [], outdoors: [] }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    for (const f of Object.keys(probes))
      if (f !== 'box') probes[f].push(encode((f === 'behindWalls' ? behind : scene[f])(x, y), f, skipped))
  }
  exports.probes = probes
  exports.skipped = [...new Set([...skipped, ...RETIRED])].sort()
  return exports
}
