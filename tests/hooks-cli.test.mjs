import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { runCommand } = require('../lib/terrarium-config.js')
const { isOurs } = require('../lib/hooks/install.js')
const { VENDORS } = require('../lib/hooks/vendors.js')
const { listen } = require('../lib/hooks/ipc.js')

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..')
const HOOK_SRC = '// stand-in hook\n'
const ORIGINAL = '{\n    "model": "x",\n    "hooks": { "Stop": [ { "hooks": [ { "type": "command", "command": "say done" } ] } ] }\n}'

// A temp world: home with ~/.claude and ~/.codex, a config dir kept short (socket paths), a repo with a hook file.
function world() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'thc-'))
  const home = path.join(root, 'h')
  fs.mkdirSync(path.join(home, '.claude'), { recursive: true })
  fs.mkdirSync(path.join(home, '.codex'), { recursive: true })
  const repo = path.join(root, 'r')
  fs.mkdirSync(path.join(repo, 'hook'), { recursive: true })
  fs.writeFileSync(path.join(repo, 'hook', 'terrarium-hook.js'), HOOK_SRC)
  const dir = path.join(root, 'c')
  return { root, home, repo, dir, settings: path.join(home, '.claude', 'settings.json'),
    codex: path.join(home, '.codex', 'hooks.json') }
}

async function run(w, argv, extra = {}) {
  const lines = []
  const stdin = new PassThrough()
  if (extra.answer !== undefined) stdin.end(extra.answer)
  const code = await runCommand(argv, { home: w.home, dir: w.dir, env: {}, repoRoot: w.repo,
    execPath: process.execPath, isTTY: false, stdin, log: (m) => lines.push(String(m)), ...extra })
  return { code, out: lines.join('\n'), lines }
}

const ours = (file) => {
  const obj = JSON.parse(fs.readFileSync(file, 'utf8'))
  return Object.values(obj.hooks || {}).flat().flatMap((g) => g.hooks || []).filter((h) => isOurs(h.command))
}

test('install without --yes on a non-TTY writes nothing and exits 1', async () => {
  const w = world()
  const r = await run(w, ['hooks', 'install'])
  assert.equal(r.code, 1)
  assert.match(r.out, /--yes/)
  assert.equal(fs.existsSync(w.settings), false)
  assert.equal(fs.existsSync(w.codex), false)
  assert.equal(fs.existsSync(w.dir), false)
})

test('install --yes --vendor claude creates settings.json, a backup rule and bin/', async () => {
  const w = world()
  fs.writeFileSync(w.settings, ORIGINAL)
  const r = await run(w, ['hooks', 'install', '--yes', '--vendor', 'claude'])
  assert.equal(r.code, 0, r.out)
  assert.equal(ours(w.settings).length, VENDORS.claude.events.length)
  assert.equal(fs.readFileSync(w.settings + '.terrarium.bak', 'utf8'), ORIGINAL)
  const bin = path.join(w.dir, 'bin')
  assert.equal(fs.statSync(bin).mode & 0o777, 0o700)
  assert.equal(fs.readFileSync(path.join(bin, 'terrarium-hook.js'), 'utf8'), HOOK_SRC)
  assert.equal(fs.readFileSync(path.join(bin, 'node-path'), 'utf8'), process.execPath)
  assert.equal(fs.existsSync(w.codex), false)
  assert.doesNotMatch(r.out, /Codex/)
})

test('install prints every file it will touch before asking', async () => {
  const w = world()
  fs.writeFileSync(w.settings, ORIGINAL)
  const r = await run(w, ['hooks', 'install'], { isTTY: true, answer: 'n\n' })
  const ask = r.lines.findIndex((l) => /Proceed\? \[y\/N\]/.test(l))
  assert.ok(ask > 0, r.out)
  const before = r.lines.slice(0, ask).join('\n')
  assert.ok(before.includes(w.settings + ': will edit'), before)
  assert.ok(before.includes(w.codex + ': will create'), before)
  assert.ok(before.includes(w.settings + '.terrarium.bak'), before)
  assert.ok(before.includes(path.join(w.dir, 'bin')), before)
  assert.match(before, new RegExp(VENDORS.claude.events.length + ' hook entries to add'))
  assert.equal(r.code, 1)
  assert.equal(fs.readFileSync(w.settings, 'utf8'), ORIGINAL)
  assert.equal(fs.existsSync(w.codex), false)
  assert.equal(fs.existsSync(w.dir), false)
})

test('install on a TTY writes after a yes', async () => {
  const w = world()
  const r = await run(w, ['hooks', 'install', '--vendor', 'claude'], { isTTY: true, answer: 'y\n' })
  assert.equal(r.code, 0, r.out)
  assert.equal(ours(w.settings).length, VENDORS.claude.events.length)
})

