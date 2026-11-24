// What lies off the view is not drawn (GĐ4a Task 7; web/draw-cull.js): the draw graph's nodes whose box misses the
// view, the people, dogs and sleepers whose foot box does, the flat pieces, the floor's overlay and the snow past it;
// the island's image is copied only under the view. Here (tests/draw-cull.mjs: one frame in node, every canvas call
// with the box it paints, on the page's stage):
//   (a) the default at zoom 1 (its home), six moments: no view, nothing culled, the frame's calls those of the frame
//       drawn whole (the op-log of the twelve scenes is tests/scene-oplog.test.mjs's, unchanged)
//   (b) town('l') at its home zoom looking at its north-west corner (and its south-east one: the page's stage shows
//       the large island's whole width at its home zoom, so only rows are left out there), at zoom 2 and at the top
//       zoom, in December and in July: every node left out has its box off the view (all of them checked); the culled frame's calls are the
//       whole frame's, in order, but for the island's blit; no call the whole frame makes whose box meets the view is
//       left out; the blit copies the view's pixels one to one
//   (c) the canvas calls of a frame at zoom 2 (the mean of its four corners, each a quarter of the island) are at most
//       45 % of zoom 1's
//   (d) 600 frames of the culling (the view, the blit, the floor's cells, every node's box, every person and dog)
//       allocate nothing
//   (d2) GĐ4b Task 11 (D11): 120 whole frames (every painter) of town('l') and terrain('l') with the camera on a part
//       of the island, so the view is never null and every branch that reads it runs (the walk's culled nodes and
//       actors, ShellPaint's strips cut to it, the blit, the large island's images copied by columns): the culling's
//       modules allocate nothing frame after frame (the frame's list of entries, emptied and pushed to again each
//       frame, aside: one array a frame, the walk's since GĐ4a)
//   (f) GĐ4b Task 11 (D12): every definition the inventory offers, placed on each size (tests/placed-drawn.mjs), and
//       the terrain islands with their lakes and the pavilions moved with them: each item node's painting calls lie
//       within its cull box widened by PAD (what the view is widened by: a call no further out is never left out
//       while it shows)
//   (e) ShellPaint's sets (setsOf, by row and column) are the very sets every line tried against every other made, on
//       the default, heavy(), town(), town('l') and a document of 1,536 wall edges, which plans in ≤ 5 ms
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { loadWeb } from './web.mjs'
import { PAGE, allocFrames, cullFrame, diff, drawAlloc, nodeBoxes } from './draw-cull.mjs'
import { loadPage } from './scene-oplog.mjs'
import { PAD } from '../web/draw-cull.js'

const { town } = await import('../tools/fixtures/town-layout.js')
const { heavy } = await import('../tools/fixtures/heavy-layout.js')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutFrame } = loadWeb('layout-frame')
const MOMENTS = ['2026-07-20T12:00:00', '2026-07-20T21:00:00', '2026-10-20T12:00:00', '2026-12-20T12:00:00',
  '2026-12-20T21:00:00', '2026-12-24T21:00:00']
const hashOf = calls => createHash('sha256').update(calls.map(c => c[0]).join('\n')).digest('hex')
// the island's blit: the image drawn whole at (0, 0), or a rectangle of it to the same place
const WHOLE_BLIT = /^drawImage\(cv\((\d+)x(\d+):[0-9a-f]+\),0,0\)\|/,
  PART_BLIT = /^drawImage\(cv\((\d+)x(\d+):[0-9a-f]+\),(\d+),(\d+),(\d+),(\d+),(\d+),(\d+),(\d+),(\d+)\)\|/

test('(a) the default at zoom 1: no view, the frame as drawn whole', async () => {
  for (const at of MOMENTS) {
    const [whole, culled] = await Promise.all([
      cullFrame({ doc: null, at, agents: 16, stage: PAGE, off: true }),
      cullFrame({ doc: null, at, agents: 16, stage: PAGE }),
    ])
    assert.equal(culled.view, null, at)
    assert.equal(culled.culled, 0, at)
    assert.equal(culled.calls.length, whole.calls.length, at)
    assert.equal(hashOf(culled.calls), hashOf(whole.calls), at)
  }
})

