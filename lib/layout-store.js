'use strict'
// The server's copy of the layout document (docs/specs/2026-11-20-island-builder-design.md §8): island-layout.json
// beside page-settings.json, { rev, savedAt, layout }. `layout: null` (or no file) means the default, so a player who
// never built follows every change of the default. The document is checked by the page's own pure modules,
// web/layout-schema.js and web/layout-migrate.js, loaded with import() (Node 18 has no require() of an ES module), and
// by its rules (web/layout-rules.js on a build of it), run off the event loop (lib/layout-check.js).
//   await createLayoutStore(dir, { now, mono, check, migrate, clock, settleMs, retryMs }) -> store  (now names
//                   bad-<ts> and dates a draft; check(doc) -> Promise<Issue[]>, by default lib/layout-check.js's
//                   worker; mono: the steady clock a draft's lock is fresh by (LOCK_MS of it since this process saw
//                   that lock), performance.now by default, and `now` when only `now` is given (the tests' clock))
//     store.get()     { rev, layout | null, draft?, notice? }   what GET /api/layout answers (draft: store.draft()
//                     with fresh, its lock by the steady clock)
//     store.rev()     the revision (the snapshot's layoutRev); a file changed by hand is read again on the next look
//     store.notice()  why the file on disk is not what is served, or null:
//                       'reset-bad'    unreadable, not JSON, not a layout or over MAX_BYTES: moved aside to
//                                      island-layout.bad-<ts>.json, served as null (a new revision, below)
//                       'reset-newer'  a v newer than this code: copied to bad-<ts> and served as null; the file stays
//                                      where it is for a later version of the code
//                       'migrated'     an older v brought up to date, or a small or large island saved before
//                                      GĐ4a Task 12 shrank it fitted to its land (LayoutMigrate's shrunk); the
//                                      original kept in pre-migrate-v<N>.json
//     await store.put(doc, baseRev, { tab })  the Done of the editor; doc null is the default again
//                     { ok: true, rev, issues? }  saved: rev the new revision, issues the rules' warnings (if any)
//                     { ok: false, status: 409, rev }               baseRev is not the revision now
//                     { ok: false, status: 409, rev, editor, at }   another tab holds the draft (below)
//                     { ok: false, status: 422, issues }  the document may not be saved: issues are LayoutMigrate's or
//                                      LayoutSchema.clean's errors (strings) or the rules' reject and pending issues
//                                      (Issue objects, web/layout-rules.js)
//                     { ok: false, status: 500 }          not written (the disk) or not checked (the checker failed)
//                     Compare-and-set on the revision, checked again after the rules (another put may have won);
//                     the file before it kept as island-layout.prev.json, then the draft removed.
//   The draft (spec 7.5, island-layout.draft.json { editor, at, baseRev, layout }): the editor's work saved as it goes,
//   so a reload opens it again; it is also the lock that keeps one tab building at a time. editor is the tab's id
//   (web/layout-sync.js), at when it last saved; a lock older than LOCK_MS (60 s) is free to any tab.
//     store.draft()   { layout, baseRev, editor, at } | null (a draft file that does not read as one is no draft)
//     store.prev()    { layout | null, savedAt | null } | null: island-layout.prev.json, the island before the last
//                     Done (GĐ5 Q12, GET /api/layout/prev), read on each ask and brought up and cleaned as the file
//                     is; none, unreadable, not JSON, over READ_MAX, newer or not clean: null. Never written, never
//                     set aside (a broken one stays as it is: the next Done replaces it)
//     await store.putDraft(doc, { tab, baseRev, take })
//                     { ok: true, at } | { ok: false, status: 409, editor, at } (another tab's lock, fresh, and no take)
//                     | { ok: false, status: 422, issues } (as put, but pending issues are allowed: a draft may be
//                     unfinished; the tab's own lock is held again all the same, its draft as it was)
//                     | { ok: false, status: 409, stale: true, rev } (written by nobody: the document's
//                     revision is not the draft's baseRev, or a put or a drop came while the rules ran — a draft
//                     sent before Done or Cancel never lands after them) | { ok: false, status: 500 }. take: the
//                     second tab takes the lock; the first tab's next save is then refused (409), so it loses what
//                     it changed since its last save (up to the page's 1.5 s delay)
//     store.dropDraft(tab)   { ok: true } (removed, or none) | { ok: false, status: 409, editor, at } (another tab's,
//                     fresh) | { ok: false, status: 500 }
// Every file is written whole to a temporary file and renamed, mode 0600; only the 3 newest bad-* files are kept.
// A file that reads badly is set aside only when it is still bad retryMs (200 ms) later and was saved at least
// settleMs (2 s) before; a read that fails (EMFILE, EACCES) never sets a file aside: the last good one stays served.
// The page follows `rev` only: a hand edit must bump rev to be followed. The snapshot's rev() costs one stat.
// Revisions never repeat (island-layout.rev.json { rev, file }: the last revision served and the file's own rev it was
// served for, null for no file or one set aside): a file gone, set aside or put back with a rev at or below the last
// one served is served under the next revision, so a page that saw an older document under that number fetches again
// (the next Done goes on from there). The file's own rev is served as it is when it is above every one served.
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url')
const { repairModes } = require('./terrarium-config.js')