test('uninstall brings settings.json back to its original bytes', async () => {
  const w = world()
  fs.writeFileSync(w.settings, ORIGINAL)
  assert.equal((await run(w, ['hooks', 'install', '--yes'])).code, 0)
  const r = await run(w, ['hooks', 'uninstall', '--vendor', 'claude'])
  assert.equal(r.code, 0, r.out)
  assert.equal(fs.readFileSync(w.settings, 'utf8'), ORIGINAL)
  assert.equal(fs.existsSync(w.settings + '.terrarium.bak'), false)
  assert.equal(ours(w.codex).length, VENDORS.codex.events.length)
  assert.equal((await run(w, ['hooks', 'uninstall'])).code, 0)
  assert.equal(fs.existsSync(w.codex), false)
})

test('status reports installed, partial and not installed', async () => {
  const w = world()
  let r = await run(w, ['hooks', 'status'])
  assert.equal(r.code, 0)
  assert.match(r.out, /Claude Code: not installed/)
  await run(w, ['hooks', 'install', '--yes'])
  const obj = JSON.parse(fs.readFileSync(w.codex, 'utf8'))
  delete obj.hooks.Stop
  delete obj.hooks.SessionEnd
  fs.writeFileSync(w.codex, JSON.stringify(obj))
  await run(w, ['hooks', 'uninstall', '--vendor', 'claude'])
  r = await run(w, ['hooks', 'status'])
  assert.equal(r.code, 0)
  assert.match(r.out, /Claude Code: not installed/)
  const n = VENDORS.codex.events.length
  assert.match(r.out, new RegExp('Codex: partial \\(' + (n - 2) + '/' + n + ' events\\)'))
  await run(w, ['hooks', 'install', '--yes', '--vendor', 'codex'])
  r = await run(w, ['hooks', 'status'])
  assert.match(r.out, new RegExp('Codex: installed \\(' + n + '/' + n + ' events\\)'))
})

test('status says when an agent is not found on this machine', async () => {
  const w = world()
  fs.rmSync(path.join(w.home, '.codex'), { recursive: true })
  const r = await run(w, ['hooks', 'status'])
  assert.match(r.out, /Codex: not found/)
})

test('install skips a vendor whose file it cannot read safely, says why and exits 1', async () => {
  const w = world()
  fs.writeFileSync(w.settings, '{ // mine\n "a": 1 }')
  const r = await run(w, ['hooks', 'install', '--yes'])
  assert.equal(r.code, 1)
  assert.match(r.out, /comments \(JSONC\)/)
  assert.equal(fs.readFileSync(w.settings, 'utf8'), '{ // mine\n "a": 1 }')
  assert.equal(ours(w.codex).length, VENDORS.codex.events.length)
})

test('install stops before writing when the repo has no hook program', async () => {
  const w = world()
  fs.rmSync(path.join(w.repo, 'hook'), { recursive: true })
  const r = await run(w, ['hooks', 'install', '--yes'])
  assert.equal(r.code, 1)
  assert.match(r.out, /hook\/terrarium-hook\.js/)
  assert.equal(fs.existsSync(w.settings), false)
  assert.equal(fs.existsSync(w.dir), false)
})

test('codex follows CODEX_HOME and its note shows whenever its file changed', async () => {
  const w = world()
  const codexHome = path.join(w.root, 'cx')
  fs.mkdirSync(codexHome)
  const env = { CODEX_HOME: codexHome }
  const file = path.join(codexHome, 'hooks.json')
  let r = await run(w, ['hooks', 'install', '--yes', '--vendor', 'codex'], { env })
  assert.equal(r.code, 0, r.out)
  assert.equal(ours(file).length, VENDORS.codex.events.length)
  assert.equal(fs.existsSync(w.codex), false)
  assert.ok(r.out.includes(VENDORS.codex.note))
  r = await run(w, ['hooks', 'install', '--yes', '--vendor', 'codex'], { env })
  assert.ok(!r.out.includes(VENDORS.codex.note), r.out)
  r = await run(w, ['hooks', 'install', '--yes', '--vendor', 'codex'], { env, execPath: '/other/node' })
  assert.ok(r.out.includes(VENDORS.codex.note), r.out)
  r = await run(w, ['hooks', 'status'], { env })
  assert.ok(r.out.includes(file), r.out)
  r = await run(w, ['hooks', 'uninstall', '--vendor', 'codex'], { env })
  assert.equal(fs.existsSync(file), false)
})

