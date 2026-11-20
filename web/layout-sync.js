// The page follows the layout document the local server keeps (lib/layout-store.js;
// docs/specs/2026-11-20-island-builder-design.md §8). Each snapshot carries the document's revision (layoutRev); when
// it is new the page asks GET /api/layout (with the X-Terrarium header, as it posts its settings), brings the document
// up to this version, checks and builds it (SceneLayout.take: LayoutMigrate, LayoutSchema, LayoutBuild) and adopts the
// build. No reload: the wallpaper's web view, on the same stream, follows too. `layout: null` is the default island
// (LayoutDefault.make(); the build adds the events' items), which the page already shows until a document of the
// server's was used.
// A document the page cannot use (newer, broken, or whose build throws) is never shown and never stops the page: the
// default island stands in, and the console says why once for that revision.
//   LayoutSync.start(host, { adopt, fetch, warn, debug, storage })  host.layoutSync: what was seen and asked;
//                     storage the tab's sessionStorage (tests); adopt(legacy)
//                     takes a build (web/office-scene.js adopt), host.layoutAdopted() then settles the page's people.
//                     With debug (?debug) host.useLayout(doc) shows a document at once, for tools that must never
//                     write to the user's own (it is followed until the server's revision changes).
//   LayoutSync.receive(host, snap, url)  a snapshot: fetch url when its layoutRev is new (none: an older server)
//   LayoutSync.use(host, doc, rev)       shows doc (null: the default) and returns its build (null when adopting it
//                                        threw: the island stays as it was, and the console says why once). While
//                                        the hub pins its islands to the default (host.hubPinned, web/world-draw.js
//                                        hubPin) the build is taken (SceneLayout.built()) but not adopted: leaving
//                                        the hub adopts it
// The editor's writes (lib/layout-store.js, server.js), to the server the snapshots come from (the url receive() was
// last given; /api/layout before any), each with this tab's id (LayoutSync.tab):
//   LayoutSync.save(host, doc, baseRev)  Done: PUT /api/layout -> { ok: true, rev } (doc is shown at once and rev is
//                     taken as seen, so the snapshot's layoutRev fetches nothing) | { conflict: rev } (baseRev is old)
//                     | { taken: { editor, at } } (another tab holds the draft) | { issues } (refused: 422)
//   LayoutSync.saveDraft(host, doc, baseRev, { take })  PUT /api/layout/draft -> { ok: true, at } | { taken: { editor,
//                     at } } (another tab's lock, under 60 s old, and no take) | { issues }
//   LayoutSync.dropDraft(host)  DELETE /api/layout/draft -> { ok: true } | { taken: { editor, at } }
//   Each rejects when the server cannot be reached or answers otherwise (400, 413, 500).
//   LayoutSync.tab(host)  this tab's id: sessionStorage['terrarium.tab'], made once (crypto.randomUUID()); a reload
//                     keeps it, so the draft it left is still its own; a new tab gets another
import { SceneLayout } from './scene-layout.js';

// a fetch that failed is tried again on the first snapshot after this long
const RETRY_MS = 30_000;

const say = (s, rev, text) => {
  if (s.warned === rev) return;
  s.warned = rev;
  s.warn(`terrarium: layout ${rev} ${text}`);
};
// Shows doc and returns its build. Adopting it, or settling the people on it, that throws: said once, and the
// document shown before is built and adopted again (null returned).
function use(host, doc, rev = 'debug') {
  const s = host.layoutSync,
    keep = SceneLayout.doc(),
    mine = SceneLayout.own();
  try {
    const r = SceneLayout.take(doc);
    if (r.why) say(s, rev, `not used (${r.why}); the default island stands in`);
    if (!host.hubPinned) {
      s.adopt(r.built.legacy);
      if (host.layoutAdopted) host.layoutAdopted();
    }
    s.own = doc !== null && !r.why;
    return r.built;
  } catch (e) {
    say(s, rev, `not adopted (${(e && e.message) || e}); the island stays as it was`);
    try {
      const back = SceneLayout.use(keep, mine).legacy;
      if (!host.hubPinned) {
        s.adopt(back);
        if (host.layoutAdopted) host.layoutAdopted();
      }
    } catch (e2) {}
    return null;
  }
}

