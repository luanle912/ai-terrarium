// A layout with one idle spot fewer adopted while someone idles at the last spot (whole-branch review of the island
// builder, phase 1): idle spots are numbered again on each build, so an index held from the earlier layout may point
// past the end. layoutAdopted (web/office-goals.js) lets go of it and the person picks again: the page neither throws
// nor stops. The bench removed, 300 steps and a draw.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { SEED } from './scene-oplog.mjs'

const run = promisify(execFile)
const RUNNER = new URL('./fixtures/idle-run.mjs', import.meta.url).pathname
const env = { ...process.env }
delete env.TERRARIUM_SCENE_INJECT

for (const at of ['2026-07-20T12:00:00', '2026-12-20T21:00:00'])
  test(`${at}: the bench removed while someone idles at the last spot: no throw, every spot index valid`, async () => {
    const scene = { at, agents: 16, seed: SEED, sleigh: false }
    const { stdout } = await run(process.execPath, [RUNNER, JSON.stringify(scene)], { env, maxBuffer: 1 << 26 })
    const r = JSON.parse(stdout)
    assert.equal(r.after, r.before - 1, 'one idle spot fewer')
    assert.equal(r.held, r.before - 1, 'someone held the last spot')
    for (const i of r.spots) assert.ok(i == null || (i >= 0 && i < r.after), String(i))
    assert.deepEqual(r.warned, [])
  })
