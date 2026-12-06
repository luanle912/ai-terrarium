'use strict';
// The hub's layout store, one document per island (spec A3.3): read, save (Done), the draft and its tab lock, the
// check queue (the layout rules run off the event loop, in lib/layout-check.js's worker) and the per-account limits.
// Every SQLite statement is hub/data.js's; the answers have the local server's shapes and codes (lib/layout-store.js
// put/putDraft/dropDraft as server.js sends them), so the page's LayoutSync is the same on both.
//
//   await loadLayoutDeps() -> {migrate, clean, schema}   web/layout-migrate.js's LayoutMigrate, LayoutSchema.clean and
//                     LayoutSchema (strip, texts, MAX_BYTES, VERSION), loaded with import() (ES modules)
//   createLayouts(ctx, {check?, migrate, clean?, schema}) -> layouts   ctx: {db, live, deps: {now}, names: {banned}}.
//                     check(doc) -> Promise<Issue[]>; none given: one createChecker() for the whole hub, closed by
//                     close(). clean defaults to schema.clean.
//     read(islandId)  {rev, layout | null}   (rev 0 and null: the default)
//     mine(islandId)  {rev, layout, draft?: {baseRev, layout, editor, at, fresh}}   fresh: the lock is < LOCK_MS old
//     prev(islandId)  {layout, savedAt} | null   the document the last Done replaced
//     await save(islandId, userId, {baseRev, tab, layout, ip?}) -> {status, body, headers?}, in this order:
//       400 {ok: false}                         tab not TAB_RE, baseRev not a whole number >= 0, layout not object/null
//       429 {ok: false, status} Retry-After     the account blocked (BLOCK_MS after its check failed in the worker),
//                                               SAVES_PER_HOUR saves in the last hour, a check of the account (save
//                                               or draft) in the checker, or IP_CHECKS_MAX checks of `ip` there
//       503 {ok: false, status} Retry-After     QUEUE_MAX checks queued (not counted against the hourly limit)
//       409 {ok: false, status, rev}            baseRev is not the revision (also after the check: another save landed)
//       409 {ok: false, status, rev, editor, at}  another tab holds a fresh draft (also re-checked when writing)
//       422 {ok: false, status, issues}         over MAX_BYTES; over a cap (LIST_MAX entries in a list, EDGES_MAX
//                                               wall edges, a name, id or sign word over STR_MAX: one issue, before
//                                               clean); LayoutMigrate's error (a newer v included);
//                                               LayoutSchema.clean's errors (strings); a banned word in a sign text
//                                               (Issue text.banned); the rules' reject and pending issues. At most
//                                               ISSUES_MAX issues, always
//       500 {ok: false, status}                 the checker failed or timed out, or the write failed
//       200 {ok: true, rev, issues?}            saved (issues: the rules' warnings); live.setRev(islandId, rev)
//     layout null saves "back to the default" and skips the checks. What is stored is the document after
//     LayoutMigrate.up, clean and strip({zoneProjects: false}): no unknown key, no project name. Zones stay as
//     [{cell}]: a bare zone (one read back from the hub, or imported: web/own-boot.js OwnImport) is taken, its cell
//     checked by clean under a stand-in name that strip drops again (bareZonesNamed), so a layout read from the hub
//     always saves again; viewers leave bare zones out (web/scene-layout.js vetIsland).
//     await saveDraft(islandId, userId, {baseRev, tab, layout, take, ip?}) -> {status, body, headers?}
//       400 | 429 (blocked as save; a check of the account or IP_CHECKS_MAX of `ip` already in the checker, as save;
//       DRAFT_BURST, DRAFT_PER_SEC a second, per account) | 503 | 409 {ok: false, status, stale: true, rev}
//       (baseRev is not the revision, or a Done or a drop came while the rules ran) | 409 {ok: false, status, editor,
//       at} (another tab's fresh lock and no take) | 422 (as save, pending issues and sign words allowed in a draft;
//       the tab's own lock is held again) | 500 | 200 {ok: true, at}
//     touch(islandId, tab)  the holder's lock held again: 200 {ok: true, at} | 409 {ok: false, status, editor, at}
//                     (another tab's draft) | 409 {ok: false, status, stale: true, rev} (no draft) | 400
//     drop(islandId, tab)   200 {ok: true} (dropped, none, or another tab's stale lock) | 409 {ok: false, status,
//                     editor, at} (another tab's, fresh) | 400
//     admit(userId, 'save' | 'draft', ip?)  the refusal save / saveDraft would give the account before reading
//                     anything (blocked, the hourly saves, one pending, the IP's share, the draft bucket peeked, the
//                     queue full), else null
//     ip: the request's per-IP limit key (http.js limitKey, an IPv6 client's /64); none: not counted per IP.
//     Fair share of the queue (review M5): one check per account in the checker, a draft and a save together, and
//     IP_CHECKS_MAX per IP key, so QUEUE_MAX takes QUEUE_MAX accounts from QUEUE_MAX / IP_CHECKS_MAX networks.
//     stats()         {queue, checking}   checks waiting, and the one in the checker (0 | 1)
//     await close()   refuses the checks still waiting (500) and closes the checker it made
// Checks run one at a time, in order: a stuck document times out alone (the checker's 5 s) and fails only its save.
// The lock's freshness is the hub's clock (deps.now) against the draft's `at`: now - at < LOCK_MS.
//
//   routes(ctx) -> the layout routes (spec C4). ctx.layoutsReady: the Promise of this store (server.js makes it once
//   loadLayoutDeps has loaded); every handler awaits it. Browser routes: `Authorization` -> 401, then the session
//   (401); writes: Origin + CSRF (403) before the body is read. The island written is always the session's own (no
//   route takes an island id to write); none (waitlisted) -> 404 no_island.
//     GET    /api/v1/islands/:id/layout      read(id) through sendLayout. Unknown -> 404; hidden -> 404 except to its
//                                            owner and an admin (helpers.isOwner)
//     GET    /api/v1/me/layout               mine(); GET /api/v1/me/layout/prev: prev() (null: none)
//     PUT    /api/v1/me/layout               {baseRev, tab, layout | null} -> save()      ownLimit (save's own limits)
//     PUT    /api/v1/me/layout/draft         {baseRev, tab, layout, take?} -> saveDraft()  ownLimit (the draft bucket)
//     POST   /api/v1/me/layout/draft/touch   {tab} -> touch()            under the general limit (120 a minute)
//     DELETE /api/v1/me/layout/draft         {tab} or ?tab= -> drop()
//   The two PUTs, before their body is read (spec C8, every limit by account and IP): the IP's bucket
//   (ctx.limiters.layoutIp, server.js LIMITS) and admit(userId, 'save' | 'draft', ipKey) -> 429 {ok: false, status}
//   Retry-After (or 503 for a full queue); the socket is closed after that answer, its body unread.
//   The writes answer the store's {status, body, headers?} as they are (the local server's shapes, not the hub's
//   {error}); a body that is not a JSON object is 400 {ok: false}; one over LAYOUT_BODY (the PUTs) or SMALL_BODY
//   (touch, drop: 16 KB, spec C1) is 413 before it is parsed.
//   ctx.stats.layoutSaves {result: count}: every PUT /api/v1/me/layout by SAVE_RESULT of its status (/metrics).
//   sendLayout(req, res, {rev, layout})  layout may be a function -> {rev, layout}, read only when not a 304.
//                     ETag "<rev>", Cache-Control: private, no-cache (never no-store or
//                     immutable: the browser asks again each time, so nothing is read from its cache after a sign-out,
//                     a hide or a removal); If-None-Match that matches -> 304, no body. view.js uses it too.

