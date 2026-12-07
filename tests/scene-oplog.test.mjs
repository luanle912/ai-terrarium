import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

import { SCENES, sceneName, recordInWorker } from './scene-oplog.mjs'

// The fixture freezes what today's scene draws, call by call, at 6 moments with 0 and 16 simulated agents: a refactor
// of the drawing that changes anything fails here. `UPDATE_OPLOG=1 node --test tests/scene-oplog.test.mjs` writes it
// again, only when a change in the picture is meant.
const FIXTURE = new URL('./fixtures/scene-oplog.json', import.meta.url)

// Each scene in a worker of its own, four at a time.
const got = {}
const queue = [...SCENES]
await Promise.all([1, 2, 3, 4].map(async () => {
  for (let s; (s = queue.shift());) {
    const { hash, count, sky, bakes } = await recordInWorker(s)
    got[sceneName(s)] = { at: s.at, agents: s.agents, seed: s.seed, sleigh: s.sleigh, hash, count, sky, bakes }
  }
}))
const scenes = Object.fromEntries(SCENES.map(s => [sceneName(s), got[sceneName(s)]]))
if (process.env.UPDATE_OPLOG) {
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  writeFileSync(FIXTURE, JSON.stringify({ commit, scenes }, null, 1) + '\n')
}
const fixture = JSON.parse(readFileSync(FIXTURE, 'utf8'))

for (const s of SCENES) {
  const name = sceneName(s)
  test(`the scene at ${s.at} with ${s.agents} agents draws what the fixture froze`, () => {
    assert.deepStrictEqual(scenes[name], fixture.scenes[name])
  })
}

test('the fixture has no scene the test does not draw', () => {
  assert.deepEqual(Object.keys(fixture.scenes), SCENES.map(sceneName))
})
