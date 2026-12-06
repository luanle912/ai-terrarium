// The page follows the layout document the local server keeps (lib/layout-store.js;
// docs/specs/2026-11-20-island-builder-design.md §8). Each snapshot carries the document's revision (layoutRev); when
// it is new the page asks GET /api/layout (with the X-Terrarium header, as it posts its settings), brings the document
// up to this version, checks and builds it (SceneLayout.take: LayoutMigrate, LayoutSchema, LayoutBuild) and adopts the
// build. No reload: the wallpaper's web view, on the same stream, follows too. `layout: null` is the default island
// (LayoutDefault.make(); the build adds the events' items), which the page already shows until a document of the
// server's was used.
// A document the page cannot use (newer, broken, or whose build throws) is never shown and never stops the page: the
// default island stands in, and the console says why once for that revision.
//   LayoutSync.start(host, { adopt, fetch, warn, debug, storage, onDraft, onNotice, channel, transport })
//                     host.layoutSync: what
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
//                     cache (FW3 M6): the page's localStorage, where the last document given (each GET's answer,
//                     each Done) is kept as { rev, layout } under 'terrarium.layout.last' (every access in try/catch)
//                     transport (GĐ6b): { url, headers: () => object, touch, readOnly, island } where every request
//                     goes (the hub's owner page: /api/v1/me/layout with its X-CSRF-Token, headers() asked per
//                     request); none: the local server's, { url: '/api/layout', headers: () => ({ 'X-Terrarium':
//                     'layout' }), touch: false }, every request as before. readOnly: no write is sent ({ ok:
//                     false, status: 405 }) and the builder does not open; touch: the builder holds its lock with
//                     touchDraft; island: the documents are an island's as the hub keeps them (no zone project),
//                     each read (pull, pullFull, its draft, pullPrev, the cache) brought up through
//                     SceneLayout.vetIsland, not vet (GĐ6b Task 9)
//   LayoutSync.boot(host)  FW3 M6, once the page has started: the cached document adopted at once (a cached default:
//                     shown already); with none, host.layoutSync.held until the first answer, a snapshot with no
//                     layoutRev, a failed GET or HOLD_MS (400 ms), then host.layoutReleased() once. The first answer
//                     equal to the cached document builds nothing and seats nobody again. Returns whether it holds
//   LayoutSync.remember(host, rev, layout)  FW3 review 4: keeps a document another GET adopted (Build's) as the last
//   LayoutSync.receive(host, snap, url)  a snapshot: fetch url when its layoutRev is new (none: an older server);
//                                        url is taken only with the default transport (a page's own keeps its url)
//                                        (host.layoutSync.pulling: the last pull begun, a Promise that never rejects;
//                                        it resolves to the answer it took, or null: the builder opens on it, P-13)
//   LayoutSync.pullFull(host)            the GET's whole answer { rev, layout, draft? } for the builder, nothing
//                                        adopted; rejects as the page's own pull fails
//   LayoutSync.use(host, doc, rev)       shows doc (null: the default) and returns its build (null when adopting it
//                                        threw: the island stays as it was, and the console says why once). While
//                                        the hub pins its islands to the default (host.hubPinned, web/world-draw.js
//                                        hubPin), or the builder shows its draft (host.building, web/office-build.js),
//                                        the build is taken (SceneLayout.built()) but not adopted: leaving adopts it
// The editor's writes (lib/layout-store.js, server.js), to the server the snapshots come from (the url receive() was
// last given; /api/layout before any; a transport's url), each with this tab's id (LayoutSync.tab):
//   LayoutSync.save(host, doc, baseRev, { settle })  Done: PUT /api/layout -> { ok: true, rev } (doc is shown at once
//                     and rev is taken as seen, so the snapshot's layoutRev fetches nothing; settle() is called just
//                     before, in the same task: the builder puts back the scene its people were placed on) |
//                     { conflict: rev } (baseRev is old) | { taken: { editor, at } } (another tab holds the draft) |
//                     { issues } (refused: 422)
//   LayoutSync.saveDraft(host, doc, baseRev, { take })  PUT /api/layout/draft -> { ok: true, at } | { taken: { editor,
//                     at } } (another tab's lock, under 60 s old, and no take) | { stale: rev } (written by nobody:
//                     the document is at revision rev now, or a Done or a drop came first) | { issues }
//   LayoutSync.dropDraft(host)  DELETE /api/layout/draft -> { ok: true } | { taken: { editor, at } }
//   LayoutSync.touchDraft(host)  POST <url>/draft/touch: the lock held again -> as saveDraft's answers
//   Each answers 401, 429 and 503 (the hub) as { ok: false, status, retryAfter? }; with a readOnly transport each
//   sends nothing: { ok: false, status: 405 }.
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
import { LayoutEqual } from './layout-equal.js';