// the camera's place for a corner (qx, qy: 0 west / north, 1 east / south) of the island at zoom z on PAGE
const corner = (z, qx, qy, frame) => ({
  z,
  tx: -PAGE.left + qx * (PAGE.w - z * PAGE.cw),
  ty: -PAGE.top + qy * (PAGE.h - (z * PAGE.cw * frame.LH) / frame.LW),
})
const L = LayoutFrame.of('l'),
  HOME = L.LW / LayoutFrame.M.LW

test('(b) town(l): nothing that meets the view is left out', async t => {
  const doc = town('l')
  const cases = [
    ['2026-12-20T21:00:00', corner(HOME, 0, 0, L)],
    ['2026-07-20T12:00:00', corner(HOME, 0, 0, L)],
    ['2026-12-20T21:00:00', corner(HOME, 1, 1, L)],
    ['2026-12-20T12:00:00', corner(2, 1, 0, L)],
    ['2026-07-20T21:00:00', corner(2, 0, 1, L)],
    ['2026-12-24T21:00:00', corner(2, 0.5, 0.5, L)],
    ['2026-10-20T12:00:00', corner(4.9, 0.4, 0.3, L)],
  ]
  for (const [at, cam] of cases) {
    const [whole, culled] = await Promise.all([
      cullFrame({ doc, at, agents: 16, cam, stage: PAGE, off: true }),
      cullFrame({ doc, at, agents: 16, cam, stage: PAGE }),
    ])
    const name = `${at.slice(5, 13)} z ${cam.z.toFixed(2)}`
    assert.ok(culled.view, `${name}: a view`)
    assert.equal(culled.wrong, 0, `${name}: every node left out has its box off the view`)
    const d = diff(whole.calls, culled.calls, culled.view, culled.k)
    // the blit: the whole image's call left out, its part under the view in
    const missing = d.missing.filter(m => !WHOLE_BLIT.test(m[0]))
    assert.deepEqual(missing.map(m => m[0].slice(0, 120)), [], `${name}: no call meeting the view left out`)
    assert.equal(d.extra.length, 1, `${name}: only the blit is new (${d.extra.slice(0, 3)})`)
    const b = PART_BLIT.exec(d.extra[0]).slice(1).map(Number),
      v = culled.view.map(x => x * culled.k)
    assert.deepEqual(b.slice(2, 6), b.slice(6, 10), `${name}: the blit copies one to one`)
    assert.ok(b[2] <= Math.max(0, v[0]) && b[3] <= Math.max(0, v[1]), `${name}: the blit starts at the view`)
    assert.ok(b[2] + b[4] >= Math.min(b[0], v[2]) && b[3] + b[5] >= Math.min(b[1], v[3]), `${name}: covers it`)
    t.diagnostic(`${name}: ${culled.culled} of ${culled.nodes} nodes left out, calls ${whole.calls.length} -> ` +
      `${culled.calls.length}`)
  }
})

