'use strict'
// The server's copy of the layout document (docs/specs/2026-11-20-island-builder-design.md §8): island-layout.json
// beside page-settings.json, { rev, savedAt, layout }. `layout: null` (or no file) means the default, so a player who
// never built follows every change of the default. The document is checked by the page's own pure modules,
// web/layout-schema.js and web/layout-migrate.js, loaded with import() (Node 18 has no require() of an ES module).
//   await createLayoutStore(dir, { now, migrate }) -> store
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
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url')

const FILE = 'island-layout.json'
const PREV = 'island-layout.prev.json'
const KEEP_BAD = 3
const BAD_RE = /^island-layout\.bad-(\d+)(?:-(\d+))?\.json$/

const web = name => import(pathToFileURL(path.join(__dirname, '..', 'web', name + '.js')).href)
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v)

async function createLayoutStore(dir, { now = Date.now, migrate } = {}) {
  const [{ LayoutSchema }, { LayoutMigrate }] = await Promise.all([web('layout-schema'), web('layout-migrate')])
  const up = migrate || LayoutMigrate.up
  // a file larger than this is not read at all (a hand-formatted document may be larger than its MAX_BYTES on disk)
  const READ_MAX = 4 * LayoutSchema.MAX_BYTES
  const file = path.join(dir, FILE)
  let rev = 0, layout = null, notice = null, stamp = null

  const stampOf = () => {
    try { const st = fs.statSync(file); return `${st.ino}:${st.size}:${st.mtimeMs}` } catch { return 'none' }
  }
  function writeWhole(target, text) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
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
  function bad() {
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
    let raw, saved
    try {
      if (fs.statSync(file).size > READ_MAX) return bad()
      raw = fs.readFileSync(file)
      saved = JSON.parse(raw.toString('utf8'))
    } catch { return bad() }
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

module.exports = { createLayoutStore, FILE }
