// The island templates and kits (docs/specs/2026-12-09-island-presets-foundation-design.md §1.2): the files shipped
// in web/presets/ (index.json lists them in gallery order), fetched once when Build opens (web/office-build.js
// buildPresets) and read synchronously after. Pure but for load()'s default fetch, which only the page calls: the
// server's layout check and the tests never load.
//   load({ fetchJson })  index.json, then every file it names; one promise until reset() (an index not had: tried
//                     again at the next load). A file that fails to fetch
//                     or to pass PresetSchema (as shipped), or whose id is not its name, is left out (errors())
//   use(index, files)  the same from objects (files in the index's order; the tests: tests/load-presets.mjs)
//   status()          'idle' | 'loading' | 'ready' | 'failed' (the index itself not had)     errors()
//   list(kind)        the presets of a kind ('island' | 'kit') in index order     get(id)  one, or null
//   layout(id, size)  a fresh copy of an island template's layout of that size, or null (no such template or size);
//                     classic ("sizes": "default"): LayoutDefault.make, known before any load (classic is the
//                     island default, which never waits for a file)
//   useMine(list)     the user's own (saved on the local server, web/preset-sync.js), after the shipped ones in list()
//                     and get(); each checked as a saved one (PresetSchema), one that fails left out
//   addMine(p), dropMine(id), mine(id)  one of the user's own put in (a save), taken out (a delete), asked about
//   reset()
import { PresetSchema } from './preset-schema.js';
import { LayoutDefault } from './layout-default.js';

const BASE = new URL('./presets/', import.meta.url);
const pageFetch = name =>
  fetch(new URL(name, BASE)).then(r => (r.ok ? r.json() : Promise.reject(new Error(name + ' ' + r.status))));
const CLASSIC = Object.freeze({ v: 1, kind: 'island', id: 'classic', name: 'build.preset.classic', sizes: 'default' });

let st = null;
let loading = null;
let mineById = new Map();
function reset() {
  st = { status: 'idle', order: { island: ['classic'], kit: [] }, byId: new Map([['classic', CLASSIC]]), errors: [] };
  loading = null;
  mineById = new Map();
}
reset();

function use(index, files) {
  const order = { island: [], kit: [] };
  const byId = new Map([['classic', CLASSIC]]);
  const errors = [];
  const names = [...((index && index.islands) || []), ...((index && index.kits) || [])];
  names.forEach((name, i) => {
    const f = files[i];
    const r = f ? PresetSchema.check(f, { builtin: true }) : { ok: false, errors: ['not loaded'] };
    if (!r.ok) return errors.push(name + ': ' + r.errors[0]);
    if (r.preset.id !== name) return errors.push(name + ': id is ' + r.preset.id);
    byId.set(name, r.preset);
    order[r.preset.kind].push(name);
  });
  if (!order.island.includes('classic')) order.island.unshift('classic');
  st = { status: 'ready', order, byId, errors };
}

function load({ fetchJson = pageFetch } = {}) {
  if (loading) return loading;
  st.status = 'loading';
  loading = (async () => {
    let index;
    try {
      index = await fetchJson('index.json');
    } catch {
      // the next Build tries again (a page opened while the server restarted)
      st.status = 'failed';
      loading = null;
      return;
    }
    const names = [...(index.islands || []), ...(index.kits || [])];
    use(index, await Promise.all(names.map(n => fetchJson(n + '.json').catch(() => null))));
  })();
  return loading;
}

const get = id => st.byId.get(id) || mineById.get(id) || null;
const list = kind => [...(st.order[kind] || []).map(get), ...[...mineById.values()].filter(p => p.kind === kind)];
function addMine(p) {
  const r = PresetSchema.check(p);
  if (r.ok && !st.byId.has(r.preset.id)) mineById.set(r.preset.id, r.preset);
  return r.ok;
}
function useMine(ps) {
  mineById = new Map();
  for (const p of ps || []) addMine(p);
}
function layout(id, size) {
  const p = get(id);
  if (!p || p.kind !== 'island') return null;
  if (p.sizes === 'default') return LayoutDefault.make({ size, events: [] });
  return p.sizes[size] ? structuredClone(p.sizes[size]) : null;
}

export const PresetStore = {
  load,
  use,
  status: () => st.status,
  errors: () => [...st.errors],
  list,
  get,
  layout,
  reset,
  useMine,
  addMine,
  dropMine: id => mineById.delete(id),
  mine: id => mineById.has(id),
};
