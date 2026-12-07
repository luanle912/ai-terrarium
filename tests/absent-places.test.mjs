// GĐ2 Task 10 fix round 1 (controller ruling): the user's own island may lack its bench, its smoking corner or its
// igloo. The build then builds without that place (no stand-in from the land), and the island lives on: agents go
// idle all over it (every 100 steps every agent is sent idle), the dogs and, in winter, the bears about, for 2,000
// steps (100 s), with no throw and nobody standing still on a route; the act of the missing place never happens, the
// others do. tests/absent-places.mjs runs each island in a worker of its own.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { run } from './absent-places.mjs'

const { LayoutDefault } = loadWeb('layout-default')
const D = LayoutDefault.make()
const without = d => ({ ...D, items: D.items.filter(it => it.d !== d) })
const SUMMER = '2026-07-20T12:00:00',
  WINTER = '2027-01-15T12:00:00'
const STEPS = 2000

for (const [name, d, act] of [
  ['bench', 'bench', 'bench'],
  ['smoking corner', 'block.smoking', 'smoke'],
  ['igloo', 'igloo', null],
])
  test(`an island without its ${name}: agents, dogs and bears live on, summer and winter`, async () => {
    const [all, summer, winter] = await Promise.all([
      run(D, WINTER, { steps: STEPS }),
      run(without(d), SUMMER, { steps: STEPS }),
      run(without(d), WINTER, { steps: STEPS }),
    ])
    for (const r of [summer, winter]) {
      assert.ok(r.count > 10000, 'drawn')
      assert.ok(r.longest <= 20, `someone stood still on a route for ${r.longest} steps`)
      assert.equal(r.dogs, 3)
      for (const a of ['coffee', 'wc', ...(act === 'bench' ? ['smoke'] : ['bench'])]) assert.ok(r.acts.includes(a), a)
      if (act) assert.ok(!r.acts.includes(act), `${act} with no ${name}`)
    }
    if (act) assert.ok(all.acts.includes(act), `${act} on the default island`)
    assert.equal(all.bears, 2, 'the bears are out in winter')
    assert.equal(winter.bears, d === 'igloo' ? 0 : 2)
  })
