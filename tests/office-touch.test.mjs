// The builder by finger (web/office-touch.js, GĐ4a Task 9, plan Q10): the real page in node (ClaudeOffice over quiet
// canvases, in a worker of its own, as tests/office-build.test.mjs's edge-slide run), the medium island, a stage
// whose wrapper is laid out from its style. Pointer events are handed in as the browser would: the stage's capture
// listener (the builder's) first, then the page's own unless stopped.
//   - Select: a tap on an item selects it (no command); a finger's drag on it moves it (one command); on empty ground
//     the finger drags the camera: no box, no command
//   - Floor: a finger's stroke lays floor (one command); a second finger down mid-stroke drops it (no command, drag
//     null, nothing in past) and pinches the camera, no move reaching EditState meanwhile
//   - Place: the ghost at the finger, following it, put down at the lift (one command); lifted off the island, none
//   - Select many: two taps, two items selected
//   - a finger's move inside a cell, and the pinch's moves, make nothing of their own
//   - "?" while the size question asks opens no shortcuts (Task 8 review carry)
//   - the edge-slide's band (Task 6 review carry): the strip under a short panel is no edge; beside it, the panel's
//     own left edge is
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import v8 from 'node:v8';
import { readFileSync } from 'node:fs';
import { loadWeb } from './web.mjs';
import { loadPage } from './scene-oplog.mjs';

function quietCanvas() {
  const noop = () => {};
  const ctx = {
    fillStyle: '#000',
    strokeStyle: '#000',
    globalAlpha: 1,
    lineWidth: 1,
    font: '',
    globalCompositeOperation: '',
    imageSmoothingEnabled: true,
    textAlign: 'start',
    textBaseline: 'alphabetic',
  };
  for (const k of [
    'save',
    'restore',
    'scale',
    'rotate',
    'translate',
    'transform',
    'setTransform',
    'resetTransform',
    'beginPath',
    'closePath',
    'moveTo',
    'lineTo',
    'bezierCurveTo',
    'quadraticCurveTo',
    'arc',
    'arcTo',
    'ellipse',
    'rect',
    'roundRect',
    'clip',
    'setLineDash',
    'fill',
    'stroke',
    'fillRect',
    'strokeRect',
    'clearRect',
    'fillText',
    'strokeText',
    'drawImage',
    'putImageData',
  ])
    ctx[k] = noop;
  const grad = { addColorStop: noop };
  ctx.createLinearGradient = ctx.createRadialGradient = () => grad;
  ctx.getImageData = () => ({ width: 1, height: 1, data: new Uint8ClampedArray(4) });
  ctx.measureText = () => ({ width: 6 });
  const cv = { width: 0, height: 0, clientWidth: 0, clientHeight: 0, style: {}, getContext: () => ctx };
  ctx.canvas = cv;
  return cv;
}

