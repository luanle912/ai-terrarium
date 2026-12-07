import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { loadWeb } from './web.mjs'
import { snapshotValue } from './scene-snapshot.mjs'
import { town } from '../tools/fixtures/town-layout.js'
import { terrain } from '../tools/fixtures/terrain-layout.js'

// The strip behind a tall wall that the dogs keep out of (GĐ5 Task 8, Q11): worked out from every wall run of the
// shell, by the formula the office's back and left walls had (web/build-wall-shade.js).
const { BuildWallShade } = loadWeb('build-wall-shade')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const fixture = JSON.parse(readFileSync(new URL('./fixtures/scene-default.json', import.meta.url), 'utf8')).exports
const NONE = { WC: { none: true } }
const cellOf = k => k.split(',').map(Number)
const sorted = set => [...set].sort()

test('an n run shades reach rows behind it, its screen columns and one either side', () => {
  const shell = { strips: [{ side: 'n', x: 2, y: 5, n: 3 }] }
  const got = BuildWallShade.of(shell, NONE, 2),
    want = new Set()
  for (let y = 3; y < 5; y++)
    for (let x = -10; x < 20; x++) if (x - y >= 2 - 5 - 1 && x - y <= 5 - 5 + 1) want.add(x + ',' + y)
  assert.deepEqual(sorted(got), sorted(want))
  assert.ok(got.has('1,4') && got.has('5,4') && got.has('0,3') && got.has('4,3'))
  assert.ok(!got.has('6,4') && !got.has('-1,4') && !got.has('2,5') && !got.has('2,2'))
})

test('a w run shades the same way, mirrored', () => {
  const shell = { strips: [{ side: 'w', x: 5, y: 2, n: 3 }] }
  const got = BuildWallShade.of(shell, NONE, 2),
    want = new Set()
  for (let x = 3; x < 5; x++)
    for (let y = -10; y < 20; y++) if (y - x >= 2 - 5 - 1 && y - x <= 5 - 5 + 1) want.add(x + ',' + y)
  assert.deepEqual(sorted(got), sorted(want))
})

test("the restroom block's back wall is an n run of its own", () => {
  const WC = { x0: 4, y0: 3, x1: 7, y1: 9 }
  const run = BuildWallShade.of({ strips: [{ side: 'n', x: 4, y: 3, n: 3 }] }, NONE, 3)
  assert.deepEqual(sorted(BuildWallShade.of({ strips: [] }, { WC }, 3)), sorted(run))
})

test("the default's dogs roam exactly as the fixture froze", () => {
  const b = LayoutBuild.build(LayoutDefault.make({ events: [] })),
    L = b.legacy
  assert.deepEqual(snapshotValue(L.DOG_ROAM), fixture.DOG_ROAM)
  assert.deepEqual(snapshotValue(L.DOG_PLACES), fixture.DOG_PLACES)
  assert.deepEqual(snapshotValue(L.DOG_ROAM_WINTER), fixture.DOG_ROAM_WINTER)
  // and the shade is today's strip behind the office's back wall (on along the restroom) and its left wall
  const shade = BuildWallShade.of(b.shell, { WC: L.WC }, L.WALL_REACH),
    today = new Set()
  for (let y = -L.WALL_REACH; y < 0; y++)
    for (let x = -10; x < 60; x++) if (x - y >= -1 && x - y <= L.BACK_X1 + 1) today.add(x + ',' + y)
  for (let x = -L.WALL_REACH; x < 0; x++)
    for (let y = -10; y < 40; y++) if (y - x >= -1 && y - x <= L.H + 1) today.add(x + ',' + y)
  // (the cells outside the office's box are today's; the runs' slack inside the box is floor, never lawn)
  const out = [...shade].filter(k => {
    const [x, y] = cellOf(k)
    return !(x >= 0 && y >= 0 && x < L.W && y < L.H)
  })
  assert.deepEqual(sorted(out), sorted(today))
})

test("a building put up mid-island keeps the dogs out of the strip behind its tall walls", () => {
  for (const doc of [town(), town('l')]) {
    const b = LayoutBuild.build(doc, { own: true }),
      L = b.legacy,
      shade = BuildWallShade.of(b.shell, { WC: L.WC }, L.WALL_REACH)
    assert.deepEqual([...L.DOG_ROAM].filter(k => shade.has(k)), [])
    // building B (box [34, -1, 40, 9)): its back wall at row -1 shades lawn the dogs used to stand on
    const behindB = [...L.LAWN_WALK_ALL].filter(k => {
      const [x, y] = cellOf(k)
      return y < -1 && y >= -1 - L.WALL_REACH && x - y >= 34 + 1 - 1 && x - y <= 40 + 1 + 1
    })
    assert.ok(behindB.length > 5, `lawn behind B (${behindB.length})`)
    for (const k of behindB) assert.ok(shade.has(k) && !L.DOG_ROAM.has(k), `${k} is behind B's back wall`)
  }
})

test('low walls and planters shade nothing', () => {
  for (const k of ['low', 'planter']) {
    const doc = town()
    doc.walls = doc.walls.map(w => ({ ...w, k }))
    const b = LayoutBuild.build(doc, { own: true }),
      L = b.legacy
    assert.equal(b.shell.strips.length, 0)
    const only = BuildWallShade.of({ strips: [] }, { WC: L.WC }, L.WALL_REACH)
    assert.deepEqual(sorted(BuildWallShade.of(b.shell, { WC: L.WC }, L.WALL_REACH)), sorted(only))
  }
})

test('working it out for the large terrain takes at most 1 ms', () => {
  const b = LayoutBuild.build(terrain('l'), { own: true }),
    blocks = { WC: b.legacy.WC },
    reach = b.legacy.WALL_REACH
  for (let i = 0; i < 20; i++) BuildWallShade.of(b.shell, blocks, reach)
  const times = []
  for (let i = 0; i < 21; i++) {
    const t = performance.now()
    BuildWallShade.of(b.shell, blocks, reach)
    times.push(performance.now() - t)
  }
  times.sort((a, b) => a - b)
  assert.ok(times[10] <= 1, `median ${times[10].toFixed(3)} ms`)
})
