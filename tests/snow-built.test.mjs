// Winter's drifts on a user's own island (the PO's "lỗi sàn tuyết", 2026-11-24): the drifts that lie at the foot of the
// office are laid along the near sides of the scene's own floors, wherever they stand, not along a box from the
// island's origin (web/office-draw.js blockOf gave the first building's far corner as W x H from 0, 0). On a small
// island with a floor painted away from the origin, that drew a straight row of drifts across the open lawn.
import './page-env.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'

const S = loadWeb('office-scene')
const { SceneLayout } = loadWeb('scene-layout')
const { LayoutDefault } = loadWeb('layout-default')
const { SnowLogic } = loadWeb('snow-logic')
const { SkyRender } = loadWeb('sky-render')
const { SeasonLogic } = loadWeb('season-logic')
const { ClaudeOffice } = loadWeb('office')
loadWeb('office-draw')

const K = (x, y) => x + ',' + y
// The PO's draft (size s, three items) with the floors painted: a 6 x 4 block away from the origin and a pair apart.
const PO = {
  v: 1,
  size: 's',
  floors: [
    { y: 5, x: 18, n: 6, st: 'carpet-blue', lv: 0 },
    { y: 6, x: 18, n: 6, st: 'tile', lv: 0 },
    { y: 7, x: 18, n: 6, st: 'carpet-blue', lv: 0 },
    { y: 8, x: 18, n: 6, st: 'tile', lv: 0 },
    { y: 6, x: 28, n: 2, st: 'tile', lv: 0 },
  ],
  paths: [],
  cover: [],
  walls: [],
  items: [
    { id: 'i13', d: 'sign.zone', x: 22, y: 3 },
    { id: 'i18', d: 'pot', x: 24, y: 4 },
    { id: 'i19', d: 'desk', x: 27, y: 1 },
  ],
  critters: { dogs: 0, bears: 0, birds: false },
  zones: [],
  nextId: 20,
}
const FLOOR = new Set()
for (const f of PO.floors) for (let i = 0; i < f.n; i++) FLOOR.add(K(f.x + i, f.y))

// The env a winter bake of the scene is handed (ClaudeOffice rebakeIsland's light), the renderers stubbed.
function bakeEnv(doc) {
  const { built } = SceneLayout.take(doc)
  S.adopt(built.legacy)
  let env = null
  const ri = SkyRender.renderIsland, rp = SkyRender.renderProps
  SkyRender.renderIsland = (island, frame, k, e) => ((env = e), { width: 1, height: 1 })
  SkyRender.renderProps = () => []
  try {
    const look = SeasonLogic.look('winter')
    ClaudeOffice.prototype.rebakeIsland.call({ islandCache: null }, built, S.currentScene(), 1, 10, 7, 'winter', look,
      null, null, { key: 'k', imgK: 'i', lookK: 'l' })
  } finally {
    SkyRender.renderIsland = ri
    SkyRender.renderProps = rp
  }
  return { env, island: S.ISLAND }
}
const driftsOf = ({ env, island }) => SnowLogic.drifts(island, env.block.W, env.block.H, env.block.floor)

test("the PO's small island: every drift at a wall lies on the near side of a painted floor", () => {
  const b = bakeEnv(PO)
  const walls = driftsOf(b).filter(d => d.side === 'wall')
  assert.ok(walls.length > 0, 'the floors have drifts at their foot')
  for (const { x, y } of walls) {
    assert.ok(!FLOOR.has(K(x, y)), `${K(x, y)} on a floor`)
    assert.ok(FLOOR.has(K(x, y - 1)) || FLOOR.has(K(x - 1, y)), `${K(x, y)} on open lawn, by no floor`)
  }
})

test("the PO's small island: no drift on the lawn row the old box from the origin drew", () => {
  const b = bakeEnv(PO)
  // the old block: the first building's far corner (24, 9) as W x H from the origin; its row y = 9 ran from x = 0
  const stray = driftsOf(b).filter(d => d.side === 'wall' && (d.x < 18 || d.y < 5))
  assert.deepEqual(stray, [])
})

test('the default island: the drifts at the office are those of the block from the origin, as before', () => {
  const b = bakeEnv(LayoutDefault.make())
  const { W, H } = b.env.block
  assert.deepEqual([W, H], [27, 14])
  assert.deepEqual(driftsOf(b), SnowLogic.drifts(b.island, W, H))
})

test("the PO's small island: the lawn's snow ripples are left out under the floors only, not over a box of lawn", () => {
  const { drawSnowLawn } = loadWeb('island-art-snow')
  const b = bakeEnv(PO)
  // thin snow (depth 1): no drifts, and every lawn tile drawn gets 6 rectangles (two ripples, a grass tip)
  const rects = block => {
    let n = 0
    const ctx = { set fillStyle(v) {}, fillRect: () => n++ }
    drawSnowLawn({ ctx }, (x, y) => [x * 16, y * 8], c => c, c => c, b.island, block, 1)
    return n
  }
  const skipped = (rects(null) - rects(b.env.block)) / 6
  assert.equal(skipped, FLOOR.size)
})
