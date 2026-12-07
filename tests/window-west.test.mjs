// A window on a left-hand wall (an edge's `w` side) is dressed for Christmas as one on a back wall is (GĐ4b Task 9,
// US-L7; GĐ3 Task 7 M7): its frost and its star land in its own glass, found pixel by pixel from what windowLeft
// draws; out of the season nothing; a window on a wall the cutaway lowers is not dressed. The default island has no
// window on a `w` edge: its WINDOWS (and so its op-log, tests/scene-oplog.test.mjs) stay as they were.
// And on the large island a window's view is three things (M2): what moves on its pane (clouds, stars, lit windows)
// split from the still picture, so its next state draws no new image (tests/draw-sprite.test.mjs (f)); drawn in parts
// it is pixel for pixel the window drawn whole.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWeb } from './web.mjs';
import { loadI18n } from './load-i18n.mjs';

loadI18n('vi');
globalThis.React ??= { createElement: () => null, Component: class {} };
// (what the painters make once: a canvas that takes any call)
globalThis.document ??= {
  createElement: () => {
    const g = new Proxy(
      {},
      { get: (o, k) => (k in o ? o[k] : /Gradient$/.test(k) ? () => ({ addColorStop() {} }) : () => {}) },
    );
    return { width: 0, height: 0, getContext: () => g };
  },
};

const { LayoutBuild } = loadWeb('layout-build');
const { LayoutDefault } = loadWeb('layout-default');
const S = loadWeb('office-scene');
const I = loadWeb('office-instances');
const { ShellPaint } = loadWeb('shell-paint');
const { ClaudeOffice } = loadWeb('office');
const { Theme } = loadWeb('theme');
const { mix } = loadWeb('decor-kit');
const DW = loadWeb('decor-wall');
loadWeb('office-draw-festive');

const XMAS = Theme.resolve({ season: 'winter', holiday: null, event: { key: 'christmas', since: 0 }, key: 'ww-x' });
const SUMMER = Theme.resolve({ season: 'summer', holiday: null, event: null, key: 'ww-s' });

// a canvas that logs its calls ([name, ...args]) and keeps its fill style
function logCtx() {
  const log = [];
  const st = { fillStyle: '#000000', strokeStyle: '#000000', globalAlpha: 1, lineWidth: 1, log };
  return new Proxy(st, {
    get: (o, k) => (k in o || typeof k !== 'string' ? o[k] : (...a) => log.push([k, ...a, o.fillStyle])),
    set: (o, k, v) => ((o[k] = v), true),
  });
}
// the pixels a call fills (fillRect only), as 'x,y'
const pixels = c => {
  const out = [];
  for (let x = c[1]; x < c[1] + c[3]; x++) for (let y = c[2]; y < c[2] + c[4]; y++) out.push(x + ',' + y);
  return out;
};

// The default with a window on the office's left wall (its own: the board, the ledges, the books and the clock off
// it) and a wide window on it too.
function westDoc() {
  const d = LayoutDefault.make();
  d.items = d.items.filter(i => !['board', 'ledges', 'books', 'clock'].includes(i.id));
  d.items.push({ id: 'west.win', d: 'wall.window', at: '0,9,w', u: 0.3 });
  d.items.push({ id: 'west.wide', d: 'wall.window-wide', at: '0,2,w' });
  return d;
}
const adopt = doc => {
  const built = LayoutBuild.build(doc, { events: ['christmas'], own: true });
  S.adopt(built);
  return built;
};

// The glass of each wall.window of the plan: the pixels its pane's sky rows fill (windowDraw's rows 2..31), drawn as
// the frame draws it (F.window, or windowLeft on a left-hand wall), by day and by night.
function glassOf(built) {
  const out = new Map();
  const sky = new Set();
  for (let y = 2; y < 32; y++) sky.add(mix('#0c1a33', '#24477a', y / 32)), sky.add(mix('#7cc4ff', '#d6efff', y / 32));
  for (const piece of ShellPaint.plan(built).hung) {
    if (piece.d !== 'wall.window') continue;
    const set = new Set();
    for (const df of [0, 1]) {
      const ctx = logCtx();
      piece.o.draw({ ctx, t: 3, df, th: {} }, { env: null });
      for (const c of ctx.log)
        if (c[0] === 'fillRect' && c[3] === 1 && sky.has(c[5])) for (const p of pixels(c)) set.add(p);
    }
    out.set(piece.o.inst.side + ':' + piece.o.inst.x + ',' + piece.o.inst.y, set);
  }
  return out;
}
const dress = (look, building = false, t = 3) => {
  const ctx = logCtx();
  ClaudeOffice.prototype.dressWalls.call({ building }, { ctx, t, df: 0, look });
  return ctx.log;
};

