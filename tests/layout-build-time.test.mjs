// The page builds its scene from the layout at boot and again for every new layout revision
// (docs/plans/2026-11-20-island-builder-gd1-plan.md, Task 10): LayoutBuild.build(LayoutDefault.make()) stays under
// 120 ms. It takes about 50-70 ms on a laptop; to keep a busy machine (the suite runs files in parallel) from failing
// it, two builds warm the JIT up first and the test reads the median of nine, so a few slow runs do not count.
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { loadWeb } from './web.mjs'

const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')

test('building the default layout takes under 120 ms (median of nine, after two warm-up builds)', () => {
  for (let i = 0; i < 2; i++) LayoutBuild.build(LayoutDefault.make())
  const ms = []
  for (let i = 0; i < 9; i++) {
    const t0 = performance.now()
    LayoutBuild.build(LayoutDefault.make())
    ms.push(performance.now() - t0)
  }
  ms.sort((a, b) => a - b)
  assert.ok(ms[4] < 120, `median ${ms[4].toFixed(1)} ms (all: ${ms.map(v => v.toFixed(1)).join(', ')})`)
})
