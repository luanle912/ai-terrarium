'use strict'
// Plan, apply and undo edits of an agent's JSON config file (Claude Code settings.json, Codex hooks.json),
// and copy the hook program into <configDir>/bin. Nothing here ever loses a user's bytes:
//  - planJson only reads; it refuses symlinks, invalid JSON and JSON with comments instead of guessing.
//  - applyPlan writes atomically (temp file in the same dir, then rename), keeps the file mode (0600 when new),
//    backs the original up once to <file>.terrarium.bak and never overwrites an existing backup.
//  - next to the backup, <file>.terrarium.state records {created, clean, sha} where sha is the sha256 of the bytes
//    we last wrote and clean says the chain original -> our writes was never broken by a user edit. restore puts
//    the backup back only when the file still hashes to sha and clean is true; otherwise it removes our entries.

const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const BACKUP_EXT = '.terrarium.bak'
const STATE_EXT = '.terrarium.state'
const HOOK_FILE = 'terrarium-hook.js'
const OURS_MARK = '/bin/' + HOOK_FILE + '"'

const sha = (text) => crypto.createHash('sha256').update(text === null ? '\0none' : text).digest('hex')

function binDir(dir) { return path.join(dir, 'bin') }

// lstat that answers null for a missing path
function lstatOrNull(p) {
  try { return fs.lstatSync(p) } catch (e) { if (e.code === 'ENOENT') return null; throw e }
}

// The one writer: temp file next to the target, fsync, rename over it. rename never follows a symlink.
function writeAtomic(file, text, mode) {
  const tmp = path.join(path.dirname(file),
    '.' + path.basename(file) + '.' + process.pid + '.' + crypto.randomBytes(4).toString('hex') + '.tmp')
  const fd = fs.openSync(tmp, 'wx', mode)
  try {
    fs.writeSync(fd, text)
    fs.fchmodSync(fd, mode)
    fs.fsyncSync(fd)
    fs.closeSync(fd)
    fs.renameSync(tmp, file)
  } catch (e) {
    try { fs.closeSync(fd) } catch {}
    try { fs.unlinkSync(tmp) } catch {}
    throw e
  }
}

// Writes `text` to `file` only if nothing is there yet (link() fails on any existing entry, symlinks included).
function writeOnce(file, text) {
  const tmp = file + '.' + process.pid + '.' + crypto.randomBytes(4).toString('hex') + '.tmp'
  const fd = fs.openSync(tmp, 'wx', 0o600)
  try { fs.writeSync(fd, text); fs.fsyncSync(fd) } finally { fs.closeSync(fd) }
  try { fs.linkSync(tmp, file) } catch (e) { if (e.code !== 'EEXIST') throw e } finally { fs.unlinkSync(tmp) }
}

function installBin(dir, { repoRoot, execPath }) {
  const bin = binDir(dir)
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  const st = lstatOrNull(bin)
  if (st && !st.isDirectory()) throw new Error(bin + ' is a symlink or not a directory; refusing to write there')
  if (!st) fs.mkdirSync(bin, { mode: 0o700 })
  fs.chmodSync(bin, 0o700)
  const hook = path.join(bin, HOOK_FILE)
  writeAtomic(hook, fs.readFileSync(path.join(repoRoot, 'hook', HOOK_FILE)), 0o600)
  writeAtomic(path.join(bin, 'node-path'), String(execPath), 0o600)
  return { hook, node: execPath }
}

// Inside sh double quotes `$`, backtick and backslash still expand, so they are refused too.
const UNSAFE = /["\n\r$`\\]/
function hookCommand({ node, hook, vendor }) {
  for (const p of [node, hook]) {
    if (typeof p !== 'string' || !p || UNSAFE.test(p)) throw new Error('unsafe path for a hook command: ' + JSON.stringify(p))
  }
  if (!/^[a-z]+$/.test(String(vendor))) throw new Error('bad vendor id: ' + JSON.stringify(vendor))
  return '"' + node + '" "' + hook + '" ' + vendor
}

// A node path that survives a node upgrade. process.execPath is the realpath, and for Homebrew that is a versioned
// Cellar folder (<prefix>/Cellar/<formula>/<ver>/bin/node) that `brew cleanup` deletes. The first candidate that
// resolves to the same file wins: `node` in an absolute PATH entry, then <prefix>/opt/<formula>/bin/node.
// Falls back to execPath. A candidate hookCommand would refuse is skipped.
function stableNodePath({ execPath = process.execPath, envPath = process.env.PATH, realpath = fs.realpathSync } = {}) {
  const real = (p) => { try { return realpath(p) } catch { return null } }
  const target = real(execPath)
  if (!target) return execPath
  const cands = []
  for (const d of String(envPath || '').split(path.delimiter)) {
    if (d && path.isAbsolute(d)) cands.push(path.join(d, process.platform === 'win32' ? 'node.exe' : 'node'))
  }
  const m = /^(.*)\/Cellar\/([^/]+)\/[^/]+\/bin\/node$/.exec(execPath)
  if (m) cands.push(m[1] + '/opt/' + m[2] + '/bin/node')
  for (const c of cands) if (!UNSAFE.test(c) && real(c) === target) return c
  return execPath
}

// The node a hook command runs ("<node>" "<hook>" <vendor>), or null when the command is not in that form.
function commandNode(command) {
  const m = typeof command === 'string' && /^"([^"]+)" /.exec(command)
  return m ? m[1] : null
}

