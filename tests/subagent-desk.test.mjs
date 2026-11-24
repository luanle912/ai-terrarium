// A sub-agent sits at the free desk nearest its parent's in the same zone, else stands beside its parent; the game
// corner's and the lounge's spots are the arcades' and the sofa's own (GĐ5 Task 6; docs/plans/
// 2026-11-24-island-builder-gd5-plan.md Q6, Q7). The office cases run in processes of their own
// (tests/fixtures/subdesk-run.mjs).
import './page-env.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { loadWeb } from './web.mjs'
import { snapshotValue } from './scene-snapshot.mjs'

const fixture = JSON.parse(readFileSync(new URL('./fixtures/scene-default.json', import.meta.url), 'utf8'))
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { Catalog } = loadWeb('catalog')
const D = LayoutDefault.make()
const edit = fn => {
  const d = structuredClone(D)
  fn(d)
  return LayoutBuild.build(d)
}
const item = (d, id) => d.items.find(i => i.id === id)
const ofAct = (B, acts) => B.spots.filter(s => acts.includes(s.act) && !s.event)
const LOUNGE = ['phone', 'stretch']

// ---- the spots go with their pieces ----

test('make(): the idle spots are the fixture\'s, order, cells, points, acts and props', () => {
  const B = LayoutBuild.build(D)
  assert.deepStrictEqual(snapshotValue(B.legacy.IDLE_SPOTS), fixture.exports.IDLE_SPOTS)
  // the arcades' and the sofa's, keyed by their pieces, after every other item's and before the event's
  const keys = B.spots.map(s => s.key)
  const at = k => keys.indexOf(k)
  assert.deepEqual(keys.filter(k => /^pantry\.(arcade|sofa)/.test(k)),
    ['pantry.arcade.0#0', 'pantry.arcade.1#0', ...[0, 1, 2, 3].map(i => 'pantry.sofa#' + i)])
  assert.ok(keys.every(k => !k.startsWith('free.')))
  assert.equal(at('pantry.sofa#3') + 1, keys.findIndex(k => k.startsWith('event')))
  assert.equal(LayoutDefault.FREE_SPOTS, undefined)
})

test('the definitions own them: late spots, the arcade tuned per piece as today', () => {
  const arc = Catalog.get('pantry.arcade'), sofa = Catalog.get('pantry.sofa')
  assert.equal(arc.spots.length, 1)
  assert.ok(arc.spots.every(s => s.late) && sofa.spots.every(s => s.late))
  assert.deepEqual(sofa.spots.map(s => s.act), ['phone', 'phone', 'stretch', 'phone'])
  assert.ok(arc.spots[0].late < sofa.spots[0].late, 'the game corner\'s before the lounge\'s')
  assert.deepEqual(Catalog.problems(), [])
})

// (the game corner by the east wall: an arcade moved (+2, +1) stands at x 27, its spot (27, 12) open lawn; the other
// one moved so would put its spot on the wall's cell, dropped: the next test's rule)
const moved = (moves) => edit(d => {
  for (const [id, dx, dy] of moves) {
    const it = item(d, id)
    it.x += dx
    it.y += dy
  }
})
const r6 = v => Math.round(v * 1e6) / 1e6
test('an arcade moved (+2, +1): its spot moves (+2, +1) with it; both moved (-3, +1), both spots', () => {
  const was = ofAct(LayoutBuild.build(D), ['arcade'])
  for (const moves of [[['pantry.arcade.0', 2, 1]], [['pantry.arcade.0', -3, 1], ['pantry.arcade.1', -3, 1]]]) {
    const now = ofAct(moved(moves), ['arcade'])
    assert.equal(now.length, 2)
    now.forEach((s, i) => {
      const [, dx, dy] = moves.find(m => m[0] + '#0' === s.key) || [null, 0, 0]
      assert.equal(s.key, was[i].key)
      assert.deepEqual(s.tile, [was[i].tile[0] + dx, was[i].tile[1] + dy])
      assert.equal(s.prop, was[i].prop)
      // (the nudge kept: the point moves with the art the same)
      assert.deepEqual(s.pt.map(r6), [was[i].pt[0] + dx, was[i].pt[1] + dy].map(r6))
    })
  }
})

test('the sofa removed: no lounge spot; the arcades removed: no arcade spot', () => {
  const B = edit(d => (d.items = d.items.filter(i => i.d !== 'pantry.sofa')))
  assert.ok(!B.spots.some(s => s.key.startsWith('pantry.sofa')))
  assert.equal(ofAct(B, LOUNGE).length, ofAct(LayoutBuild.build(D), LOUNGE).length - 4)
  const C = edit(d => (d.items = d.items.filter(i => i.d !== 'pantry.arcade')))
  assert.equal(ofAct(C, ['arcade']).length, 0)
})