// C1 (Task 7 review): the builder's panel (the stage's padding, camBox's stagePad) is set in from the stage's edge and
// only as tall as what it holds, so the island shows beside and below it: the view is the whole stage. At zoom 2 on
// the large island's east side with the panel's padding set, nothing whose box meets the whole stage is left out.
test('(b2) the builder panel: the island under and beside it is still drawn', async t => {
  const doc = town('l'),
    stage = { ...PAGE, pad: 380 }
  for (const [at, cam] of [
    ['2026-12-20T21:00:00', corner(2, 1, 0, L)],
    ['2026-07-20T12:00:00', corner(2, 1, 1, L)],
    ['2026-07-20T12:00:00', corner(HOME, 1, 0.5, L)],
  ]) {
    const [whole, culled] = await Promise.all([
      cullFrame({ doc, at, agents: 16, cam, stage, off: true }),
      cullFrame({ doc, at, agents: 16, cam, stage }),
    ])
    const name = `${at.slice(5, 13)} z ${cam.z.toFixed(2)}`,
      s = L.LW / PAGE.cw / cam.z,
      // the whole stage in frame px, widened as the view is (diff takes PAD off again)
      full = [
        (-PAGE.left - cam.tx) * s - PAD,
        (-PAGE.top - cam.ty) * s - PAD,
        (PAGE.w - PAGE.left - cam.tx) * s + PAD,
        (PAGE.h - PAGE.top - cam.ty) * s + PAD,
      ]
    assert.ok(culled.view, name)
    assert.ok(culled.view[2] >= full[2] - 1e-6, `${name}: the view reaches the stage's right edge, under the panel`)
    const d = diff(whole.calls, culled.calls, full, culled.k),
      missing = d.missing.filter(m => !WHOLE_BLIT.test(m[0]))
    assert.deepEqual(missing.map(m => m[0].slice(0, 120)), [], `${name}: nothing on the stage left out`)
    t.diagnostic(`${name}: ${culled.culled} of ${culled.nodes} nodes left out, calls ${whole.calls.length} -> ` +
      `${culled.calls.length}`)
  }
})

test('(c) town(l) at zoom 2: at most 45 % of the calls of zoom 1', async t => {
  const doc = town('l'),
    at = '2026-12-20T21:00:00'
  const one = await cullFrame({ doc, at, agents: 16, cam: { z: 1, tx: 0, ty: 0 }, stage: PAGE })
  assert.equal(one.view, null)
  const quarters = await Promise.all(
    [[0, 0], [1, 0], [0, 1], [1, 1]].map(([qx, qy]) =>
      cullFrame({ doc, at, agents: 16, cam: corner(2, qx, qy, L), stage: PAGE }),
    ),
  )
  const mean = quarters.reduce((s, r) => s + r.calls.length, 0) / quarters.length
  t.diagnostic(`zoom 1 ${one.calls.length} calls; zoom 2 NW / NE / SW / SE ` +
    `${quarters.map(r => r.calls.length).join(' / ')}, mean ${Math.round(mean)} ` +
    `(${((100 * mean) / one.calls.length).toFixed(1)} %)`)
  assert.ok(mean <= 0.45 * one.calls.length, `${mean} calls at zoom 2 against ${one.calls.length}`)
})

test('(d) 600 frames of the culling allocate nothing', async () => {
  for (const [doc, at, cam] of [
    [town('l'), '2026-12-20T21:00:00', corner(2, 0, 0, L)],
    [heavy(), '2026-07-20T12:00:00', { z: 2.5, tx: -400, ty: -300 }],
  ]) {
    const r = await allocFrames({ doc, at, agents: 16, cam, frames: 600, stage: PAGE })
    assert.ok(r.culled > 0, `${at}: nodes left out (${r.culled} of ${r.nodes})`)
    assert.deepEqual(r.sites, [], `${at}: the culling allocates`)
  }
})

test('(d2) whole frames with a view on the large island: the culling modules allocate nothing', async () => {
  const { terrain } = await import('../tools/fixtures/terrain-layout.js')
  const FRAMES = 120
  const runs = await Promise.all([
    [town('l'), '2026-12-20T21:00:00'],
    [terrain('l'), '2026-07-20T12:00:00'],
  ].map(([doc, at]) => drawAlloc({ doc, at, agents: 16, cam: corner(2, 0.5, 0.5, L), frames: FRAMES, stage: PAGE,
    sprites: true })))
  for (const [i, r] of runs.entries()) {
    const name = ['town(l)', 'terrain(l)'][i]
    assert.equal(r.views, FRAMES, `${name}: a view every frame`)
    assert.ok(r.culled > 0, `${name}: nodes left out (${r.culled} of ${r.nodes})`)
    // (the frame's list of entries: emptied each frame, its first push makes its store again; GĐ4a's, not the view's)
    const list = r.sites.filter(([k]) => /^walkBegin /.test(k))
    assert.ok(list.every(([, n]) => n <= FRAMES), `${name}: ${JSON.stringify(list)}`)
    const often = r.sites.filter(([k, n]) => !/^walkBegin /.test(k) && n >= FRAMES / 4)
    assert.deepEqual(often, [], `${name}: allocates frame after frame`)
  }
})

