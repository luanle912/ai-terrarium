// GĐ5 fix wave FW3 (.superpowers/sdd/2026-11-24-island-builder-gd5-plan/po-fixwave.md, "## FW3"): the people.
//   B3  a leaver whose exitAt names a door walks out of it first (to its outer cell), then on to the fate's spot: the
//       walk never leaves by a building's open side while a door is nearer. One with no door (the dock) as before.
//   B4  places to stand never on a doorway's cells (a door's inner or outer cell); one person a cell; one bubble a
//       standing group at a time.
// The office cases run in a process of their own each (tests/fixtures/exits-run.mjs).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const exec = promisify(execFile)
const RUNNER = new URL('./fixtures/exits-run.mjs', import.meta.url).pathname
const env = { ...process.env }
delete env.TERRARIUM_SCENE_INJECT
async function run(opts) {
  const { stdout } = await exec(process.execPath, [RUNNER, JSON.stringify(opts)], { env, maxBuffer: 1 << 26 })
  return JSON.parse(stdout)
}
const cellOf = p => [Math.floor(p[0]), Math.floor(p[1])]
const same = (a, b) => a[0] === b[0] && a[1] === b[1]

test('B3: standing by door 0 inside, a lawn fate: out of door 0 first (its outer cell within 3 steps), then never ' +
  'back on the building\'s floor', async () => {
  for (const fate of ['rocket', 'balloon', 'ufo']) {
    const r = await run({ kase: 'via', doc: 'b3', at: [0.7, -4.3], fate })
    assert.equal(r.exitAt.door, 0, fate)
    assert.equal(r.goal, 'fate', fate)
    const d = r.doors[0], cells = r.path.map(cellOf)
    const k = cells.findIndex(c => same(c, d.outer))
    assert.ok(k >= 0 && k <= 3, `${fate}: the door's outer cell at step ${k} of ${JSON.stringify(cells.slice(0, 8))}`)
    for (let i = k + 1; i < r.bld.length; i++)
      assert.notEqual(r.bld[i], d.bld, `${fate}: back on the floor at ${JSON.stringify(r.path[i])}`)
  }
})

test('B3: the door itself (exit) goes to the door as before; a fate along the way stays on the way', async () => {
  const r = await run({ kase: 'via', doc: 'b3', at: [0.7, -4.3], fate: 'exit' })
  assert.equal(r.goal, 'exit')
  assert.deepEqual(cellOf(r.path[r.path.length - 2] || r.path[0]), r.exitAt.tile)
  const w = await run({ kase: 'via', doc: 'b3', at: [10.5, 10.5], fate: 'hole' })
  assert.equal(w.goal, 'fate')
  // (a spot on the way to the door, inside: no door first)
  assert.ok(w.bld.every(b => b === w.doors[0].bld), JSON.stringify(w.path))
})

test('B3: no door reached (blank(\'s\'), the dock): a lawn fate walks straight to its spot as before', async () => {
  const r = await run({ kase: 'via', doc: 'blank-s', at: [10.5, 8.5], fate: 'rocket' })
  assert.equal(r.exitAt.door, -1)
  assert.equal(r.goal, 'fate')
  assert.ok(r.path.length > 0)
})