async function pull(host, url) {
  const s = host.layoutSync;
  s.busy = true;
  try {
    let asked;
    do {
      asked = s.want;
      const r = await s.fetch(url, { headers: { 'X-Terrarium': 'layout' }, cache: 'no-store' });
      if (!r || !r.ok) throw new Error('layout not read');
      const j = await r.json();
      if (!j || typeof j.rev !== 'number' || !('layout' in j)) throw new Error('not a layout answer');
      s.seen = j.rev;
      // null while the default stands (never a document of the server's): nothing to build again
      if (j.layout !== null || s.own) use(host, j.layout, j.rev);
    } while (s.want !== asked && s.want !== s.seen);
  } catch (e) {
    s.retryAt = s.now() + RETRY_MS;
  } finally {
    s.busy = false;
  }
}

function receive(host, snap, url) {
  const s = host.layoutSync;
  if (!s || !snap || typeof snap.layoutRev !== 'number') return;
  s.url = url;
  s.want = snap.layoutRev;
  if (s.want !== s.seen && !s.busy && s.now() >= s.retryAt) pull(host, url);
}

function start(host, { adopt, fetch: f, warn = m => console.warn(m), debug = false, storage } = {}) {
  if (!f && typeof fetch === 'function') f = (u, o) => fetch(u, o);
  host.layoutSync = { seen: null, want: null, busy: false, own: false, warned: null, retryAt: 0, tab: null };
  Object.assign(host.layoutSync, { adopt, fetch: f, warn, now: () => Date.now(), url: '/api/layout', storage });
  if (debug) host.useLayout = doc => use(host, doc);
}

const TAB_KEY = 'terrarium.tab';
const TAB_RE = /^[A-Za-z0-9-]{1,64}$/;
// This tab's id, kept on host.layoutSync once read or made.
function tab(host) {
  const s = host.layoutSync;
  if (s.tab) return s.tab;
  const store = s.storage || globalThis.sessionStorage;
  let id = null;
  try {
    id = store.getItem(TAB_KEY);
  } catch (e) {}
  if (!id || !TAB_RE.test(id)) {
    const c = globalThis.crypto;
    id = c && c.randomUUID ? c.randomUUID() : 'tab-' + Date.now().toString(36) + Math.random().toString(36).slice(2);
    try {
      store.setItem(TAB_KEY, id);
    } catch (e) {}
  }
  return (s.tab = id);
}

// One write: { status, body } of the server's answer for 200, 409 and 422; anything else throws.
async function send(host, method, path, body) {
  const s = host.layoutSync;
  const r = await s.fetch(s.url + path, {
    method,
    headers: { 'X-Terrarium': 'layout', 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, tab: tab(host) }),
    cache: 'no-store',
  });
  if (!r || ![200, 409, 422].includes(r.status)) throw new Error(`layout ${method} ${path}: ${r ? r.status : 'none'}`);
  return { status: r.status, body: await r.json() };
}
const takenOr = (r, other) => (r.body.editor ? { taken: { editor: r.body.editor, at: r.body.at } } : other);

async function save(host, doc, baseRev) {
  const r = await send(host, 'PUT', '', { baseRev, layout: doc });
  if (r.status === 409) return takenOr(r, { conflict: r.body.rev });
  if (r.status === 422) return { issues: r.body.issues };
  const s = host.layoutSync;
  s.seen = r.body.rev;
  use(host, doc, r.body.rev);
  return { ok: true, rev: r.body.rev };
}
async function saveDraft(host, doc, baseRev, { take = false } = {}) {
  const r = await send(host, 'PUT', '/draft', { baseRev, layout: doc, take });
  if (r.status === 409) return takenOr(r, null);
  if (r.status === 422) return { issues: r.body.issues };
  return { ok: true, at: r.body.at };
}
async function dropDraft(host) {
  const r = await send(host, 'DELETE', '/draft', {});
  if (r.status === 409) return takenOr(r, null);
  if (r.status === 422) throw new Error('layout DELETE: 422');
  return { ok: true };
}

export const LayoutSync = { start, receive, use, save, saveDraft, dropDraft, tab };