function isOurs(command) { return typeof command === 'string' && command.includes(OURS_MARK) }

// True when the text has a // or /* comment outside a string.
function hasComments(text) {
  let inStr = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (inStr) { if (c === '\\') i++; else if (c === '"') inStr = false; continue }
    if (c === '"') inStr = true
    else if (c === '/' && (text[i + 1] === '/' || text[i + 1] === '*')) return true
  }
  return false
}

function readJson(file) {
  const st = lstatOrNull(file)
  if (!st) return { exists: false, before: null, obj: {} }
  if (st.isSymbolicLink()) return { refuse: file + ' is a symlink; edit it by hand' }
  if (!st.isFile()) return { refuse: file + ' is not a regular file' }
  const bytes = fs.readFileSync(file)
  const before = bytes.toString('utf8')
  // a lossy decode would make the backup and every later write differ from the user's bytes
  if (!Buffer.from(before, 'utf8').equals(bytes)) return { refuse: file + ' is not valid UTF-8; edit it by hand' }
  if (!before.trim()) return { exists: true, before, obj: {} }
  let obj
  try { obj = JSON.parse(before) } catch (e) {
    return { refuse: hasComments(before)
      ? file + ' has comments (JSONC); edit it by hand'
      : file + ' is invalid JSON (' + e.message + ')' }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { refuse: file + ' is not a JSON object' }
  return { exists: true, before, obj }
}

function planJson(file, mutate) {
  const r = readJson(file)
  if (r.refuse) return { file, exists: !!lstatOrNull(file), before: null, after: null, changed: false, refuse: r.refuse }
  const was = JSON.stringify(r.obj)
  const refused = (why) => ({ file, exists: r.exists, before: r.before, after: null, changed: false, refuse: why })
  let next
  try { next = mutate(JSON.parse(was)) } catch (e) { return refused(file + ' has an unexpected shape (' + e.message + ')') }
  if (!next || typeof next !== 'object' || Array.isArray(next)) return refused('the edit of ' + file + ' did not give an object')
  if (r.exists && JSON.stringify(next) === was) return { file, exists: true, before: r.before, after: r.before, changed: false }
  const m = r.before && /^([ \t]+)"/m.exec(r.before)
  const eol = r.before === null || /\n\s*$/.test(r.before) ? '\n' : ''
  const after = JSON.stringify(next, null, m ? m[1] : 2) + eol
  return { file, exists: r.exists, before: r.before, after, changed: true }
}

function readState(file) {
  try { return JSON.parse(fs.readFileSync(file + STATE_EXT, 'utf8')) } catch { return null }
}

function readIfFile(p) {
  const st = lstatOrNull(p)
  return st && st.isFile() ? fs.readFileSync(p, 'utf8') : null
}

// The file mode to write with, after checking the file still holds plan.before and is not a symlink.
function check(plan) {
  const st = lstatOrNull(plan.file)
  if (st && st.isSymbolicLink()) throw new Error(plan.file + ' is a symlink; refusing to write through it')
  const now = st ? fs.readFileSync(plan.file) : null
  const same = now === null ? plan.before === null : plan.before !== null && now.equals(Buffer.from(plan.before, 'utf8'))
  if (!same) throw new Error(plan.file + ' changed since it was planned; plan again')
  return st ? st.mode & 0o777 : 0o600
}

function commit(plan, mode) {
  fs.mkdirSync(path.dirname(plan.file), { recursive: true, mode: 0o700 })
  writeAtomic(plan.file, plan.after, mode)
}

function applyPlan(plan) {
  if (plan.refuse) throw new Error('refused: ' + plan.refuse)
  if (!plan.changed) return
  const { file, before } = plan
  const state = readState(file)
  let created, clean
  if (state) {
    created = !!state.created
    clean = !!state.clean && state.sha === sha(before)
  } else {
    created = before === null
    clean = created || (readIfFile(file + BACKUP_EXT) ?? before) === before
  }
  const mode = check(plan)
  // backup first, so a failed write leaves the original safe; a file we created has no original to keep
  if (before !== null && !created) writeOnce(file + BACKUP_EXT, before)
  commit(plan, mode)
  writeAtomic(file + STATE_EXT, JSON.stringify({ v: 1, created, clean, sha: sha(plan.after) }) + '\n', 0o600)
}

// Drops the state file and, unless keepBackup, the backup.
function forget(file, keepBackup) {
  for (const ext of keepBackup ? [STATE_EXT] : [BACKUP_EXT, STATE_EXT]) {
    try { fs.unlinkSync(file + ext) } catch (e) { if (e.code !== 'ENOENT') throw e }
  }
}

function restore(file, removeOurs) {
  const state = readState(file)
  const st = lstatOrNull(file)
  if (st && st.isSymbolicLink()) throw new Error(file + ' is a symlink; refusing to touch it')
  const now = st ? fs.readFileSync(file) : null
  // a file we created has no backup of ours: a .bak next to it is older and is never ours to delete
  const created = !!(state && state.created)
  if (state && state.clean && now !== null && sha(now) === state.sha) {
    if (created) { fs.unlinkSync(file); forget(file, true); return 'restored' }
    const bst = lstatOrNull(file + BACKUP_EXT)
    if (bst && bst.isFile()) {
      writeAtomic(file, fs.readFileSync(file + BACKUP_EXT), st.mode & 0o777)
      forget(file)
      return 'restored'
    }
  }
  if (now === null) {
    // nothing to restore into: the backup may be the user's only original, so it stays where it is
    if (state) forget(file, true)
    const bst = lstatOrNull(file + BACKUP_EXT)
    return bst ? 'kept-backup' : 'untouched'
  }
  const plan = planJson(file, removeOurs)
  if (plan.refuse) throw new Error('cannot remove our entries: ' + plan.refuse)
  if (plan.changed) commit(plan, check(plan))
  if (state) forget(file, created)
  return plan.changed ? 'edited' : 'untouched'
}

// ---- "copy a file" installs (OpenCode plugin): the whole file is ours, so there is no backup or state file.
// A file is ours when it carries FILE_MARK. We never replace or delete one that does not.
const FILE_MARK = 'terrarium-opencode-plugin v'
const fileIsOurs = (text) => typeof text === 'string' && text.slice(0, 200).includes(FILE_MARK)

function planFile(file, text) {
  const st = lstatOrNull(file)
  const plan = (o) => ({ file, exists: !!st, before: null, after: null, changed: false, ...o })
  if (!st) return plan({ after: text, changed: true })
  if (st.isSymbolicLink()) return plan({ refuse: file + ' is a symlink; edit it by hand' })
  if (!st.isFile()) return plan({ refuse: file + ' is not a regular file' })
  const before = fs.readFileSync(file, 'utf8')
  if (!fileIsOurs(before)) return plan({ before, refuse: file + ' is not a Terrarium file; move it away first' })
  return plan({ before, after: text, changed: before !== text })
}

function applyFilePlan(plan) {
  if (plan.refuse) throw new Error('refused: ' + plan.refuse)
  if (!plan.changed) return
  const st = lstatOrNull(plan.file)
  if (st && st.isSymbolicLink()) throw new Error(plan.file + ' is a symlink; refusing to write through it')
  const now = st ? fs.readFileSync(plan.file, 'utf8') : null
  if (now !== plan.before) throw new Error(plan.file + ' changed since it was planned; plan again')
  fs.mkdirSync(path.dirname(plan.file), { recursive: true, mode: 0o700 })
  writeAtomic(plan.file, plan.after, 0o600)
}

// 'removed' when it was ours, 'untouched' when missing or not ours
function removeFile(file) {
  const st = lstatOrNull(file)
  if (!st) return 'untouched'
  if (st.isSymbolicLink()) throw new Error(file + ' is a symlink; refusing to touch it')
  if (!st.isFile() || !fileIsOurs(fs.readFileSync(file, 'utf8'))) return 'untouched'
  fs.unlinkSync(file)
  return 'removed'
}

module.exports = { fileIsOurs, planFile, applyFilePlan, removeFile, BACKUP_EXT, STATE_EXT, binDir, installBin, hookCommand, commandNode, stableNodePath, isOurs, planJson, applyPlan, restore }
