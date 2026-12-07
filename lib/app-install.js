'use strict'
// The stable copy of the app in <dir>/app (GĐ6c, spec A2.3): what the hooks and the background job point at, so an
// npx cache or a plugin folder can come and go. `terrarium connect` installs it; updating is running connect again.
//   installApp(dir, { from, version, execPath }) -> { dir: <dir>/app, version, node }
//     copies package.json and every path in its `files` from `from` into <dir>/app.new, checks that every file is
//     there with its size, writes a record of the files (.terrarium-app.json), then swaps: <dir>/app -> <dir>/app.old,
//     <dir>/app.new -> <dir>/app, and removes app.old. A failure (or a crash) before the swap leaves the old app as it
//     was; a leftover app.new is started over and an app left only in app.old (killed between the two renames) is put
//     back first. Throws on failure.
//   appState(dir, { from }) -> 'missing' | 'current' | 'older' | 'newer' | 'broken'
//     the installed app's version against `from`'s package.json; 'broken': no record, or a recorded file is gone.
const fs = require('fs'), path = require('path')

const RECORD = '.terrarium-app.json'
const SKIP = new Set(['.DS_Store', 'node_modules', '.git', '.build'])
const VERSION_RE = /^(\d{1,6})\.(\d{1,6})\.(\d{1,6})$/

const exists = (p) => { try { fs.lstatSync(p); return true } catch { return false } }

function readPkg(from) {
  const pkg = JSON.parse(fs.readFileSync(path.join(from, 'package.json'), 'utf8'))
  if (!pkg || typeof pkg.version !== 'string' || !Array.isArray(pkg.files)) throw new Error(path.join(from, 'package.json') + ' has no version or files')
  return pkg
}

// The files under rel (a file or a dir) in root, as relative paths with their sizes; SKIP names are left out.
function listFiles(root, rel, out = new Map()) {
  const p = path.join(root, rel)
  const st = fs.lstatSync(p)
  if (st.isDirectory()) {
    for (const name of fs.readdirSync(p).sort()) if (!SKIP.has(name)) listFiles(root, path.join(rel, name), out)
  } else if (st.isFile()) out.set(rel, st.size)
  return out
}

// A `files` entry must stay inside the package (no absolute path, no ..).
function entryOk(e) {
  return typeof e === 'string' && e && !path.isAbsolute(e) && !path.normalize(e).split(path.sep).includes('..')
}

function installApp(dir, { from, version, execPath } = {}) {
  const pkg = readPkg(from)
  const ver = version || pkg.version
  const app = path.join(dir, 'app'), fresh = app + '.new', old = app + '.old'
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  if (!exists(app) && exists(old)) fs.renameSync(old, app)
  fs.rmSync(fresh, { recursive: true, force: true })
  fs.rmSync(old, { recursive: true, force: true })
  try {
    fs.mkdirSync(fresh, { mode: 0o755 })
    const want = new Map()
    for (const e of ['package.json', ...pkg.files]) {
      if (!entryOk(e)) throw new Error('package.json lists a path outside the package: ' + String(e))
      const src = path.join(from, e)
      if (!exists(src)) throw new Error(e + ' is missing from ' + from)
      for (const [rel, size] of listFiles(from, e)) want.set(rel, size)
      fs.cpSync(src, path.join(fresh, e), { recursive: true, filter: (s) => !SKIP.has(path.basename(s)) })
    }
    for (const [rel, size] of want) {
      let st = null
      try { st = fs.statSync(path.join(fresh, rel)) } catch {}
      if (!st || st.size !== size) throw new Error('the copy of ' + rel + ' is incomplete')
    }
    fs.writeFileSync(path.join(fresh, RECORD), JSON.stringify({ version: ver, files: [...want.keys()] }) + '\n')
  } catch (e) {
    fs.rmSync(fresh, { recursive: true, force: true })
    throw e
  }
  if (exists(app)) fs.renameSync(app, old)
  fs.renameSync(fresh, app)
  fs.rmSync(old, { recursive: true, force: true })
  return { dir: app, version: ver, node: execPath || process.execPath }
}

// -1, 0, 1 for two x.y.z versions; null when either is not one.
function compare(a, b) {
  const x = VERSION_RE.exec(String(a)), y = VERSION_RE.exec(String(b))
  if (!x || !y) return null
  for (let i = 1; i <= 3; i++) if (Number(x[i]) !== Number(y[i])) return Number(x[i]) > Number(y[i]) ? 1 : -1
  return 0
}

// The installed app's record ({ version, files }), or null; an app only in app.old (killed mid-swap) counts.
function installed(dir) {
  for (const name of ['app', 'app.old']) {
    const app = path.join(dir, name)
    if (!exists(app)) continue
    try {
      const r = JSON.parse(fs.readFileSync(path.join(app, RECORD), 'utf8'))
      if (!r || typeof r.version !== 'string' || !Array.isArray(r.files)) return { app, broken: true }
      return { app, record: r }
    } catch { return { app, broken: true } }
  }
  return null
}

function appState(dir, { from } = {}) {
  const got = installed(dir)
  if (!got) return 'missing'
  if (got.broken || !got.record.files.every((f) => typeof f === 'string' && exists(path.join(got.app, f)))) return 'broken'
  const c = compare(got.record.version, readPkg(from).version)
  if (c === null) return got.record.version === readPkg(from).version ? 'current' : 'older'
  return c === 0 ? 'current' : c < 0 ? 'older' : 'newer'
}

// What installApp would answer for the app in place: { dir, version, node }. An app left only in app.old (killed
// between the two renames) is put back first, so <dir>/app is what the answer names.
function appInfo(dir, { execPath } = {}) {
  const app = path.join(dir, 'app')
  if (!exists(app) && exists(app + '.old')) fs.renameSync(app + '.old', app)
  const got = installed(dir)
  return { dir: path.join(dir, 'app'), version: got && got.record ? got.record.version : null, node: execPath || process.execPath }
}

module.exports = { installApp, appState, appInfo, RECORD }