const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createLimiter } = require('./limits.js');
const { send, sendJson, sendApiError } = require('./http.js');
const { bannedIn } = require('./names.js');

const LOCK_MS = 60_000;
const QUEUE_MAX = 50;
const SAVES_PER_HOUR = 30;
// A human pace (review M5): web/office-build-draft.js sends a draft DRAFT_MS (1.5 s) after the last edit, one at a
// time, so an editor sends at most one per 1.5 s; the burst covers a take and the retries after a refusal.
const DRAFT_BURST = 3;
const DRAFT_PER_SEC = 1 / 1.5;
const IP_CHECKS_MAX = 3; // checks of one IP key queued or running (review M5)
const TAB_RE = /^[A-Za-z0-9-]{1,64}$/;
const HOUR = 3_600_000;
const SWEEP_AT = 4096; // the hourly map is swept whole when it grows past this many accounts
const BLOCK_MS = 60_000; // an account whose check failed in the worker (timeout, crash) waits this long
const LAYOUT_BODY = 262144 + 1024; // spec C1: LayoutSchema.MAX_BYTES and room for {baseRev, tab, take}
const SMALL_BODY = 16384; // spec C1: every other JSON body (touch, drop: {tab})
// Spec C1: what one document may hold, checked before LayoutSchema.clean runs on the event loop (a 256 KB document of
// 7,083 door runs once took clean 311 ms and a 53 MB refusal). Each cap is many times the heaviest real layout
// (tools/fixtures heavy-layout.js: 403 items, 57 cover, 28 floors, 26 walls; town-layout.js 'l': 385 items, 46 floors,
// 36 walls, 35 paths, 4 zones); over one -> 422 with that one issue.
const LIST_MAX = { floors: 2000, paths: 2000, cover: 8000, walls: 2000, items: 4000, zones: 1000 };
const EDGES_MAX = 8192; // all the walls' edges (the sum of their n, each at most a run): clean walks each door edge
const STR_MAX = 64; // spec C1: a sign word (floor.word o.text) and each name or id string (st, k, d, id, on[], at, e)
const ISSUES_MAX = 20; // a 422 lists at most this many issues (clean stops there; the rules' are cut)
const SAVE_RESULT = { 200: 'ok', 400: 'invalid', 409: 'conflict', 422: 'invalid', 429: 'limited', 503: 'overloaded' };
const SAVE_RESULTS = ['ok', 'conflict', 'invalid', 'limited', 'overloaded', 'error'];

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const NAMES = ['st', 'k', 'd', 'id', 'at', 'e'];

