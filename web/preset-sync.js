// The user's own templates and kits, between the page and the local server (contract v0.2 §3–§4;
// docs/specs/2026-12-09-island-presets-foundation-design.md §5). The requests carry X-Terrarium: presets, as the
// layout's carry theirs (web/layout-sync.js); fetch is the page's unless given (the tests).
//   pull({ fetch })   GET /api/presets, then each one: into PresetStore (useMine). 'ok' | 'off': the server has no
//                     such routes (an older one: 404), the machine is in hub mode (409), or it did not answer
//   save(p, { fetch })  PUT /api/presets/<id> { preset }: { ok: true } (and in the store) | { ok: false, key, args }:
//                     the note to say (build.presetFile.full | bad, with the check's first reason | tooBig | failed)
//   remove(id, { fetch })  DELETE: true (and out of the store) | false
//   read(text)        a file picked for import: { preset } (one not saved by the user, a shipped one exported, under
//                     a fresh u- id) | { key, args }: tooBig, notJson, bad (the check's first reason)
//   newId(name)       u- + the name in [a-z0-9-] (marks dropped, đ as d) + a short tail: a fresh valid id
//   kitOf(doc, ids, name)  { kit }: the selected standing pieces (none hung on a wall, none on a host) from the corner
//                     of their box, with the pieces standing on them each in a slot of its host | { key }: kitNone
//                     (no such piece), kitBig (a box over BOX_MAX)
//   islandOf(doc, name)  { preset }: the island as a saved template of its own size | { key: nameNeeded }
//   download(p)       the page offers p as <id>.json to save (a link clicked; the page only)
import { PresetSchema } from './preset-schema.js';
import { PresetStore } from './preset-store.js';
import { Catalog } from './catalog.js';

const BASE = '/api/presets';
const HEAD = { 'X-Terrarium': 'presets' };
const BOX_MAX = 24;
const KEEP = ['id', 'd', 'x', 'y', 'f', 'r', 'c', 'o'];
const pageFetch = (url, o) => fetch(url, o);
const note = (key, args) => (args ? { ok: false, key, args } : { ok: false, key });

async function pull({ fetch = pageFetch } = {}) {
  try {
    const r = await fetch(BASE, { headers: HEAD, cache: 'no-store' });
    if (!r.ok) return 'off';
    const { presets = [] } = await r.json();
    const one = id =>
      fetch(BASE + '/' + id, { headers: HEAD, cache: 'no-store' })
        .then(x => (x.ok ? x.json() : null))
        .catch(() => null);
    const got = await Promise.all(presets.map(p => one(p.id)));
    PresetStore.useMine(got.filter(g => g && g.preset).map(g => g.preset));
    return 'ok';
  } catch {
    return 'off';
  }
}

async function save(p, { fetch = pageFetch } = {}) {
  try {
    const r = await fetch(BASE + '/' + p.id, {
      method: 'PUT',
      headers: { ...HEAD, 'Content-Type': 'application/json' },
      body: JSON.stringify({ preset: p }),
    });
    if (r.ok) {
      PresetStore.addMine(p);
      return { ok: true };
    }
    let b = null;
    try {
      b = await r.json();
    } catch {}
    if (r.status === 409 && b && b.error === 'full') return note('build.presetFile.full');
    if (r.status === 422 && b && Array.isArray(b.errors) && b.errors.length)
      return note('build.presetFile.bad', { why: b.errors[0] });
    if (r.status === 413) return note('build.presetFile.tooBig');
    return note('build.presetFile.failed');
  } catch {
    return note('build.presetFile.failed');
  }
}

async function remove(id, { fetch = pageFetch } = {}) {
  try {
    const r = await fetch(BASE + '/' + id, { method: 'DELETE', headers: HEAD });
    if (!r.ok) return false;
    PresetStore.dropMine(id);
    return true;
  } catch {
    return false;
  }
}

let seq = 0;
function newId(name) {
  const slug = String(name || '')
    .replace(/[\u0111\u0110]/g, 'd') // (d with a stroke: no mark to drop)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24)
    .replace(/-+$/, '');
  const tail = Date.now().toString(36).slice(-4) + (++seq).toString(36);
  return 'u-' + (slug ? slug + '-' : '') + tail;
}

function read(text) {
  if (PresetSchema.bytesOf(text) > PresetSchema.MAX_BYTES) return { key: 'build.presetFile.tooBig' };
  let p;
  try {
    p = JSON.parse(text);
  } catch {
    return { key: 'build.presetFile.notJson' };
  }
  if (p && typeof p === 'object' && typeof p.id === 'string' && !p.id.startsWith('u-')) p = { ...p, id: newId(p.id) };
  const r = PresetSchema.check(p);
  return r.ok ? { preset: r.preset } : { key: 'build.presetFile.bad', args: { why: r.errors[0] } };
}

// a standing piece's cells across x and y as it is turned (a quarter turn swaps them)
function spanOf(it) {
  const def = Catalog.get(it.d),
    [w, h] = (def && def.size) || [1, 1];
  return (it.r | 0) % 2 ? [h, w] : [w, h];
}
const keep = it => Object.fromEntries(KEEP.filter(k => it[k] !== undefined).map(k => [k, structuredClone(it[k])]));

const nameOf = name => String(name || '').trim().slice(0, 60);
function islandOf(doc, name) {
  const n = nameOf(name);
  if (!n) return { key: 'build.presetFile.nameNeeded' };
  const sizes = { [doc.size || 'm']: structuredClone(doc) };
  return { preset: { v: 1, kind: 'island', id: newId(n), name: n, sizes } };
}

function kitOf(doc, ids, name) {
  if (!nameOf(name)) return { key: 'build.presetFile.nameNeeded' };
  const sel = new Set(ids);
  const base = doc.items.filter(it => sel.has(it.id) && it.x !== undefined && !it.on && it.at === undefined);
  if (!base.length) return { key: 'build.presetFile.kitNone' };
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const it of base) {
    const [w, h] = spanOf(it);
    x0 = Math.min(x0, it.x);
    y0 = Math.min(y0, it.y);
    x1 = Math.max(x1, it.x + w - 1);
    y1 = Math.max(y1, it.y + h - 1);
  }
  const box = [x1 - x0 + 1, y1 - y0 + 1];
  if (box[0] > BOX_MAX || box[1] > BOX_MAX) return { key: 'build.presetFile.kitBig' };
  const hosts = new Set(base.map(it => it.id)),
    slots = new Map();
  const items = base.map(it => ({ ...keep(it), x: it.x - x0, y: it.y - y0 }));
  for (const it of doc.items) {
    if (!it.on || it.at !== undefined || !it.on.every(h => hosts.has(h))) continue;
    const n = slots.get(it.on[0]) || 0;
    slots.set(it.on[0], n + 1);
    const { x, y, ...rest } = keep(it);
    items.push({ ...rest, on: it.on.slice(), slot: it.slot !== undefined ? it.slot : n });
  }
  return { kit: { v: 1, kind: 'kit', id: newId(nameOf(name)), name: nameOf(name), box, items } };
}

function download(p) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(p) + '\n'], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = p.id + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const PresetSync = { pull, save, remove, read, newId, islandOf, kitOf, download };