// a fetch that failed is tried again on the first snapshot after this long
const RETRY_MS = 30_000;
// FW3 M6: the last layout document the page was given (a GET's answer, a Done), kept in the page's localStorage
// (opts.cache) as { rev, layout }, so that a reload builds it at once instead of the default; with none, how long the
// page holds (only the sky, nobody seated) for the first answer before the default is drawn.
const CACHE_KEY = 'terrarium.layout.last',
  HOLD_MS = 400;
// How a document from elsewhere is checked: an island's as the hub keeps it (transport island), else the local one's.
const vetOf = s => (s.island ? SceneLayout.vetIsland : SceneLayout.vet);
// (a write that fails drops the document kept before: a reload then holds rather than build a stale one, review 7)
function cachePut(s, rev, layout) {
  if (!s.cache) return;
  try {
    s.cache.setItem(CACHE_KEY, JSON.stringify({ rev, layout }));
  } catch (e) {
    cacheDrop(s);
  }
}
// The document a GET of the page's own answered with and it adopted (Build's: web/office-build.js), kept as the last.
const remember = (host, rev, layout) => host.layoutSync && cachePut(host.layoutSync, rev, layout);
function cacheDrop(s) {
  try {
    s.cache.removeItem(CACHE_KEY);
  } catch (e) {}
}
// The cached { rev, layout }, or null (none, unreadable: dropped).
function cacheGet(s) {
  let v = null;
  try {
    v = s.cache.getItem(CACHE_KEY);
  } catch (e) {
    return null;
  }
  if (v == null) return null;
  try {
    const j = JSON.parse(v);
    if (j && typeof j === 'object' && !Array.isArray(j) && 'layout' in j) {
      if (j.layout === null) return { rev: j.rev, layout: null };
      if (j.layout && typeof j.layout === 'object' && !Array.isArray(j.layout) && vetOf(s)(j.layout))
        return { rev: j.rev, layout: j.layout };
    }
  } catch (e) {}
  cacheDrop(s);
  return null;
}
// The hold is over (the first answer, a snapshot with no layoutRev, a failed GET, HOLD_MS): host.layoutReleased()
// once (the page seats whom it held back).
function release(host) {
  const s = host.layoutSync;
  if (!s || !s.held) return;
  s.held = false;
  clearTimeout(s.holdTimer);
  s.holdTimer = null;
  if (host.layoutReleased) host.layoutReleased();
}
// FW3 M6: the page's first layout, before any snapshot. A cached document (opts.cache) is adopted at once, the people
// settled on it (no fresh: whoever comes later comes to it); a cached default is already shown. With none the page
// holds (s.held: web/office.js draws only the sky and seats nobody) until release. Returns whether it holds. No cache
// store (node, a page given none): nothing, as before.
function boot(host) {
  const s = host.layoutSync;
  if (!s || !s.cache) return false;
  const c = cacheGet(s);
  if (c) {
    s.cached = c;
    if (c.layout !== null && !use(host, c.layout, 'cache')) {
      s.cached = null;
      cacheDrop(s);
    } else return false;
  }
  s.held = true;
  s.holdTimer = setTimeout(() => release(host), s.holdMs);
  return true;
}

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

// One GET of the layout answer at url ({ rev, layout, draft?, notice? }); rejects on anything else.
async function getLayout(s, url) {
  const r = await s.fetch(url, { headers: s.headers(), cache: 'no-store' });
  if (!r || !r.ok) throw new Error('layout not read');
  const j = await r.json();
  if (!j || typeof j.rev !== 'number' || !('layout' in j)) throw new Error('not a layout answer');
  if (!s.island) return j;
  // (the hub's: its zones carry no project; one it cannot bring up is left as it came, for take() to say why)
  const up = d => (d && typeof d === 'object' && SceneLayout.vetIsland(d)) || d,
    out = { ...j, layout: up(j.layout) };
  if (j.draft && typeof j.draft === 'object') out.draft = { ...j.draft, layout: up(j.draft.layout) };
  return out;
}
// The whole answer for the builder (web/office-build.js buildGet): the document and the draft, nothing adopted.
const pullFull = host => getLayout(host.layoutSync, host.layoutSync.url);

