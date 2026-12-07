// Adopting a layout at runtime draws what loading it cold draws (docs/specs/2026-11-20-island-builder-design.md
// §5.3, the differential). Process A loads every module with today's layout, then adopts the perturbed one
// (tests/fixtures/perturb.mjs: desks moved and added up to 32, the door moved, a tree at the island's back edge) and
// records the scene; process B is handed the perturbed layout before any module that reads the scene loads
// (TERRARIUM_SCENE_INJECT) and records it. Whatever differs is something a module worked out from the layout it loaded
// with and kept: a copy taken at load, or a number written in for today's layout.
// And midway: a second build of today's layout adopted halfway through the steps, once the office, its agents, dogs,
// critters and bears are made, draws what never adopting draws (what an office keeps per scene follows the new one).
// Both compare the whole record (tests/fixtures/adopt-run.mjs): the scene, the sky, the bakes, and the frames the dogs
// stepped on a lawn other than the one the bears leave them.
// And the sizes (GĐ4a Task 5): the modules loaded once, then the small blank island, the large town and today's layout
// adopted in turn, each drawn on an office of its own, draws what a process handed that layout before it loads draws.
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

import { loadWeb } from './web.mjs'
import { perturb } from './fixtures/perturb.mjs'
import { SEED, sceneName } from './scene-oplog.mjs'
import { town } from '../tools/fixtures/town-layout.js'

const run = promisify(execFile)
const RUNNER = new URL('./fixtures/adopt-run.mjs', import.meta.url).pathname
// A summer noon and a December night (the Christmas event, the bears out, snow), with 16 and 32 agents.
const SCENES = ['2026-07-20T12:00:00', '2026-12-20T21:00:00'].flatMap(at =>
  [16, 32].map(agents => ({ at, agents, seed: SEED, sleigh: false })))
// Midway: summer, the Christmas event (its tree and cathedral take cells off the lawn) and January (the bears out).
const MIDWAY = ['2026-07-20T12:00:00', '2026-12-20T21:00:00', '2027-01-20T12:00:00'].map(at =>
  ({ at, agents: 16, seed: SEED, sleigh: false }))

const { SceneWire } = loadWeb('scene-wire')
const dir = mkdtempSync(join(tmpdir(), 'terrarium-adopt-'))
const INJECT = join(dir, 'scene.json')
writeFileSync(INJECT, JSON.stringify(SceneWire.encode(perturb(loadWeb('layout-build').buildLegacy))))

const env = { ...process.env }
delete env.TERRARIUM_SCENE_INJECT
// how: 'adopt', 'midway', 'cold' (today's layout) or 'injected' (cold, the perturbed layout handed in)
async function record(how, scene, log = false) {
  const e = how === 'injected' ? { ...env, TERRARIUM_SCENE_INJECT: INJECT } : env
  if (how === 'injected') how = 'cold'
  const args = [RUNNER, how, JSON.stringify(scene), '', log ? 'log' : '']
  const { stdout } = await run(process.execPath, args, { env: e, maxBuffer: 1 << 30 })
  return JSON.parse(stdout)
}
// Where two runs part: the first scene-canvas call that differs, with the functions that made each.
async function firstDifference(hows, scene) {
  const [a, b] = await Promise.all(hows.map(how => record(how, scene, true)))
  const i = a.ops.findIndex((op, j) => op !== b.ops[j])
  if (i < 0) return a.ops.length === b.ops.length ? 'the scene canvas is the same; see sky / bakes' : 'one is longer'
  return `call ${i} of ${a.ops.length} / ${b.ops.length}\n  ${hows[0]}: ${a.ops[i]}\n  ${hows[1]}: ${b.ops[i]}\n` +
    `  before: ${a.ops.slice(Math.max(0, i - 3), i).join('\n          ')}`
}

// The sizes: blank('s'), town('l') and today's (null), at a summer noon and a December night with 16 agents. Each
// recorded in one process in turn ('sizes') and cold in a process of its own, the first two handed in.
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutBuild } = loadWeb('layout-build')
const SIZE_DOCS = [['blank(\'s\')', LayoutDefault.blank('s')], ['town(\'l\')', town('l')], ['today\'s', null]]
const DOCS = join(dir, 'docs.json')
writeFileSync(DOCS, JSON.stringify(SIZE_DOCS.map(([, d]) => d)))
const SIZE_INJECT = SIZE_DOCS.map(([, d], i) => {
  if (!d) return null
  const f = join(dir, `size-${i}.json`)
  writeFileSync(f, JSON.stringify(SceneWire.encode(LayoutBuild.build(d).legacy)))
  return f
})
const SIZE_SCENES = ['2026-07-20T12:00:00', '2026-12-20T21:00:00'].map(at =>
  ({ at, agents: 16, seed: SEED, sleigh: false, docs: DOCS }))
