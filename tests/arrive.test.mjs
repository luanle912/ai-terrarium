// How people arrive (GĐ5 Task 3; docs/plans/2026-11-24-island-builder-gd5-plan.md Q1, Q3, Q7): a new session plays the
// scene of the way the Settings choose (web/office-arrive.js, web/office-draw-arrive.js) at the dock or on a lawn
// cell, then walks to its desk or place to stand; the first snapshot plays none; reduced motion plays none; at most 12
// play at once; a place nobody gets on from falls back (a lawn style to `walk` at the dock, the dock to the door); the
// hub's islands keep the door. Each case runs in a process of its own (tests/fixtures/arrive-run.mjs).
import './page-env.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { loadWeb } from './web.mjs'

const exec = promisify(execFile)
const RUNNER = new URL('./fixtures/arrive-run.mjs', import.meta.url).pathname
const env = { ...process.env }
delete env.TERRARIUM_SCENE_INJECT
// (at most this many runs at once: each is a page of its own)
let running = 0
const waiting = []
async function run(opts) {
  if (running >= 6) await new Promise(r => waiting.push(r))
  running++
  try {
    const { stdout } = await exec(process.execPath, [RUNNER, JSON.stringify(opts)], { env, maxBuffer: 1 << 26 })
    return JSON.parse(stdout)
  } finally {
    running--
    if (waiting.length) waiting.shift()()
  }
}
const { ArriveLogic } = loadWeb('arrive-logic')
const { BuildLand } = loadWeb('build-land')
const has = (list, t) => list.some(c => c[0] === t[0] && c[1] === t[1])
const mid = t => [t[0] + 0.5, t[1] + 0.5]

test('the first snapshot plays no scene: on the default all 16 sit; on a bare island each stands at their place', async () => {
  const [m, s] = await Promise.all([run({ kase: 'first', agents: 16 }), run({ kase: 'first', agents: 16,
    doc: 'blank-s' })])
  assert.equal(m.arrivals, 0)
  assert.equal(m.people.length, 16)
  for (const p of m.people) assert.deepEqual([p.arrive, p.seated, p.goal], [null, true, 'seat'])
  // (GĐ5 Q3: no desk, they stand at once where their place is, no walk to it)
  assert.equal(s.arrivals, 0)
  for (const p of s.people) {
    assert.equal(p.arrive, null)
    assert.match(p.goal, /^stand:/)
    assert.ok(has(s.stand, [p.x, p.y]), `${p.x},${p.y} a place to stand`)
    assert.deepEqual([p.moving, p.path], [false, 0])
  }
})

for (const doc of ['default', 'blank-s', 'town-l'])
  test(`${doc}: a new session arrives the way chosen, at the dock or on the lawn, and goes on to work`, async () => {
    const r = await run({ kase: 'kinds', doc })
    assert.ok(r.lawn.length > 0)
    assert.deepEqual(r.people.map(p => p.kind), ArriveLogic.KINDS)
    for (const p of r.people) {
      const st = ArriveLogic.STYLES[p.kind]
      assert.equal(p.first.kind, p.kind, p.kind)
      assert.equal(p.entering, 'entering')
      assert.equal(p.first.dur, st.dur)
      if (st.at === 'dock') assert.deepEqual(p.first.tile, r.dock, p.kind + ' at the dock')
      else assert.ok(has(r.lawn, p.first.tile), p.kind + ' on a lawn cell: ' + p.first.tile)
      assert.deepEqual(p.first.pt, mid(p.first.tile))
      assert.deepEqual([p.first.x, p.first.y], p.first.pt, 'they stand at the place while the scene plays')
      // still while it plays (the frame draws them in it), over after its length, at its place
      assert.equal(p.play.moved, 0, p.kind)
      assert.ok(Math.abs(p.play.ended.steps * 0.05 - st.dur) < 0.06, p.kind + ' ' + p.play.ended.steps)
      assert.deepEqual([p.play.ended.x, p.play.ended.y], p.first.pt, p.kind)
      // then to their desk (or, on the bare island, their place to stand)
      assert.ok(p.play.still, p.kind)
      if (doc === 'blank-s') assert.match(p.play.goal, /^stand:/, p.kind)
      else assert.deepEqual([p.play.goal, p.play.seated], ['seat', true], p.kind)
    }
  })

test('reduced motion: no scene, whatever the choice; they stand at the dock at once', async () => {
  const r = await run({ kase: 'calm' })
  assert.equal(r.arrivals, 0)
  for (const p of r.people) {
    assert.equal(p.kind, null)
    assert.deepEqual([p.x, p.y], mid(r.dock))
  }
})

test('13 sessions at once: 12 scenes; the 13th none, standing at once at the place of its way', async () => {
  const r = await run({ kase: 'thirteen' })
  assert.equal(r.live, 12)
  assert.ok(r.people.slice(0, 12).every(p => p.kind))
  const last = r.people[12]
  assert.equal(last.kind, null)
  // (its way, the bird, is a lawn style: a lawn cell)
  assert.ok(has(r.lawn, [Math.floor(last.x), Math.floor(last.y)]), last.x + ',' + last.y)
  assert.deepEqual([last.x % 1, last.y % 1], [0.5, 0.5])
  // no style twice in a row while another may come
  for (let i = 1; i < 12; i++) assert.notEqual(r.people[i].kind, r.people[i - 1].kind, 'person ' + i)
})

