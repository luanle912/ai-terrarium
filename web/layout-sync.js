// The page follows the layout document the local server keeps (lib/layout-store.js;
// docs/specs/2026-11-20-island-builder-design.md §8). Each snapshot carries the document's revision (layoutRev); when
// it is new the page asks GET /api/layout (with the X-Terrarium header, as it posts its settings), brings the document
// up to this version, checks and builds it (SceneLayout.take: LayoutMigrate, LayoutSchema, LayoutBuild) and adopts the
// build. No reload: the wallpaper's web view, on the same stream, follows too. `layout: null` is the default island
// (LayoutDefault.make(); the build adds the events' items), which the page already shows until a document of the
// server's was used.
// A document the page cannot use (newer, broken, or whose build throws) is never shown and never stops the page: the
// default island stands in, and the console says why once for that revision.
//   LayoutSync.start(host, { adopt, fetch, warn, debug, storage, onDraft, onNotice, channel })  host.layoutSync: what
//                     was seen and asked; storage the tab's sessionStorage (tests); onDraft(draft) is handed the draft
//                     a GET /api/layout answers with (the builder opens again its own on a reload); onNotice(notice)
//                     the GET's notice ('reset-bad' | 'reset-newer' | 'migrated'), once per page each; channel a
//                     BroadcastChannel class (the page's: guardTab below); adopt(legacy)
//                     takes a build (web/office-scene.js adopt), host.layoutAdopted() then settles the page's people.
//                     host.layoutSync.fresh: set when the page's first GET answers with a document of the server's,
//                     until it is adopted: the sessions of the first snapshots were seated on the default before it
//                     came, so that adopt seats them again (web/office-rebuilt.js layoutAdopted reads and clears it).
//                     A first answer that is the default (shown already) sets nothing; use() alone (Done, ?debug's
//                     useLayout) never does
//                     With debug (?debug) host.useLayout(doc) shows a document at once, for tools that must never
//                     write to the user's own (it is followed until the server's revision changes).
//   LayoutSync.receive(host, snap, url)  a snapshot: fetch url when its layoutRev is new (none: an older server)
//   LayoutSync.use(host, doc, rev)       shows doc (null: the default) and returns its build (null when adopting it
//                                        threw: the island stays as it was, and the console says why once). While
//                                        the hub pins its islands to the default (host.hubPinned, web/world-draw.js
//                                        hubPin), or the builder shows its draft (host.building, web/office-build.js),
//                                        the build is taken (SceneLayout.built()) but not adopted: leaving adopts it
// The editor's writes (lib/layout-store.js, server.js), to the server the snapshots come from (the url receive() was
// last given; /api/layout before any), each with this tab's id (LayoutSync.tab):
//   LayoutSync.save(host, doc, baseRev, { settle })  Done: PUT /api/layout -> { ok: true, rev } (doc is shown at once
//                     and rev is taken as seen, so the snapshot's layoutRev fetches nothing; settle() is called just
//                     before, in the same task: the builder puts back the scene its people were placed on) |
//                     { conflict: rev } (baseRev is old) | { taken: { editor, at } } (another tab holds the draft) |
//                     { issues } (refused: 422)
//   LayoutSync.saveDraft(host, doc, baseRev, { take })  PUT /api/layout/draft -> { ok: true, at } | { taken: { editor,
//                     at } } (another tab's lock, under 60 s old, and no take) | { stale: rev } (written by nobody:
//                     the document is at revision rev now, or a Done or a drop came first) | { issues }
//   LayoutSync.dropDraft(host)  DELETE /api/layout/draft -> { ok: true } | { taken: { editor, at } }
//   Each rejects when the server cannot be reached or answers otherwise (400, 413, 500). A body over the server's
//   limit (SceneLayout.MAX_BYTES, the document and its wrapper, in UTF-8) is never sent: { tooBig: { bytes, max } }.
//   LayoutSync.pullPrev(host)  GET /api/layout/prev (GĐ5 Q12): the island before the last Done, { layout, savedAt }
//                     (layout null: the default; savedAt null when unknown) brought up and cleaned here as a
//                     document of the server's is, or null (none, or an answer that is no document); rejects when
//                     the server cannot be reached or answers otherwise than 200
//   LayoutSync.tab(host)  this tab's id: sessionStorage['terrarium.tab'], made once (crypto.randomUUID()); a reload
//                     keeps it, so the draft it left is still its own; a new tab gets another. A tab the browser
//                     duplicates gets a copy of sessionStorage, so the same id: with a channel, the page says hello
//                     with its id and a nonce of this load; a tab that already holds the id answers, and the newcomer
//                     takes a fresh id (two tabs never share a lock)
//   LayoutSync.tabReady(host)   a Promise: settled once a duplicate would have been told (at once with no channel)
import { SceneLayout } from './scene-layout.js';
import { LayoutMigrate } from './layout-migrate.js';
import { LayoutSchema } from './layout-schema.js';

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
    if (!host.hubPinned && !host.building) {
      s.adopt(r.built.legacy);
      if (host.layoutAdopted) host.layoutAdopted();
    }
    return r.built;
  } catch (e) {
    say(s, rev, `not adopted (${(e && e.message) || e}); the island stays as it was`);
    try {
      const back = SceneLayout.use(keep, mine).legacy;
      if (!host.hubPinned && !host.building) {
        s.adopt(back);
        if (host.layoutAdopted) host.layoutAdopted();
      }
    } catch (e2) {}
    return null;
  }
}

