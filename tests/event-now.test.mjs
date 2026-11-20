// The page asks eventNow() every frame (web/office.js): while neither the event nor the scene changes it returns at
// once, asking SceneLayout nothing and allocating nothing (Task 6's review; docs/plans/2026-11-20-island-builder-gd1-plan.md
// Task 7).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'

globalThis.React ??= { createElement: () => null, Component: class {} }
globalThis.document ??= {
  documentElement: {},
  addEventListener() {},
  createElement: () => ({ width: 0, height: 0, getContext: () => null }),
}
const S = loadWeb('office-scene')
const { ClaudeOffice } = loadWeb('office')
const { SceneLayout } = loadWeb('scene-layout')

test('the steady state asks nothing: the same event in the same scene', () => {
  const asked = []
  const sceneFor = SceneLayout.sceneFor
  SceneLayout.sceneFor = (...a) => (asked.push(a), sceneFor(...a))
  try {
    const XMAS = { key: 'christmas', since: 14 }
    const h = { dogs: [], moment: { event: XMAS } }
    const now = () => ClaudeOffice.prototype.eventNow.call(h)
    assert.equal(now(), XMAS)
    const n = asked.length
    assert.ok(n >= 1, 'the first call asks')
    for (let i = 0; i < 5; i++) assert.equal(now(), XMAS)
    assert.equal(asked.length, n, 'the steady state asks nothing')
    // another scene adopted (another island of the world view, a new layout): asked again
    S.adopt(SceneLayout.use(SceneLayout.doc()).legacy)
    now()
    assert.equal(asked.length, n + 1)
    // the event over: asked again, and the scene is given back without it
    h.moment = { event: null }
    assert.equal(now(), null)
    assert.equal(asked.length, n + 2)
    now()
    assert.equal(asked.length, n + 2)
  } finally {
    SceneLayout.sceneFor = sceneFor
  }
})