test('a late spot on a cell nobody may stand on is dropped (no ghost spot)', () => {
  // the arcade.1 moved (+2, +1): its spot would be on the wall's cell (28, 12)
  assert.deepEqual(ofAct(moved([['pantry.arcade.1', 2, 1]]), ['arcade']).map(s => s.key), ['pantry.arcade.0#0'])
  // a second sofa (its back row solid) over both arcades' spot cells (25, 11) and (26, 11)
  const B = edit(d => d.items.push({ id: 'sofa2', d: 'pantry.sofa', x: 25, y: 11 }))
  assert.deepEqual(ofAct(B, ['arcade']).map(s => s.key), [])
  for (const s of B.spots) {
    const i = B.grid.idx(s.tile[0], s.tile[1])
    if (s.key.startsWith('pantry.arcade') || s.key.startsWith('pantry.sofa'))
      assert.ok(i >= 0 && B.grid.flags[i] & 1, s.key)
  }
})

test('on the small and the large island, an arcade and a sofa placed bring their spots', () => {
  for (const z of ['s', 'l']) {
    const doc = LayoutDefault.blank(z)
    const B0 = LayoutBuild.build(doc, { own: true })
    // (the first lawn cell with room: one where people may stand to work)
    const [x, y] = B0.places.stand[Math.floor(B0.places.stand.length / 2)].tile
    doc.items.push({ id: 'a1', d: 'pantry.arcade', x, y: y - 1 })
    const B = LayoutBuild.build(doc, { own: true })
    assert.deepEqual(ofAct(B, ['arcade']).map(s => [s.key, s.tile, s.prop]), [['a1#0', [x, y], 'arcade0']], z)
  }
})

// ---- the sub-agents (each case a process of its own) ----
const exec = promisify(execFile)
const RUNNER = new URL('./fixtures/subdesk-run.mjs', import.meta.url).pathname
const env = { ...process.env }
delete env.TERRARIUM_SCENE_INJECT
const run = async kase => JSON.parse((await exec(process.execPath, [RUNNER, JSON.stringify({ kase })], { env,
  maxBuffer: 1 << 26 })).stdout)

test('a sub-agent takes the free desk nearest its parent\'s in the zone; none left: beside its parent', async () => {
  const r = await run('near')
  // parent at desk.3 (5, 4): desk.1 (5, 1) is 3 away, desk.2 (1, 4) 4, desk.0 (1, 1) 7
  assert.equal(r.free, 1)
  assert.deepEqual(r.subs.map(s => [s.deskId, s.sub]), [['desk.1', true], ['desk.2', true], ['desk.0', true],
    ['desk.3', false]])
  // the fourth: beside its parent as today (the sub… key), though zone 1 has free desks
  assert.ok(r.zone1 >= 4)
  assert.match(r.subs[3].key, /^sub\d+-0$/)
  // the three sit at their own desks, as anyone does
  for (const [i, k] of [[0, 1], [1, 2], [2, 0]]) {
    assert.equal(r.after[i].key, 'seat')
    assert.equal(r.after[i].desk, k)
  }
  // one leaves: its desk is free again
  assert.ok(r.left.gone)
  assert.equal(r.again, 2)
})

test('a parent standing (no desk): its sub-agent stands in its group', async () => {
  const r = await run('standing')
  assert.equal(r.parentDesk, -1)
  assert.equal(r.free, -1)
  assert.equal(r.sub.sub, false)
  assert.ok(r.sub.ix >= 0)
  assert.equal(r.sub.group, r.parent.group)
})

test('layoutAdopted: a sub-agent keeps its desk by id; it gone, the next nearest; none: beside', async () => {
  const r = await run('adopt')
  assert.deepEqual([r.first.deskId, r.first.sub], ['desk.1', true])
  assert.deepEqual([r.kept.deskId, r.kept.sub, r.kept.key], ['desk.1', true, 'seat'])
  assert.equal(r.parent.deskId, 'desk.3')
  assert.deepEqual([r.next.deskId, r.next.sub, r.next.key], ['desk.2', true, 'seat'])
  assert.deepEqual([r.beside.deskId, r.beside.sub], ['desk.3', false])
  assert.match(r.beside.key, /^sub\d+-0$/)
  assert.equal(r.beside.desk, r.parentLast.desk)
})

test('the hub\'s islands (Q7): a sub-agent takes no desk, it stands beside its parent as today', async () => {
  const r = await run('hub')
  assert.ok(r.parent.deskId != null)
  assert.equal(r.free, -1)
  assert.deepEqual([r.sub.deskId, r.sub.sub], [r.parent.deskId, false])
  assert.match(r.sub.key, /^sub\d+-0$/)
  assert.deepEqual([r.snap.sub, r.snap.subDesk], [r.snap.parent, false])
  assert.match(r.snap.key, /^sub\d+-0$/)
})

test('the live feed: a first-snapshot sub-agent sits at its own desk at once; a later one walks', async () => {
  const r = await run('live')
  assert.ok(r.parent.seated)
  assert.equal(r.first.sub, true)
  assert.notEqual(r.first.deskId, r.parent.deskId)
  assert.equal(r.first.seated, true)
  assert.equal(r.first.goal, 'seat')
  assert.equal(r.later.sub, true)
  assert.ok(![r.parent.deskId, r.first.deskId].includes(r.later.deskId))
  assert.equal(r.later.seated, false)
  assert.equal(r.later.key, 'seat')
  assert.deepEqual([r.firstAgain.deskId, r.firstAgain.seated], [r.first.deskId, true])
})