// The caps above, before any other check: the first one broken as an issue (a string), else null. Cheap: one pass
// over the lists, nothing built.
function overCaps(doc) {
  if (!isObj(doc)) return null;
  for (const [key, max] of Object.entries(LIST_MAX)) {
    if (Array.isArray(doc[key]) && doc[key].length > max) return `${key}: ${doc[key].length} entries, over ${max}`;
  }
  let edges = 0;
  for (const w of Array.isArray(doc.walls) ? doc.walls : []) {
    if (isObj(w) && Number.isInteger(w.n) && w.n > 0) edges += w.n;
  }
  if (edges > EDGES_MAX) return `walls: ${edges} edges, over ${EDGES_MAX}`;
  const long = (v) => typeof v === 'string' && v.length > STR_MAX;
  for (const key of ['floors', 'paths', 'cover', 'walls', 'items']) {
    const list = Array.isArray(doc[key]) ? doc[key] : [];
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!isObj(e)) continue;
      const p = `${key}[${i}]`;
      for (const k of NAMES) if (long(e[k])) return `${p}.${k}: over ${STR_MAX} characters`;
      if (Array.isArray(e.on)) {
        if (e.on.length > STR_MAX) return `${p}.on: over ${STR_MAX} ids`;
        const j = e.on.findIndex(long);
        if (j >= 0) return `${p}.on[${j}]: over ${STR_MAX} characters`;
      }
      if (isObj(e.o) && long(e.o.text)) return `${p}.o.text: over ${STR_MAX} characters`;
    }
  }
  return null;
}
// Spec A3.3 / I1: the hub keeps zones as [{cell}] (strip, zoneProjects false), so a document read back from it, or a
// local file imported (web/own-boot.js OwnImport), has bare zones. clean wants a project on each, so a bare zone gets
// a stand-in for the check: its cell is still checked, and strip drops the name again. The input is not changed.
const STAND_IN = '-';
function bareZonesNamed(doc) {
  const z = isObj(doc) && Array.isArray(doc.zones) ? doc.zones : null;
  const bare = (e) => isObj(e) && !('project' in e);
  if (!z || !z.some(bare)) return doc;
  return { ...doc, zones: z.map((e) => (bare(e) ? { ...e, project: STAND_IN } : e)) };
}
const goodTab = (t) => typeof t === 'string' && TAB_RE.test(t);
const goodRev = (r) => Number.isInteger(r) && r >= 0;

