import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'
import { snapshotScene } from './scene-snapshot.mjs'

// web/office-scene.js is a facade: its layout exports are `let` bindings that adopt(scene) reassigns, and
// buildLegacy() (web/layout-build.js) builds today's layout from the default document. Importers see an adopted scene through live bindings.
const fixture = JSON.parse(readFileSync(new URL('./fixtures/scene-default.json', import.meta.url), 'utf8'))
loadI18n('vi')
globalThis.React ??= { createElement: () => null }
const scene = loadWeb('office-scene')
const { buildLegacy } = loadWeb('layout-build')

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

test('after adopt, every key of the adopted scene is the live binding of that name (none forgotten)', () => {
  const next = buildLegacy()
  scene.adopt(next)
  const stale = Object.keys(next).filter(k => scene[k] !== next[k])
  assert.deepEqual(stale, [])
  // a Built's legacy too
  const built = { legacy: buildLegacy() }
  scene.adopt(built)
  assert.deepEqual(Object.keys(built.legacy).filter(k => scene[k] !== built.legacy[k]), [])
})

test('adopt tells SceneHooks the scene it replaced and the new one; memoScene works out again once per scene', () => {
  const { SceneHooks, memoScene } = loadWeb('scene-hooks')
  const seen = []
  SceneHooks.onBuilt((prev, next) => seen.push([prev, next]))
  let n = 0
  const count = memoScene(() => ++n)
  assert.equal(count(), 1)
  assert.equal(count(), 1)
  const before = scene.currentScene(), next = buildLegacy()
  scene.adopt(next)
  assert.deepEqual(seen, [[before, next]])
  assert.equal(SceneHooks.scene(), next)
  assert.equal(count(), 2)
  assert.equal(count(), 2)
})