test('doctor flags a missing node, a changed hook file, a dead socket', async () => {
  const w = world()
  await run(w, ['hooks', 'install', '--yes'])
  const srv = await listen(w.dir, () => {})
  try {
    const good = await run(w, ['doctor'])
    assert.equal(good.code, 0, good.out)
    assert.doesNotMatch(good.out, /^problem/m)
    assert.equal(good.lines.filter((l) => l.startsWith('ok ')).length, 5, good.out)
  } finally { await srv.close() }
  fs.writeFileSync(path.join(w.dir, 'bin', 'node-path'), path.join(w.root, 'no-such-node'))
  fs.appendFileSync(path.join(w.dir, 'bin', 'terrarium-hook.js'), '// edited\n')
  const obj = JSON.parse(fs.readFileSync(w.settings, 'utf8'))
  delete obj.hooks.Stop
  fs.writeFileSync(w.settings, JSON.stringify(obj))
  const bad = await run(w, ['doctor'])
  assert.equal(bad.code, 1)
  assert.match(bad.out, /^problem node: .*no-such-node/m)
  assert.match(bad.out, /^problem hook: /m)
  assert.match(bad.out, /^problem socket: /m)
  const n = VENDORS.claude.events.length
  assert.match(bad.out, new RegExp('^problem Claude Code: ' + (n - 1) + '/' + n + ' events', 'm'))
  assert.match(bad.out, /^ok Codex: /m)
})

test('doctor never writes to the socket', async () => {
  const w = world()
  const got = []
  const srv = await listen(w.dir, (l) => got.push(l))
  try { await run(w, ['doctor']) } finally { await srv.close() }
  assert.deepEqual(got, [])
})

test('bad syntax exits 2', async () => {
  const w = world()
  for (const argv of [['hooks'], ['hooks', 'nope'], ['hooks', 'install', '--vendor'], ['hooks', 'install', '--vendor', 'nope'],
    ['hooks', 'install', '--force'], ['hooks', 'status', '--yes'], ['hooks', 'uninstall', '--yes'], ['doctor', 'x']]) {
    const r = await run(w, argv)
    assert.equal(r.code, 2, argv.join(' ') + ' -> ' + r.out)
    assert.match(r.out, /usage/)
  }
  assert.equal(fs.existsSync(w.dir), false)
})

test('no command reads a credentials file', () => {
  const walk = (list) => list.flatMap((p) => {
    const abs = path.join(ROOT, p)
    if (!fs.existsSync(abs)) return []
    if (fs.statSync(abs).isDirectory()) return walk(fs.readdirSync(abs).map((f) => path.join(p, f)))
    return /\.(js|mjs|cjs)$/.test(p) ? [abs] : []
  })
  const files = walk(['lib', 'hook', 'server.js'])
  assert.ok(files.length > 5)
  for (const f of files) {
    assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /\.credentials\.json|auth\.json|oauth_creds|security find-/, f)
  }
})

test('an entry left by a deleted Cellar node reads out of date and a reinstall replaces it', async () => {
  const w = world()
  const gone = path.join(w.root, 'Cellar', 'node', '1.0.0', 'bin', 'node')
  let r = await run(w, ['hooks', 'install', '--yes', '--vendor', 'claude'], { execPath: gone })
  assert.equal(r.code, 0, r.out)
  r = await run(w, ['hooks', 'status'])
  assert.match(r.out, /Claude Code: installed but out of date/, r.out)
  r = await run(w, ['doctor'])
  assert.match(r.out, /^problem Claude Code: .*node path is gone/m, r.out)
  r = await run(w, ['hooks', 'install', '--yes', '--vendor', 'claude'])
  assert.equal(r.code, 0, r.out)
  const cmds = ours(w.settings).map((h) => h.command)
  assert.equal(cmds.length, VENDORS.claude.events.length)
  assert.ok(cmds.every((c) => c.startsWith('"' + process.execPath + '" ')), 'every old entry was replaced')
  r = await run(w, ['hooks', 'status'])
  assert.match(r.out, /Claude Code: installed \(/, r.out)
  r = await run(w, ['hooks', 'uninstall', '--vendor', 'claude'])
  assert.equal(fs.existsSync(w.settings), false, 'the file we created is gone again')
})

test('uninstall with the config file gone keeps the backup and says where it is', async () => {
  const w = world()
  fs.writeFileSync(w.settings, ORIGINAL)
  await run(w, ['hooks', 'install', '--yes', '--vendor', 'claude'])
  fs.unlinkSync(w.settings)
  const r = await run(w, ['hooks', 'uninstall', '--vendor', 'claude'])
  assert.equal(r.code, 0, r.out)
  assert.ok(r.out.includes('kept your original at ' + w.settings + '.terrarium.bak'), r.out)
  assert.equal(fs.readFileSync(w.settings + '.terrarium.bak', 'utf8'), ORIGINAL)
})

test('the command line uses a stable node path rather than the raw execPath', async () => {
  const { stableNodePath } = require('../lib/hooks/install.js')
  const w = world()
  const lines = []
  await runCommand(['hooks', 'install', '--yes', '--vendor', 'claude'], { home: w.home, dir: w.dir, env: {}, repoRoot: w.repo,
    isTTY: false, stdin: new PassThrough(), log: (m) => lines.push(String(m)) })
  assert.ok(ours(w.settings).every((h) => h.command.startsWith('"' + stableNodePath() + '" ')), lines.join('\n'))
})
