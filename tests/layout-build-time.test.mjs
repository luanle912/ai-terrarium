// The page builds its scene from the layout at boot and again for every new layout revision
// (docs/plans/2026-11-20-island-builder-gd1-plan.md, Task 10): LayoutBuild.build(LayoutDefault.make()) stays under
// 120 ms. It takes about 50-70 ms on a laptop. A busy machine (the suite runs its files in parallel, other work on
// it) can stretch any one build, so: two builds warm the JIT up first, a batch reads the median of nine builds (a few
// slow ones do not count), and a batch over the limit is measured again, up to three batches. A build that is really
// slower than 120 ms fails all three.
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { loadWeb } from './web.mjs'

const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')

const LIMIT_MS = 120
function medianOfNine() {
  const ms = []
  for (let i = 0; i < 9; i++) {
    const t0 = performance.now()
    LayoutBuild.build(LayoutDefault.make())
    ms.push(performance.now() - t0)
  }
  return ms.sort((a, b) => a - b)[4]
}

test('building the default layout takes under 120 ms (median of nine, after two warm-up builds)', () => {
  for (let i = 0; i < 2; i++) LayoutBuild.build(LayoutDefault.make())
  const medians = []
  for (let batch = 0; batch < 3; batch++) {
    medians.push(medianOfNine())
    if (medians.at(-1) < LIMIT_MS) break
  }
  assert.ok(medians.at(-1) < LIMIT_MS, `median of nine, each batch: ${medians.map(v => v.toFixed(1)).join(', ')} ms`)
})

// The builder builds once per command (GĐ2 Task 12): with the build before it (prev) and the same land (rev.land), the
// land's generators are not run again (IslandLand.buildIsland, about half a build), and the scene is the one a build
// without prev makes. Moving one stool on the default: under 20 ms (median of nine, up to three batches).
test('a build with prev reuses the land: one stool moved builds under 20 ms, the same scene', () => {
  const { LayoutOps } = loadWeb('layout-ops')
  const base = LayoutDefault.make(),
    prev = LayoutBuild.build(base)
  const moved = n => LayoutOps.moveItems(base, ['pantry.stool.0'], n % 2 ? 1 : -1, 0)
  const again = LayoutBuild.build(moved(1), { prev })
  assert.equal(again.rev.land, prev.rev.land)
  assert.equal(again.island.pond, prev.island.pond, "the land's generated parts are prev's")
  assert.notEqual(again.island, prev.island, 'ISLAND itself is new (what the document puts on it)')
  assert.deepEqual(again.legacy, LayoutBuild.build(moved(1)).legacy, 'the same scene as a build without prev')
  for (let i = 0; i < 2; i++) LayoutBuild.build(moved(i), { prev })
  const batch = () => {
    const ms = []
    for (let i = 0; i < 9; i++) {
      const doc = moved(i),
        t0 = performance.now()
      LayoutBuild.build(doc, { prev })
      ms.push(performance.now() - t0)
    }
    return ms.sort((a, b) => a - b)[4]
  }
  const medians = []
  for (let b = 0; b < 3; b++) {
    medians.push(batch())
    if (medians.at(-1) < 20) break
  }
  assert.ok(medians.at(-1) < 20, `median of nine, each batch: ${medians.map(v => v.toFixed(1)).join(', ')} ms`)
  // a scenery item moved is a new land: generated again
  const lake = base.items.find(it => it.d === 'scenery.lake.l')
  if (lake) {
    const items = base.items.map(it => (it === lake ? { ...it, x: it.x + 1 } : it)),
      other = LayoutBuild.build({ ...base, items }, { prev })
    assert.notEqual(other.rev.land, prev.rev.land)
    assert.notEqual(other.island.pond, prev.island.pond)
  }
})
