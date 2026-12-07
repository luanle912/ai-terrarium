// The seasons' still pieces on a user's own island (GĐ5 FW1, audit-default-leaks H3, M1; QA B1, B8): spring's extra
// flowers keep off the scene's own floors and items, wherever they stand, not a box from the island's origin
// (web/office-draw.js blockOf gave the first building's far corner as W x H from 0, 0); a flower bed placed in winter
// shows, as buds under snow. Winter's snowmen: none laid by the game on the user's own island since R6 (the items
// placed are its snowmen). The untouched default draws as before.
import './page-env.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { town } from '../tools/fixtures/town-layout.js'

const S = loadWeb('office-scene')
const { SceneLayout } = loadWeb('scene-layout')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutBuild } = loadWeb('layout-build')
const { SkyRender } = loadWeb('sky-render')
const { SeasonLogic } = loadWeb('season-logic')
const { SeasonIsland } = loadWeb('season-island')
const { ClaudeOffice } = loadWeb('office')
const { Catalog } = loadWeb('catalog')
const Art = loadWeb('island-art-season')
const Sky = loadWeb('sky-island')
loadWeb('office-draw')

const K = (x, y) => x + ',' + y
const rows = (x0, y0, x1, y1, st, lv) => Array.from({ length: y1 - y0 }, (_, i) => ({ y: y0 + i, x: x0, n: x1 - x0, st, lv }))
// The eye-check island: size s, a walled flat building away from the origin with a door, a raised floor apart, items
// on and off the floors, a flower bed.
const PO = {
  v: 1,
  size: 's',
  floors: [...rows(18, 5, 24, 9, 'tile', 0), ...rows(26, 0, 30, 3, 'wood-light', 1)].sort((a, b) => a.y - b.y || a.x - b.x),
  paths: [],
  cover: [12, 13, 14, 15].flatMap(x => [10, 11, 12].map(y => ({ x, y, k: 'flower' }))),
  walls: [
    { e: '18,5,n', n: 6, k: 'wall', st: 'white' },
    { e: '18,5,w', n: 4, k: 'wall', st: 'white' },
    { e: '24,5,w', n: 4, k: 'wall', st: 'white' },
    { e: '18,9,n', n: 2, k: 'wall', st: 'white' },
    { e: '20,9,n', n: 1, k: 'wall', st: 'white', open: 'door' },
    { e: '21,9,n', n: 3, k: 'wall', st: 'white' },
  ],
  items: [
    { id: 'i1', d: 'door.plain', at: '20,9,n' },
    { id: 'i13', d: 'sign.zone', x: 22, y: 3 },
    { id: 'i18', d: 'pot', x: 24, y: 4 },
    { id: 'i19', d: 'desk', x: 27, y: 1 },
    { id: 'i20', d: 'desk', x: 19, y: 6 },
    { id: 'i21', d: 'pot', x: 22, y: 7 },
  ],
  critters: { dogs: 2, bears: 0, birds: false },
  zones: [],
  nextId: 30,
}

// The env a bake of the scene in `season` is handed (ClaudeOffice rebakeIsland's light), the renderers stubbed.
function bakeEnv(doc, season = 'winter', own = true) {
  const built = own ? SceneLayout.take(doc).built : LayoutBuild.build(LayoutDefault.make())
  S.adopt(built.legacy)
  let env = null
  const ri = SkyRender.renderIsland, rp = SkyRender.renderProps
  SkyRender.renderIsland = (island, frame, k, e) => ((env = e), { width: 1, height: 1 })
  SkyRender.renderProps = () => []
  try {
    ClaudeOffice.prototype.rebakeIsland.call({ islandCache: null }, built, S.currentScene(), 1, 10, 7, season,
      SeasonLogic.look(season), null, null, { key: 'k', imgK: 'i', lookK: 'l' })
  } finally {
    SkyRender.renderIsland = ri
    SkyRender.renderProps = rp
  }
  return { env, island: S.ISLAND, built }
}
const floorOf = built => {
  const out = new Set(), { x0, y0, w } = built.grid
  built.shell.level.forEach((l, i) => l >= 0 && out.add(K(x0 + (i % w), y0 + Math.floor(i / w))))
  return out
}
const itemCells = built => {
  const out = new Set()
  for (const { it, def } of built.items)
    if (!it.hide && !it.at) for (const [dx, dy] of Catalog.footprint(def, it.f).cells) out.add(K(it.x + dx, it.y + dy))
  return out
}
const near = (set, x, y, r = 1) => {
  for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (set.has(K(x + a, y + b))) return true
  return false
}

