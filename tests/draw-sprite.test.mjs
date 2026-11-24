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
//   (f) town('l') in node, 120 frames in a row after two (fix round 1, I1): with the picture's time standing still,
//       no image is drawn again with nobody about, and with people walking only a desk whose owner sits, gets up or
//       changes status; with time going on, a window's next state too (never a new k, never what the frame left
//       set); with nobody about and time going on, as good as none, none at a state seen before (GĐ4b Task 9, M2: a
//       window's view drawn over its still picture); a Built not drawn for KEEP frames has
//       its images let go (closed, dropped)
import { test as nodeTest } from 'node:test';
import assert from 'node:assert/strict';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { loadWeb } from './web.mjs';
import { recordScene } from './scene-oplog.mjs';

// (the worker below loads this file again: its tests run in the main thread only)
const test = isMainThread ? nodeTest : () => {};
const { DrawSprite } = loadWeb('draw-sprite');
const { DrawList } = loadWeb('draw-list');

// a canvas that logs its calls ([name, ...args]; a property set ['=', name, value])
function logCanvas(w = 0, h = 0) {
  const log = [],
    st = {
      ...{ fillStyle: '#000000', strokeStyle: '#000000', globalAlpha: 1, lineWidth: 1, imageSmoothingEnabled: true },
      ...{ lineCap: 'butt', lineJoin: 'miter', miterLimit: 10, globalCompositeOperation: 'source-over' },
    };
  const ctx = new Proxy(st, {
    get: (o, k) =>
      k in o || typeof k !== 'string' ? o[k] : k === 'log' ? log : k === 'canvas' ? cv : (...a) => log.push([k, ...a]),
    set: (o, k, v) => ((o[k] = v), log.push(['=', k, v]), true),
  });
  const cv = { width: w, height: h, getContext: () => ctx };
  return cv;
}

test('(a) the large island only', () => {
  assert.equal(DrawSprite.on({ size: 'l' }), true);
  assert.equal(DrawSprite.on({ size: 'm' }), false);
  assert.equal(DrawSprite.on({ size: 's' }), false);
  assert.equal(DrawSprite.on(null), false);
  DrawSprite.state.force = true;
  assert.equal(DrawSprite.on({ size: 'm' }), true);
  DrawSprite.state.force = null;
});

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
  ];
  const s = DrawSprite.shape(list);
  // every point inside; the widest line it sets
  assert.deepEqual(s.b, [-3, 2, 30, 40]);
  assert.equal(s.lw, 4);
  // fillStyle left set; lineWidth set inside save/restore only
  assert.deepEqual(s.end, [['fillStyle', '#ff0000']]);
  // by call kind (I1): the fill reads alpha (its fill style set before it); the stroke its pen but the width it sets
  assert.deepEqual(s.inh, ['globalAlpha', 'strokeStyle', 'lineCap', 'lineJoin', 'miterLimit']);
  // a list that only fills reads no pen; one that only strokes reads no fill style
  assert.deepEqual(
    DrawSprite.shape([
      ['=', 'fillStyle', '#fff'],
      ['fillRect', 0, 0, 1, 1],
    ]).inh,
    ['globalAlpha'],
  );
  assert.deepEqual(
    DrawSprite.shape([
      ['=', 'strokeStyle', '#fff'],
      ['=', 'lineWidth', 2],
      ['moveTo', 0, 0],
      ['lineTo', 4, 2],
      ['stroke'],
    ]).inh,
    ['lineCap', 'lineJoin', 'miterLimit', 'globalAlpha'],
  );
  assert.equal(DrawSprite.shape(list), s, 'worked out once');
  for (const bad of [
    [['setTransform', 1, 0, 0, 1, 0, 0]],
    [['rect', 0, 0, 1, 1], ['clip']],
    [['fillText', 'a', 0, 0]],
    [['drawImage', {}, 0, 0]],
    [['clearRect', 0, 0, 1, 1]],
    [['=', 'globalCompositeOperation', 'lighter']],
    [['setLineDash', [2, 2]]],
  ]) {
    const l = [['moveTo', 0, 0], ['lineTo', 1, 1], ...bad, ['fill']];
    if (bad[0][0] === 'setTransform') l.moves = true;
    assert.equal(DrawSprite.shape(l), null, bad[0][0]);
  }
});