test('(f) every placeable definition: its painter draws inside its node\'s cull box (PAD), pavilions moved too',
  async t => {
  const { terrain } = await import('../tools/fixtures/terrain-layout.js')
  const { LayoutOps } = loadWeb('layout-ops')
  const moved = [
    ['the default, its lake moved (-1, -1)', LayoutOps.moveItems(LayoutDefault.make(), ['lake'], -1, -1)],
    ['terrain(l)', terrain('l')],
    ['terrain(l), lake a moved (-15, -15)', LayoutOps.moveItems(terrain('l'), ['lake.a'], -15, -15)],
    ['terrain(s)', terrain('s')],
  ].map(([name, d]) => [name, d.doc || d])
  const jobs = []
  for (const size of ['s', 'm', 'l'])
    for (const at of ['2026-07-20T12:00:00', '2026-12-20T21:00:00']) {
      const extra = size === 'm' ? moved : []
      jobs.push(nodeBoxes({ size, at, docs: extra.map(n => n[1]) }).then(r => r.map((x, i) =>
        [at, i < r.length - extra.length ? x.name : extra[i - (r.length - extra.length)][0], x])))
    }
  const all = (await Promise.all(jobs)).flat()
  let most = 0
  const bad = []
  for (const [at, name, r] of all) {
    assert.ok(r.drawn > 0, `${at} ${name}: no node drawn`)
    // (the shell's strips are clipped to their columns, and a wall's slanted path boxed square overstates them: the
    // walls are (b)'s, call by call; here the items' painters)
    for (const [id, past, side, call] of r.out) {
      if (/^(wall|door|rim):/.test(id)) continue
      most = Math.max(most, past)
      if (past > PAD) bad.push(`${at.slice(5, 13)} ${name}: ${id} ${past} px ${side}: ${call}`)
    }
  }
  t.diagnostic(`${all.length} documents; the furthest an item's call goes past its box: ${most} px (PAD ${PAD})`)
  assert.deepEqual(bad, [])
  assert.ok(all.some(([, name]) => /lake a moved/.test(name)), 'the pavilion moved with its lake')
  for (const size of ['s', 'm', 'l'])
    for (const d of ['pavilion', 'scenery.lake.l', 'scenery.mountain.l', 'scenery.falls'])
      assert.ok(all.some(([, name]) => name === `${size} ${d}`), `${size} ${d} placed`)
})

// ---- (e) the plan's sets ----
// GĐ3's setsOf (every line or run against every other), kept here to compare with.
const onSeg = (px, py, S) => (S.n ? py === S.y && px >= S.x && px <= S.x1 : px === S.x && py >= S.y && py <= S.y1)
const meet = (A, B) => onSeg(A.x, A.y, B) || onSeg(A.x1, A.y1, B) || onSeg(B.x, B.y, A) || onSeg(B.x1, B.y1, A)
const edgeOf = at => {
  const p = at.split(',')
  return [+p[0], +p[1], p[2]]
}
const segAt = (segs, ex, ey, side) =>
  segs.find(
    S => (side === 'n') === S.n && (S.n ? S.y === ey && ex >= S.x && ex < S.x1 : S.x === ex && ey >= S.y && ey < S.y1),
  ) || null
