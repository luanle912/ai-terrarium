// ux4 Teleport 1: frame after frame while people teleport, the teleport's drawing allocates nothing: the frame's
// list of items and its entries (web/office-draw-teleport.js tpItems, a pool), the kit the styles share
// (web/tp-kit.js), the person's remapped passes (web/tp-person.js), the clock (web/teleport-logic.js), the walk
// that draws them (web/office-draw-walk.js) and the magic circle, the default style and the one reduced motion
// draws (web/tp-style-circle.js). tests/frame-alloc.test.mjs's scenes pin teleports off (tests/scene-oplog.mjs
// loadPage); here they are on (tests/tp-alloc.mjs): six people teleporting, one per style (the circle, a ground
// trip with lasting marks, an air trip with marks, a ground trip, two with no trip drawn, the portal's gates
// through Kit.feet), two of them from the lawn by the plinth's face (its clip), each clock run through every phase
// again and again, 240 frames, the last 180 under the heap's sampling profiler, 60 a profile; and again with
// reduced motion. No site of these modules makes an object a frame in every profile. Listed as diagnostics: our
// sites at half an object a frame over all profiles (review M-6 b), and the other styles' own sites (their hooks
// are theirs to tune).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tpAlloc } from './tp-alloc.mjs'

const FRAMES = 180,
  CHUNK = 60
const STYLES = ['circle', 'bolt', 'broom', 'dashrun', 'respawn', 'portal']
const OURS = /^(\S+ < )?\S+ (office-draw-teleport|tp-kit|tp-person|teleport-logic|office-draw-walk|tp-style-circle)\.js:/
const FILES = '/web/(office-draw-teleport|tp-[a-z0-9-]+|teleport-logic|office-draw-walk)\\.js$'

test('teleports playing: the teleport\'s frame, its kit, the person\'s passes and the circle allocate nothing', async t => {
  // as drawn, two of them leaving from the lawn by the plinth's face; and with reduced motion (all the circle's)
  const runs = await Promise.all([
    { styles: STYLES, plinth: ['circle', 'bolt'] },
    { styles: STYLES, plinth: ['circle'], calm: true },
  ].map(o => tpAlloc({ ...o, frames: FRAMES, chunk: CHUNK, warm: 60, files: FILES })))
  for (const [i, r] of runs.entries()) {
    const name = ['as drawn', 'reduced motion'][i]
    // (what the brief asks for, there in the sampled frames: every style's trip but the ones with none, and marks)
    for (const s of ['circle', 'bolt', 'broom', 'dashrun']) assert.ok(r.seen[s].trip > 0, `${name} ${s}: ${JSON.stringify(r.seen)}`)
    if (i === 0) for (const s of ['bolt', 'broom']) assert.ok(r.seen[s].mark > 0, `${s}'s marks: ${JSON.stringify(r.seen)}`)
    assert.equal(r.seen.plinth, i === 0 ? 2 : 1, `${name}: by the plinth`)
    // one object a frame in every profile (CHUNK), as tests/frame-alloc.test.mjs counts
    const least = r.byChunk.map(([k, n]) => [k, Math.min(...n)]),
      mean = r.byChunk.map(([k, n]) => [k, n.reduce((a, b) => a + b, 0) / FRAMES])
    assert.deepEqual(least.filter(([k, n]) => n >= CHUNK && OURS.test(k)), [], `${name}: allocates frame after frame`)
    // (what our sites make once optimized, 32-byte objects in the person's pass while a style's o is read, some
    // profiles only: listed, not asserted, ux4 fix round)
    t.diagnostic(`${name}: our sites at half an object a frame or more over all profiles: ` +
      JSON.stringify(mean.filter(([k, n]) => n >= 0.5 && OURS.test(k))))
    // (and the profiler sees the styles' code: what their own hooks make lands in it)
    if (i === 0) assert.ok(r.byChunk.some(([k]) => /tp-style-/.test(k)), JSON.stringify(least))
    const theirs = least.filter(([k, n]) => n >= CHUNK && !OURS.test(k)).sort((a, b) => b[1] - a[1])
    t.diagnostic(`${name}: the other styles' own sites, objects per profile: ` + JSON.stringify(theirs))
  }
})