test('the dock walled off: the sky stairs and the boat fall back to the door (entryFor); a parachute still lands', async () => {
  const r = await run({ kase: 'walled', doc: 'walled' })
  const [walk, boat, para] = r.people
  for (const p of [walk, boat]) {
    assert.equal(p.kind, null)
    assert.deepEqual([p.x, p.y], p.entry)
    assert.deepEqual([p.play.goal, p.play.seated], ['seat', true])
  }
  assert.equal(para.kind, 'parachute')
  assert.deepEqual([para.play.goal, para.play.seated], ['seat', true])
})

test('no lawn to land on (M9): a lawn style falls back to the sky stairs at the dock', async () => {
  const r = await run({ kase: 'nolawn' })
  for (const p of r.people) {
    assert.equal(p.kind, 'walk')
    assert.deepEqual(p.tile, r.dock)
  }
})

test('a raised office with no stairs (M9): neither the dock nor the lawn leads to a desk: the door, then the desk', async () => {
  const r = await run({ kase: 'raised', doc: 'raised' })
  for (const p of r.people) {
    assert.equal(p.kind, null)
    assert.deepEqual([p.x, p.y], p.entry)
    assert.deepEqual([p.play.goal, p.play.seated], ['seat', true])
  }
})

test('the hub keeps the door (Q7): an island of the world view arrives no other way', async () => {
  const r = await run({ kase: 'hub' })
  assert.equal(r.style, 'door')
  assert.equal(r.page, 'random')
  assert.equal(r.person.arrive, null)
  assert.deepEqual([r.person.x, r.person.y], r.person.entry)
  assert.ok(r.person.from)
  assert.equal(r.arrivals, 0)
})

test('a frame in the middle of each scene draws at most 160 canvas calls', async () => {
  const r = await run({ kase: 'oplog' })
  assert.deepEqual(Object.keys(r.calls).sort(), [...ArriveLogic.KINDS].sort())
  for (const [k, n] of Object.entries(r.calls)) assert.ok(n > 10 && n <= 160, `${k}: ${n} calls`)
})

test('the allocation trap: 600 frames of 12 scenes (two of each) allocate nothing in the arrival modules', async () => {
  const r = await run({ kase: 'alloc' })
  assert.equal(r.live, 12)
  assert.deepEqual([...r.scenes].sort(), [...ArriveLogic.KINDS, ...ArriveLogic.KINDS].sort())
  assert.equal(r.drawn, 12)
  assert.deepEqual(r.sites, [])
})

// GĐ5 M8: the sky stairs and the boat at the dock show in the home view of every size: what the scene draws lies in
// the view, and at least half of its opaque pixels (fillRect, device px) are left uncovered by what the frame draws
// after it (a later fill by its outline, any other call by its box: the fewest pixels that can show)
const SHOWN = { walk: [0.8, 1.4, 2], boat: [0.8, 1.6, 2.4, 3.2] }
for (const doc of ['default', 'blank-m', 'blank-xs', 'blank-s', 'blank-l'])
  for (const style of ['walk', 'boat'])
    test(`M8: ${doc}, ${style}: at the dock, in the home view, at least half of it uncovered`, async () => {
      const rs = await Promise.all(SHOWN[style].map(u => run({ kase: 'visible', doc, style, u, page: true })))
      rs.forEach((r, i) => {
        const at = `${doc} ${style} u ${SHOWN[style][i]}`, v = r.view, b = r.box
        assert.equal(r.kind, style, at)
        assert.ok(r.px > 200, at + ': ' + r.px + ' px')
        assert.ok(b[0] >= v[0] && b[1] >= v[1] && b[2] <= v[2] && b[3] <= v[3], `${at}: ${b} in ${v}`)
        assert.ok(r.uncovered >= r.px / 2, `${at}: ${r.uncovered} of ${r.px} uncovered`)
      })
    })

test('the scenes draw the sea where the dock looks out (BuildLand.DOCK_SEA); the Settings default is random', () => {
  const { SEA } = loadWeb('office-draw-arrive')
  assert.deepEqual(SEA, BuildLand.DOCK_SEA)
  loadWeb('office-arrive')
  const { ClaudeOffice } = loadWeb('office')
  const o = Object.create(ClaudeOffice.prototype)
  o.state = { arriveChoice: 'random' }
  assert.equal(o.arriveStyle(), 'random')
  o.state.arriveChoice = 'bird'
  assert.equal(o.arriveStyle(), 'bird')
  o.hubIsland = true
  assert.equal(o.arriveStyle(), 'door')
})

test('a sub-agent comes in by its parent\'s door as before, no scene', async () => {
  const r = await run({ kase: 'sub' })
  assert.equal(r.arrive, null)
  assert.deepEqual([r.x, r.y], r.entry)
})
