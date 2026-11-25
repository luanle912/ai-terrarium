// GĐ5 Task 14 (Q18): frame after frame, the furniture kit (web/decor-kit.js), the walk's list of entries
// (web/office-draw-walk.js), the people's goals (web/office-goals.js) and the people as the dogs see them
// (web/office-agents.js stepDogs, with updateAgent) allocate nothing; and nothing they do changes:
//   (a) 600 whole frames (the people moved, the dogs, then the frame drawn, on the vector path) of the default at
//       20 Jul 12:00, 16 at work, walking, idle at their spots, one gone off the island, and of town('s'), the last
//       120 under the heap's sampling profiler (every object: tests/draw-cull.mjs drawAlloc, step; the profile of
//       every object over more frames takes minutes): no site in those modules makes an object frame after frame,
//       one a frame being 120 or more; under 60 a site is what the engine makes as it compiles again (people come
//       and go in many shapes: on town('s') updateAgent and its walk are optimized again a few times, a few dozen
//       objects, seen with --trace-deopt), or a pool grown once. What runs only when something changes is
//       left out, not frame after frame: the walk to a new goal (office-agents.js pathTo), and in office-goals.js a
//       person's kept goals (goalsOf, place: once a person), a goal's name (keyOf: their place by a desk changed), a
//       way out's goal (fateOf: a fate picked), a new idle spot (idlePick)
//   (b) the seeded sequence of Math.random: everyone's place every 100 steps of 2,000, on the default and on
//       town('s'), as before the change (tests/fixtures/frame-alloc-walk.json, recorded before it; UPDATE_WALK=1
//       writes it again, only when a change in where people go is meant)
//   (c) the windows' images at dusk (GĐ5 D15): 120 frames of town('l') at 18:30, and across a minute of the dusk
//       (17:21, when the daylight steps a minute on), draw ≤ 12 images again
// (The default's op-log, 6 moments × 0 / 16 agents, call by call, is tests/scene-oplog.test.mjs's, unchanged.)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { PAGE, drawAlloc } from './draw-cull.mjs'
import { duskOf, walkOf } from './frame-alloc.mjs'

const { town } = await import('../tools/fixtures/town-layout.js')
const FIXTURE = new URL('./fixtures/frame-alloc-walk.json', import.meta.url)

const FILES = '/web/(decor-kit|office-draw-walk|office-goals|office-agents)\\.js$'
// (office-agents.js: what the frame runs there, stepDogs and updateAgent with its walk, and the built-ins they call)
const FRAME = /^(\S+ < )?(stepDogs|updateAgent|walkAlong) office-agents\.js:/
const ONCE = /^(\S+ < )?(goalsOf|place|keyOf|fateOf|idlePick) office-goals\.js:/
const counted = ([k]) => (!/office-agents\.js:/.test(k) || FRAME.test(k)) && !ONCE.test(k)

test('(a) 600 whole frames: the kit, the walk\'s list, the goals and the dogs\' view allocate nothing', async () => {
  const FRAMES = 120
  const runs = await Promise.all([null, town('s')].map(doc => drawAlloc({ doc, at: '2026-07-20T12:00:00', agents: 16,
    cam: { z: 1, tx: 0, ty: 0 }, frames: FRAMES, stage: PAGE, files: FILES, step: true, warm: 600 - FRAMES })))
  for (const [i, r] of runs.entries()) {
    const name = ['the default', "town('s')"][i]
    const often = r.sites.filter(counted).filter(([, n]) => n >= FRAMES / 2)
    assert.deepEqual(often, [], `${name}: allocates frame after frame`)
    // (and the trap sees: the simulation's tick, every 250 ms, makes its lists)
    assert.ok(r.sites.some(([k]) => /simTick office-agents\.js/.test(k)), `${name}: ${JSON.stringify(r.sites)}`)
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

test('(c) the windows at dusk: 120 frames of town(\'l\') draw ≤ 12 images again', async t => {
  for (const at of ['2026-07-20T18:30:00', '2026-07-20T17:21:03', '2026-12-20T17:21:03']) {
    const r = await duskOf({ at, agents: 0 })
    t.diagnostic(`${at}: ${JSON.stringify(r)}`)
    assert.ok(r.redraws <= 12, `${at}: ${JSON.stringify(r)}`)
  }
})