// Takes rev as seen. A strictly newer one clears the revision that was refused as below (receive).
function see(s, rev) {
  if (s.seen === null || rev > s.seen) s.below = null;
  s.seen = rev;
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
      // an answer older than what this tab has seen (a pull in flight while Done's PUT went through): never shown
      // over it, and that revision not asked again (receive), so a server whose revision went back is not asked on
      // every snapshot
      if (s.seen !== null && j.rev < s.seen) {
        s.below = j.rev;
        continue;
      }
      see(s, j.rev);
      if (j.draft && s.onDraft) s.onDraft(j.draft);
      // the server's notice on its file (reset-bad, reset-newer, migrated), said once per page
      if (j.notice && s.onNotice && s.noticed !== j.notice) {
        s.noticed = j.notice;
        s.onNotice(j.notice);
      }
      // the page's first answer: the sessions of the snapshots before it were seated on the default, so the document
      // it brings seats them again when adopted (fresh: host.layoutAdopted reads and clears it; while building or
      // pinned to the hub, the adopt that leaves does)
      const first = !s.answered;
      s.answered = true;
      // null while the default stands (never a document of the server's: SceneLayout.own()): nothing to build again,
      // and the people seated on it sit where they belong
      if (j.layout !== null || SceneLayout.own()) {
        if (first) s.fresh = true;
        use(host, j.layout, j.rev);
      }
    } while (s.want !== asked && s.want !== s.seen);
  } catch (e) {
    // (a page told to stop following, retryAt Infinity: the golden tool's stopped office, stays stopped)
    if (s.retryAt !== Infinity) s.retryAt = s.now() + RETRY_MS;
  } finally {
    s.busy = false;
  }
}

function receive(host, snap, url) {
  const s = host.layoutSync;
  if (!s || !snap || typeof snap.layoutRev !== 'number') return;
  s.url = url;
  s.want = snap.layoutRev;
  if (s.want !== s.seen && s.want !== s.below && !s.busy && s.now() >= s.retryAt) pull(host, url);
}

function start(host, opts = {}) {
  const { adopt, warn = m => console.warn(m), debug = false, storage, onDraft = null, onNotice = null } = opts,
    channel = opts.channel || null;
  let f = opts.fetch;
  if (!f && typeof fetch === 'function') f = (u, o) => fetch(u, o);
  host.layoutSync = { seen: null, want: null, below: null, busy: false, warned: null, retryAt: 0, tab: null };
  Object.assign(host.layoutSync, { answered: false, fresh: false });
  Object.assign(host.layoutSync, { adopt, fetch: f, warn, now: () => Date.now(), url: '/api/layout', storage });
  Object.assign(host.layoutSync, { onDraft, onNotice, ready: Promise.resolve() });
  if (debug) host.useLayout = doc => use(host, doc);
  if (channel) guardTab(host, channel);
}

