// A drawing kept as its canvas calls (GĐ3 Task 7, carry 3): what a painter that makes arrays, closures and colour
// strings as it draws (the decor kit's windows, doors and usage board, BuildArt's walls) draws, recorded once into a
// list and replayed onto the frame's canvas, call for call, until what it is drawn from changes. Replaying allocates
// nothing: each call is an array made when recorded ([name, ...args]); a property set is ['=', name, value].
//   DrawList.recorder()          a canvas-like object that records (start(list) points it at a list, emptying it)
//   DrawList.replay(ctx, list, xa, xb, k)  the recorded calls onto ctx (a fillRect outside device columns xa..xb at
//                                scale k left out, when given)
//   DrawList.cache(n)            up to n lists, each under a key of numbers or strings (k0..k5) compared one by one:
//                                get(k0, .., k5) the list or null, put(list, k0, .., k5) keeps it (the oldest dropped)
// The recorder answers what a painter reads back (globalAlpha, fillStyle, imageSmoothingEnabled ...) from what was set
// since start, saved and restored as a canvas does; measureText goes to a real canvas's context given to start().
const PROPS = [
  'fillStyle',
  'strokeStyle',
  'globalAlpha',
  'lineWidth',
  'font',
  'textAlign',
  'textBaseline',
  'lineCap',
  'lineJoin',
  'imageSmoothingEnabled',
  'globalCompositeOperation',
  'lineDashOffset',
  'miterLimit',
];
const CALLS = [
  'save',
  'restore',
  'beginPath',
  'closePath',
  'moveTo',
  'lineTo',
  'rect',
  'fillRect',
  'strokeRect',
  'clearRect',
  'fill',
  'stroke',
  'clip',
  'ellipse',
  'arc',
  'arcTo',
  'quadraticCurveTo',
  'bezierCurveTo',
  'translate',
  'scale',
  'rotate',
  'transform',
  'setTransform',
  'resetTransform',
  'drawImage',
  'fillText',
  'strokeText',
  'setLineDash',
];
const DEFAULTS = {
  fillStyle: '#000000',
  strokeStyle: '#000000',
  globalAlpha: 1,
  lineWidth: 1,
  font: '10px sans-serif',
  textAlign: 'start',
  textBaseline: 'alphabetic',
  lineCap: 'butt',
  lineJoin: 'miter',
  imageSmoothingEnabled: true,
  globalCompositeOperation: 'source-over',
  lineDashOffset: 0,
  miterLimit: 10,
};

function recorder() {
  let list = null,
    real = null,
    state = { ...DEFAULTS };
  const stack = [];
  const r = {
    canvas: null,
    start(into, ctx) {
      list = into;
      list.length = 0;
      list.moves = false;
      real = ctx;
      r.canvas = ctx ? ctx.canvas : null;
      // the state the replay starts from: the real canvas's now
      for (const k of PROPS) state[k] = ctx && k in ctx ? ctx[k] : DEFAULTS[k];
      stack.length = 0;
      return r;
    },
    measureText: s => real.measureText(s),
    getLineDash: () => [],
  };
  for (const k of PROPS)
    Object.defineProperty(r, k, {
      get: () => state[k],
      set: v => {
        state[k] = v;
        list.push(['=', k, v]);
      },
    });
  for (const name of CALLS)
    r[name] = (...a) => {
      if (name === 'save') stack.push({ ...state });
      else if (name === 'restore' && stack.length) state = stack.pop();
      list.push([name, ...(name === 'setLineDash' ? [a[0].slice()] : a)]);
      if (MOVES.has(name)) list.moves = true;
    };
  return r;
}

const MOVES = new Set(['translate', 'scale', 'rotate', 'transform', 'setTransform', 'resetTransform']);
// xa, xb, k (optional): a strip's device-px columns at scale k: a fillRect wholly outside them is left out (as the
// wall pens leave out what the strip's clip would drop: decor-kit.js inBand), unless the list moves the canvas.
function replay(ctx, list, xa = -Infinity, xb = Infinity, k = 1) {
  const cull = !list.moves && (xa !== -Infinity || xb !== Infinity);
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (cull && c[0] === 'fillRect' && !((c[1] + c[3]) * k > xa && c[1] * k < xb)) continue;
    switch (c.length) {
      case 1:
        ctx[c[0]]();
        break;
      case 2:
        ctx[c[0]](c[1]);
        break;
      case 3:
        if (c[0] === '=') ctx[c[1]] = c[2];
        else ctx[c[0]](c[1], c[2]);
        break;
      case 4:
        ctx[c[0]](c[1], c[2], c[3]);
        break;
      case 5:
        ctx[c[0]](c[1], c[2], c[3], c[4]);
        break;
      case 6:
        ctx[c[0]](c[1], c[2], c[3], c[4], c[5]);
        break;
      case 7:
        ctx[c[0]](c[1], c[2], c[3], c[4], c[5], c[6]);
        break;
      case 8:
        ctx[c[0]](c[1], c[2], c[3], c[4], c[5], c[6], c[7]);
        break;
      case 9:
        ctx[c[0]](c[1], c[2], c[3], c[4], c[5], c[6], c[7], c[8]);
        break;
      default:
        ctx[c[0]](c[1], c[2], c[3], c[4], c[5], c[6], c[7], c[8], c[9]);
    }
  }
}

// Up to n lists under keys of six parts each (numbers or strings; unused parts 0), compared part by part.
function cache(n) {
  const keys = new Array(n * 6).fill(undefined),
    lists = new Array(n).fill(null);
  let next = 0;
  return {
    get(a, b, c, d, e, f) {
      for (let i = 0; i < n; i++) {
        const o = i * 6;
        if (
          lists[i] &&
          keys[o] === a &&
          keys[o + 1] === b &&
          keys[o + 2] === c &&
          keys[o + 3] === d &&
          keys[o + 4] === e &&
          keys[o + 5] === f
        )
          return lists[i];
      }
      return null;
    },
    put(list, a, b, c, d, e, f) {
      const o = next * 6;
      (keys[o] = a), (keys[o + 1] = b), (keys[o + 2] = c), (keys[o + 3] = d), (keys[o + 4] = e), (keys[o + 5] = f);
      lists[next] = list;
      next = (next + 1) % n;
      return list;
    },
    clear() {
      lists.fill(null);
      next = 0;
    },
  };
}

export const DrawList = { recorder, replay, cache };