const FILE = 'island-layout.json'
const PREV = 'island-layout.prev.json'
const DRAFT = 'island-layout.draft.json'
const REVS = 'island-layout.rev.json'
const LOCK_MS = 60_000
const TAB_RE = /^[A-Za-z0-9-]{1,64}$/
// the largest body server.js reads for a write: LayoutSchema.MAX_BYTES (web/layout-schema.js), known here before the
// ES module is loaded; tests/server-layout-put.test.mjs pins the two equal
const MAX_BODY = 262144
const KEEP_BAD = 3
const BAD_RE = /^island-layout\.bad-(\d+)(?:-(\d+))?\.json$/

const web = name => import(pathToFileURL(path.join(__dirname, '..', 'web', name + '.js')).href)
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v)

async function createLayoutStore(dir, opts = {}) {
  const { now = Date.now, migrate, clock = Date.now, settleMs = 2000, retryMs = 200, warn = m => console.log(m) } = opts
  // The lock's freshness is the server's steady clock (Q12): a test that injects only `now` has it follow that clock
  const mono = opts.mono || (opts.now ? now : () => performance.now())
  let check = opts.check
  if (!check) {
    let checker = null
    check = doc => (checker ||= require('./layout-check.js').createChecker()).check(doc)
  }
  const [{ LayoutSchema }, { LayoutMigrate }] = await Promise.all([web('layout-schema'), web('layout-migrate')])
  const up = migrate || LayoutMigrate.up
  // a file larger than this is not read at all (a hand-formatted document may be larger than its MAX_BYTES on disk)
  const READ_MAX = 4 * LayoutSchema.MAX_BYTES
  const file = path.join(dir, FILE), draftFile = path.join(dir, DRAFT)
  let rev = 0, layout = null, notice = null, stamp = null
  // the last revision served and the file's rev it stood for (REVS); none yet: { rev: -1 }, so revision 0 is the first
  let served = { rev: -1, file: undefined }
  try {
    const r = JSON.parse(fs.readFileSync(path.join(dir, REVS), 'utf8'))
    if (isObj(r) && Number.isInteger(r.rev) && r.rev >= 0 && (r.file === null || Number.isInteger(r.file))) served = r
  } catch {}
  // The revision to serve for the file's own rev (null: no file, or one set aside): the one served for it already,
  // else the file's when above every one served, else the next one; kept in REVS (a write that fails: kept in memory).
  function revFor(fileRev) {
    // a record that stands below the file's own rev (a rev file edited or copied by hand) is not believed
    if (served.file === fileRev && (fileRev === null || served.rev >= fileRev)) return served.rev
    const next = fileRev !== null && fileRev > served.rev ? fileRev : served.rev + 1
    remember(next, fileRev)
    return next
  }
  function remember(r, fileRev) {
    served = { rev: r, file: fileRev }
    // the first revision of a config with no file needs no record (none read back is the same)
    if (r === 0 && fileRev === null) return
    try { writeWhole(path.join(dir, REVS), JSON.stringify(served) + '\n') } catch {}
  }
  // a file seen bad once ({ stamp, at }): set aside only when it is still bad retryMs later
  let suspect = null

  const stampOf = () => {
    try { const st = fs.statSync(file); return `${st.ino}:${st.size}:${st.mtimeMs}` } catch { return 'none' }
  }
  // A config dir made earlier with loose permissions is tightened as the config's own is (0700 dir, 0600 file).
  function writeWhole(target, text) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
    repairModes(dir, target, warn)
    const tmp = path.join(dir, `.${path.basename(target)}.${process.pid}.tmp`)
    fs.writeFileSync(tmp, text, { mode: 0o600 })
    fs.chmodSync(tmp, 0o600)
    fs.renameSync(tmp, target)
  }
  const badFiles = () => {
    let names = []
    try { names = fs.readdirSync(dir) } catch {}
    return names.map(n => [n, BAD_RE.exec(n)]).filter(([, m]) => m)
      .sort(([, a], [, b]) => a[1] - b[1] || (a[2] || 0) - (b[2] || 0)).map(([n]) => n)
  }
  // A new bad-<ts> name (bad-<ts>-<n> when that millisecond is taken), then all but the newest KEEP_BAD removed.
  function backUp(bytes, { move }) {
    const ts = now()
    let name = `island-layout.bad-${ts}.json`
    for (let n = 1; fs.existsSync(path.join(dir, name)); n++) name = `island-layout.bad-${ts}-${n}.json`
    const target = path.join(dir, name)
    try {
      if (move) fs.renameSync(file, target)
      else writeWhole(target, bytes)
      fs.chmodSync(target, 0o600)
    } catch {}
    const all = badFiles()
    for (const n of all.slice(0, Math.max(0, all.length - KEEP_BAD))) try { fs.rmSync(path.join(dir, n)) } catch {}
  }
  // A file that does not read as a layout. One saved under settleMs ago (a hand edit half written), or one seen bad
  // for the first time, is not set aside yet: what was served stays served and the file is looked at again on the
  // next look (at start, retryMs later).
  function badFile(mtimeMs) {
    const t = clock()
    if (!suspect || suspect.stamp !== stamp) suspect = { stamp, at: t }
    if (t - mtimeMs < settleMs || t - suspect.at < retryMs) {
      stamp = null
      return
    }
    suspect = null
    backUp(null, { move: true })
    stamp = stampOf()
    rev = revFor(null)
    layout = null
    notice = 'reset-bad'
  }

  function load() {
    stamp = stampOf()
    if (stamp === 'none') {
      rev = revFor(null)
      layout = null
      return
    }
    let raw, saved, st
    try {
      st = fs.statSync(file)
      if (st.size <= READ_MAX) raw = fs.readFileSync(file)
    } catch {
      // a read that failed (EMFILE, EACCES, the file gone meanwhile): what was served stays, looked at again next time
      stamp = null
      return
    }
    const bad = () => badFile(st.mtimeMs)
    if (!raw) return bad()
    try { saved = JSON.parse(raw.toString('utf8')) } catch { return bad() }
    if (!isObj(saved) || !Number.isInteger(saved.rev) || saved.rev < 0 || !('layout' in saved)) return bad()
    if (saved.layout === null) {
      rev = revFor(saved.rev)
      layout = null
      notice = null
      return
    }
    const m = up(saved.layout)
    if (m.error) {
      const v = isObj(saved.layout) ? saved.layout.v : null
      if (!Number.isInteger(v) || v <= LayoutSchema.VERSION) return bad()
      // the same bytes backed up once, however often the server starts
      const same = n => { try { return fs.readFileSync(path.join(dir, n)).equals(raw) } catch { return false } }
      if (!badFiles().some(same)) backUp(raw, { move: false })
      stamp = stampOf()
      rev = revFor(saved.rev)
      layout = null
      notice = 'reset-newer'
      return
    }
    const c = LayoutSchema.clean(m.doc)
    if (!c.ok) return bad()
    notice = null
    // brought up a version, or a small or large island saved before it shrank (GĐ4a Task 12, LayoutShrink): its old
    // file kept, the page told (the notice 'migrated')
    if (m.from < LayoutSchema.VERSION || m.shrunk) {
      const keep = path.join(dir, `island-layout.pre-migrate-v${m.from}.json`)
      try { if (!fs.existsSync(keep)) writeWhole(keep, raw) } catch {}
      notice = 'migrated'
    }
    rev = revFor(saved.rev)
    layout = c.doc
  }
  const refresh = () => { if (stampOf() !== stamp) load() }
  load()
  if (suspect) {
    await new Promise(r => setTimeout(r, retryMs))
    load()
  }

  // The draft, read again when its file changed (a stat), else kept.
  let draft = null, draftStamp = null
  const draftStampOf = () => {
    try { const st = fs.statSync(draftFile); return `${st.ino}:${st.size}:${st.mtimeMs}` } catch { return 'none' }
  }
  function readDraft() {
    const st = draftStampOf()
    if (st === draftStamp) return draft
    draftStamp = st
    draft = null
    if (st === 'none') return null
    try {
      if (fs.statSync(draftFile).size > READ_MAX) return null
      const d = JSON.parse(fs.readFileSync(draftFile, 'utf8'))
      if (!isObj(d) || typeof d.editor !== 'string' || !Number.isFinite(d.at) || !Number.isInteger(d.baseRev)) return null
      const m = up(d.layout)
      const c = m.error ? null : LayoutSchema.clean(m.doc)
      if (c && c.ok) draft = { layout: c.doc, baseRev: d.baseRev, editor: d.editor, at: d.at }
    } catch {}
    return draft
  }
  // Another tab's lock, still fresh: { editor, at }, else null.
  // `at` on the file is for show; fresh is LOCK_MS of mono() since this process saw that (editor, at): a lock
  // first read after a restart is fresh for one more LOCK_MS from the reading.
  const seen = { editor: null, at: 0, mono: 0 }
  const see = (editor, at) => {
    seen.editor = editor
    seen.at = at
    seen.mono = mono()
  }
  const heldBy = tab => {
    const d = readDraft()
    if (!d || d.editor === tab) return null
    if (seen.editor !== d.editor || seen.at !== d.at) see(d.editor, d.at)
    return mono() - seen.mono < LOCK_MS ? { editor: d.editor, at: d.at } : null
  }
  // Bumped by every put and drop that went through: a draft write begun before one of them is stale.
  let gen = 0
  // The lock of `tab`'s own draft held again (its at now, its layout as it was): none when another tab's, no draft,
  // or a put or drop came meanwhile (stale). A write that fails leaves the lock as it was.
  function renew(tab, began, baseRev) {
    refresh()
    const d = readDraft()
    if (!d || d.editor !== tab || gen !== began || baseRev !== rev || d.baseRev !== baseRev) return
    const at = now()
    try {
      writeWhole(draftFile, JSON.stringify({ editor: tab, at, baseRev, layout: d.layout }) + '\n')
    } catch { return }
    draftStamp = draftStampOf()
    draft = { layout: d.layout, baseRev, editor: tab, at }
    see(tab, at)
  }
  function removeDraft() {
    gen++
    fs.rmSync(draftFile, { force: true })
    draftStamp = 'none'
    draft = null
  }
  // A document as the page sends it: brought up to this version (LayoutMigrate), cleaned (LayoutSchema), checked by
  // the rules. { doc, issues } with issues the rules' own, or { status, issues | none } refused.
  async function vet(doc, { live }) {
    const m = up(doc)
    if (m.error) return { status: 422, issues: [String(m.error)] }
    const c = LayoutSchema.clean(m.doc)
    if (!c.ok) return { status: 422, issues: c.errors }
    let issues
    try { issues = await check(c.doc) } catch { return { status: 500 } }
    const no = issues.filter(i => i.cls === 'reject' || (live && i.cls === 'pending'))
    return no.length ? { status: 422, issues: no } : { doc: c.doc, issues }
  }
  const refuse = r => ({ ok: false, ...r })

  return {
    get() {
      refresh()
      const out = { rev, layout }
      const d = readDraft()
      // fresh: the lock by this server's steady clock, as putDraft judges it (heldBy), so the page asks to take a lock
      // the server holds and never opens Build over it to be refused at its first save (a draft first read after a
      // restart is held LOCK_MS more, whatever its `at`)
      if (d) out.draft = { ...d, fresh: !!heldBy(null) }
      if (notice) out.notice = notice
      return out
    },
    rev() {
      refresh()
      return rev
    },
    notice() {
      refresh()
      return notice
    },
    draft: readDraft,
    // The island as it was before the last Done (GĐ5 Q12): read on each ask (a small file, asked once per Build).
    prev() {
      try {
        const f = path.join(dir, PREV)
        if (fs.statSync(f).size > READ_MAX) return null
        const p = JSON.parse(fs.readFileSync(f, 'utf8'))
        if (!isObj(p) || !('layout' in p)) return null
        const savedAt = Number.isFinite(p.savedAt) ? p.savedAt : null
        if (p.layout === null) return { layout: null, savedAt }
        const m = up(p.layout)
        const c = m.error ? null : LayoutSchema.clean(m.doc)
        return c && c.ok ? { layout: c.doc, savedAt } : null
      } catch {
        return null
      }
    },
    async put(doc, baseRev, { tab = null } = {}) {
      // what can be refused at once is, before the rules run; both looked at again after them
      const early = () => {
        refresh()
        if (baseRev !== rev) return { status: 409, rev }
        const held = heldBy(tab)
        return held ? { status: 409, rev, ...held } : null
      }
      let no = early()
      if (no) return refuse(no)
      let v = { doc: null, issues: [] }
      if (doc !== null) {
        v = await vet(doc, { live: true })
        if (v.status) return refuse(v)
        if ((no = early())) return refuse(no)
      }
      // above every revision served (rev is below one only while the file could not be read at start)
      const next = Math.max(rev, served.rev) + 1
      try {
        if (stamp !== 'none') writeWhole(path.join(dir, PREV), fs.readFileSync(file))
        writeWhole(file, JSON.stringify({ rev: next, savedAt: now(), layout: v.doc }) + '\n')
      } catch { return refuse({ status: 500 }) }
      stamp = stampOf()
      rev = next
      remember(next, next)
      layout = v.doc
      notice = null
      try { removeDraft() } catch {}
      const warns = v.issues.filter(i => i.cls === 'warn')
      return warns.length ? { ok: true, rev, issues: warns } : { ok: true, rev }
    },
    async putDraft(doc, { tab, baseRev, take = false } = {}) {
      const held = heldBy(tab)
      if (held && !take) return refuse({ status: 409, ...held })
      const began = gen
      const stale = () => {
        refresh()
        return gen !== began || baseRev !== rev ? { status: 409, stale: true, rev } : null
      }
      let no = stale()
      if (no) return refuse(no)
      const v = await vet(doc, { live: false })
      if (v.status) {
        // the tab is still building: a draft refused (422) still holds its lock, the draft kept as it last landed
        // (GĐ4b Task 10), so another tab is not offered it 60 s after the last good save
        if (v.status === 422) renew(tab, began, baseRev)
        return refuse(v)
      }
      if ((no = stale())) return refuse(no)
      // another tab may have taken the lock while the rules ran: a take wins only over what it saw
      const after = heldBy(tab)
      if (after && !(take && held && after.editor === held.editor && after.at === held.at))
        return refuse({ status: 409, ...after })
      const at = now()
      try {
        writeWhole(draftFile, JSON.stringify({ editor: tab, at, baseRev, layout: v.doc }) + '\n')
      } catch { return refuse({ status: 500 }) }
      draftStamp = draftStampOf()
      draft = { layout: v.doc, baseRev, editor: tab, at }
      see(tab, at)
      return { ok: true, at }
    },
    dropDraft(tab) {
      const held = heldBy(tab)
      if (held) return refuse({ status: 409, ...held })
      try { removeDraft() } catch { return refuse({ status: 500 }) }
      return { ok: true }
    },
  }
}

// The server's way to the store (server.js): a load that succeeded is kept; one that failed is never kept: the next
// ask after backoffMs (5 s) tries again, an ask before then gets the same failure without a new try.
function retryingLoader(load, { clock = Date.now, backoffMs = 5000 } = {}) {
  let p = null, failedAt = -Infinity
  return () => {
    if (p && !(p.failed && clock() - failedAt >= backoffMs)) return p.promise
    const promise = Promise.resolve().then(load)
    const entry = { promise, failed: false }
    p = entry
    promise.catch(() => {
      entry.failed = true
      failedAt = clock()
    })
    return promise
  }
}

module.exports = { createLayoutStore, retryingLoader, FILE, DRAFT, LOCK_MS, TAB_RE, MAX_BODY }
