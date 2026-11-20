'use strict'
// The server's copy of the layout document (docs/specs/2026-11-20-island-builder-design.md §8): island-layout.json
// beside page-settings.json, { rev, savedAt, layout }. `layout: null` (or no file) means the default, so a player who
// never built follows every change of the default. The document is checked by the page's own pure modules,
// web/layout-schema.js and web/layout-migrate.js, loaded with import() (Node 18 has no require() of an ES module).
//   await createLayoutStore(dir, { now, migrate, clock, settleMs, retryMs }) -> store  (now names bad-<ts>)
//     store.get()     { rev, layout | null, notice? }   what GET /api/layout answers
//     store.rev()     the revision (the snapshot's layoutRev); a file changed by hand is read again on the next look
//     store.notice()  why the file on disk is not what is served, or null:
//                       'reset-bad'    unreadable, not JSON, not a layout or over MAX_BYTES: moved aside to
//                                      island-layout.bad-<ts>.json, served as null (revision 0)
//                       'reset-newer'  a v newer than this code: copied to bad-<ts> and served as null; the file stays
//                                      where it is for a later version of the code
//                       'migrated'     an older v brought up to date; the original kept in pre-migrate-v<N>.json
//     store.put(doc, baseRev)  { ok: true, rev } | { ok: false, status: 409, rev } | { ok: false, status: 422, issues }
//                     compare-and-set on the revision; the file before it kept as island-layout.prev.json. Phase 1
//                     opens no route to it (no PUT /api/layout yet).
// Every file is written whole to a temporary file and renamed, mode 0600; only the 3 newest bad-* files are kept.
// A file that reads badly is set aside only when it is still bad retryMs (200 ms) later and was saved at least
// settleMs (2 s) before; a read that fails (EMFILE, EACCES) never sets a file aside: the last good one stays served.
// The page follows `rev` only: a hand edit must bump rev to be followed.
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url')
const { repairModes } = require('./terrarium-config.js')

const FILE = 'island-layout.json'
const PREV = 'island-layout.prev.json'
const KEEP_BAD = 3
const BAD_RE = /^island-layout\.bad-(\d+)(?:-(\d+))?\.json$/

const web = name => import(pathToFileURL(path.join(__dirname, '..', 'web', name + '.js')).href)
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v)

async function createLayoutStore(dir, opts = {}) {
  const { now = Date.now, migrate, clock = Date.now, settleMs = 2000, retryMs = 200, warn = m => console.log(m) } = opts
  const [{ LayoutSchema }, { LayoutMigrate }] = await Promise.all([web('layout-schema'), web('layout-migrate')])
  const up = migrate || LayoutMigrate.up
  // a file larger than this is not read at all (a hand-formatted document may be larger than its MAX_BYTES on disk)
  const READ_MAX = 4 * LayoutSchema.MAX_BYTES
  const file = path.join(dir, FILE)
  let rev = 0, layout = null, notice = null, stamp = null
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
    rev = 0
    layout = null
    notice = 'reset-bad'
  }

  function load() {
    stamp = stampOf()
    if (stamp === 'none') {
      rev = 0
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
      rev = saved.rev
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
      rev = saved.rev
      layout = null
      notice = 'reset-newer'
      return
    }
    const c = LayoutSchema.clean(m.doc)
    if (!c.ok) return bad()
    notice = null
    if (m.from < LayoutSchema.VERSION) {
      const keep = path.join(dir, `island-layout.pre-migrate-v${m.from}.json`)
      try { if (!fs.existsSync(keep)) writeWhole(keep, raw) } catch {}
      notice = 'migrated'
    }
    rev = saved.rev
    layout = c.doc
  }
  const refresh = () => { if (stampOf() !== stamp) load() }
  load()
  if (suspect) {
    await new Promise(r => setTimeout(r, retryMs))
    load()
  }

  return {
    get() {
      refresh()
      return notice ? { rev, layout, notice } : { rev, layout }
    },
    rev() {
      refresh()
      return rev
    },
    notice() {
      refresh()
      return notice
    },
    put(doc, baseRev) {
      refresh()
      if (baseRev !== rev) return { ok: false, status: 409, rev }
      const c = LayoutSchema.clean(doc)
      if (!c.ok) return { ok: false, status: 422, issues: c.errors }
      try {
        if (stamp !== 'none') writeWhole(path.join(dir, PREV), fs.readFileSync(file))
        writeWhole(file, JSON.stringify({ rev: rev + 1, savedAt: now(), layout: c.doc }) + '\n')
      } catch { return { ok: false, status: 500 } }
      stamp = stampOf()
      rev += 1
      layout = c.doc
      notice = null
      return { ok: true, rev }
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

module.exports = { createLayoutStore, retryingLoader, FILE }
