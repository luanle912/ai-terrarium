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
//     await save(islandId, userId, {baseRev, tab, layout}) -> {status, body, headers?}, in this order:
//       400 {ok: false}                         tab not TAB_RE, baseRev not a whole number >= 0, layout not object/null
//       429 {ok: false, status} Retry-After     the account blocked (BLOCK_MS after its check failed in the worker),
//                                               SAVES_PER_HOUR saves in the last hour, or a save of the account pending
//       503 {ok: false, status} Retry-After     QUEUE_MAX checks queued (not counted against the hourly limit)
//       409 {ok: false, status, rev}            baseRev is not the revision (also after the check: another save landed)
//       409 {ok: false, status, rev, editor, at}  another tab holds a fresh draft (also re-checked when writing)
//       422 {ok: false, status, issues}         over MAX_BYTES, LayoutMigrate's error (a newer v included),
//                                               LayoutSchema.clean's errors (strings); a banned word in a sign text
//                                               (Issue text.banned); the rules' reject and pending issues
//       500 {ok: false, status}                 the checker failed or timed out, or the write failed
//       200 {ok: true, rev, issues?}            saved (issues: the rules' warnings); live.setRev(islandId, rev)
//     layout null saves "back to the default" and skips the checks. What is stored is the document after
//     LayoutMigrate.up, clean and strip({zoneProjects: false}): no unknown key, no project name.
//     await saveDraft(islandId, userId, {baseRev, tab, layout, take}) -> {status, body, headers?}
//       400 | 429 (blocked as save; a draft of the account already in the checker; DRAFT_BURST, DRAFT_PER_SEC a
//       second, per account) | 503 | 409 {ok: false, status, stale: true, rev}
//       (baseRev is not the revision, or a Done or a drop came while the rules ran) | 409 {ok: false, status, editor,
//       at} (another tab's fresh lock and no take) | 422 (as save, pending issues and sign words allowed in a draft;
//       the tab's own lock is held again) | 500 | 200 {ok: true, at}
//     touch(islandId, tab)  the holder's lock held again: 200 {ok: true, at} | 409 {ok: false, status, editor, at}
//                     (another tab's draft) | 409 {ok: false, status, stale: true, rev} (no draft) | 400
//     drop(islandId, tab)   200 {ok: true} (dropped, none, or another tab's stale lock) | 409 {ok: false, status,
//                     editor, at} (another tab's, fresh) | 400
//     stats()         {queue, checking}   checks waiting, and the one in the checker (0 | 1)
//     await close()   refuses the checks still waiting (500) and closes the checker it made
// Checks run one at a time, in order: a stuck document times out alone (the checker's 5 s) and fails only its save.
// The lock's freshness is the hub's clock (deps.now) against the draft's `at`: now - at < LOCK_MS.

const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createLimiter } = require('./limits.js');
const { bannedIn } = require('./names.js');

const LOCK_MS = 60_000;
const QUEUE_MAX = 50;
const SAVES_PER_HOUR = 30;
const DRAFT_BURST = 4;
const DRAFT_PER_SEC = 2;
const TAB_RE = /^[A-Za-z0-9-]{1,64}$/;
const HOUR = 3_600_000;
const SWEEP_AT = 4096; // the hourly map is swept whole when it grows past this many accounts
const BLOCK_MS = 60_000; // an account whose check failed in the worker (timeout, crash) waits this long

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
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
  const pending = new Set(); // accounts with a save in the checker
  const draftPending = new Set(); // accounts with a draft in the checker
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
    const c = cleanDoc(m.doc);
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
    if (no.length) return refuse(422, { issues: no });
    return { text: JSON.stringify(doc), warns: issues.filter((i) => i.cls === 'warn') };
  }
  // vet's synchronous part: {doc} or a refusal.
  function prepare(layout, done) {
    const bytes = Buffer.byteLength(JSON.stringify(layout));
    if (bytes > schema.MAX_BYTES) {
      return refuse(422, { issues: [`doc: ${bytes} bytes, over MAX_BYTES (${schema.MAX_BYTES})`] });
    }
    const m = migrate.up(layout);
    if (m.error) return refuse(422, { issues: [String(m.error)] });
    const c = cleanDoc(m.doc);
    if (!c.ok) return refuse(422, { issues: c.errors });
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

    save: safe(async (islandId, userId, { baseRev, tab, layout } = {}) => {
      if (!goodTab(tab) || !goodRev(baseRev) || !(layout === null || isObj(layout))) return bad();
      const now = deps.now();
      const ban = blockedFor(userId, now);
      if (ban) return refuse(429, {}, wait(ban / 1000));
      const last = recent(userId, now);
      if (last && last.length >= SAVES_PER_HOUR) return refuse(429, {}, wait((last[0] + HOUR - now) / 1000));
      if (pending.has(userId)) return refuse(429, {}, wait(1));
      if (inflight() >= QUEUE_MAX) return refuse(503, {}, wait(1));
      count(userId, now);
      // what can be refused at once is, before the checker; the write looks at both again in its transaction
      const rev = revOf(islandId);
      if (baseRev !== rev) return refuse(409, { rev });
      const held = heldBy(islandId, tab, now);
      if (held) return refuse(409, { rev, ...held });
      let v = { text: null, warns: [] };
      if (layout !== null) {
        pending.add(userId);
        try { v = await vet(layout, { live: true, userId }); } finally { pending.delete(userId); }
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

    saveDraft: safe(async (islandId, userId, { baseRev, tab, layout, take = false } = {}) => {
      if (!goodTab(tab) || !goodRev(baseRev) || !isObj(layout)) return bad();
      const now = deps.now();
      const ban = blockedFor(userId, now);
      if (ban) return refuse(429, {}, wait(ban / 1000));
      // one draft of an account in the checker at a time: one account cannot fill the shared queue
      if (draftPending.has(userId)) return refuse(429, {}, wait(1));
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
      draftPending.add(userId);
      try { v = await vet(layout, { live: false, userId }); } finally { draftPending.delete(userId); }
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

    stats: () => ({ queue: jobs.length, checking: running }),

    async close() {
      closed = true;
      for (const job of jobs.splice(0)) job.fail(new Error('layouts closed'));
      if (own) await own.close();
    },
  };
}

module.exports = {
  createLayouts, loadLayoutDeps, LOCK_MS, QUEUE_MAX, BLOCK_MS, SAVES_PER_HOUR, DRAFT_BURST, DRAFT_PER_SEC, TAB_RE,
};