const answer = (status, body, headers) => (headers ? { status, body, headers } : { status, body });
const bad = () => answer(400, { ok: false });
const refuse = (status, extra = {}, headers) => answer(status, { ok: false, status, ...extra }, headers);
const wait = (s) => ({ 'Retry-After': String(Math.max(1, Math.ceil(s))) });

async function loadLayoutDeps() {
  const web = (name) => import(pathToFileURL(path.join(__dirname, '..', 'web', name + '.js')).href);
  const [{ LayoutSchema }, { LayoutMigrate }] = await Promise.all([web('layout-schema'), web('layout-migrate')]);
  return { migrate: LayoutMigrate, clean: LayoutSchema.clean, schema: LayoutSchema };
}

function createLayouts(ctx, { check, migrate, clean, schema }) {
  const { db, live, deps } = ctx;
  const banned = (ctx.names && ctx.names.banned) || [];
  const cleanDoc = clean || schema.clean;
  let own = null;
  if (!check) {
    own = require('../lib/layout-check.js').createChecker();
    check = (doc) => own.check(doc);
  }
  let closed = false;

  // ---- the check queue: one check at a time, QUEUE_MAX waiting or running ----
  const jobs = [];
  let running = 0;
  const inflight = () => jobs.length + running;
  function pump() {
    if (running || !jobs.length) return;
    const job = jobs.shift();
    running = 1;
    Promise.resolve().then(() => check(job.doc)).then(job.ok, job.fail).finally(() => {
      running = 0;
      pump();
    });
  }
  const checked = (doc) => new Promise((ok, fail) => {
    if (closed) return fail(new Error('layouts closed'));
    jobs.push({ doc, ok, fail });
    pump();
  });

  // ---- limits ----
  const saves = new Map(); // userId -> the times of its saves in the last hour, oldest first
  const pending = new Set(); // accounts with a check (a save or a draft) in the checker
  const ipChecks = new Map(); // IP key -> its checks in the checker
  // A refusal for a check the account or its IP may not add to the queue now, else null.
  const busy = (userId, ip) => (pending.has(userId) || (ip != null && (ipChecks.get(ip) || 0) >= IP_CHECKS_MAX)
    ? refuse(429, {}, wait(1)) : null);
  // Holds the account's and the IP's place while fn's check runs.
  async function holding(userId, ip, fn) {
    pending.add(userId);
    if (ip != null) ipChecks.set(ip, (ipChecks.get(ip) || 0) + 1);
    try { return await fn(); } finally {
      pending.delete(userId);
      if (ip != null) {
        const n = ipChecks.get(ip) - 1;
        if (n > 0) ipChecks.set(ip, n);
        else ipChecks.delete(ip);
      }
    }
  }
  const blocked = new Map(); // userId -> until when: its last check failed in the worker
  function blockedFor(userId, now) {
    const until = blocked.get(userId);
    if (until === undefined) return 0;
    if (now < until) return until - now;
    blocked.delete(userId);
    return 0;
  }
  function block(userId, now) {
    if (blocked.size >= SWEEP_AT) for (const [k, t] of blocked) if (now >= t) blocked.delete(k);
    blocked.set(userId, now + BLOCK_MS);
  }
  const draftLimit = createLimiter({ rate: DRAFT_PER_SEC, burst: DRAFT_BURST });
  function recent(userId, now) {
    const a = saves.get(userId);
    if (!a) return null;
    while (a.length && now - a[0] >= HOUR) a.shift();
    if (!a.length) saves.delete(userId);
    return a.length ? a : null;
  }
  function count(userId, now) {
    if (saves.size >= SWEEP_AT) for (const k of [...saves.keys()]) recent(k, now);
    const a = saves.get(userId);
    if (a) a.push(now);
    else saves.set(userId, [now]);
  }

  // Bumped by every Done that landed and every drop: a draft whose check began before one of them is stale.
  const gens = new Map();
  const gen = (id) => gens.get(id) || 0;
  const bump = (id) => gens.set(id, gen(id) + 1);
  const revOf = (id) => db.layoutInfo(id).rev;
  // Another tab's fresh lock: {editor, at}, else null.
  function heldBy(islandId, tab, now) {
    const d = db.getDraft(islandId);
    return d && d.tab !== tab && now - d.at < LOCK_MS ? { editor: d.tab, at: d.at } : null;
  }

  // A stored text as a document: brought up to this version (cleaned and stripped again when it was), or null.
  function parse(text) {
    if (text == null) return null;
    let doc;
    try { doc = JSON.parse(text); } catch { return null; }
    const m = migrate.up(doc);
    if (m.error) return null;
    if (m.from >= schema.VERSION && !m.shrunk) return m.doc;
    const c = cleanDoc(bareZonesNamed(m.doc), { maxErrors: 1 });
    return c.ok ? schema.strip(c.doc, { zoneProjects: false }) : null;
  }

  // A document as the page sends it, made what the hub stores: size, migrate, clean, strip, sign words (Done only),
  // then the rules in the checker. {text, warns} or a refusal ({status, body}).
  async function vet(layout, { live: done, userId }) {
    let doc;
    try {
      const r = prepare(layout, done);
      if (r.status) return r;
      doc = r.doc;
    } catch { return refuse(500); }
    let issues;
    try { issues = await checked(doc); } catch {
      if (!closed) block(userId, deps.now());
      return refuse(500);
    }
    if (closed) return refuse(500);
    const no = issues.filter((i) => i.cls === 'reject' || (done && i.cls === 'pending'));
    if (no.length) return refuse(422, { issues: no.slice(0, ISSUES_MAX) });
    return { text: JSON.stringify(doc), warns: issues.filter((i) => i.cls === 'warn').slice(0, ISSUES_MAX) };
  }
  // vet's synchronous part: {doc} or a refusal.
  function prepare(layout, done) {
    const bytes = Buffer.byteLength(JSON.stringify(layout));
    if (bytes > schema.MAX_BYTES) {
      return refuse(422, { issues: [`doc: ${bytes} bytes, over MAX_BYTES (${schema.MAX_BYTES})`] });
    }
    const over = overCaps(layout);
    if (over) return refuse(422, { issues: [over] });
    const m = migrate.up(layout);
    if (m.error) return refuse(422, { issues: [String(m.error)] });
    const after = m.doc === layout ? null : overCaps(m.doc);
    if (after) return refuse(422, { issues: [after] });
    const c = cleanDoc(bareZonesNamed(m.doc), { maxErrors: ISSUES_MAX });
    if (!c.ok) return refuse(422, { issues: c.errors.slice(0, ISSUES_MAX) });
    const doc = schema.strip(c.doc, { zoneProjects: false });
    if (done && schema.texts(doc).some((t) => bannedIn(t, banned))) {
      const word = (doc.items || []).find((it) => isObj(it) && it.d === 'floor.word' && isObj(it.o) &&
        typeof it.o.text === 'string' && bannedIn(it.o.text, banned));
      return refuse(422, { issues: [{ code: 'text.banned', cls: 'reject', id: word ? word.id : null,
        key: 'rules.text.banned' }] });
    }
    return { doc };
  }
  // save and saveDraft always answer {status, body}: anything that throws is a 500
  const safe = (fn) => async (...args) => {
    try { return await fn(...args); } catch { return refuse(500); }
  };

  function read(islandId) {
    const r = db.getLayout(islandId);
    return r ? { rev: r.rev, layout: parse(r.doc) } : { rev: 0, layout: null };
  }

  return {
    read,

    mine(islandId) {
      const out = read(islandId);
      const d = db.getDraft(islandId);
      const layout = d ? parse(d.doc) : null;
      if (layout) {
        out.draft = { baseRev: d.baseRev, layout, editor: d.tab, at: d.at, fresh: deps.now() - d.at < LOCK_MS };
      }
      return out;
    },

    prev(islandId) {
      const p = db.getPrevLayout(islandId);
      if (!p) return null;
      const layout = parse(p.doc);
      return p.doc != null && !layout ? null : { layout, savedAt: p.savedAt };
    },

    save: safe(async (islandId, userId, { baseRev, tab, layout, ip } = {}) => {
      if (!goodTab(tab) || !goodRev(baseRev) || !(layout === null || isObj(layout))) return bad();
      const now = deps.now();
      const ban = blockedFor(userId, now);
      if (ban) return refuse(429, {}, wait(ban / 1000));
      const last = recent(userId, now);
      if (last && last.length >= SAVES_PER_HOUR) return refuse(429, {}, wait((last[0] + HOUR - now) / 1000));
      const no = busy(userId, ip);
      if (no) return no;
      if (inflight() >= QUEUE_MAX) return refuse(503, {}, wait(1));
      count(userId, now);
      // what can be refused at once is, before the checker; the write looks at both again in its transaction
      const rev = revOf(islandId);
      if (baseRev !== rev) return refuse(409, { rev });
      const held = heldBy(islandId, tab, now);
      if (held) return refuse(409, { rev, ...held });
      let v = { text: null, warns: [] };
      if (layout !== null) {
        v = await holding(userId, ip, () => vet(layout, { live: true, userId }));
        if (v.status) return v;
      }
      let r;
      try {
        r = db.putLayout({ islandId, baseRev, doc: v.text, now: deps.now(), tab, lockMs: LOCK_MS });
      } catch { return refuse(500); }
      if (r.held) return refuse(409, { rev: r.rev, editor: r.held.tab, at: r.held.at });
      if (!r.ok) return refuse(409, { rev: r.rev });
      bump(islandId);
      live.setRev(islandId, r.rev);
      return answer(200, v.warns.length ? { ok: true, rev: r.rev, issues: v.warns } : { ok: true, rev: r.rev });
    }),

    saveDraft: safe(async (islandId, userId, { baseRev, tab, layout, take = false, ip } = {}) => {
      if (!goodTab(tab) || !goodRev(baseRev) || !isObj(layout)) return bad();
      const now = deps.now();
      const ban = blockedFor(userId, now);
      if (ban) return refuse(429, {}, wait(ban / 1000));
      // one check of an account in the checker at a time, and IP_CHECKS_MAX of an IP: no one fills the shared queue
      const busyNo = busy(userId, ip);
      if (busyNo) return busyNo;
      if (!draftLimit.take(userId, now)) return refuse(429, {}, wait(1 / DRAFT_PER_SEC));
      if (inflight() >= QUEUE_MAX) return refuse(503, {}, wait(1));
      const began = gen(islandId);
      const stale = () => {
        const rev = revOf(islandId);
        return gen(islandId) !== began || baseRev !== rev ? refuse(409, { stale: true, rev }) : null;
      };
      let no = stale();
      if (no) return no;
      const held = heldBy(islandId, tab, now);
      if (held && !take) return refuse(409, held);
      let v;
      v = await holding(userId, ip, () => vet(layout, { live: false, userId }));
      if (v.status) {
        // the tab is still building: a refused draft still holds its own lock, its draft as it last landed
        if (v.status === 422 && !stale()) {
          const d = db.getDraft(islandId);
          if (d && d.baseRev === baseRev) db.touchDraft(islandId, tab, deps.now());
        }
        return v;
      }
      if ((no = stale())) return no;
      const at = deps.now();
      // another tab may have taken the lock while the rules ran: a take wins only over what it saw
      const after = heldBy(islandId, tab, at);
      if (after && !(take && held && after.editor === held.editor && after.at === held.at)) return refuse(409, after);
      let r;
      try {
        r = db.putDraft({ islandId, baseRev, doc: v.text, tab, now: at, take: !!after, lockMs: LOCK_MS });
      } catch { return refuse(500); }
      if (r.stale) return refuse(409, { stale: true, rev: r.rev });
      if (r.held) return refuse(409, { editor: r.held.tab, at: r.held.at });
      return answer(200, { ok: true, at: r.at });
    }),

    touch(islandId, tab) {
      if (!goodTab(tab)) return bad();
      const now = deps.now();
      if (db.touchDraft(islandId, tab, now)) return answer(200, { ok: true, at: now });
      const d = db.getDraft(islandId);
      if (d) return refuse(409, { editor: d.tab, at: d.at });
      return refuse(409, { stale: true, rev: revOf(islandId) });
    },

    drop(islandId, tab) {
      if (!goodTab(tab)) return bad();
      const r = db.dropDraft(islandId, tab, { now: deps.now(), lockMs: LOCK_MS });
      if (r === 'held') {
        const d = db.getDraft(islandId);
        return refuse(409, { editor: d.tab, at: d.at });
      }
      bump(islandId); // a draft still in the checker never lands after a drop
      return answer(200, { ok: true });
    },

    // What save ('save') or saveDraft ('draft') would refuse for the account before anything is read (spec C8: the
    // route asks before it reads the body): the same 429 / 503 answer, else null. Takes nothing.
    admit(userId, kind, ip) {
      const now = deps.now();
      const ban = blockedFor(userId, now);
      if (ban) return refuse(429, {}, wait(ban / 1000));
      if (kind === 'save') {
        const last = recent(userId, now);
        if (last && last.length >= SAVES_PER_HOUR) return refuse(429, {}, wait((last[0] + HOUR - now) / 1000));
      }
      const no = busy(userId, ip);
      if (no) return no;
      if (kind !== 'save' && !draftLimit.peek(userId, now)) return refuse(429, {}, wait(1 / DRAFT_PER_SEC));
      return inflight() >= QUEUE_MAX ? refuse(503, {}, wait(1)) : null;
    },

    stats: () => ({ queue: jobs.length, checking: running }),

    async close() {
      closed = true;
      for (const job of jobs.splice(0)) job.fail(new Error('layouts closed'));
      if (own) await own.close();
    },
  };
}

