'use strict'
// The user's own island templates and kits (docs/specs/2026-12-09-island-presets-foundation-design.md §5, contract
// v0.2 §3): one file each, <id>.json in <config>/presets/ (beside island-layout.json), the file being the template
// itself as Export writes it (so a file dropped in the folder by hand is one too). Checked with the page's own
// PresetSchema (web/preset-schema.js, loaded with import() as lib/layout-store.js loads its modules).
//   await createPresetFiles(dir) -> { list(), read(id), put(preset), remove(id) }
//     list()       [{ id, kind, name, sizes | box, savedAt, bytes }], newest first; a file that does not read as a
//                  template whose id is its name is left out
//     read(id)     { preset, savedAt } | null
//     put(preset)  { status, body }: 422 { ok: false, errors } refused by the check; 413 { ok: false, error: 'tooBig',
//                  max } the file it would write over MAX_BYTES; 409 { ok: false, error: 'full',
//                  max } a new one past MAX_FILES; 200 { ok: true, id, savedAt } written whole (a temporary file, then
//                  renamed; 0600 in a 0700 folder, as the layout)
//     remove(id)   true | false (none); a file of a valid name that does not read as a template goes too
//   MAX_FILES, MAX_BODY (the largest body server.js reads for a save: a file's MAX_BYTES and its { preset } wrapper)
const fs = require('fs')
const path = require('path')
const { pathToFileURL } = require('url')
const { repairModes } = require('./terrarium-config.js')

const MAX_FILES = 50
const MAX_BODY = 65536 + 1024
const NAME_RE = /^(u-[a-z0-9-]{1,38})\.json$/

async function createPresetFiles(dir, { warn = m => console.log(m) } = {}) {
  const { PresetSchema } = await import(pathToFileURL(path.join(__dirname, '..', 'web', 'preset-schema.js')).href)
  const fileOf = id => path.join(dir, id + '.json')
  const ids = () => {
    let names = []
    try {
      names = fs.readdirSync(dir)
    } catch {}
    return names.map(n => NAME_RE.exec(n)).filter(Boolean).map(m => m[1])
  }
  function read(id) {
    if (typeof id !== 'string' || !PresetSchema.ID_RE.test(id) || !id.startsWith('u-')) return null
    try {
      const st = fs.statSync(fileOf(id))
      if (st.size > PresetSchema.MAX_BYTES) return null
      const r = PresetSchema.check(JSON.parse(fs.readFileSync(fileOf(id), 'utf8')))
      if (!r.ok || r.preset.id !== id) return null
      return { preset: r.preset, savedAt: st.mtimeMs, bytes: st.size }
    } catch {
      return null
    }
  }
  function list() {
    const out = []
    for (const id of ids()) {
      const f = read(id)
      if (!f) continue
      const p = f.preset
      const shape = p.kind === 'kit' ? { box: p.box } : { sizes: Object.keys(p.sizes) }
      out.push({ id, kind: p.kind, name: p.name, ...shape, savedAt: f.savedAt, bytes: f.bytes })
    }
    return out.sort((a, b) => b.savedAt - a.savedAt)
  }
  function put(preset) {
    const r = PresetSchema.check(preset)
    if (!r.ok) return { status: 422, body: { ok: false, errors: r.errors } }
    const id = r.preset.id
    const text = JSON.stringify(preset) + '\n'
    // the file itself, not the request's body (its { preset } wrapper fits a little more): one read() could not open
    if (PresetSchema.bytesOf(text) > PresetSchema.MAX_BYTES)
      return { status: 413, body: { ok: false, error: 'tooBig', max: PresetSchema.MAX_BYTES } }
    if (!fs.existsSync(fileOf(id)) && ids().length >= MAX_FILES)
      return { status: 409, body: { ok: false, error: 'full', max: MAX_FILES } }
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
    repairModes(dir, fileOf(id), warn)
    const tmp = path.join(dir, `.${id}.${process.pid}.tmp`)
    fs.writeFileSync(tmp, text, { mode: 0o600 })
    fs.chmodSync(tmp, 0o600)
    fs.renameSync(tmp, fileOf(id))
    return { status: 200, body: { ok: true, id, savedAt: fs.statSync(fileOf(id)).mtimeMs } }
  }
  function remove(id) {
    if (typeof id !== 'string' || !ids().includes(id)) return false
    fs.unlinkSync(fileOf(id))
    return true
  }
  function readOut(id) {
    const f = read(id)
    return f ? { preset: f.preset, savedAt: f.savedAt } : null
  }
  return { list, read: readOut, put, remove }
}

module.exports = { createPresetFiles, MAX_FILES, MAX_BODY }
