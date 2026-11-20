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