// R6 (PO 2026-11-25): the snowmen of the user's own island are the items placed (event.snowman, tests/snowman-item);
// the game lays none by itself, wherever its floors stand, on a blank island and round a flower bed alike
for (const [name, doc] of [['eye-check s', PO], ['town s', town('s')], ['town m', town('m')], ['town l', town('l')],
  ['blank s', LayoutDefault.blank('s')]])
  test(`H3, R6 ${name}: no snowman laid by the game on the user's own island in winter`, () => {
    const { env, island } = bakeEnv(doc)
    assert.equal(env.block.own, true)
    assert.deepEqual(Sky.snowmenOf(island, env.block), [])
  })

test('H3 the default island: the snowmen are those of the block from the origin, as before', () => {
  const { env, island } = bakeEnv(null, 'winter', false)
  assert.equal(env.block.own, false)
  assert.deepEqual(Sky.snowmenOf(island, env.block), SeasonIsland.snowmanTiles(island, 27, 14))
})

for (const [name, doc] of [['eye-check s', PO], ['town s', town('s')], ['town m', town('m')], ['town l', town('l')]])
  test(`M1 ${name}: spring's extra flowers never lie on a floor or beside one`, () => {
    const { env, island, built } = bakeEnv(doc, 'spring')
    const floor = floorOf(built)
    let n = 0, on = 0
    const ctx = { set fillStyle(v) {}, fillRect: () => n++ }
    // P as the bake's grid: one px a tile, so a drawn rect's cell is its px
    Art.drawSeasonFlowers(ctx, (x, y) => [x, y], c => c, island, env.block.W, env.block.H, SeasonLogic.look('spring'),
      env.block.own ? env.block.floor : null)
    const cells = Art.seasonFlowerCells(island, env.block.W, env.block.H, SeasonLogic.look('spring'), env.block.floor)
    for (const [x, y] of cells) if (near(floor, x, y)) on++
    assert.ok(n > 0 && cells.length > 0)
    assert.equal(on, 0)
  })

test('M1 the bake hands the user own floors to the spring flowers', () => {
  // renderIsland draws them through drawSeasonFlowers with env.block.floor on the user's own island
  assert.match(Sky.renderIsland.toString(), /drawSeasonFlowers\([^)]*own \? env\.block\.floor : null\)/)
})

test('M1 the default island: spring flowers as before (the block from the origin)', () => {
  const { env, island } = bakeEnv(null, 'spring', false)
  const look = SeasonLogic.look('spring')
  assert.deepEqual(Art.seasonFlowerCells(island, 27, 14, look), Art.seasonFlowerCells(island, env.block.W, env.block.H, look))
  assert.ok(Art.seasonFlowerCells(island, 27, 14, look).length > 0)
})

// One flower drawn by drawLawnFlower: the rects it fills.
const rectsOf = (d, look, own, depth) => {
  const out = []
  let fill = null
  const ctx = { set fillStyle(v) { fill = v }, fillRect: (x, y, w, h) => out.push([fill, x, y, w, h]) }
  const drew = Art.drawLawnFlower(ctx, (x, y) => [x * 16, y * 8], c => c, d, look, own, depth, c => 'snow:' + c)
  return { drew, out }
}

test("B8 the user's own flower bed shows in winter: every flower as a bud under a cap of snow", () => {
  const { island } = bakeEnv(PO)
  const bed = island.decor.filter(d => d.kind === 'flower' && d.x >= 12 && d.x <= 15 && d.y >= 10 && d.y <= 12)
  assert.equal(bed.length, 12)
  for (const d of bed) {
    const { drew, out } = rectsOf(d, SeasonLogic.look('winter'), true, 2)
    assert.equal(drew, 'bud')
    assert.ok(out.some(r => String(r[0]).startsWith('snow:')), 'a cap of snow')
  }
})

test('B8 the default island: winter hides its flowers as before; summer draws them as before', () => {
  const d = { kind: 'flower', x: 3, y: 4 }
  assert.deepEqual(rectsOf(d, SeasonLogic.look('winter'), false, 2), { drew: null, out: [] })
  const s = rectsOf(d, SeasonLogic.look('summer'), false, 0)
  assert.equal(s.drew, 'flower')
  assert.deepEqual(s.out, [[['#ffd166', '#ff8fab', '#ffffff'][(3 + 4 + 99) % 3], 56, 35, 1, 1]])
})

test('B8 the bake draws the lawn flowers through drawLawnFlower, with the scene own flag', () => {
  assert.match(Sky.renderIsland.toString(), /drawLawnFlower\(ctx, P, C, d, look, own, depth, S\)/)
})

// FW1 review 5 (a snowman beside the user's flower bed): none is laid on the user's own island since R6
test('FW1 review 5, R6: a flower bed on the user\'s island, in winter: no snowman laid by it', () => {
  const cover = [...PO.cover, { x: 16, y: 10, k: 'flower' }]
  const { env, island } = bakeEnv({ ...PO, cover })
  assert.ok(island.decor.filter(d => d.kind === 'flower').length > PO.cover.length)
  assert.deepEqual(Sky.snowmenOf(island, env.block), [])
})
