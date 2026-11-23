import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { loadWeb, moduleGraph } from './web.mjs'
import { loadSkyLogic } from './load-sky-logic.mjs'
import { buildLegacy } from '../web/layout-build.js'

const { LayoutFrame } = loadWeb('layout-frame')
const { IslandLand } = loadWeb('island-land')
const SkyLogic = loadSkyLogic()
const fixture = JSON.parse(readFileSync(new URL('./fixtures/scene-default.json', import.meta.url), 'utf8')).exports
const W = 27, H = 14
const PINNED = { LW: 1104, LH: 931, OX: 368, OY: 202 }

test('the medium frame is the pinned one and the fixture\'s', () => {
  const m = LayoutFrame.of('m')
  assert.deepEqual({ LW: m.LW, LH: m.LH, OX: m.OX, OY: m.OY }, PINNED)
  for (const k of ['LW', 'LH', 'OX', 'OY', 'FH']) assert.equal(m[k], fixture[k], k)
  assert.deepEqual(LayoutFrame.M, m)
})

test('the medium frame equals what sceneFrame works out for the default island', () => {
  const island = IslandLand.buildIsland({ W, H })
  const f = SkyLogic.sceneFrame(island, { W, H, TW: 16, TH: 8, WALL: 56 + 8, pad: 16 })
  assert.deepEqual(LayoutFrame.of('m'), f)
})

test('the frame is a fresh copy each time and the constant is frozen', () => {
  assert.notEqual(LayoutFrame.of('m'), LayoutFrame.of('m'))
  assert.ok(Object.isFrozen(LayoutFrame.M))
  LayoutFrame.of('m').LW = 1
  assert.equal(LayoutFrame.of('m').LW, PINNED.LW)
})

// GĐ4a Task 2: the small and large frames are there (tests/layout-sizes.test.mjs works them out again from the land)
test('sizes s and l have frames of their own, smaller and larger; another size has none', () => {
  const s = LayoutFrame.of('s'), m = LayoutFrame.of('m'), l = LayoutFrame.of('l')
  for (const k of ['LW', 'LH', 'FH']) assert.ok(s[k] < m[k] && m[k] < l[k], k)
  assert.deepEqual(s, { LW: 864, LH: 771, OX: 240, OY: 122, FH: 674 })
  assert.deepEqual(l, { LW: 1360, LH: 1150, OX: 496, OY: 298, FH: 1026 })
  assert.throws(() => LayoutFrame.of('xl'), /unknown/)
})

test('fits tells whether a drawn box lies inside the frame', () => {
  const f = LayoutFrame.of('m')
  assert.equal(LayoutFrame.fits(f, { x0: 0, y0: 0, x1: f.LW, y1: f.LH }), true)
  assert.equal(LayoutFrame.fits(f, { x0: 10, y0: 10, x1: 20, y1: 20 }), true)
  assert.equal(LayoutFrame.fits(f, { x0: -1, y0: 0, x1: 5, y1: 5 }), false)
  assert.equal(LayoutFrame.fits(f, { x0: 0, y0: -1, x1: 5, y1: 5 }), false)
  assert.equal(LayoutFrame.fits(f, { x0: 0, y0: 0, x1: f.LW + 1, y1: 5 }), false)
  assert.equal(LayoutFrame.fits(f, { x0: 0, y0: 0, x1: 5, y1: f.LH + 1 }), false)
})

test('the built scene takes its frame from the island size, wherever a tree stands', () => {
  const base = buildLegacy()
  for (const k of ['LW', 'LH', 'OX', 'OY', 'FH']) assert.equal(base[k], fixture[k], k)
  // a tree far beyond the back edge, at (-30, -30): sceneFrame keeps room for its top, so it must grow the canvas
  // (perturb.mjs's own back-edge tree does not: the mountain already sets the top there)
  const withTree = isl => ({ ...isl, decor: [...isl.decor, { x: -30, y: -30, kind: 'tree' }] })
  const FRAME = { W, H, TW: 16, TH: 8, WALL: 56 + 8, pad: 16 }
  const old = SkyLogic.sceneFrame(withTree(IslandLand.buildIsland({ W, H })), FRAME)
  assert.notDeepEqual(old, LayoutFrame.of('m'), 'the tree must move sceneFrame, or this test proves nothing')
  const moved = buildLegacy({ island: withTree })
  for (const k of ['LW', 'LH', 'OX', 'OY', 'FH']) assert.equal(moved[k], LayoutFrame.of('m')[k], k)
})

test('the module is in the page\'s module graph and imports nothing from the scene', () => {
  assert.ok(moduleGraph().includes('layout-frame'))
  assert.ok(!/office-scene/.test(readFileSync(new URL('../web/layout-frame.js', import.meta.url), 'utf8')))
})
