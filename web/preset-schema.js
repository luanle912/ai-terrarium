// A template or kit file (docs/specs/2026-12-09-island-presets-foundation-design.md §1.1, contract v0.1 §1): what a
// file shipped in web/presets/, saved by the user (lib/preset-files.js) or picked for import must be. Pure: the page,
// the local server and the tests load the same check.
//   check(p, { builtin })  { ok: true, preset } (a copy, each island layout as LayoutSchema.clean returns it; keys it
//                  does not know kept) | { ok: false, errors } (at most MAX_ERRORS strings). builtin: shipped in
//                  web/presets/: its id needs no u-, and its sizes may be "default" (the island default, classic)
//   bytesOf(text)  UTF-8 bytes, against MAX_BYTES (64 KiB)
//   ID_RE, MAX_BYTES, KINDS
// A kit is a piece of a layout document whose cells are counted from its own top-left (0, 0): every floor, path,
// wall edge and standing piece lies inside box [w, h]; its shapes are checked by LayoutSchema as the lists of an
// extra-small island's document would be (ids unique across items and paths included).
import { LayoutSchema } from './layout-schema.js';

const ID_RE = /^[a-z0-9-]{1,40}$/;
const TAG_RE = /^[a-z0-9-]{1,20}$/;
const MAX_BYTES = 65536;
const MAX_ERRORS = 20;
const BOX_MAX = 24;
const KINDS = Object.freeze(['island', 'kit']);
const LISTS = ['floors', 'walls', 'paths', 'cover', 'items'];
const isObj = o => o !== null && typeof o === 'object' && !Array.isArray(o);
const bytesOf = t => new TextEncoder().encode(String(t)).length;

// The cells an entry covers: a wall's edges (each named by the cell it starts from), a trail's points, a run along x,
// or one cell. A hung piece (at) is checked through its wall, a counter-top one (on, no x) through its host.
function cellsOf(list, e) {
  if (list === 'walls') {
    const [x, y, dir] = String(e.e).split(',');
    const n = Number.isInteger(e.n) ? e.n : 1;
    return Array.from({ length: n }, (_, i) => (dir === 'n' ? [+x + i, +y] : [+x, +y + i]));
  }
  if (Array.isArray(e.pts)) return e.pts;
  if (Number.isInteger(e.n)) return Array.from({ length: e.n }, (_, i) => [e.x + i, e.y]);
  if (list === 'items' && (e.at !== undefined || (e.x === undefined && e.on))) return [];
  return [[e.x, e.y]];
}

function checkKit(p, err) {
  const [w, h] = Array.isArray(p.box) ? p.box : [];
  const inside = ([x, y]) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < w && y < h;
  if (!(Number.isInteger(w) && Number.isInteger(h) && w >= 1 && h >= 1 && w <= BOX_MAX && h <= BOX_MAX))
    return err(`box: two whole numbers 1..${BOX_MAX}`);
  const doc = { v: LayoutSchema.VERSION, size: 'xs' };
  for (const list of LISTS) {
    const arr = p[list] === undefined ? [] : p[list];
    if (!Array.isArray(arr)) {
      err(`${list}: a list`);
      continue;
    }
    doc[list] = arr;
    arr.forEach((e, i) => {
      if (!isObj(e)) return err(`${list}[${i}]: an object`);
      if (!cellsOf(list, e).every(inside)) err(`${list}[${i}]: outside the box`);
    });
  }
  const r = LayoutSchema.clean(doc, { maxErrors: MAX_ERRORS });
  if (!r.ok) r.errors.forEach(e => err(e));
}

function checkIsland(p, builtin, err, out) {
  if (p.sizes === 'default') {
    if (!builtin) err('sizes: "default" is for the shipped classic template only');
    return;
  }
  if (!isObj(p.sizes) || !Object.keys(p.sizes).length) return err('sizes: an object with at least one size');
  for (const [sz, doc] of Object.entries(p.sizes)) {
    if (!LayoutSchema.SIZES.includes(sz)) {
      err(`sizes.${sz}: not a size (${LayoutSchema.SIZES.join(', ')})`);
      continue;
    }
    if (!isObj(doc) || doc.size !== sz) {
      err(`sizes.${sz}: size is not ${sz}`);
      continue;
    }
    const r = LayoutSchema.clean(doc, { maxErrors: MAX_ERRORS });
    if (r.ok) out.sizes[sz] = r.doc;
    else r.errors.forEach(e => err(`sizes.${sz}.${e}`));
  }
}

function check(p, { builtin = false } = {}) {
  if (!isObj(p)) return { ok: false, errors: ['a template file is a JSON object'] };
  const errors = [];
  const err = e => {
    if (errors.length < MAX_ERRORS) errors.push(e);
  };
  const out = structuredClone(p);
  if (p.v !== 1) err('v: must be 1 (a file of a newer version?)');
  if (!KINDS.includes(p.kind)) err('kind: island or kit');
  if (typeof p.id !== 'string' || !ID_RE.test(p.id)) err('id: [a-z0-9-], 1 to 40 characters');
  else if (!builtin && !p.id.startsWith('u-')) err('id: a saved template starts with u-');
  if (typeof p.name !== 'string' || p.name.length < 1 || p.name.length > 60) err('name: 1 to 60 characters');
  if (p.tags !== undefined) {
    if (!Array.isArray(p.tags) || p.tags.length > 8) err('tags: a list of at most 8');
    else
      p.tags.forEach((t, i) => {
        if (typeof t !== 'string' || !TAG_RE.test(t)) err(`tags[${i}]: [a-z0-9-], 1 to 20 characters`);
      });
  }
  if (p.kind === 'island') checkIsland(p, builtin, err, out);
  if (p.kind === 'kit') checkKit(p, err);
  return errors.length ? { ok: false, errors } : { ok: true, preset: out };
}

export const PresetSchema = { check, bytesOf, ID_RE, MAX_BYTES, KINDS };