function oldSetsOf(p, segOf) {
  const segs = [...p.lines, ...p.other],
    on = (pc, near) => !pc.seg || near.includes(pc.seg)
  for (const pc of [...p.hung, ...p.doors]) {
    const [x, y, side] = edgeOf(pc.at0)
    pc.seg = segAt(segs, x, y, side)
  }
  const bySeg = new Map(
    segs.map(S => {
      const near = segs.filter(T => T === S || meet(S, T))
      return [S, {
        lines: p.lines.filter(l => near.includes(l)),
        other: p.other.filter(r => near.includes(r)),
        hung: p.hung.filter(pc => on(pc, near)),
        doors: p.doors.filter(pc => on(pc, near)),
      }]
    }),
  )
  const sets = new Map()
  for (const [s, S] of segOf) sets.set(s, bySeg.get(S))
  return { sets, all: { lines: p.lines, other: p.other, hung: p.hung, doors: p.doors } }
}
// a lattice of walls on the large island: 24 rows of 32 edges along x and 32 columns of 24 along y, 1,536 edges
function lattice() {
  const doc = LayoutDefault.blank('l'),
    [x0, y0, W, H] = [4, -6, 32, 24]
  doc.floors = Array.from({ length: H }, (_, j) => ({ y: y0 + j, x: x0, n: W, st: 'carpet-blue', lv: 0 }))
  doc.walls = [
    ...Array.from({ length: H }, (_, j) => ({ e: `${x0},${y0 + j},n`, n: W, k: 'wall', st: 'brick' })),
    ...Array.from({ length: W }, (_, i) => ({ e: `${x0 + i},${y0},w`, n: H, k: 'wall', st: 'brick' })),
  ]
  return doc
}
const median = a => [...a].sort((x, y) => x - y)[a.length >> 1]

test('(e) setsOf by row and column: the same sets; 1,536 wall edges in ≤ 5 ms', async t => {
  // (the page's modules in this process: ShellPaint draws with the scene's)
  loadPage()
  const { LayoutBuild } = loadWeb('layout-build')
  const { ShellPaint } = loadWeb('shell-paint')
  const docs = [['default', LayoutDefault.make()], ['heavy()', heavy()], ['town()', town()], ["town('l')", town('l')],
    ['1,536 edges', lattice()]]
  for (const [name, doc] of docs) {
    const built = LayoutBuild.build(doc, { own: true }),
      p = ShellPaint.plan(built),
      segOf = new Map([...p.lines.flatMap(l => l.strips.map(s => [s, l])), ...p.other.map(r => [r.s, r])])
    if (name === '1,536 edges') assert.equal(built.shell.strips.reduce((a, s) => a + s.n, 0), 1536)
    const now = ShellPaint.setsOf(p, segOf),
      segNow = [...p.hung, ...p.doors].map(pc => pc.seg),
      was = oldSetsOf(p, segOf),
      segWas = [...p.hung, ...p.doors].map(pc => pc.seg)
    assert.deepEqual(segNow, segWas, `${name}: each piece on the same line`)
    assert.equal(now.sets.size, was.sets.size, name)
    for (const [s, set] of was.sets)
      for (const k of ['lines', 'other', 'hung', 'doors']) {
        const a = now.sets.get(s)[k]
        assert.ok(a.length === set[k].length && a.every((x, i) => x === set[k][i]), `${name}: ${s.key} ${k}`)
      }
    for (const k of ['lines', 'other', 'hung', 'doors']) assert.equal(now.all[k], was.all[k])
    if (name !== '1,536 edges') continue
    const time = f => {
      const ms = []
      for (let i = 0; i < 7; i++) {
        const t0 = performance.now()
        f()
        ms.push(performance.now() - t0)
      }
      return median(ms)
    }
    const fast = time(() => ShellPaint.setsOf(p, segOf)),
      slow = time(() => oldSetsOf(p, segOf))
    t.diagnostic(`1,536 edges (${p.lines.length} lines, ${built.shell.strips.length} strips): setsOf ` +
      `${fast.toFixed(2)} ms, every line against every other ${slow.toFixed(1)} ms`)
    assert.ok(fast <= 5, `setsOf ${fast} ms`)
  }
})