test("WINDOWS: the back walls' first in their order, then the left-hand walls', each with its side", () => {
  adopt(LayoutDefault.make());
  assert.deepEqual(
    I.WINDOWS.map(w => [w.id, w.x, w.y, w.side]),
    [1.6, 4.8, 11.6, 14.8].map((x, i) => ['window.' + i, x, 0, 'n']),
  );
  adopt(westDoc());
  assert.deepEqual(
    I.WINDOWS.map(w => [w.id, w.x, w.y, w.side, w.lowered]),
    [...[1.6, 4.8, 11.6, 14.8].map((x, i) => ['window.' + i, x, 0, 'n', false]), ['window.4', 0, 9.3, 'w', false]],
  );
});

test("24/12 21:00: a left-hand wall's window has its frost and its star in its own glass, pixel for pixel", () => {
  const built = adopt(westDoc()),
    glass = glassOf(built),
    west = glass.get('w:0,9');
  assert.ok(west && west.size === 34 * 30, `the west window's glass: ${west && west.size} px`);
  assert.equal(glass.size, 5);
  const log = dress(XMAS),
    rects = log.filter(c => c[0] === 'fillRect');
  // every pixel the dressing fills lies in a window's glass; the west one's has its share
  let inWest = 0;
  for (const c of rects) {
    const px = pixels(c),
      home = [...glass.values()].find(set => px.every(p => set.has(p)));
    assert.ok(home, `${JSON.stringify(c)} outside every window's glass`);
    if (home === west) inWest++;
  }
  // frost: 15 pairs of columns (a body and a rim each) and two crystals; the star: its thread and three rects
  assert.equal(inWest, 15 * 2 + 2 + 1 + 3, `${inWest} rects in the west window's glass`);
  assert.equal(rects.length, inWest * 5);
  // the star's glow (after dark) round a point of the west glass too
  const glows = log.filter(c => c[0] === 'drawImage');
  assert.equal(glows.length, 5);
  assert.ok(glows.some(c => west.has(c[2] + 12 + ',' + (c[3] + 10))));
});

test('20/7: no window is dressed; the wide window never (as on a back wall)', () => {
  adopt(westDoc());
  assert.equal(dress(SUMMER).length, 0);
  assert.ok(!I.WINDOWS.some(w => w.x === 0 && w.y === 2));
});

test("a left-hand wall's window the cutaway lowers is not dressed outside Build mode, dressed in it", async () => {
  const { town } = await import('../tools/fixtures/town-layout.js');
  // (town('l') and one more window on a building's east wall, a front the cutaway lowers)
  const doc = town('l');
  doc.items.push({ id: 'west.cut', d: 'wall.window', at: '30,-6,w', u: 0.3 });
  const built = adopt(doc),
    glass = glassOf(built),
    low = I.WINDOWS.filter(w => w.side === 'w' && w.lowered),
    up = I.WINDOWS.filter(w => w.side === 'w' && !w.lowered);
  assert.ok(low.length && up.length, `${low.length} lowered, ${up.length} standing on left-hand walls`);
  const count = (log, w) => {
    const set = glass.get('w:' + w.x + ',' + Math.floor(w.y));
    assert.ok(set, `${w.id}'s glass`);
    return log.filter(c => c[0] === 'fillRect' && pixels(c).every(p => set.has(p))).length;
  };
  const cut = dress(XMAS),
    whole = dress(XMAS, true);
  for (const w of low) assert.equal(count(cut, w), 0, w.id), assert.equal(count(whole, w), 36, w.id);
  for (const w of up) assert.equal(count(cut, w), 36, w.id);
});

// M2: a window's pane drawn as its still sky, then what moves on it, then what stands still over it (the blinds, the
// bars, the glare) is the pane drawn whole, pixel for pixel (a see-through fill over what it lies on), at every state
// of its day and its night: what moves is never under a still thing of the sky drawn after it.
test('the pane in three parts is the pane whole, at every state', () => {
  const paint = (night, t, parts) => {
    const px = new Map(),
      g = {
        fillStyle: '',
        fillRect(x, y, w, h) {
          const c = this.fillStyle;
          for (let i = x; i < x + w; i++)
            for (let j = y; j < y + h; j++) {
              const k = i + ',' + j;
              px.set(k, c.startsWith('rgba') ? px.get(k) + ' under ' + c : c);
            }
        },
      };
    for (const p of parts) DW.windowDraw(g, night, t, p);
    return px;
  };
  let n = 0;
  for (const night of [false, true])
    for (let t = 0; t < 60; t += 0.1) {
      const whole = paint(night, t, [0]),
        split = paint(night, t, [1, 2, 3]);
      assert.deepEqual([...split].sort(), [...whole].sort(), `night ${night}, t ${t}`);
      // (what moves is a few dozen pixels: the clouds, or the stars and the lit windows)
      const live = paint(night, t, [2]).size;
      assert.ok(live > 0 && live <= 60, `night ${night}, t ${t}: ${live} px move`);
      n++;
    }
  assert.ok(n > 1000);
});