async function pull(host, url) {
  const s = host.layoutSync;
  s.busy = true;
  let took = null;
  try {
    let asked;
    do {
      asked = s.want;
      const j = await getLayout(s, url);
      // an answer older than what this tab has seen (a pull in flight while Done's PUT went through): never shown
      // over it, and that revision not asked again (receive), so a server whose revision went back is not asked on
      // every snapshot
      if (s.seen !== null && j.rev < s.seen) {
        s.below = j.rev;
        continue;
      }
      see(s, j.rev);
      took = j;
      if (j.draft && s.onDraft) s.onDraft(j.draft, j);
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
      // (the first answer the very document the page built from its cache: nothing built again, nobody seated
      // again, FW3 M6)
      const cached = first && s.cached && LayoutEqual.equal(j.layout, s.cached.layout);
      cachePut(s, j.rev, j.layout);
      if (!cached && (j.layout !== null || SceneLayout.own())) {
        if (first) s.fresh = true;
        use(host, j.layout, j.rev);
      }
      release(host);
    } while (s.want !== asked && s.want !== s.seen);
  } catch (e) {
    // (a page told to stop following, retryAt Infinity: the golden tool's stopped office, stays stopped)
    if (s.retryAt !== Infinity) s.retryAt = s.now() + RETRY_MS;
    release(host);
    took = null;
  } finally {
    s.busy = false;
  }
  return took;
}

function receive(host, snap, url) {
  const s = host.layoutSync;
  if (!s || !snap) return;
  // (an older server: no layout to wait for, FW3 M6)
  if (typeof snap.layoutRev !== 'number') return void release(host);
  // (a transport the page gave keeps its own url: the snapshots' server is not where its layout lives)
  if (!s.custom) s.url = url;
  s.want = snap.layoutRev;
  if (s.want !== s.seen && s.want !== s.below && !s.busy && s.now() >= s.retryAt) s.pulling = pull(host, s.url);
}

function start(host, opts = {}) {
  const { adopt, warn = m => console.warn(m), debug = false, storage, onDraft = null, onNotice = null } = opts,
    channel = opts.channel || null;
  let f = opts.fetch;
  if (!f && typeof fetch === 'function') f = (u, o) => fetch(u, o);
  host.layoutSync = { seen: null, want: null, below: null, busy: false, warned: null, retryAt: 0, tab: null };
  Object.assign(host.layoutSync, { answered: false, fresh: false });
  Object.assign(host.layoutSync, { adopt, fetch: f, warn, now: () => Date.now(), storage });
  Object.assign(host.layoutSync, { onDraft, onNotice, ready: Promise.resolve() });
  // (FW3 M6: the last document's store, the page's localStorage; none: nothing kept, no hold)
  Object.assign(host.layoutSync, { cache: opts.cache || null, cached: null, held: false, holdTimer: null });
  host.layoutSync.holdMs = Math.min(HOLD_MS, opts.holdMs || HOLD_MS);
  // (GĐ6b: where the requests go and with which headers; none given: the local server's, as before)
  const t = opts.transport || null;
  Object.assign(host.layoutSync, {
    custom: !!t,
    url: t ? t.url : '/api/layout',
    // (a transport without headers sends none of its own: every request still asks headers())
    headers: t ? (typeof t.headers === 'function' ? t.headers : () => ({})) : LOCAL_HEADERS,
    touch: !!(t && t.touch),
    readOnly: !!(t && t.readOnly),
    island: !!(t && t.island),
  });
  if (debug) host.useLayout = doc => use(host, doc);
  if (channel) guardTab(host, channel);
}

const LOCAL_HEADERS = () => ({ 'X-Terrarium': 'layout' });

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

