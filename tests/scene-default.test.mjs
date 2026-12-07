import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'
import { snapshotScene, NOT_DATA } from './scene-snapshot.mjs'

// The fixture freezes today's layout (tools/capture-scene.mjs writes it): a refactor that moves anything fails here.
const fixture = JSON.parse(readFileSync(new URL('./fixtures/scene-default.json', import.meta.url), 'utf8'))

test('the scene still has the layout the fixture froze', () => {
  assert.deepStrictEqual(snapshotScene(), fixture.exports)
})

test('every export of office-scene.js is in the fixture, skipped as a function, or listed as not data', () => {
  loadI18n('vi')
  globalThis.React ??= { createElement: () => null }
  const known = new Set([...Object.keys(fixture.exports), ...fixture.exports.skipped, ...NOT_DATA])
  assert.deepEqual(Object.keys(loadWeb('office-scene')).filter(n => !known.has(n)), [])
})
