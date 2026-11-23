// The large island's still things drawn from images (GĐ4a Task 11, the plan's lever 3; web/draw-sprite.js,
// web/desk-sprite.js):
//   (a) only the large island's Built draws so (DrawSprite.on): the small and the medium never, so their frames are
//       call for call as before (the default's op-log: tests/scene-oplog.test.mjs)
//   (b) shape: a list's box holds every point it draws (a stroke's half width round it); a list that moves the
//       canvas, clips, writes text, draws an image, clears or composites otherwise is never an image; what it leaves
//       set (outside its save/restore) and what it reads from the canvas before setting it
//   (c) draw: the image is the list replayed at (k, 0, 0, k, -X, -Y), drawn once and copied after (no new canvas,
//       no replay) until the list, k or what it reads from the canvas changes; the copy lands a device px to a device
//       px at (X, Y), only the strip's columns of it; the canvas is left as the replay leaves it
//   (d) the desk in parts: F.deskStill then F.deskLive draw the very calls F.desk draws (as many of each, the same
//       arguments), for every screen mode, with and without the mug, lit or not
//   (e) town('l') in node: a frame with the still things from images makes far fewer calls on the frame's canvas
import { test as nodeTest } from 'node:test'
import assert from 'node:assert/strict'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { loadWeb } from './web.mjs'
import { recordScene } from './scene-oplog.mjs'

// (the worker below loads this file again: its tests run in the main thread only)
const test = isMainThread ? nodeTest : () => {}
const { DrawSprite } = loadWeb('draw-sprite')
const { DrawList } = loadWeb('draw-list')

// a canvas that logs its calls ([name, ...args]; a property set ['=', name, value])
function logCanvas(w = 0, h = 0) {
  const log = [],
    st = {
      ...{ fillStyle: '#000000', strokeStyle: '#000000', globalAlpha: 1, lineWidth: 1, imageSmoothingEnabled: true },
      ...{ lineCap: 'butt', lineJoin: 'miter', miterLimit: 10, globalCompositeOperation: 'source-over' },
    }
  const ctx = new Proxy(st, {
    get: (o, k) =>
      k in o || typeof k !== 'string'
        ? o[k]
        : k === 'log'
          ? log
          : k === 'canvas'
            ? cv
            : (...a) => log.push([k, ...a]),
    set: (o, k, v) => ((o[k] = v), log.push(['=', k, v]), true),
  })
  const cv = { width: w, height: h, getContext: () => ctx }
  return cv
}

test('(a) the large island only', () => {
  assert.equal(DrawSprite.on({ size: 'l' }), true)
  assert.equal(DrawSprite.on({ size: 'm' }), false)
  assert.equal(DrawSprite.on({ size: 's' }), false)
  assert.equal(DrawSprite.on(null), false)
  DrawSprite.state.force = true
  assert.equal(DrawSprite.on({ size: 'm' }), true)
  DrawSprite.state.force = null
})

test('(b) a list as an image: its box, what it leaves set, what it reads', () => {
  const list = [
    ['=', 'fillStyle', '#ff0000'],
    ['beginPath'],
    ['moveTo', 10, 20],
    ['lineTo', 30, 5],
    ['lineTo', 12, 40],
    ['fill'],
    ['save'],
    ['=', 'lineWidth', 4],
    ['stroke'],
    ['restore'],
    ['fillRect', -3, 2, 5, 6],
  ]
  const s = DrawSprite.shape(list)
  // every point inside, with the widest stroke's half width and a pixel round it
  assert.deepEqual(s.b, [-3 - 3, 2 - 3, 30 + 3, 40 + 3])
  // fillStyle left set; lineWidth set inside save/restore only
  assert.deepEqual(s.end, [['fillStyle', '#ff0000']])
  // the fill reads alpha, stroke style and line width from the canvas (not fillStyle: set before)
  assert.ok(s.inh.includes('globalAlpha') && s.inh.includes('strokeStyle') && s.inh.includes('lineWidth'))
  assert.ok(!s.inh.includes('fillStyle'))
  assert.equal(DrawSprite.shape(list), s, 'worked out once')
  for (const bad of [
    [['setTransform', 1, 0, 0, 1, 0, 0]],
    [['rect', 0, 0, 1, 1], ['clip']],
    [['fillText', 'a', 0, 0]],
    [['drawImage', {}, 0, 0]],
    [['clearRect', 0, 0, 1, 1]],
    [['=', 'globalCompositeOperation', 'lighter']],
    [['setLineDash', [2, 2]]],
  ]) {
    const l = [['moveTo', 0, 0], ['lineTo', 1, 1], ...bad, ['fill']]
    if (bad[0][0] === 'setTransform') l.moves = true
    assert.equal(DrawSprite.shape(l), null, bad[0][0])
  }
})