async function sizes(scene) {
  const one = (how, e) => run(process.execPath, [RUNNER, how, JSON.stringify(scene)], { env: e, maxBuffer: 1 << 30 })
    .then(r => JSON.parse(r.stdout))
  return Promise.all([one('sizes', env), ...SIZE_INJECT.map(f => one('cold', f ? { ...env, TERRARIUM_SCENE_INJECT: f } :
    env))])
}
const sizeResults = await Promise.all(SIZE_SCENES.map(sizes))

const PAIRS = [...SCENES.map(s => [['adopt', 'injected'], s]), ...MIDWAY.map(s => [['midway', 'cold'], s])]
const results = await Promise.all(PAIRS.map(([hows, s]) => Promise.all(hows.map(how => record(how, s)))))
after(() => rmSync(dir, { recursive: true, force: true }))

PAIRS.forEach(([hows, s], i) => {
  const what = hows[0] === 'adopt'
    ? `adopting the perturbed layout at ${s.at} with ${s.agents} agents draws what loading it cold draws`
    : `adopting today's layout again midway at ${s.at} draws what never adopting draws`
  test(what, async () => {
    const [a, b] = results[i]
    if (JSON.stringify(a) === JSON.stringify(b)) return
    assert.deepStrictEqual(a, b, `${sceneName(s)} parts: ${await firstDifference(hows, s)}`)
  })
})

test('the perturbed layout is not today\'s and draws otherwise (else the test would prove nothing)', () => {
  const { buildLegacy } = loadWeb('layout-build'), a = buildLegacy(), b = perturb(buildLegacy)
  assert.equal(b.DESKS.length, 32)
  assert.notDeepEqual(b.DOOR, a.DOOR)
  assert.equal(b.ISLAND.decor.length, a.ISLAND.decor.length + 1)
  const today = JSON.parse(readFileSync(new URL('./fixtures/scene-oplog.json', import.meta.url), 'utf8'))
  const [, cold] = results[0]
  assert.notEqual(cold.hash, today.scenes['07-20T12h-16'].hash)
  assert.notEqual(cold.bakes.props, today.scenes['07-20T12h-16'].bakes.props)
  // and the midway runs are today's: the fixture's picture
  const [, again] = results[SCENES.length]
  assert.equal(again.hash, today.scenes['07-20T12h-16'].hash)
})

test('with 32 desks each desk lights a prop of its own, and every device keeps its index', () => {
  const { PropUse } = loadWeb('prop-use'), n = PropUse.size(32)
  const props = Array.from({ length: 32 }, (_, i) => PropUse.deskProp(i))
  assert.equal(new Set(props).size, 32)
  const devices = PropUse.NAMES.filter(d => !/^desk\d+$/.test(d))
  for (const p of props) assert.ok(p < n && !devices.some(d => PropUse.ID[d] === p))
  const on = PropUse.mark(new Uint8Array(n), [{ desk: 20, seated: true, status: 'working' }], [])
  assert.deepEqual([...on.keys()].filter(i => on[i]), [PropUse.deskProp(20)])
  assert.equal(PropUse.size(16), PropUse.N)
})

// (the sky's mist is a sprite the sky module keeps for the page's life: drawn again for a second office in the same
// process, the recording canvas hashes its history too, not only what is on it; so the sky is compared for the first
// island only, where the process is as fresh as a cold one. The island's own canvases, its bakes, are all compared.)
SIZE_SCENES.forEach((s, i) => {
  test(`islands of every size adopted in turn at ${s.at} draw what each loaded cold draws`, () => {
    const [seq, ...cold] = sizeResults[i]
    assert.equal(seq.length, SIZE_DOCS.length)
    SIZE_DOCS.forEach(([name], j) => {
      const a = { ...seq[j] }, b = { ...cold[j] }
      if (j > 0) delete a.sky, delete b.sky
      assert.deepStrictEqual(a, b, `${name}, adopted ${j === 0 ? 'first' : 'after ' + SIZE_DOCS[j - 1][0]}`)
    })
    // and the three are three islands (else the test would prove nothing)
    assert.equal(new Set(seq.map(r => r.hash)).size, 3)
  })
})
