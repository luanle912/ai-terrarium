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

// Twelve edits in a row, each built on the build before it (as the builder does), with the event turned on and off and
// the document the user's own or not: each is the scene a build without prev makes, whole.
test('a chain of builds with prev, events and own changing on the way, gives what builds without prev give', () => {
  const { LayoutOps } = loadWeb('layout-ops')
  const nodes = b => b.draw.nodes.map(n => [n.id, n.kind, n.x0, n.y0, n.x1, n.y1, n.z, n.host && n.host.id, n.slot])
  const items = b => b.items.map(p => [p.it, p.def.id, p.light])
  const steps = [
    [d => LayoutOps.moveItems(d, ['pantry.stool.0'], 1, 0), {}],
    [d => LayoutOps.addItem(d, { d: 'tree', x: 3, y: -4 }).doc, {}],
    [d => LayoutOps.moveItems(d, ['desk.0'], 2, -5), {}],
    [d => d, { events: ['christmas'] }],
    [d => LayoutOps.removeItems(d, ['pot.0']), { events: ['christmas'], own: true }],
    [d => LayoutOps.duplicate(d, ['pot.1'], 0, -14).doc, { own: true }],
    [d => LayoutOps.moveItems(d, ['tree.11.-12'], 1, 1), { own: true }],
    [d => LayoutOps.removeItems(d, ['bench']), {}],
    [d => LayoutOps.setItem(d, 'desk.1', { c: [2] }), { events: ['christmas'] }],
    [d => LayoutOps.moveItems(d, ['pantry.cabinet.0'], 0, 1), {}],
    [d => LayoutOps.reset(d, 'blank'), {}],
    [d => LayoutOps.reset(d, 'default'), { own: true }],
  ]
  let doc = LayoutDefault.make(),
    prev = LayoutBuild.build(doc),
    reused = 0
  for (const [i, [edit, opts]] of steps.entries()) {
    doc = edit(doc)
    const a = LayoutBuild.build(doc, { ...opts, prev }),
      b = LayoutBuild.build(doc, opts),
      at = `step ${i + 1}`
    if (a.island.pond === prev.island.pond) reused++
    assert.deepEqual(a.legacy, b.legacy, at)
    assert.deepEqual(a.island, b.island, at)
    assert.deepEqual(items(a), items(b), at)
    assert.deepEqual(a.issues, b.issues, at)
    assert.deepEqual(a.hidden, b.hidden, at)
    assert.deepEqual(a.grid.flags, b.grid.flags, at)
    assert.deepEqual(nodes(a), nodes(b), at)
    assert.deepEqual([a.seats, a.spots, a.desks, a.zones], [b.seats, b.spots, b.desks, b.zones], at)
    prev = a
  }
  assert.ok(reused >= 9, `${reused} of 12 builds took the land from prev`)
})