// One write: { status, body } of the server's answer for 200, 409 and 422; anything else throws, but 401 (signed
// out), 429 and 503 (the hub's limits), answered as { ok: false, status, retryAfter? } (retryAfter: the Retry-After
// header's whole seconds), so the editor says why and keeps its draft. A body over the limit is not sent:
// { status: 413, body: { bytes, max } }. A readOnly transport sends nothing: { ok: false, status: 405 }.
const HELD = [401, 429, 503];
async function send(host, method, path, body) {
  const s = host.layoutSync;
  if (s.readOnly) return { ok: false, status: 405 };
  const text = JSON.stringify({ ...body, tab: tab(host) }),
    bytes = text.length > SceneLayout.MAX_BYTES / 3 ? bytesOf(text) : text.length;
  if (bytes > SceneLayout.MAX_BYTES) return { status: 413, body: { bytes, max: SceneLayout.MAX_BYTES } };
  const r = await s.fetch(s.url + path, {
    method,
    headers: { ...s.headers(), 'Content-Type': 'application/json' },
    body: text,
    cache: 'no-store',
  });
  if (r && HELD.includes(r.status)) return held(r);
  if (!r || ![200, 409, 422].includes(r.status)) throw new Error(`layout ${method} ${path}: ${r ? r.status : 'none'}`);
  return { status: r.status, body: await r.json() };
}
function held(r) {
  const out = { ok: false, status: r.status },
    v = r.headers && typeof r.headers.get === 'function' ? r.headers.get('Retry-After') : null;
  if (v != null && /^\d+$/.test(String(v).trim())) out.retryAfter = Number(String(v).trim());
  return out;
}
const takenOr = (r, other) => (r.body.editor ? { taken: { editor: r.body.editor, at: r.body.at } } : other);

const tooBig = r => ({ tooBig: { bytes: r.body.bytes, max: r.body.max } });
async function save(host, doc, baseRev, { settle = null } = {}) {
  const r = await send(host, 'PUT', '', { baseRev, layout: doc });
  if (r.ok === false) return r;
  if (r.status === 413) return tooBig(r);
  if (r.status === 409) return takenOr(r, { conflict: r.body.rev });
  if (r.status === 422) return { issues: r.body.issues };
  const s = host.layoutSync;
  see(s, r.body.rev);
  if (settle) settle();
  use(host, doc, r.body.rev);
  cachePut(s, r.body.rev, doc);
  return { ok: true, rev: r.body.rev };
}
async function saveDraft(host, doc, baseRev, { take = false } = {}) {
  const r = await send(host, 'PUT', '/draft', { baseRev, layout: doc, take });
  if (r.ok === false) return r;
  if (r.status === 413) return tooBig(r);
  if (r.status === 409) return r.body.stale ? { stale: r.body.rev } : takenOr(r, null);
  if (r.status === 422) return { issues: r.body.issues };
  return { ok: true, at: r.body.at };
}
async function dropDraft(host) {
  const r = await send(host, 'DELETE', '/draft', {});
  if (r.ok === false) return r;
  if (r.status === 409) return takenOr(r, null);
  if (r.status === 422) throw new Error('layout DELETE: 422');
  return { ok: true };
}

// The lock held again without the draft (a transport with touch: the hub's POST <url>/draft/touch), answered as
// saveDraft's: { ok: true, at } | { taken } | { stale: rev } (no draft of this tab's there: the next save sends it)
async function touchDraft(host) {
  const r = await send(host, 'POST', '/draft/touch', {});
  if (r.ok === false) return r;
  if (r.status === 409) return r.body.stale ? { stale: r.body.rev } : takenOr(r, null);
  if (r.status === 422) throw new Error('layout touch: 422');
  return { ok: true, at: r.body.at };
}

async function pullPrev(host) {
  const s = host.layoutSync,
    r = await s.fetch(s.url + '/prev', { headers: s.headers(), cache: 'no-store' });
  if (!r || !r.ok) throw new Error('layout prev not read');
  const j = await r.json();
  if (!j || typeof j !== 'object' || Array.isArray(j) || !('layout' in j)) return null;
  const savedAt = Number.isFinite(j.savedAt) ? j.savedAt : null;
  if (j.layout === null) return { layout: null, savedAt };
  const doc = vetOf(s)(j.layout);
  return doc ? { layout: doc, savedAt } : null;
}

export const LayoutSync = {
  start,
  boot,
  remember,
  see,
  receive,
  use,
  save,
  saveDraft,
  dropDraft,
  touchDraft,
  pullPrev,
  pullFull,
  tab,
  tabReady,
  HELLO_MS,
  HOLD_MS,
};