// ---- routes ----

// An If-None-Match header that names this ETag (weak or strong) or is `*`.
function etagMatches(header, etag) {
  if (!header) return false;
  return String(header).split(',').some((t) => {
    const v = t.trim();
    return v === '*' || v.replace(/^W\//, '') === etag;
  });
}

// layout: the document, or a function that reads it ({rev, layout}), called only when the answer is not a 304 (the
// revision is known first: db.layoutInfo, so a 304 never reads or parses the document).
function sendLayout(req, res, { rev, layout }) {
  const headers = { ETag: `"${rev}"`, 'Cache-Control': 'private, no-cache' };
  if (etagMatches(req.headers['if-none-match'], headers.ETag)) return send(res, 304, null, headers);
  const body = typeof layout === 'function' ? layout() : { rev, layout };
  sendJson(res, 200, body, { ...headers, ETag: `"${body.rev}"` });
}

function routes(ctx) {
  const { db, helpers } = ctx;
  const saves = (ctx.stats.layoutSaves = Object.fromEntries(SAVE_RESULTS.map((k) => [k, 0])));
  const store = () => ctx.layoutsReady;
  const fail = (res, status, code, message) => sendApiError(res, status, code, message);
  const reply = (res, r) => sendJson(res, r.status, r.body, r.headers || {});
  // Browser routes only: a bearer token is refused outright, cookie or not.
  const session = (req) => (req.headers.authorization ? null : helpers.requireSession(req));
  const list = [];

  list.push({
    method: 'GET', path: /^\/api\/v1\/islands\/([a-z2-7]{16})\/layout$/,
    async handler(req, res, rc) {
      const s = session(req);
      if (!s) return fail(res, 401, 'unauthenticated', 'not signed in');
      const id = rc.match[1];
      const island = db.getIsland(id);
      // a hidden island answers as one that does not exist (spec C4), except to its owner and an admin
      if (!island || (island.hidden_at != null && island.user_id !== s.user.id && !helpers.isOwner(s.user))) {
        return fail(res, 404, 'not_found', 'no such island');
      }
      const l = await store();
      sendLayout(req, res, { rev: db.layoutInfo(id).rev, layout: () => l.read(id) });
    },
  });

  // The session's own island for the /me routes: {s, island} or null once a refusal is sent.
  function own(req, res, write) {
    const s = session(req);
    const no = !s ? [401, 'unauthenticated', 'not signed in']
      : write && !helpers.requireCsrf(req, s.session) ? [403, 'forbidden', 'forbidden'] : null;
    const island = no ? null : db.getIslandByUser(s.user.id);
    if (no || !island) {
      fail(res, ...(no || [404, 'no_island', 'no island yet']));
      return null;
    }
    return { s, island };
  }

  const reads = [['/api/v1/me/layout', (l, id) => l.mine(id)], ['/api/v1/me/layout/prev', (l, id) => l.prev(id)]];
  for (const [p, read] of reads) {
    list.push({
      method: 'GET', path: p,
      async handler(req, res) {
        const o = own(req, res, false);
        if (!o) return;
        sendJson(res, 200, read(await store(), o.island.id));
      },
    });
  }

  // A write: session, CSRF, own island; for a save or a draft (admit) the IP's bucket and the account's limits
  // (store.admit), refused before the body is read (spec C8; the socket is closed after the answer, its body unread);
  // then the body (at most `max`, refused before it is parsed).
  const write = (method, p, act, { admit = null, max = SMALL_BODY, count = null } = {}) => ({
    method, path: p, ownLimit: !!admit,
    async handler(req, res, rc) {
      const o = own(req, res, true);
      if (!o) return;
      const l = await store();
      if (admit) {
        const no = !ctx.limiters.layoutIp.take(helpers.ipKey(req), ctx.deps.now())
          ? refuse(429, {}, wait(1)) : l.admit(o.s.user.id, admit, helpers.ipKey(req));
        if (no) {
          req._tooLarge = true;
          if (count) count(no);
          return reply(res, no);
        }
      }
      const raw = await helpers.readBody(req, max);
      let b;
      try { b = JSON.parse(raw.toString('utf8') || '{}'); } catch { b = null; }
      const r = isObj(b) ? await act(l, o, b, rc, req) : bad();
      if (count) count(r);
      reply(res, r);
    },
  });
  list.push(write('PUT', '/api/v1/me/layout', (l, { s, island }, b, rc, req) =>
    l.save(island.id, s.user.id, { baseRev: b.baseRev, tab: b.tab, layout: b.layout, ip: helpers.ipKey(req) }),
  { admit: 'save', max: LAYOUT_BODY, count: (r) => { saves[SAVE_RESULT[r.status] || 'error']++; } }));
  list.push(write('PUT', '/api/v1/me/layout/draft', (l, { s, island }, b, rc, req) =>
    l.saveDraft(island.id, s.user.id,
      { baseRev: b.baseRev, tab: b.tab, layout: b.layout, take: b.take === true, ip: helpers.ipKey(req) }),
  { admit: 'draft', max: LAYOUT_BODY }));
  list.push(write('POST', '/api/v1/me/layout/draft/touch', (l, { island }, b) => l.touch(island.id, b.tab)));
  // the tab from the body (the local server's way) or from ?tab= (spec C4)
  list.push(write('DELETE', '/api/v1/me/layout/draft', (l, { island }, b, rc) =>
    l.drop(island.id, b.tab !== undefined ? b.tab : rc.query.get('tab'))));
  return list;
}

module.exports = {
  routes, sendLayout, LAYOUT_BODY,
  createLayouts, loadLayoutDeps, LOCK_MS, QUEUE_MAX, BLOCK_MS, SAVES_PER_HOUR, DRAFT_BURST, DRAFT_PER_SEC, TAB_RE,
  IP_CHECKS_MAX,
};