test('(c) drawn once into its image, copied after, a device px to a device px', () => {
  const made = []
  globalThis.document = { createElement: () => (made.push(logCanvas()), made.at(-1)) }
  try {
    const frame = logCanvas(1000, 800).getContext('2d'),
      holder = {},
      list = [['=', 'fillStyle', '#123456'], ['fillRect', 10, 20, 30, 40]],
      k = 2.5
    frame.globalAlpha = 0.5
    frame.log.length = 0
    assert.equal(DrawSprite.draw(frame, holder, list, k), true)
    assert.equal(made.length, 1, 'one image made')
    const img = made[0],
      g = img.getContext('2d'),
      { X, Y, W, H } = holder.spr
    // the box (10..40, 20..60, a line's half width and a pixel round it: 8.5..41.5, 18.5..61.5) at k, a px more
    assert.deepEqual([X, Y, W, H], [20, 45, 85, 110])
    assert.deepEqual([img.width, img.height], [W, H])
    assert.deepEqual(g.log.find(c => c[0] === 'setTransform' && c[1] === k), ['setTransform', k, 0, 0, k, -X, -Y])
    assert.deepEqual(g.log.filter(c => c[0] === 'fillRect'), [['fillRect', 10, 20, 30, 40]])
    // the copy: at alpha 1 (the image has the list's alpha), at (X, Y) device px under the frame's (k) transform
    const copy = frame.log.filter(c => c[0] === 'drawImage')
    assert.deepEqual(copy, [['drawImage', img, 0, 0, W, H, X / k, Y / k, W / k, H / k]])
    assert.deepEqual(frame.log.filter(c => c[0] === '=' && c[1] === 'globalAlpha').map(c => c[2]), [1, 0.5])
    assert.equal(frame.fillStyle, '#123456', 'the canvas left as the replay leaves it')
    // again: no new image, no replay into it
    const n = g.log.length
    frame.log.length = 0
    DrawSprite.draw(frame, holder, list, k)
    assert.equal(made.length, 1)
    assert.equal(g.log.length, n)
    assert.equal(frame.log.filter(c => c[0] === 'drawImage').length, 1)
    // only the strip's columns copied
    frame.log.length = 0
    DrawSprite.draw(frame, holder, list, k, X + 10, X + 20)
    assert.deepEqual(frame.log.find(c => c[0] === 'drawImage').slice(2, 6), [10, 0, 10, H])
    // a strip with none of its columns: nothing copied
    frame.log.length = 0
    DrawSprite.draw(frame, holder, list, k, X + W + 5, X + W + 50)
    assert.equal(frame.log.filter(c => c[0] === 'drawImage').length, 0)
    // a new list, a new k, a new inherited alpha: drawn again into the same image
    const l2 = [['fillRect', 10, 20, 30, 40]]
    DrawSprite.draw(frame, holder, l2, k)
    const m = g.log.length
    assert.ok(m > n, 'a new list is drawn into the image')
    DrawSprite.draw(frame, holder, l2, k)
    assert.equal(g.log.length, m)
    frame.globalAlpha = 0.25
    DrawSprite.draw(frame, holder, l2, k)
    assert.ok(g.log.length > m, 'what it reads from the canvas changed')
    DrawSprite.draw(frame, holder, l2, 2)
    assert.equal(made.length, 1, 'still the one image')
    // a list that cannot be an image: false (the caller replays it)
    const moves = [['setTransform', 1, 0, 0, 1, 0, 0], ['fillRect', 0, 0, 1, 1]]
    moves.moves = true
    assert.equal(DrawSprite.draw(frame, {}, moves, k), false)
  } finally {
    delete globalThis.document
  }
})

test('(d) the desk in parts draws what F.desk draws', () => {
  const { OfficeDecor } = loadWeb('office-decor'),
    { F, kit } = OfficeDecor,
    rec = DrawList.recorder(),
    real = logCanvas().getContext('2d')
  const calls = fn => {
    const list = []
    fn(kit(rec.start(list, real), 100, 50))
    return list.map(c => JSON.stringify(c)).sort()
  }
  for (const screen of ['code', 'read', 'term', 'think', 'perm', 'error', 'done', 'off'])
    for (const noMug of [false, true])
      for (const lit of [0, 0.4, 1, undefined])
        for (const t of [0, 1.37]) {
          const o = { screen, noMug, lit, wood: 1 }
          assert.deepEqual(
            calls(K => (F.deskStill(K, o), F.deskLive(K, t, o))),
            calls(K => F.desk(K, t, o)),
            `${screen} ${noMug} ${lit} ${t}`,
          )
          // the still parts turn on no time and no lit
          assert.deepEqual(calls(K => F.deskStill(K, o)), calls(K => F.deskStill(K, { ...o, lit: 0.7 })))
        }
})

// a frame of town('l') at a December noon, 16 agents, the still things from images or not: the frame's calls
const frameCalls = sprites =>
  new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { spritesFrame: sprites } })
    w.once('message', resolve)
    w.once('error', reject)
  })
if (!isMainThread && workerData?.spritesFrame !== undefined) {
  const { town } = await import('../tools/fixtures/town-layout.js')
  const afterLoad = () => {
    const { LayoutBuild } = loadWeb('layout-build')
    loadWeb('office-scene').adopt(LayoutBuild.build(town('l'), { events: ['christmas'], own: true }).legacy)
    // (the adopted view has no size of its own here: what the page's Built has, forced)
    loadWeb('draw-sprite').DrawSprite.state.force = workerData.spritesFrame
  }
  const scene = { at: '2026-12-20T12:00:00', agents: 16, seed: 1, sleigh: false }
  parentPort.postMessage(recordScene(scene, { afterLoad, steps: 40 }).count)
}

test("(e) town('l'): far fewer calls on the frame's canvas", async t => {
  const [off, on] = [await frameCalls(false), await frameCalls(true)]
  t.diagnostic(`${on} calls with images, ${off} without`)
  assert.ok(on < off * 0.75, `${on} calls with images, ${off} without`)
})
