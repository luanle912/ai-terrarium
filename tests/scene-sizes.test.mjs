// The scene follows its Built's frame (GĐ4a Task 5, docs/plans/2026-11-23-island-builder-gd4a-plan.md D6): an island
// of another size adopted at runtime sizes the scene canvas to that frame at the same k (not only when k changes),
// sends the camera home (Task 6 makes the home each size's), bakes the island at the new frame, and sizes nothing on
// the frames after. No canvas passes the medium one's at 4 (about 16.4 MP): the large island's k stops at its kMax.
// Every scene (tests/scene-oplog.mjs, 6 moments x 0 / 16 agents) on the small and large blank islands (GĐ4a's, their
// lake and mountain items where that land had them, and since GĐ4b Task 3 the bare ones too) and the large town draws
// without throwing and paints nothing past its frame; the builder's overlay takes each size's frame.
// Each run is a page of its own (tests/scene-sizes.mjs, a worker).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { SCENES, sceneName } from './scene-oplog.mjs'
import { followRun, framedRun, overlayRun } from './scene-sizes.mjs'
import { town } from '../tools/fixtures/town-layout.js'
import { oldBlank } from './gd4a-docs.mjs'

const { LayoutDefault } = loadWeb('layout-default')
const { LayoutFrame } = loadWeb('layout-frame')
const { CameraLogic } = loadWeb('camera-logic')
const F = size => LayoutFrame.of(size)
// the medium canvas at k 4, the largest any scene canvas may be
const M4 = Math.round(F('m').LW * 4) * Math.round(F('m').LH * 4)

test('renderScale stops at the kMax it is given; 4 when given none (as before)', () => {
  assert.equal(CameraLogic.renderScale(1400, 2, 3, 700), 4)
  const kl = LayoutFrame.kMax(F('l'))
  assert.ok(kl > 3.5 && kl < 3.6, String(kl))
  assert.equal(CameraLogic.renderScale(1232, 2, 4, 1232, kl), kl)
  assert.equal(CameraLogic.renderScale(1232, 2, 1, 1232, kl), 2)
  assert.equal(CameraLogic.renderScale(200, 1, 1, 700, kl), 1)
})

test('the scene canvas follows the frame: m to l to m to s to l, the camera home, k with it', async () => {
  const docs = [LayoutDefault.blank('l'), null, LayoutDefault.blank('s'), town('l')]
  const [today, ...runs] = await followRun(docs)
  assert.deepEqual([today.w, today.h, today.k], [1104 * 2, 931 * 2, 2])
  runs.forEach((r, i) => {
    const size = docs[i] ? docs[i].size : 'm', f = F(size), at = `${i}: ${size}`
    assert.equal(r.size, size, at)
    assert.deepEqual([r.LW, r.LH, r.FH], [f.LW, f.LH, f.FH], at + ': the scene took the frame')
    // the camera at home (GĐ4a Task 6, CameraLogic.home): the whole island at zoom 1 on m and s; on l zoomed to
    // LW_l / LW_m (a tile as large as the medium one's), its pan the home's; kZoom with it at once
    const hz = Math.max(1, f.LW / 1104)
    if (hz === 1) assert.deepEqual(r.cam, { z: 1, tx: 0, ty: 0 }, at + ': the camera home')
    else assert.ok(Math.abs(r.cam.z - hz) < 1e-12 && (r.cam.tx || r.cam.ty), at + ': ' + JSON.stringify(r.cam))
    assert.equal(r.kZoom, r.cam.z, at)
    // the same k (2) at zoom 1: only the frame changed, and the canvas is sized to it; on l k follows the home zoom
    // (renderScale's half steps: 2.5)
    assert.equal(r.k, hz === 1 ? 2 : CameraLogic.renderScale(f.LW, 2, hz, f.LW, LayoutFrame.kMax(f)), at)
    if (hz !== 1) assert.equal(r.k, 2.5, at)
    assert.deepEqual([r.w, r.h], [Math.round(f.LW * r.k), Math.round(f.LH * r.k)], at + ': the canvas')
    assert.equal(r.sized, 2, at + ': sized once (width, height)')
    assert.deepEqual(r.bake, [r.w, r.h], at + ': the island baked at the new frame')
    assert.equal(r.renders, 1, at + ': the page laid out again once')
    // the next frame sizes nothing and lays out nothing again
    assert.equal(r.again.sized, 0, at + ': the next frame')
    assert.deepEqual([r.again.w, r.again.h, r.again.renders], [r.w, r.h, 1], at)
  })
  assert.deepEqual([runs[1].w, runs[1].h], [1104 * 2, 931 * 2], 'back on m: 1104 k')
})