const TAB_KEY = 'terrarium.tab';
const TAB_RE = /^[A-Za-z0-9-]{1,64}$/;
const newId = () => {
  const c = globalThis.crypto;
  return c && c.randomUUID ? c.randomUUID() : 'tab-' + Date.now().toString(36) + Math.random().toString(36).slice(2);
};
// This tab's id, kept on host.layoutSync once read or made; fresh: a new one in any case (a duplicated tab's).
function tab(host, fresh = false) {
  const s = host.layoutSync;
  if (s.tab && !fresh) return s.tab;
  const store = s.storage || globalThis.sessionStorage;
  let id = null;
  try {
    if (!fresh) id = store.getItem(TAB_KEY);
  } catch (e) {}
  if (!id || !TAB_RE.test(id)) {
    id = newId();
    try {
      store.setItem(TAB_KEY, id);
    } catch (e) {}
  }
  return (s.tab = id);
}
// How long a hello waits for a tab holding the same id to answer.
const HELLO_MS = 300;
// A duplicated tab (the browser copies sessionStorage, the id with it) takes a fresh id: this load says hello with
// its id and a nonce; a tab already holding that id (another nonce) answers 'mine', and the one that said hello takes
// a new id. A reload of the same tab finds nobody holding its id (the page before is gone).
function guardTab(host, Channel) {
  const s = host.layoutSync;
  let ch;
  try {
    ch = new Channel('terrarium.tab');
  } catch (e) {
    return;
  }
  const nonce = newId();
  s.channel = ch;
  ch.onmessage = e => {
    const m = e && e.data;
    if (!m || m.id !== tab(host)) return;
    if (m.t === 'hello' && m.nonce !== nonce) ch.postMessage({ t: 'mine', id: m.id, nonce: m.nonce });
    else if (m.t === 'mine' && m.nonce === nonce) tab(host, true);
  };
  ch.postMessage({ t: 'hello', id: tab(host), nonce });
  s.ready = new Promise(r => setTimeout(r, HELLO_MS));
}
const tabReady = host => host.layoutSync.ready;

// The body's size in UTF-8 bytes (what the server counts).
const bytesOf = text => (typeof TextEncoder === 'function' ? new TextEncoder().encode(text).length : text.length * 3);

// One write: { status, body } of the server's answer for 200, 409 and 422; anything else throws.
// A body over the limit is not sent: { status: 413, body: { bytes, max } }.
async function send(host, method, path, body) {
  const s = host.layoutSync,
    text = JSON.stringify({ ...body, tab: tab(host) }),
    bytes = text.length > SceneLayout.MAX_BYTES / 3 ? bytesOf(text) : text.length;
  if (bytes > SceneLayout.MAX_BYTES) return { status: 413, body: { bytes, max: SceneLayout.MAX_BYTES } };
  const r = await s.fetch(s.url + path, {
    method,
    headers: { 'X-Terrarium': 'layout', 'Content-Type': 'application/json' },
    body: text,
    cache: 'no-store',
  });
  if (!r || ![200, 409, 422].includes(r.status)) throw new Error(`layout ${method} ${path}: ${r ? r.status : 'none'}`);
  return { status: r.status, body: await r.json() };
}
const takenOr = (r, other) => (r.body.editor ? { taken: { editor: r.body.editor, at: r.body.at } } : other);

const tooBig = r => ({ tooBig: { bytes: r.body.bytes, max: r.body.max } });
async function save(host, doc, baseRev, { settle = null } = {}) {
  const r = await send(host, 'PUT', '', { baseRev, layout: doc });
  if (r.status === 413) return tooBig(r);
  if (r.status === 409) return takenOr(r, { conflict: r.body.rev });
  if (r.status === 422) return { issues: r.body.issues };
  const s = host.layoutSync;
  see(s, r.body.rev);
  if (settle) settle();
  use(host, doc, r.body.rev);
  return { ok: true, rev: r.body.rev };
}
async function saveDraft(host, doc, baseRev, { take = false } = {}) {
  const r = await send(host, 'PUT', '/draft', { baseRev, layout: doc, take });
  if (r.status === 413) return tooBig(r);
  if (r.status === 409) return r.body.stale ? { stale: r.body.rev } : takenOr(r, null);
  if (r.status === 422) return { issues: r.body.issues };
  return { ok: true, at: r.body.at };
}
async function dropDraft(host) {
  const r = await send(host, 'DELETE', '/draft', {});
  if (r.status === 409) return takenOr(r, null);
  if (r.status === 422) throw new Error('layout DELETE: 422');
  return { ok: true };
}

async function pullPrev(host) {
  const s = host.layoutSync,
    r = await s.fetch(s.url + '/prev', { headers: { 'X-Terrarium': 'layout' }, cache: 'no-store' });
  if (!r || !r.ok) throw new Error('layout prev not read');
  const j = await r.json();
  if (!j || typeof j !== 'object' || Array.isArray(j) || !('layout' in j)) return null;
  const savedAt = Number.isFinite(j.savedAt) ? j.savedAt : null;
  if (j.layout === null) return { layout: null, savedAt };
  const m = LayoutMigrate.up(j.layout),
    c = m.error ? null : LayoutSchema.clean(m.doc);
  return c && c.ok ? { layout: c.doc, savedAt } : null;
}

export const LayoutSync = { start, see, receive, use, save, saveDraft, dropDraft, pullPrev, tab, tabReady, HELLO_MS };
