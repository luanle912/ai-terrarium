// What the frame draws of the event in a user's own layout (GĐ2 Task 7; tests/event-user-layout.test.mjs has the
// build): the big tree among the office's sprites (web/office-draw-xmas.js xmasItems) and the cathedral's lights
// (web/office-draw-cathedral.js cathedralItems) and bake (web/office-draw.js: env.church for web/sky-island.js) only
// where the scene holds them (SceneLayout.stands); the untouched default as today.
import './page-env.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'

const S = loadWeb('office-scene')
const { SceneLayout } = loadWeb('scene-layout')
const { LayoutDefault } = loadWeb('layout-default')
const { EventLogic } = loadWeb('event-logic')
const { Theme } = loadWeb('theme')
const { ClaudeOffice } = loadWeb('office')
loadWeb('office-draw-xmas')
loadWeb('office-draw-cathedral')

const XMAS = Theme.resolve({ season: 'winter', holiday: null, event: { key: 'christmas', since: 0 }, key: 'u-x' })
const host = { env: { reduced: false }, cathedralItems: ClaudeOffice.prototype.cathedralItems }
// what one frame's xmasItems pushes for the big tree and the landmark
function drawn() {
  const items = []
  ClaudeOffice.prototype.xmasItems.call(host, { ctx: {}, t: 1, df: 1, look: XMAS }, items)
  return { tree: items.some(i => i.node === EventLogic.TREE_AT), cathedral: items.some(i => i.host && i.host.lady) }
}
const show = doc => {
  const { built } = SceneLayout.take(doc)
  const next = SceneLayout.sceneFor(built.legacy, ['christmas'])
  S.adopt(next || built.legacy)
  return S.currentScene()
}

test('the look has the big tree and the cathedral', () => {
  assert.ok(XMAS.extras.has('tree.big') && XMAS.extras.has('cathedral'))
})

test('the untouched default (layout null) at Christmas: both drawn, as today', () => {
  const L = show(null)
  assert.deepEqual(drawn(), { tree: true, cathedral: true })
  assert.equal(SceneLayout.stands(L, 'block.church'), true, 'the bake paints the cathedral')
})

test("a user's own layout with no event item at Christmas: neither drawn, nor baked", () => {
  const L = show(LayoutDefault.make())
  assert.equal(L.own, true)
  assert.deepEqual(drawn(), { tree: false, cathedral: false })
  assert.equal(SceneLayout.stands(L, 'block.church'), false)
})

test("a user's own layout holding them at Christmas: both drawn", () => {
  show(LayoutDefault.make({ events: ['christmas'] }))
  assert.deepEqual(drawn(), { tree: true, cathedral: true })
  // and back to the default
  show(null)
  SceneLayout.sceneFor(S.currentScene(), [])
})
