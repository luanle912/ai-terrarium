// A layout with fewer desks than people seated (docs/plans/2026-11-20-island-builder-gd1-plan.md, Task 9 review):
// clean() has no desk rule, so a hand-edited file with desks removed is adopted. Nobody may keep a desk index the
// layout no longer has: the page must neither throw nor stop. 16 people at 16 desks, the layout cut to 10 desks,
// 300 steps and a draw. Since GĐ2 Task 5 the six without a desk stand and work (web/office-rebuilt.js): nobody is
// sent away for want of a desk.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { SEED } from './scene-oplog.mjs'

const run = promisify(execFile)
const RUNNER = new URL('./fixtures/desks-run.mjs', import.meta.url).pathname
const env = { ...process.env }
delete env.TERRARIUM_SCENE_INJECT

for (const at of ['2026-07-20T12:00:00', '2026-12-20T21:00:00'])
  test(`${at}: 16 people, the layout cut to 10 desks: no throw, every desk index valid or none`, async () => {
    const scene = { at, agents: 16, seed: SEED, sleigh: false }
    const { stdout } = await run(process.execPath, [RUNNER, JSON.stringify(scene)], { env, maxBuffer: 1 << 26 })
    const r = JSON.parse(stdout)
    assert.equal(r.desks, 10)
    assert.ok(r.before.filter(a => a.desk >= 10 && (a.seated || a.sleeping)).length >= 4, 'people sat at the cut desks')
    assert.ok(r.before.some(a => a.sleeping && a.desk >= 10), 'someone slept at one')
    for (const a of r.after) {
      assert.ok(a.desk === -1 || (a.desk >= 0 && a.desk < r.desks), JSON.stringify(a))
      if (a.desk === -1 && !a.parent) assert.ok(!a.leaving && !a.gone, 'no desk: stands and works ' + JSON.stringify(a))
      assert.notEqual(a.why, 'no-desk', JSON.stringify(a))
    }
    assert.equal(r.after.filter(a => !a.parent && a.desk === -1).length, 6, 'the six from the cut desks stand')
    assert.deepEqual(r.warned, [])
  })