async function run() {
  v8.setFlagsFromString('--no-turbo-inlining');
  v8.setFlagsFromString('--no-maglev-inlining');
  const { clockShim } = await import('../tools/cdp.mjs');
  const clock = clockShim(globalThis, new Date('2026-07-20T12:00:00').getTime());
  globalThis.requestAnimationFrame = f => setTimeout(() => f(0), 0);
  globalThis.cancelAnimationFrame = id => clearTimeout(id);
  loadPage();
  const { ClaudeOffice } = loadWeb('office');
  const { LayoutSync } = loadWeb('layout-sync');
  const { CameraLogic } = loadWeb('camera-logic');
  const { EditState } = loadWeb('edit-state');
  const scene = loadWeb('office-scene');
  const SW = 1180,
    SH = 820;
  const o = new ClaudeOffice({});
  o.setState = (p, cb) => {
    Object.assign(o.state, typeof p === 'function' ? p(o.state, o.props) : p);
    if (cb) cb();
  };
  const style = {
    setProperty(k, v) {
      this[k] = v;
    },
    ...CameraLogic.fitStyle(scene.LW, scene.LH, scene.FH),
  };
  const lay = () => {
    const [lw, lh] = style.aspectRatio.split(' / ').map(Number),
      fh = Number(/ \/ (\d+)\)\)$/.exec(style.width)[1]),
      cw = Math.min(SW, (SH * lw) / fh);
    return { cw, h: (cw * lh) / lw, ox: (SW - cw) / 2, oy: (SH - (cw * fh) / lw) / 2 };
  };
  o.wrapEl = {
    style,
    appendChild() {},
    removeChild() {},
    contains: () => true,
    get offsetWidth() {
      return lay().cw;
    },
    get offsetHeight() {
      return lay().h;
    },
    get offsetLeft() {
      return lay().ox;
    },
    get offsetTop() {
      return lay().oy;
    },
    getBoundingClientRect() {
      const l = lay(),
        c = o.cam;
      return { left: l.ox + c.tx, top: l.oy + c.ty, width: l.cw * c.z, height: l.h * c.z };
    },
  };
  o.canvas = quietCanvas();
  Object.defineProperty(o.canvas, 'clientWidth', { get: () => lay().cw });
  o.backCanvas = quietCanvas();
  o.frontCanvas = quietCanvas();
  // the builder's panel: 340 wide at the right, 10 from the top and the side; its height set per test
  const panel = { left: SW - 350, right: SW - 10, top: 10, bottom: SH - 10 };
  const on = new Map(); // the stage's listeners now, by event
  o.stageEl = {
    clientWidth: SW,
    clientHeight: SH,
    addEventListener: (k, f) => on.set(k, f),
    removeEventListener: (k, f) => on.get(k) === f && on.delete(k),
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    setPointerCapture() {},
    querySelector: q => (q === '[data-section="panel"]' ? { getBoundingClientRect: () => panel } : null),
  };
  o.forceUpdate = () => {};
  Object.assign(o.state, { dataSource: 'sim', agentCount: 0 });
  o.localBoot = true;
  o.startSource();
  const res = (status, b) => ({ ok: status === 200, status, json: async () => b });
  const fetch = async (url, opts = {}) =>
    (opts.method || 'GET') === 'GET' ? res(200, { rev: 0, layout: null }) : res(200, { ok: true, at: Date.now() });
  const store = new Map();
  LayoutSync.start(o, {
    adopt: scene.adopt,
    fetch,
    storage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
  });
  let ts = 1000;
  const frames = n => {
    for (let i = 0; i < n; i++) clock.tick(16), o.frame((ts += 16));
  };
  frames(3);
  const out = {};
  out.entered = await o.enterBuild();
  o.stagePad = 360; // (the panel's column: camBox leaves it out)
  const home = { ...o.cam },
    goHome = () => o.setCam({ ...home }); // (the places found below are at this view)
  // the island's cells on the screen; the browser's dispatch: the builder's capture listener, then the page's own
  const at = (x, y) => {
    const r = o.wrapEl.getBoundingClientRect(),
      k = r.width / scene.LW,
      [px, py] = scene.PG(x + 0.5, y + 0.5, 0);
    return [r.left + k * px, r.top + k * py];
  };
  let reduces = 0;
  const reduce = EditState.reduce;
  const fire = (kind, x, y, id = 1, more = {}) => {
    let stopped = false;
    const e = {
      button: 0,
      pointerId: id,
      isPrimary: id === 1,
      pointerType: 'touch',
      clientX: x,
      clientY: y,
      target: o.canvas,
      type: { down: 'pointerdown', move: 'pointermove', up: 'pointerup' }[kind],
      stopPropagation() {
        stopped = true;
      },
      stopImmediatePropagation() {
        stopped = true;
      },
      preventDefault() {},
      ...more,
    };
    if (kind === 'down') {
      o.buildPointerDown(e);
      if (!stopped) o.onDown(e);
    }
    if (kind === 'move') {
      o.buildPointerMove(e);
      if (!stopped) o.onDrag(e);
    }
    if (kind === 'up') {
      o.buildPointerUp(e);
      if (!stopped) o.onUp(e);
    }
    return e;
  };
  const drag = (x0, y0, x1, y1, n = 10, id = 1) => {
    fire('down', x0, y0, id);
    for (let i = 1; i <= n; i++) fire('move', x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, id);
    fire('up', x1, y1, id);
  };
  const past = () => o.edit.past.length;
  // a movable item in the view's middle, and a cell of empty lawn
  const items = o.edit.built.items.filter(p => !p.it.fixed && !p.it.at && p.def.movable && p.def.layer !== 'top');
  let item = null;
  for (const p of items) {
    const [x, y] = at(p.it.x, p.it.y);
    if (x < 200 || x > SW - 450 || y < 200 || y > SH - 200) continue;
    if (o.buildPoint({ clientX: x, clientY: y }).id === p.it.id) {
      item = { id: p.it.id, x, y, p };
      break;
    }
  }
  out.item = !!item;
  let lawn = null;
  for (let y = 4; y < 40 && !lawn; y++)
    for (let x = 4; x < 40 && !lawn; x++) {
      const [sx, sy] = at(x, y);
      if (sx < 200 || sx > SW - 450 || sy < 150 || sy > SH - 150) continue;
      // (the middle of the cell at its own height: a floor's is 8 px up)
      const z = o.buildPoint({ clientX: sx, clientY: sy }).tile.z,
        k = o.wrapEl.getBoundingClientRect().width / scene.LW,
        pt = o.buildPoint({ clientX: sx, clientY: sy - z * k });
      if (!pt.id && !pt.lock && pt.tile.x === x && pt.tile.y === y) lawn = { x: sx, y: sy - z * k, tile: pt.tile };
    }
  out.lawn = !!lawn;
  // ---- Select: a tap on an item selects it ----
  fire('down', item.x, item.y);
  fire('up', item.x, item.y);
  out.tap = { sel: o.edit.sel.slice(), past: past(), id: item.id, drag: o.edit.drag };
  // ---- a finger's drag on it: one move command ----
  const p0 = past(),
    xy0 = [item.p.it.x, item.p.it.y];
  drag(item.x, item.y, item.x + 40, item.y + 24);
  const moved = o.edit.draft.items.find(it => it.id === item.id);
  out.moveDrag = { commands: past() - p0, from: xy0, to: [moved.x, moved.y], drag: o.edit.drag };
  o.buildDo({ type: 'undo' });
  // ---- empty ground with Select: the camera, no box, no command ----
  {
    const p1 = past(),
      cam0 = { ...o.cam };
    o.setCam(CameraLogic.zoomAt(o.cam, lawn.x, lawn.y, 1.6, o.camBox())); // (the lawn kept under the finger)
    const cam1 = { ...o.cam };
    let boxes = 0;
    EditState.reduce = (s, a) => {
      const r = reduce(s, a);
      if (r.drag && r.drag.kind === 'box') boxes++;
      return r;
    };
    fire('down', lawn.x, lawn.y);
    for (let i = 1; i <= 10; i++) fire('move', lawn.x - i * 8, lawn.y - i * 5);
    const mid = { box: o.edit.drag };
    fire('up', lawn.x - 80, lawn.y - 50);
    EditState.reduce = reduce;
    out.ground = {
      commands: past() - p1,
      boxes,
      drag: mid.box,
      moved: o.cam.tx !== cam1.tx || o.cam.ty !== cam1.ty,
      zoomed: cam0.z !== cam1.z,
      sel: o.edit.sel.length,
    };
    goHome();
  }
  // ---- Floor: a finger's stroke, one command ----
  o.buildDo({ type: 'tool', tool: 'floor' });
  {
    const p1 = past();
    drag(lawn.x, lawn.y, lawn.x + 30, lawn.y + 20);
    out.floor = { commands: past() - p1, drag: o.edit.drag, tool: o.edit.tool };
    // Erase on (Task 11b): the same finger's stroke takes that floor away again, one command, no Alt
    const laid = JSON.stringify(o.edit.draft.floors),
      p2 = past();
    o.buildDo({ type: 'erase' });
    const keyed = o.buildUiKey && o.buildUiKey.er; // (the panel renders again: the toolbar's key holds it)
    drag(lawn.x, lawn.y, lawn.x + 30, lawn.y + 20);
    out.erase = { commands: past() - p2, gone: JSON.stringify(o.edit.draft.floors) !== laid, on: o.edit.erase, keyed };
    o.buildDo({ type: 'erase', on: false });
    o.buildDo({ type: 'undo' });
    o.buildDo({ type: 'undo' });
  }
  // ---- a second finger mid-stroke: no command, the drag dropped, the camera pinched ----
  {
    const p1 = past(),
      f0 = o.edit.future.length;
    fire('down', lawn.x, lawn.y, 1);
    for (let i = 1; i <= 4; i++) fire('move', lawn.x + i * 6, lawn.y + i * 4, 1);
    const stroking = o.edit.drag && o.edit.drag.kind;
    const cam0 = { ...o.cam };
    fire('down', lawn.x + 200, lawn.y, 2);
    const after = { drag: o.edit.drag, past: past() - p1, pinch: !!o.pinchAt };
    let n = 0;
    EditState.reduce = (s, a) => (n++, reduce(s, a));
    for (let i = 1; i <= 10; i++) {
      fire('move', lawn.x + 24 - i * 6, lawn.y + 16, 1);
      fire('move', lawn.x + 200 + i * 6, lawn.y, 2);
    }
    EditState.reduce = reduce;
    fire('up', lawn.x + 260, lawn.y, 2);
    fire('move', lawn.x - 40, lawn.y + 16, 1);
    fire('up', lawn.x - 40, lawn.y + 16, 1);
    out.pinch = {
      stroking,
      ...after,
      reduces: n,
      zoomed: o.cam.z > cam0.z,
      commands: past() - p1,
      future: o.edit.future.length - f0,
      end: o.edit.drag,
      pinchAt: o.pinchAt,
    };
  }
  // ---- Place: the ghost at the finger, following it, put down at the lift ----
  goHome();
  o.buildDo({ type: 'tool', tool: 'select' });
  o.buildDo({ type: 'pick', d: 'pot' });
  {
    const p1 = past();
    fire('down', lawn.x, lawn.y);
    const ghost = o.edit.placing && o.edit.placing.to && { ...o.edit.placing.to };
    const whilePressed = past() - p1;
    fire('move', lawn.x + 48, lawn.y + 30);
    const follow = o.edit.placing.to && { ...o.edit.placing.to };
    fire('up', lawn.x + 48, lawn.y + 30);
    const added = o.edit.draft.items.filter(it => it.d === 'pot');
    const last = o.edit.past.length > p1 ? o.edit.draft.items[o.edit.draft.items.length - 1] : null;
    out.place = {
      ghost,
      under: lawn.tile,
      whilePressed,
      follow,
      commands: past() - p1,
      at: last && [last.x, last.y],
      lift: follow && [follow.x, follow.y],
      pots: added.length,
    };
    // lifted off the island: nothing
    const p2 = past();
    if (o.edit.tool === 'place') {
      fire('down', lawn.x, lawn.y);
      fire('move', 5, 5);
      fire('up', 5, 5);
    }
    out.place.offIsland = { commands: past() - p2, ok: o.edit.placing ? o.edit.placing.ok : null };
    if (out.place.commands) o.buildDo({ type: 'undo' });
    o.buildDo({ type: 'esc' });
    o.buildDo({ type: 'esc' });
  }
  // ---- Select many: two taps, two items ----
  goHome();
  {
    const other = items.find(p => {
      if (p.it.id === item.id) return false;
      const [x, y] = at(p.it.x, p.it.y);
      return (
        x > 100 && x < SW - 400 && y > 100 && y < SH - 100 && o.buildPoint({ clientX: x, clientY: y }).id === p.it.id
      );
    });
    const [ox, oy] = at(other.it.x, other.it.y);
    o.buildDo({ type: 'view', patch: { multi: true } });
    const p1 = past();
    fire('down', item.x, item.y);
    fire('up', item.x, item.y);
    fire('down', ox, oy);
    fire('up', ox, oy);
    out.multi = { sel: o.edit.sel.slice().sort(), want: [item.id, other.it.id].sort(), commands: past() - p1 };
    // a tap on empty ground keeps them (Select many on)
    fire('down', lawn.x, lawn.y);
    fire('up', lawn.x, lawn.y);
    out.multi.kept = o.edit.sel.length;
    o.buildDo({ type: 'view', patch: { multi: false } });
    fire('down', lawn.x, lawn.y);
    fire('up', lawn.x, lawn.y);
    out.multi.cleared = o.edit.sel.length;
  }
  // ---- Select: a tap on a floor pins its building's panel, a tap on the lawn unpins (FW2 review 2); Esc with the
  // pointer still over that floor renders the panel again (the toolbar's key holds the pin: FW2 review 1) ----
  goHome();
  {
    const b = o.edit.built,
      k = o.wrapEl.getBoundingClientRect().width / scene.LW;
    let floor = null;
    for (let y = 1; y < 14 && !floor; y++)
      for (let x = 1; x < 27 && !floor; x++) {
        const [sx, sy] = at(x, y);
        if (sx < 200 || sx > SW - 450 || sy < 150 || sy > SH - 150) continue;
        const pt = o.buildPoint({ clientX: sx, clientY: sy - 8 * k }),
          i = b.grid.idx(x, y);
        if (!pt.id && !pt.lock && pt.tile.x === x && pt.tile.y === y && b.shell.bld[i] >= 0)
          floor = { x: sx, y: sy - 8 * k, tile: pt.tile };
      }
    // (a cell of grass: the test's lawn above may be the office's floor)
    let grass = null;
    for (let y = 16; y < 40 && !grass; y++)
      for (let x = 4; x < 40 && !grass; x++) {
        const [sx, sy] = at(x, y);
        if (sx < 200 || sx > SW - 450 || sy < 150 || sy > SH - 150) continue;
        const pt = o.buildPoint({ clientX: sx, clientY: sy }),
          i = b.grid.idx(x, y);
        if (!pt.id && !pt.lock && pt.tile.x === x && pt.tile.y === y && i >= 0 && b.shell.bld[i] < 0)
          grass = { x: sx, y: sy };
      }
    out.touchPin = { floor: !!floor, grass: !!grass };
    if (floor) {
      fire('down', floor.x, floor.y);
      fire('up', floor.x, floor.y);
      out.touchPin.pinned = o.edit.pin && [o.edit.pin.x, o.edit.pin.y];
      out.touchPin.want = [floor.tile.x, floor.tile.y];
      out.touchPin.commands = o.edit.past.length;
      // the pointer over that floor (a mouse would hover it), the panel rendered, then Esc
      o.buildDo({ type: 'move', tile: floor.tile, id: null, lock: null, slot: null, edge: null });
      o.buildUi(true);
      const k0 = o.buildUiKey;
      o.buildDo({ type: 'esc' });
      out.touchPin.esc = { pin: o.edit.pin, rendered: o.buildUiKey !== k0 };
      // pinned again by a tap, then a tap on the lawn
      fire('down', floor.x, floor.y);
      fire('up', floor.x, floor.y);
      out.touchPin.again = !!o.edit.pin;
      if (grass) fire('down', grass.x, grass.y), fire('up', grass.x, grass.y);
      out.touchPin.lawn = o.edit.pin;
    }
  }
  // ---- what a finger's moves make: inside a cell (the stroke), and the pinch ----
  {
    const { Session } = await import('node:inspector/promises');
    const OWN = /\/web\/(office-touch|office-build-input|office|camera-logic|edit-pick)\.js$/;
    const profile = async (n, fn) => {
      for (let i = 0; i < 3000; i++) fn(i); // (warm: the code optimised as it runs on the page)
      const ses = new Session();
      ses.connect();
      await ses.post('HeapProfiler.enable');
      await ses.post('HeapProfiler.startSampling', {
        samplingInterval: 1,
        includeObjectsCollectedByMajorGC: true,
        includeObjectsCollectedByMinorGC: true,
      });
      for (let i = 0; i < n; i++) fn(i);
      const { profile } = await ses.post('HeapProfiler.stopSampling');
      ses.disconnect();
      const self = new Map(),
        where = new Map();
      const walk = nd => {
        const f = nd.callFrame;
        where.set(nd.id, OWN.test(f.url) ? `${f.functionName} ${f.url.split('/').pop()}:${f.lineNumber + 1}` : '');
        for (const c of nd.children) walk(c);
      };
      walk(profile.head);
      for (const { size, nodeId } of profile.samples) {
        const k = where.get(nodeId);
        if (k && size > 16) self.set(k, (self.get(k) || 0) + 1);
      }
      // a site that allocates on a move shows on every one of the n (sampled every byte); what is left is the
      // runtime's own now and then (samples of odd sizes, on a share of the moves: its code, pages and numbers)
      return [...self].filter(([, c]) => c >= n / 2);
    };
    o.buildDo({ type: 'tool', tool: 'floor' });
    // one move record per finger, as a browser hands one event per move (the event itself is the browser's)
    const mv = {
      button: 0,
      pointerId: 1,
      isPrimary: true,
      pointerType: 'touch',
      clientX: lawn.x,
      clientY: lawn.y,
      target: o.canvas,
      type: 'pointermove',
      stopPropagation() {},
      stopImmediatePropagation() {},
      preventDefault() {},
    };
    fire('down', lawn.x, lawn.y);
    out.allocStroke = await profile(200, i => {
      mv.clientX = lawn.x + (i & 1);
      o.buildPointerMove(mv);
      o.onDrag(mv);
    });
    fire('down', lawn.x + 200, lawn.y, 2);
    const mv2 = { ...mv, pointerId: 2, isPrimary: false };
    out.allocPinch = await profile(200, i => {
      mv.clientX = lawn.x - (i % 40);
      mv2.clientX = lawn.x + 200 + (i % 40);
      o.buildPointerMove(mv);
      o.onDrag(mv);
      o.buildPointerMove(mv2);
      o.onDrag(mv2);
    });
    fire('up', lawn.x + 240, lawn.y, 2);
    fire('up', lawn.x, lawn.y, 1);
    out.allocCommands = o.edit.drag;
    o.buildDo({ type: 'tool', tool: 'select' });
  }
  // ---- "?" while the size question asks: no shortcuts ----
  {
    o.buildDo({ type: 'reset', how: 'size', size: 'l' });
    const ground = { tagName: 'CANVAS', closest: () => null };
    o.buildKey({ key: '?', target: ground, preventDefault() {} }, true);
    out.keysWhileAsking = { confirm: o.edit.confirm, keys: !!o.buildKeys };
    o.buildDo({ type: 'confirmNo' });
    o.buildKey({ key: '?', target: ground, preventDefault() {} }, true);
    out.keysAfter = !!o.buildKeys;
    o.buildKeysShow(false);
  }
  // ---- the edge-slide's band: a short panel (the Floor tool's), a stroke into the strip under it ----
  {
    o.buildDo({ type: 'tool', tool: 'floor' });
    o.setCam(CameraLogic.zoomAt(o.cam, SW / 2, SH / 2, 2.2, o.camBox()));
    const slid = (x, y) => {
      const cam0 = { ...o.cam };
      fire('down', lawn.x, lawn.y);
      fire('move', x, y);
      for (let i = 0; i < 10; i++) o.buildSlide();
      const dx = o.cam.tx - cam0.tx;
      fire('up', x, y);
      o.buildDo({ type: 'undo' });
      o.setCam(cam0);
      return dx;
    };
    panel.bottom = 300; // the Floor tool's short panel: the island shows under it
    out.band = {
      // under the panel, well left of the stage's own edge: no slide (it was "past the right edge" before)
      under: slid(SW - 200, 600),
      // under the panel, at the stage's right edge: slides
      underEdge: slid(SW - 8, 600),
      // beside the panel (above its bottom), past its left edge: slides
      beside: slid(panel.left + 4, 200),
      // beside, well left of the panel: none
      left: slid(panel.left - 120, 200),
    };
    panel.bottom = SH - 10;
  }
  // ---- a long press: the browser's menu prevented on the island while building, not after ----
  {
    const menu = (target = o.canvas) => {
      const e = {
        type: 'contextmenu',
        target,
        defaultPrevented: false,
        preventDefault() {
          this.defaultPrevented = true;
        },
      };
      const f = on.get('contextmenu');
      if (f) f(e);
      return e.defaultPrevented;
    };
    o.wrapEl.contains = t => t === o.canvas; // (a panel's button is no part of the island)
    out.menu = { building: menu(), panel: menu({ tagName: 'BUTTON' }) };
    const handler = on.get('contextmenu');
    o.leaveBuild('cancel');
    if (o.edit && o.edit.confirm) o.buildDo({ type: 'confirmYes' });
    await new Promise(r => setTimeout(r, 0));
    const e = {
      target: o.canvas,
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
    };
    handler(e);
    out.menu.after = { building: o.building, listener: on.has('contextmenu'), prevented: e.defaultPrevented };
  }
  // ---- iPad Safari (GĐ5 Q14): a pinch's gesturestart / gesturechange on the island zooms the island, not the page ----
  {
    const gesture = type => {
      const e = {
        type,
        target: o.canvas,
        defaultPrevented: false,
        preventDefault() {
          this.defaultPrevented = true;
        },
      };
      const f = on.get(type);
      if (f) f(e);
      return e.defaultPrevented;
    };
    o.stageGestures(true);
    out.gesture = { start: gesture('gesturestart'), change: gesture('gesturechange'), building: o.building };
    o.stageGestures(false);
    out.gesture.off = [on.has('gesturestart'), on.has('gesturechange')];
    o.stageGestures(true);
  }
  clock.restore();
  return out;
}
if (!isMainThread && workerData?.touch)
  run().then(
    r => parentPort.postMessage(r),
    e => parentPort.postMessage({ error: e.stack }),
  );