test('(c) drawn once into its image, copied after, a device px to a device px', () => {
  const made = [];
  globalThis.document = { createElement: () => (made.push(logCanvas()), made.at(-1)) };
  try {
    const frame = logCanvas(1000, 800).getContext('2d'),
      holder = {},
      list = [
        ['=', 'fillStyle', '#123456'],
        ['fillRect', 10, 20, 30, 40],
      ],
      k = 2.5;
    frame.globalAlpha = 0.5;
    frame.log.length = 0;
    assert.equal(DrawSprite.draw(frame, holder, list, k), true);
    assert.equal(made.length, 1, 'one image made');
    const img = made[0],
      g = img.getContext('2d'),
      { X, Y, W, H } = holder.spr;
    // the box (10..40, 20..60, a miter's reach at line width 1 and a pixel round it: 2.2 css px) at k, a px more
    assert.deepEqual([X, Y, W, H], [18, 43, 89, 114]);
    assert.deepEqual([img.width, img.height], [W, H]);
    assert.deepEqual(
      g.log.find(c => c[0] === 'setTransform' && c[1] === k),
      ['setTransform', k, 0, 0, k, -X, -Y],
    );
    assert.deepEqual(
      g.log.filter(c => c[0] === 'fillRect'),
      [['fillRect', 10, 20, 30, 40]],
    );
    // the copy: at alpha 1 (the image has the list's alpha), at (X, Y) device px under the frame's (k) transform
    const copy = frame.log.filter(c => c[0] === 'drawImage');
    assert.deepEqual(copy, [['drawImage', img, 0, 0, W, H, X / k, Y / k, W / k, H / k]]);
    assert.deepEqual(
      frame.log.filter(c => c[0] === '=' && c[1] === 'globalAlpha').map(c => c[2]),
      [1, 0.5],
    );
    assert.equal(frame.fillStyle, '#123456', 'the canvas left as the replay leaves it');
    // again: no new image, no replay into it
    const n = g.log.length;
    frame.log.length = 0;
    DrawSprite.draw(frame, holder, list, k);
    assert.equal(made.length, 1);
    assert.equal(g.log.length, n);
    assert.equal(frame.log.filter(c => c[0] === 'drawImage').length, 1);
    // the frame's pen and fill style changing (what the frame left set) draw a fill-only list again never (I1)
    frame.strokeStyle = '#00ff00';
    frame.lineWidth = 7;
    frame.fillStyle = '#abcdef';
    DrawSprite.draw(frame, holder, list, k);
    assert.equal(g.log.length, n, 'a leftover pen or fill style draws nothing again');
    // only the strip's columns copied
    frame.log.length = 0;
    DrawSprite.draw(frame, holder, list, k, X + 10, X + 20);
    assert.deepEqual(frame.log.find(c => c[0] === 'drawImage').slice(2, 6), [10, 0, 10, H]);
    // a strip with none of its columns: nothing copied
    frame.log.length = 0;
    DrawSprite.draw(frame, holder, list, k, X + W + 5, X + W + 50);
    assert.equal(frame.log.filter(c => c[0] === 'drawImage').length, 0);
    // a new list, a new k, a new inherited alpha: drawn again into the same image
    const l2 = [['fillRect', 10, 20, 30, 40]];
    DrawSprite.draw(frame, holder, l2, k);
    const m = g.log.length;
    assert.ok(m > n, 'a new list is drawn into the image');
    DrawSprite.draw(frame, holder, l2, k);
    assert.equal(g.log.length, m);
    frame.globalAlpha = 0.25;
    DrawSprite.draw(frame, holder, l2, k);
    assert.ok(g.log.length > m, 'what it reads from the canvas changed');
    DrawSprite.draw(frame, holder, l2, 2);
    assert.equal(made.length, 1, 'still the one image');
    // a list that cannot be an image: false (the caller replays it)
    const moves = [
      ['setTransform', 1, 0, 0, 1, 0, 0],
      ['fillRect', 0, 0, 1, 1],
    ];
    moves.moves = true;
    assert.equal(DrawSprite.draw(frame, {}, moves, k), false);
  } finally {
    delete globalThis.document;
  }
});

