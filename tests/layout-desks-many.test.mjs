// Desks, zones and device lights read from the build (docs/plans/2026-11-20-island-builder-gd2-plan.md, Task 4): a
// layout with 0, 1 or 32 desks, or one with a desk outside every zone, runs and draws with nothing read from today's
// numbers (16 desks, 4 zones, the pantry as zone 4 east of x 20). Each in a process of its own
// (tests/fixtures/desks-many-run.mjs).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { loadWeb } from './web.mjs'
import { heavy } from '../tools/fixtures/heavy-layout.js'

const run = promisify(execFile)
const RUNNER = new URL('./fixtures/desks-many-run.mjs', import.meta.url).pathname
const env = { ...process.env }
delete env.TERRARIUM_SCENE_INJECT
const runCase = async c =>
  JSON.parse((await run(process.execPath, [RUNNER, JSON.stringify(c)], { env, maxBuffer: 1 << 26 })).stdout)

// what holds whatever the layout
function common(r) {
  assert.equal(r.own.length, r.zones, 'colOwners: one owner (or none) per zone')
  assert.equal(r.pantry, r.zones, 'the pantry is the zone after the desk zones')
  assert.equal(r.zoneOut, -1, 'a cell off the office floor is in no zone')
  assert.equal(r.builtZoneOut, -1)
  assert.equal(r.zonePantry, r.pantry, 'east of the planter, on the floor: the pantry')
  assert.equal(r.dark, r.size, 'DARK is as long as the scene\'s arrays')
  assert.ok(r.deskAt >= r.desks * 3, 'a decoration slot for every desk')
  assert.deepEqual(r.nan, [], 'no NaN in the drawing')
  assert.equal(r.builtDesks.length, r.desks)
  assert.equal(new Set(r.sitting).size, r.sitting.length, 'one person a desk')
  assert.equal(r.lit.length, r.sitting.length, 'each seated person lights their own desk')
  assert.deepEqual([...r.lit].sort((a, b) => a - b), r.sitting.map(i => r.litIds[i]).sort((a, b) => a - b),
    'the desk lights are the build\'s (props.index(desk, \'monitor\'))')
}

test('32 desks (the heavy layout, 16 outdoors outside every zone): 32 people at 32 desks, 32 lights', async () => {
  const r = await runCase({ layout: 'heavy', agents: 32, at: '2026-12-20T21:00:00' })
  common(r)
  assert.equal(r.desks, 32)
  assert.equal(r.sitting.length, 32)
  assert.equal(new Set(r.lit).size, 32)
  assert.ok(r.deskAt >= 64)
  assert.equal(r.builtDesks.filter(d => d.zone === -1).length, 16, 'the outdoor desks are in no zone')
})

test('one desk', async () => {
  const r = await runCase({ layout: 'one', agents: 3, at: '2026-07-20T12:00:00' })
  common(r)
  assert.equal(r.desks, 1)
  assert.equal(r.lit.length, 1)
})

test('no desks', async () => {
  const r = await runCase({ layout: 'none', agents: 3, at: '2026-12-20T21:00:00' })
  common(r)
  assert.equal(r.desks, 0)
  assert.deepEqual(r.lit, [])
})

test('a desk at (30, 20), outside every zone: it is zone -1, its owner lights it', async () => {
  const r = await runCase({ layout: 'outside', agents: 17, at: '2026-07-20T12:00:00' })
  common(r)
  assert.equal(r.desks, 17)
  assert.deepEqual(r.builtDesks.at(-1), { id: 'desk.out', gx: 30, gy: 20, zone: -1 })
  assert.ok(r.sitting.includes(16), 'someone sits at the desk outside')
})

test('built.desks and built.zoneAt: the desks in DESKS\' order, the zones as the build bounds them', () => {
  const { LayoutBuild } = loadWeb('layout-build'), { LayoutDefault } = loadWeb('layout-default')
  const b = LayoutBuild.build(LayoutDefault.make())
  assert.deepEqual(b.desks.map(({ gx, gy, zone }) => ({ gx, gy, zone })), b.legacy.DESKS)
  assert.ok(b.desks.every(d => b.byId.get(d.id).def.limit === 'desk'))
  // the legacy view (a desk zone's index, the pantry one past them, -1 in none: office-scene's zoneAt) as before
  // phase 3; built.zoneAt is every zone the walls close off (web/build-zones.js), the desk zones first
  const { x0, y0, w, cellZone } = b.legacy.zoning,
    legacyAt = (x, y) => cellZone[(y - y0) * w + (x - x0)]
  const n = b.legacy.ZONES.length
  assert.equal(legacyAt(22, 5), n)
  assert.equal(legacyAt(30, 20), -1)
  assert.equal(legacyAt(19, 5), -1, 'the corridor by the planter')
  b.legacy.ZONES.forEach((z, i) => assert.equal(legacyAt(z.zx, z.zy), i))
  b.zones.forEach((z, i) => assert.equal(b.zoneAt(...z.seed), i))
  assert.equal(b.zoneAt(30, 20), -1)
  assert.ok(b.zoneAt(22, 5) >= n && b.zoneAt(19, 5) >= n && b.zoneAt(22, 5) !== b.zoneAt(19, 5))
  const h = LayoutBuild.build(heavy())
  for (const d of h.desks) assert.equal(h.zoneAt(d.gx, d.gy), d.zone)
})
