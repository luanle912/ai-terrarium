// GĐ5 Task 14 (Q18): frame after frame, the furniture kit (web/decor-kit.js), the walk's list of entries
// (web/office-draw-walk.js), the people's goals (web/office-goals.js) and the people as the dogs see them
// (web/office-agents.js stepDogs, with updateAgent) allocate nothing; and nothing they do changes:
//   (a) 420 whole frames (the people moved, the dogs, then the frame drawn, on the vector path) of the default at
//       20 Jul 12:00 and of town('s'), 16 at work, walking, talking, someone asleep at their desk, someone idle at
//       their spot, a sub-agent by its parent, someone leaving (seeded before the frames, each asserted present in
//       the sampled ones); the last 180 under the heap's sampling profiler (every object: tests/draw-cull.mjs
//       drawAlloc, step, chunk, mix), 60 frames a profile (GĐ5 Task 15: 600 frames and 120 a profile took about
//       111 s; the same three profiles, half as long). One object frame after frame is 60 in every profile;
//       no site of the four modules makes that many in every one (the simulation's tick, every 250 ms, and the walk
//       to a new goal aside: not the frame's). What the engine makes as a profile starts or as it compiles again (a
//       person in a new shape: a few dozen numbers boxed in updateAgent on town('s')), and what runs only now and
//       then (a new spot, a new person's goals), lands in some profiles, or fewer: the three profiles' least is what
//       grows with the frames. Every site
//       of the four modules is counted (fix round 1: office-agents.js's all, not three of its functions)
//   (b) the seeded sequence of Math.random: everyone's place every 100 steps of 2,000, on the default and on
//       town('s'), as before the change (tests/fixtures/frame-alloc-walk.json, recorded before it; UPDATE_WALK=1
//       writes it again, only when a change in where people go is meant)
//   (c) the windows' images at dusk (GĐ5 D15): 120 frames of town('l') at the brief's 18:30 (night), across a
//       minute of dusk (17:21) and at the minutes of dusk and dawn just under 0.5 (17:16, 05:44): ≤ 12 images drawn
//       again, the walls' live lines and kept pictures in one df (Light.step), on the night's side of the scene, and
//       no window recorded in the other half of the day (fix round 1, review I2, M2, M3)
// (The default's op-log, 6 moments × 0 / 16 agents, call by call, is tests/scene-oplog.test.mjs's, unchanged.)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { PAGE, drawAlloc } from './draw-cull.mjs'
import { duskOf, walkOf } from './frame-alloc.mjs'
import { loadWeb } from './web.mjs'

const { town } = await import('../tools/fixtures/town-layout.js')
const FIXTURE = new URL('./fixtures/frame-alloc-walk.json', import.meta.url)

const FILES = '/web/(decor-kit|office-draw-walk|office-goals|office-agents)\\.js$'

// (the simulation's tick, every 250 ms, its lists and the built-ins it calls; the walk to a new goal and its cells:
// not the frame's, though with people coming and going they run in every profile)
const TICK = /^(\S+ < )?(simTick|pathTo|cellMid) office-agents\.js:/
test('(a) 420 whole frames: the kit, the walk\'s list, the goals and the dogs\' view allocate nothing', async () => {
  const FRAMES = 180, CHUNK = 60
  const runs = await Promise.all([null, town('s')].map(doc => drawAlloc({ doc, at: '2026-07-20T12:00:00', agents: 16,
    cam: { z: 1, tx: 0, ty: 0 }, frames: FRAMES, stage: PAGE, files: FILES, step: true, warm: 240,
    chunk: CHUNK, mix: true })))
  for (const [i, r] of runs.entries()) {
    const name = ['the default', "town('s')"][i]
    // (the scene the brief asks for, there in the sampled frames: counted after each profile)
    for (const k of ['leaving', 'sub', 'sleeping', 'atSpot']) assert.ok(r.mixIn[k] > 0, `${name}: ${k} ${r.mixIn[k]}`)
    const least = r.byChunk.map(([k, n]) => [k, Math.min(...n)])
    assert.deepEqual(least.filter(([k, n]) => n >= CHUNK && !TICK.test(k)), [], `${name}: allocates frame after frame`)
    // (and the trap sees: the simulation's tick, every fifth frame, makes its lists in every profile)
    assert.ok(least.some(([k, n]) => TICK.test(k) && n >= CHUNK), JSON.stringify(least))
  }
})

const STEPS = 2000, EVERY = 100
test('(b) Math.random\'s seeded sequence: everyone where they were, every 100 steps of 2,000', async () => {
  const got = {}
  const runs = await Promise.all([null, town('s')].map(doc => walkOf({ doc, steps: STEPS, every: EVERY })))
  ;[got.default, got['town-s']] = runs
  if (process.env.UPDATE_WALK) {
    const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
    writeFileSync(FIXTURE, JSON.stringify({ commit, steps: STEPS, every: EVERY, walks: got }) + '\n')
  }
  const fixture = JSON.parse(readFileSync(FIXTURE, 'utf8'))
  for (const name of ['default', 'town-s']) {
    assert.equal(got[name].length, STEPS / EVERY, name)
    assert.ok(got[name].some(([, people]) => people.length >= 15), `${name}: people about`)
    for (const [k, sample] of got[name].entries()) assert.deepEqual(sample, fixture.walks[name][k], `${name}: ${k}`)
  }
})

const { Light } = loadWeb('light')
test('(c) the windows at dusk and dawn: 120 frames of town(\'l\') draw ≤ 12 images again, the walls in one light', async t => {
  // the brief's 18:30 (night by dayFactor: dusk is 16:30 to 18:00), a minute of dusk crossed (17:21), and the
  // minutes at dusk and dawn whose df lies just under 0.5, whose nearest tenth or twentieth is day (17:16, 05:44)
  const night = await duskOf({ at: '2026-07-20T18:30:00', agents: 0 })
  assert.equal(night.df, 0)
  assert.ok(night.redraws <= 12, JSON.stringify(night))
  for (const at of ['2026-07-20T17:21:03', '2026-07-20T17:16:30', '2026-07-20T05:44:30']) {
    const r = await duskOf({ at, agents: 0 })
    t.diagnostic(`${at}: ${JSON.stringify(r)}`)
    assert.ok(r.df > 0 && r.df < 1, `${at}: at dusk or dawn, ${r.df}`)
    assert.ok(r.redraws <= 12, `${at}: ${JSON.stringify(r)}`)
    // one quantized df for the live lines and the kept pictures, on the night's side the scene keys them by
    assert.equal(r.lit, Light.step(r.df), at)
    assert.equal(r.kept, r.lit, `${at}: the kept pictures' df is the live lines'`)
    assert.equal(Light.night(r.lit), Light.night(r.df), at)
    assert.equal(r.mismatch, 0, `${at}: a window recorded in the other half of the day`)
  }
})