if (isMainThread) {
  const R = await new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { touch: true } });
    // (the page's timers keep a worker alive: it is let go once it answered)
    w.once('message', r => (w.terminate(), resolve(r)));
    w.once('error', reject);
  });
  test('the page builds and the island has a movable item and empty lawn in view', () => {
    assert.equal(R.error, undefined, R.error);
    assert.equal(R.entered, true);
    assert.equal(R.item, true);
    assert.equal(R.lawn, true);
  });
  test('Select: a tap on an item selects it, no command', () => {
    assert.deepEqual(R.tap, { sel: [R.tap.id], past: 0, id: R.tap.id, drag: null });
  });
  test("Select: a finger's drag on an item moves it, one command", () => {
    assert.equal(R.moveDrag.commands, 1);
    assert.notDeepEqual(R.moveDrag.to, R.moveDrag.from);
    assert.equal(R.moveDrag.drag, null);
  });
  test('Select on empty ground: the finger drags the camera; no box, no command', () => {
    assert.equal(R.ground.zoomed, true);
    // (a drag of the view keeps the selection: only a tap there empties it, Select many below)
    assert.deepEqual(
      { ...R.ground, zoomed: true },
      { commands: 0, boxes: 0, drag: null, moved: true, zoomed: true, sel: 1 },
    );
  });
  test("Floor: a finger's stroke lays floor, one command", () => {
    assert.deepEqual(R.floor, { commands: 1, drag: null, tool: 'floor' });
  });
  test("Floor with Erase on: a finger's stroke takes the floor away, one command", () => {
    assert.deepEqual(R.erase, { commands: 1, gone: true, on: true, keyed: true });
  });
  test('a second finger mid-stroke: the stroke dropped (no command, nothing in past), the camera pinched', () => {
    const P = R.pinch;
    assert.equal(P.stroking, 'rect');
    assert.equal(P.drag, null);
    assert.equal(P.past, 0);
    assert.equal(P.pinch, true);
    assert.equal(P.reduces, 0, 'no move reaches EditState while the pinch runs');
    assert.equal(P.zoomed, true);
    assert.equal(P.commands, 0, 'the finger left behind does nothing');
    assert.equal(P.future, 0);
    assert.equal(P.end, null);
    assert.equal(P.pinchAt, null);
  });
  test('Place by finger: the ghost where it lands, following it, put down where it lifts; off the island, nothing', () => {
    const P = R.place;
    assert.deepEqual({ x: P.ghost.x, y: P.ghost.y }, { x: P.under.x, y: P.under.y });
    assert.equal(P.whilePressed, 0, 'nothing put down at the press');
    assert.notDeepEqual(P.follow, P.ghost);
    assert.equal(P.commands, 1);
    assert.deepEqual(P.at, P.lift);
    assert.equal(P.offIsland.commands, 0);
    assert.equal(P.offIsland.ok, false);
  });
  test('Select many: two taps select two items; a tap on the ground keeps them; off, it empties them', () => {
    assert.deepEqual(R.multi, { sel: R.multi.want, want: R.multi.want, commands: 0, kept: 2, cleared: 0 });
  });
  test('Select: a tap on a floor pins its panel, a tap on the lawn unpins; Esc over it renders the panel again', () => {
    const T = R.touchPin;
    assert.equal(T.floor, true, 'a floor cell in view');
    assert.equal(T.grass, true, 'a grass cell in view');
    assert.deepEqual(T.pinned, T.want);
    assert.equal(T.commands, 0, 'no command');
    assert.deepEqual(T.esc, { pin: null, rendered: true });
    assert.equal(T.again, true);
    assert.equal(T.lawn, null);
  });
  test("a finger's moves make nothing of their own: inside a cell while stroking, and the pinch", () => {
    assert.deepEqual(
      R.allocStroke,
      [],
      'office-touch, office-build-input, office, camera-logic, edit-pick: nothing a move',
    );
    assert.deepEqual(R.allocPinch, []);
  });
  test('"?" while the size question asks opens no shortcuts (Task 8 review carry); after it, it does', () => {
    assert.deepEqual(R.keysWhileAsking, { confirm: 'size', keys: false });
    assert.equal(R.keysAfter, true);
  });
  test("the edge-slide's band: the strip under a short panel is no edge; beside the panel its left edge is", () => {
    const B = R.band;
    assert.equal(B.under, 0, 'a stroke into the strip under the panel slides nothing');
    assert.ok(B.underEdge < 0, `at the stage's own right edge under the panel it slides (${B.underEdge})`);
    assert.ok(B.beside < 0, `past the panel's left edge beside it, it slides (${B.beside})`);
    assert.equal(B.left, 0);
  });
  test('iPad Safari (Q14): gesturestart and gesturechange on the island are prevented (no page zoom), building or not', () => {
    assert.deepEqual(R.gesture, { start: true, change: true, building: false, off: [false, false] });
    // the page sets them up as it mounts and takes them down as it goes
    const src = readFileSync(new URL('../web/office.js', import.meta.url), 'utf8');
    assert.match(/componentDidMount\(\) \{[\s\S]*?\n  \}/.exec(src)[0], /this\.stageGestures\(true\)/);
    assert.match(/componentWillUnmount\(\) \{[\s\S]*?\n  \}/.exec(src)[0], /this\.stageGestures\(false\)/);
  });
  test("a long press while building: no browser menu on the island (its pointercancel would drop the drag); after, the page's", () => {
    assert.deepEqual(R.menu, {
      building: true,
      panel: false,
      after: { building: false, listener: false, prevented: false },
    });
  });
}
