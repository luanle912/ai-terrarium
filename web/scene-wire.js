// A layout (a build's legacy view, web/layout-build.js) as plain JSON and back, so a test can hand one process the
// scene another built (TERRARIUM_SCENE_INJECT, web/office-scene.js). Sets, Maps, NaN, the infinities and undefined
// are tagged; an object met a second time is written as a reference to the first, so what the layout shares (the
// dogs' lawn is EVENT_LAND.roam too) is shared again after decode. Only plain objects, arrays, typed arrays, Sets and
// Maps; an object's own properties that are not enumerable (a build's legacy.items) come back so, not enumerable.
const TAG = '$scene-wire';
// the typed arrays a layout holds (a build's legacy.zoning.cellZone), written as their numbers
const TYPED_BY = { Int8Array, Uint8Array, Int16Array, Int32Array, Float64Array },
  TYPED = new Set(Object.values(TYPED_BY));

function encode(root) {
  const seen = new Map();
  const put = v => {
    if (v === undefined) return { [TAG]: 'undefined' };
    if (typeof v === 'number') return Number.isFinite(v) ? v : { [TAG]: 'number', v: String(v) };
    if (typeof v !== 'object' || v === null) {
      if (typeof v === 'function' || typeof v === 'symbol' || typeof v === 'bigint') throw new Error('not data: ' + v);
      return v;
    }
    if (seen.has(v)) return { [TAG]: 'ref', id: seen.get(v) };
    const id = seen.size;
    seen.set(v, id);
    if (v instanceof Set) return { [TAG]: 'set', id, v: [...v].map(put) };
    if (v instanceof Map) return { [TAG]: 'map', id, v: [...v].map(([k, x]) => [put(k), put(x)]) };
    if (Array.isArray(v)) return { [TAG]: 'array', id, v: v.map(put) };
    if (TYPED.has(v.constructor)) return { [TAG]: 'typed', id, t: v.constructor.name, v: [...v] };
    const proto = Object.getPrototypeOf(v);
    if (proto !== Object.prototype && proto !== null) throw new Error('not plain data: ' + v.constructor.name);
    const o = {},
      h = {};
    for (const k of Object.keys(v)) o[k] = put(v[k]);
    for (const k of Object.getOwnPropertyNames(v)) if (!Object.hasOwn(o, k)) h[k] = put(v[k]);
    const w = { [TAG]: proto ? 'object' : 'bare', id, v: o };
    if (Object.keys(h).length) w.h = h;
    return w;
  };
  return put(root);
}

function decode(root) {
  const made = [];
  const get = w => {
    if (typeof w !== 'object' || w === null) return w;
    const t = w[TAG];
    if (t === 'undefined') return undefined;
    if (t === 'number') return Number(w.v);
    if (t === 'ref') return made[w.id];
    if (t === 'set') {
      const s = (made[w.id] = new Set());
      for (const x of w.v) s.add(get(x));
      return s;
    }
    if (t === 'map') {
      const m = (made[w.id] = new Map());
      for (const [k, x] of w.v) m.set(get(k), get(x));
      return m;
    }
    if (t === 'typed') return (made[w.id] = TYPED_BY[w.t].from(w.v));
    if (t === 'array') {
      const a = (made[w.id] = []);
      for (const x of w.v) a.push(get(x));
      return a;
    }
    const o = (made[w.id] = t === 'bare' ? Object.create(null) : {});
    for (const k of Object.keys(w.v)) o[k] = get(w.v[k]);
    for (const k of Object.keys(w.h || {})) Object.defineProperty(o, k, { value: get(w.h[k]) });
    return o;
  };
  return get(root);
}

export const SceneWire = { encode, decode };