test('(d) the desk in parts draws what F.desk draws', () => {
  const { OfficeDecor } = loadWeb('office-decor'),
    { F, kit } = OfficeDecor,
    rec = DrawList.recorder(),
    real = logCanvas().getContext('2d');
  const calls = fn => {
    const list = [];
    fn(kit(rec.start(list, real), 100, 50));
    return list.map(c => JSON.stringify(c)).sort();
  };
  for (const screen of ['code', 'read', 'term', 'think', 'perm', 'error', 'done', 'off'])
    for (const noMug of [false, true])
      for (const lit of [0, 0.4, 1, undefined])
        for (const t of [0, 1.37]) {
          const o = { screen, noMug, lit, wood: 1 };
          assert.deepEqual(
            calls(K => (F.deskStill(K, o), F.deskLive(K, t, o))),
            calls(K => F.desk(K, t, o)),
            `${screen} ${noMug} ${lit} ${t}`,
          );
          // the still parts turn on no time and no lit
          assert.deepEqual(
            calls(K => F.deskStill(K, o)),
            calls(K => F.deskStill(K, { ...o, lit: 0.7 })),
          );
        }
});

// a frame of town('l') at a December noon, 16 agents, the still things from images or not: the frame's calls
const frameCalls = sprites =>
  new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { spritesFrame: sprites } });
    w.once('message', resolve);
    w.once('error', reject);
  });
// (f): 120 frames of town('l') drawn after 42 steps, agents walking (or none); t: the picture's time standing still
// (fixed) or going on. What draw() drew again, by why.
const steadyRun = (agents, fixed, at = '2026-07-20T12:00:00') =>
  new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { steady: { agents, fixed, at } } });
    w.once('message', resolve);
    w.once('error', reject);
  });
if (!isMainThread && workerData?.steady) {
  const { town } = await import('../tools/fixtures/town-layout.js');
  const { agents, fixed, at } = workerData.steady;
  let DS, proto, out;
  const afterLoad = () => {
    const { LayoutBuild } = loadWeb('layout-build');
    loadWeb('office-scene').adopt(LayoutBuild.build(town('l'), { events: ['christmas'], own: true }).legacy);
    DS = loadWeb('draw-sprite').DrawSprite;
    DS.state.force = true;
    proto = loadWeb('office').ClaudeOffice.prototype;
  };
  const each = (i, o) => {
    if (i < 40) return;
    if (i === 42) for (const key of Object.keys(DS.STATS)) DS.STATS[key] = 0;
    proto.draw.call(o, fixed ? 100 : i * 0.05);
    if (i === 161) {
      out = { ...DS.STATS, groups: DS.GROUPS.length };
      // (the same 120 moments drawn again: every state of the picture seen once already, M2)
      const before = DS.STATS.redraws;
      for (let j = 42; j < 162; j++) proto.draw.call(o, fixed ? 100 : j * 0.05);
      out.again = DS.STATS.redraws - before;
    }
  };
  recordScene({ at, agents, seed: 1, sleigh: false }, { afterLoad, each, steps: 162 });
  parentPort.postMessage(out);
}
if (!isMainThread && workerData?.spritesFrame !== undefined) {
  const { town } = await import('../tools/fixtures/town-layout.js');
  const afterLoad = () => {
    const { LayoutBuild } = loadWeb('layout-build');
    loadWeb('office-scene').adopt(LayoutBuild.build(town('l'), { events: ['christmas'], own: true }).legacy);
    // (the adopted view has no size of its own here: what the page's Built has, forced)
    loadWeb('draw-sprite').DrawSprite.state.force = workerData.spritesFrame;
  };
  const scene = { at: '2026-12-20T12:00:00', agents: 16, seed: 1, sleigh: false };
  parentPort.postMessage(recordScene(scene, { afterLoad, steps: 40 }).count);
}

