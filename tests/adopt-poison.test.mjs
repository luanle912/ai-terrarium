// Nothing holds on to a scene once another is adopted (docs/specs/2026-11-20-island-builder-design.md §5.3, the
// poison test). Today's layout is built twice: the page loads with the first, the second is adopted, and every Set,
// Map and Array of the first is emptied and frozen (a Set's or Map's add / set / delete / clear throw), every plain
// object frozen but not emptied (its keys stay readable; what they hold is poisoned in turn). Then 600 steps and a
// draw (tests/fixtures/adopt-run.mjs): nothing may throw, and the record must be the one of a run that never swapped.
// A module (or an office, an agent, a critter) still reading the first scene's lists reads nothing, one still writing
// to it throws. The swap is made twice over: right after load, before the office is made, and halfway
// through the steps, with the office, its agents, dogs, critters and bears already about. What this cannot see, a
// value copied out of the scene (a number, a list of new objects), the differential test sees
// (tests/adopt-diff.test.mjs).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

import { SEED } from './scene-oplog.mjs'

const run = promisify(execFile)
const RUNNER = new URL('./fixtures/adopt-run.mjs', import.meta.url).pathname
const STEPS = 600
// Summer, the Christmas event (its critters, tree and cathedral) and January (the polar bears out).
const AT = ['2026-07-20T12:00:00', '2026-12-20T21:00:00', '2027-01-20T12:00:00']
const HOWS = ['cold', 'poison', 'poison-midway']

const env = { ...process.env }
delete env.TERRARIUM_SCENE_INJECT
async function record(how, at) {
  const scene = { at, agents: 16, seed: SEED, sleigh: false }
  try {
    const { stdout } = await run(process.execPath, [RUNNER, how, JSON.stringify(scene), String(STEPS)],
      { env, maxBuffer: 1 << 30 })
    return JSON.parse(stdout)
  } catch (e) {
    return { threw: String(e.stderr || e.message).split('\n').filter(l => /Error|^\s+at /.test(l)).slice(0, 8) }
  }
}
const results = await Promise.all(AT.map(at => Promise.all(HOWS.map(how => record(how, at)))))

AT.forEach((at, i) => {
  const [cold, ...poisoned] = results[i]
  test(`the run at ${at} never swapping draws without throwing`, () =>
    assert.equal(cold.threw, undefined, (cold.threw || []).join('\n')))
  HOWS.slice(1).forEach((how, j) => {
    const when = how === 'poison' ? 'right after load' : 'halfway through'
    test(`with today's scene swapped ${when} and the old one poisoned, ${at} draws as if it never was`, () => {
      assert.equal(poisoned[j].threw, undefined, 'it threw:\n' + (poisoned[j].threw || []).join('\n'))
      assert.deepStrictEqual(poisoned[j], cold)
    })
  })
})
