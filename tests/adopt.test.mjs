import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'
import { snapshotScene } from './scene-snapshot.mjs'

// web/office-scene.js is a facade: its layout exports are `let` bindings that adopt(scene) reassigns, and
// web/scene-legacy.js builds today's layout in one function. Importers see an adopted scene through live bindings.
const fixture = JSON.parse(readFileSync(new URL('./fixtures/scene-default.json', import.meta.url), 'utf8'))
loadI18n('vi')
globalThis.React ??= { createElement: () => null }
const scene = loadWeb('office-scene')
const { buildLegacy } = loadWeb('scene-legacy')

test('buildLegacy() has exactly the data exports the fixture froze', () => {
  const data = Object.keys(fixture.exports).filter(k => k !== 'probes' && k !== 'skipped')
  assert.deepEqual(Object.keys(buildLegacy()).sort(), data.sort())
})

test('the scene adopted at load is the current one, and each build is a new one', () => {
  const cur = scene.currentScene()
  assert.equal(scene.DESKS, cur.DESKS)
  assert.equal(scene.LAWN_WALK, cur.LAWN_WALK)
  const next = buildLegacy()
  assert.notEqual(next.DESKS, cur.DESKS)
  assert.notEqual(next.LAWN_WALK, cur.LAWN_WALK)
})

test('adopting a second build of the legacy scene keeps the layout the fixture froze', () => {
  const before = scene.currentScene()
  const next = buildLegacy()
  scene.adopt(next)
  assert.equal(scene.currentScene(), next)
  assert.notEqual(scene.currentScene(), before)
  assert.equal(scene.EDGE, next.EDGE)
  assert.deepStrictEqual(snapshotScene(), fixture.exports)
})

test('another module importing DESKS sees the adopted one (live binding)', async () => {
  const url = new URL('../web/office-scene.js', import.meta.url).href
  const src = `import { DESKS, colOf } from '${url}'; export const read = () => [DESKS, colOf(0)]`
  const probe = await import('data:text/javascript,' + encodeURIComponent(src))
  const next = buildLegacy()
  const desks = next.DESKS.map(d => ({ ...d }))
  desks[0] = { ...desks[0], zone: 3 }
  scene.adopt({ ...next, DESKS: desks })
  const [seen, col] = probe.read()
  assert.equal(seen, desks)
  assert.equal(col, 3)
  // a Built carries the legacy shape under `legacy`
  const built = { legacy: buildLegacy() }
  scene.adopt(built)
  assert.equal(scene.currentScene(), built)
  assert.equal(probe.read()[0], built.legacy.DESKS)
  assert.deepStrictEqual(snapshotScene(), fixture.exports)
})
