// ux4 Teleport 1: frame after frame while people teleport, the teleport's drawing allocates nothing: the frame's
// list of items and its entries (web/office-draw-teleport.js tpItems, a pool), the kit the styles share
// (web/tp-kit.js), the person's remapped passes (web/tp-person.js), the clock (web/teleport-logic.js), the walk
// that draws them (web/office-draw-walk.js) and the magic circle, the default style and the one reduced motion
// draws (web/tp-style-circle.js). tests/frame-alloc.test.mjs's scenes pin teleports off (tests/scene-oplog.mjs
// loadPage); here they are on (tests/tp-alloc.mjs): five people teleporting, one per style (the circle, a ground
// trip with lasting marks, an air trip with marks, a ground trip, one with no trip drawn), each clock run through
// every phase again and again, 240 frames, the last 180 under the heap's sampling profiler, 60 a profile. One object
// a frame is 60 in every profile; no site of these modules makes that many in every one. The other styles' own
// sites are listed as a diagnostic (their hooks are theirs to tune).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tpAlloc } from './tp-alloc.mjs'

const FRAMES = 180,
  CHUNK = 60
const STYLES = ['circle', 'bolt', 'broom', 'dashrun', 'respawn']
const OURS = /^(\S+ < )?\S+ (office-draw-teleport|tp-kit|tp-person|teleport-logic|office-draw-walk|tp-style-circle)\.js:/

test('teleports playing: the teleport\'s frame, its kit, the person\'s passes and the circle allocate nothing', async t => {
  const r = await tpAlloc({ styles: STYLES, frames: FRAMES, chunk: CHUNK, warm: 60,
    files: '/web/(office-draw-teleport|tp-[a-z0-9-]+|teleport-logic|office-draw-walk)\\.js$' })
  // (what the brief asks for, there in the sampled frames: every style's trip but the one with none, and marks)
  for (const s of ['circle', 'bolt', 'broom', 'dashrun']) assert.ok(r.seen[s].trip > 0, `${s}: ${JSON.stringify(r.seen)}`)
  for (const s of ['bolt', 'broom']) assert.ok(r.seen[s].mark > 0, `${s}'s marks: ${JSON.stringify(r.seen)}`)
  const least = r.byChunk.map(([k, n]) => [k, Math.min(...n)])
  assert.deepEqual(least.filter(([k, n]) => n >= CHUNK && OURS.test(k)), [], 'allocates frame after frame')
  // (and the profiler sees the styles' code: what their own hooks make lands in it)
  assert.ok(r.byChunk.some(([k]) => /tp-style-/.test(k)), JSON.stringify(least))
  const theirs = least.filter(([k, n]) => n >= CHUNK && !OURS.test(k)).sort((a, b) => b[1] - a[1])
  t.diagnostic('the other styles\' own sites, objects per profile: ' + JSON.stringify(theirs))
})