test('zoomed in all the way, no scene canvas passes the medium one at k 4 (the large one stops at kMax)', async () => {
  const runs = await followRun([LayoutDefault.blank('s'), null, town('l')])
  for (const r of runs.slice(1)) {
    const z = r.zoomed, size = r.size
    assert.equal(z.k, Math.min(4, LayoutFrame.kMax(F(size))), size)
    assert.ok(z.w * z.h <= M4, `${size}: ${z.w} x ${z.h} = ${z.w * z.h} > ${M4}`)
    assert.ok(z.w * z.h <= 16_777_216, size)
    assert.deepEqual(z.bake, [z.w, z.h], size + ': the island baked as large')
  }
  // the large island at 4 would be 4928 x 4152, about 20.5 MP (GĐ4a Task 12's frame, 1232 x 1038)
  const l = runs[3].zoomed
  assert.ok(l.k < 3.7 && l.w * l.h > 16e6, JSON.stringify(l))
})

// (the least a scene draws: over 300 calls with a lake and a mountain; a bare island, its land and sky alone, over 60)
const DOCS = [["GĐ4a blank('s')", () => oldBlank('s'), 300], ["GĐ4a blank('l')", () => oldBlank('l'), 300],
  ["town('l')", () => town('l'), 300], ["blank('s')", () => LayoutDefault.blank('s'), 60],
  ["blank('l')", () => LayoutDefault.blank('l'), 60]]
test('every scene on the small and large islands and the large town draws, and nothing past its frame', async () => {
  const docs = DOCS.map(([name, make, least]) => [name, make(), least])
  const runs = await Promise.all(docs.flatMap(([, doc]) => SCENES.map(s => framedRun(s, doc))))
  const bad = [], M = LayoutFrame.MARGIN
  runs.forEach((r, j) => {
    const [name, doc, least] = docs[Math.floor(j / SCENES.length)], s = SCENES[j % SCENES.length]
    const at = `${name} ${sceneName(s)}`
    if (r.threw) return bad.push(`${at} threw: ${r.threw.split('\n').slice(0, 4).join(' | ')}`)
    const f = F(doc.size)
    if (r.LW !== f.LW || r.LH !== f.LH) bad.push(`${at}: drawn at ${r.LW} x ${r.LH}`)
    if (!(r.count > least)) bad.push(`${at}: ${r.count} calls`)
    for (const side of ['left', 'top', 'right', 'bottom'])
      if (r.over[side] > M[side]) bad.push(`${at}: ${r.over[side]} px past the ${side}: ${r.worst[side]}`)
  })
  assert.deepEqual(bad, [])
})

test("the builder's overlay takes each size's frame", async () => {
  const runs = await Promise.all([LayoutDefault.make(), town('s'), town('l')].map(overlayRun))
  for (const [r, size] of runs.map((r, i) => [r, 'msl'[i]])) {
    assert.deepEqual(r.frame, F(size), size)
    assert.deepEqual([r.w, r.h], [Math.round(F(size).LW * 2), Math.round(F(size).LH * 2)], size)
    assert.ok(r.paints > 100, size + ': ' + r.paints)
  }
})