test("(e) town('l'): far fewer calls on the frame's canvas", async t => {
  const [off, on] = [await frameCalls(false), await frameCalls(true)];
  t.diagnostic(`${on} calls with images, ${off} without`);
  assert.ok(on < off * 0.75, `${on} calls with images, ${off} without`);
});

test("(f) town('l'): 120 frames in a row draw an image again only when its picture changes (I1)", async t => {
  for (const agents of [0, 16]) {
    const still = await steadyRun(agents, true),
      going = await steadyRun(agents, false);
    t.diagnostic(`${agents} agents: time still ${JSON.stringify(still)}; time going ${JSON.stringify(going)}`);
    // never for what the frame left set or a new k; with nobody about, nothing at all. With people, a desk's image
    // is drawn again only when its picture changes: its owner sits down or gets up (the chair's place), or their
    // status changes the screen's mode (its glow, the mug): a few times in 6 s, never frame after frame
    assert.equal(still.inh + still.k, 0, `${agents} agents, the picture's time still: ${JSON.stringify(still)}`);
    if (!agents) assert.equal(still.redraws, 0, JSON.stringify(still));
    else assert.ok(still.redraws <= 30, JSON.stringify(still));
    assert.equal(going.inh + going.k, 0, `${agents} agents, time going: ${JSON.stringify(going)}`);
    // the windows' views step a few times a second (each window's every third of a second): under two images a frame
    assert.ok(going.list <= 240, JSON.stringify(going));
    // (GĐ4b Task 9, M2) and their next state draws no image: what moves on a pane is drawn over its still picture,
    // so with nobody about time going on draws as good as none (144 before), and a state seen once draws none
    if (!agents) assert.ok(going.redraws <= 12, JSON.stringify(going));
    if (!agents) assert.equal(going.again, 0, JSON.stringify(going));
  }
  // (GĐ4b Task 10, Task 9 m1) at night too, Christmas: the stars and the lit windows (the panes' live states) are
  // drawn over the still picture, never as images again
  const night = await steadyRun(0, false, '2026-12-21T21:00:00');
  t.diagnostic(`0 agents, 21 Dec 21:00, time going: ${JSON.stringify(night)}`);
  assert.equal(night.inh + night.k, 0, JSON.stringify(night));
  assert.ok(night.redraws <= 12, JSON.stringify(night));
  assert.equal(night.again, 0, JSON.stringify(night));
});

test('(f) a Built not drawn for KEEP frames has its images let go', () => {
  const made = [];
  globalThis.document = { createElement: () => (made.push(logCanvas()), made.at(-1)) };
  try {
    const frame = logCanvas(1000, 800).getContext('2d'),
      A = { size: 'l' },
      B = { size: 'l' },
      holder = {},
      list = [
        ['=', 'fillStyle', '#123456'],
        ['fillRect', 10, 20, 30, 40],
      ];
    DrawSprite.frame(A, 2);
    DrawSprite.draw(frame, holder, list, 2);
    const h = holder.spr;
    assert.ok(h && h.img);
    for (let i = 0; i < 60; i++) DrawSprite.frame(B, 2);
    assert.ok(holder.spr, 'kept while A was drawn 60 frames ago');
    DrawSprite.frame(B, 2);
    assert.equal(holder.spr, null, 'let go');
    assert.equal(h.img, null);
    assert.ok(!DrawSprite.GROUPS.some(g => g.built === A));
    // drawn again: a new image
    DrawSprite.frame(A, 2);
    DrawSprite.draw(frame, holder, list, 2);
    assert.ok(holder.spr && holder.spr.img);
  } finally {
    delete globalThis.document;
  }
});
