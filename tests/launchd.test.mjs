// lib/launchd.js: the LaunchAgent that keeps one terrarium server running (GĐ6c Task 3). launchctl is never reached:
// every call goes through a fake run(argv) that records it. Everything is written under a temp HOME.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const L = require('../lib/launchd.js')
const { webModeDeps, modeDeps } = require('../server.js')

const UID = 501
const NODE = '/opt/homebrew/bin/node'
const tmpHome = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tld-'))
const plistFile = (home) => path.join(home, 'Library', 'LaunchAgents', 'click.openlabs.terrarium.plist')
// plutil (read-only here: -lint, and -convert to stdout) parses the file the way launchd does
const asJson = (file) => JSON.parse(execFileSync('plutil', ['-convert', 'json', '-o', '-', file], { encoding: 'utf8' }))

// A fake launchctl: answers per subcommand (default exit 0), records every argv.
function fakeRun(answers = {}) {
  const calls = []
  const run = async (argv) => {
    calls.push(argv)
    const a = answers[argv[1]]
    return { code: 0, stdout: '', stderr: '', ...(typeof a === 'function' ? a(argv) : a) }
  }
  return { run, calls, subs: () => calls.map((c) => c[1]) }
}
const NOT_LOADED_3 = { code: 3, stderr: 'Boot-out failed: 3: No such process\n' }
const NOT_LOADED_113 = { code: 113, stderr: 'Could not find service "click.openlabs.terrarium" in domain for user gui: 501\n' }

test('the plist names the absolute node and script, logs under Library/Logs, and has no secret', async () => {
  const home = tmpHome()
  const dir = path.join(home, '.claude-terrarium')
  fs.mkdirSync(dir, { recursive: true })
  const secrets = ['trd_TOKENsecretAAAAbbbbCCCCddddQ7wz', 'trv_VIEWsecretEEEEffffGGGGhhhhJ4nm', '9f'.repeat(32), 'e7'.repeat(32)]
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ hub: 'https://hub.example', token: secrets[0], viewToken: secrets[1], accountSecret: secrets[2], deviceSecret: secrets[3] }))
  const script = path.join(dir, 'app', 'server.js')
  const f = fakeRun()
  await L.install({ home, node: NODE, script, run: f.run, uid: UID })
  const file = plistFile(home)
  assert.equal(L.LABEL, 'click.openlabs.terrarium')
  assert.equal(fs.statSync(file).mode & 0o777, 0o644)
  execFileSync('plutil', ['-lint', file])
  const p = asJson(file)
  const logs = path.join(home, 'Library', 'Logs', 'Terrarium')
  assert.ok(fs.statSync(logs).isDirectory(), 'the log dir is made')
  assert.deepEqual(p, {
    Label: 'click.openlabs.terrarium', ProgramArguments: [NODE, script], RunAtLoad: true, KeepAlive: true,
    ThrottleInterval: 10, ProcessType: 'Background', StandardOutPath: path.join(logs, 'server.log'),
    StandardErrorPath: path.join(logs, 'server-error.log'), EnvironmentVariables: { PORT: '4317' },
  })
  const text = fs.readFileSync(file, 'utf8')
  for (const s of secrets) assert.ok(!text.includes(s), 'no secret in the plist')
  assert.doesNotMatch(text, /token|secret/i)
  assert.equal(L.plist({ node: NODE, script, logDir: logs }), text, 'install writes plist() as is')
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ['click.openlabs.terrarium.plist'], 'no temp file left beside it')
})

test('a path with a space, an ampersand or a quote is XML-escaped', () => {
  const home = tmpHome()
  const node = `/Users/a b/n&o<d>e"'/bin/node`
  const script = `/Users/a b/Tom & Jerry's "app"/<x>/server.js`
  const logDir = `/Users/a b/Logs & "T"`
  const text = L.plist({ node, script, logDir })
  assert.ok(!text.includes('Tom & Jerry'), 'a bare & never reaches the XML')
  assert.match(text, /Tom &amp; Jerry&apos;s &quot;app&quot;\/&lt;x&gt;/)
  const file = path.join(home, 'x.plist')
  fs.writeFileSync(file, text)
  const p = asJson(file)
  assert.deepEqual(p.ProgramArguments, [node, script], 'launchd reads back the very same paths')
  assert.equal(p.StandardOutPath, path.join(logDir, 'server.log'))
  assert.equal(p.StandardErrorPath, path.join(logDir, 'server-error.log'))
})

test('install boots out an old job before bootstrapping, and tolerates "not loaded"', async () => {
  for (const notLoaded of [NOT_LOADED_3, NOT_LOADED_113, { code: 0 }]) {
    const home = tmpHome()
    const f = fakeRun({ bootout: notLoaded })
    await L.install({ home, node: NODE, script: '/x/app/server.js', run: f.run, uid: UID })
    assert.deepEqual(f.calls, [
      ['/bin/launchctl', 'bootout', 'gui/501/click.openlabs.terrarium'],
      ['/bin/launchctl', 'bootstrap', 'gui/501', plistFile(home)],
    ])
  }
  // any other bootout failure stops before bootstrap; a failed bootstrap says why
  const home = tmpHome()
  const bad = fakeRun({ bootout: { code: 1, stderr: 'Operation not permitted' } })
  await assert.rejects(L.install({ home, node: NODE, script: '/x/app/server.js', run: bad.run, uid: UID }), /bootout.*Operation not permitted/)
  assert.deepEqual(bad.subs(), ['bootout'])
  const bs = fakeRun({ bootout: NOT_LOADED_3, bootstrap: { code: 5, stderr: 'Bootstrap failed: 5: Input/output error' } })
  await assert.rejects(L.install({ home, node: NODE, script: '/x/app/server.js', run: bs.run, uid: UID }), /bootstrap.*Input\/output error/)
  // node and script must be absolute (launchd has no PATH or working directory to resolve them)
  await assert.rejects(L.install({ home, node: 'node', script: '/x/server.js', run: fakeRun().run, uid: UID }), /absolute/)
  await assert.rejects(L.install({ home, node: NODE, script: 'server.js', run: fakeRun().run, uid: UID }), /absolute/)
})

test('remove deletes the plist and boots the job out', async () => {
  const home = tmpHome()
  await L.install({ home, node: NODE, script: '/x/app/server.js', run: fakeRun().run, uid: UID })
  const f = fakeRun()
  await L.remove({ home, run: f.run, uid: UID })
  assert.equal(fs.existsSync(plistFile(home)), false)
  assert.deepEqual(f.calls, [['/bin/launchctl', 'bootout', 'gui/501/click.openlabs.terrarium']])
  // nothing loaded and no plist: still fine
  const g = fakeRun({ bootout: NOT_LOADED_113 })
  await L.remove({ home, run: g.run, uid: UID })
  // a real bootout failure is reported, and the plist is gone anyway (it will not start at the next login)
  await L.install({ home, node: NODE, script: '/x/app/server.js', run: fakeRun().run, uid: UID })
  const h = fakeRun({ bootout: { code: 1, stderr: 'Operation not permitted' } })
  await assert.rejects(L.remove({ home, run: h.run, uid: UID }), /Operation not permitted/)
  assert.equal(fs.existsSync(plistFile(home)), false)
})

test('state: no plist, loaded, or not loaded (launchctl print)', async () => {
  const home = tmpHome()
  const f = fakeRun()
  assert.equal(await L.state({ home, run: f.run, uid: UID }), 'no_plist')
  await L.install({ home, node: NODE, script: '/x/app/server.js', run: f.run, uid: UID })
  const on = fakeRun({ print: { code: 0, stdout: 'gui/501/click.openlabs.terrarium = {…}' } })
  assert.equal(await L.state({ home, run: on.run, uid: UID }), 'loaded')
  assert.deepEqual(on.calls, [['/bin/launchctl', 'print', 'gui/501/click.openlabs.terrarium']])
  assert.equal(await L.state({ home, run: fakeRun({ print: NOT_LOADED_113 }).run, uid: UID }), 'not_loaded')
})

test('launchctl is only ever reached through run()', async () => {
  const cp = require('node:child_process')
  const names = ['execFile', 'execFileSync', 'spawn', 'spawnSync', 'exec', 'execSync', 'fork']
  const saved = Object.fromEntries(names.map((n) => [n, cp[n]]))
  const touched = []
  for (const n of names) cp[n] = (...a) => { touched.push(n); throw new Error('child_process reached') }
  try {
    const home = tmpHome()
    const f = fakeRun()
    await L.install({ home, node: NODE, script: '/x/app/server.js', run: f.run, uid: UID })
    await L.state({ home, run: f.run, uid: UID })
    await L.remove({ home, run: f.run, uid: UID })
    await L.install({ home, node: NODE, script: '/x/app/server.js', run: f.run, uid: UID, keepLoaded: true })
    await L.remove({ home, run: f.run, uid: UID, keepLoaded: true })
    assert.deepEqual(touched, [])
    assert.ok(f.calls.length >= 5)
    for (const c of f.calls) assert.equal(c[0], '/bin/launchctl', 'every call is launchctl, by absolute path, as argv')
  } finally { for (const n of names) cp[n] = saved[n] }
  // the default runner: execFile with argv (no shell), never rejects; checked on a harmless binary
  const r = await L.realRun(['/bin/echo', 'a b;c'])
  assert.deepEqual(r, { code: 0, stdout: 'a b;c\n', stderr: '' })
  const miss = await L.realRun(['/nonexistent/launchctl', 'print'])
  assert.notEqual(miss.code, 0)
})

test('keepLoaded: the job this server may be running in is never booted out', async () => {
  const home = tmpHome()
  // install: a loaded job keeps running (same paths), only the plist is (re)written
  const on = fakeRun({ print: { code: 0 } })
  await L.install({ home, node: NODE, script: '/x/app/server.js', run: on.run, uid: UID, keepLoaded: true })
  assert.deepEqual(on.subs(), ['print'])
  assert.ok(fs.existsSync(plistFile(home)))
  // install: nothing loaded, so it is bootstrapped as usual
  const off = fakeRun({ print: NOT_LOADED_113, bootout: NOT_LOADED_113 })
  await L.install({ home, node: NODE, script: '/x/app/server.js', run: off.run, uid: UID, keepLoaded: true })
  assert.deepEqual(off.subs(), ['print', 'bootout', 'bootstrap'])
  // remove: the plist only
  const rm = fakeRun()
  await L.remove({ home, run: rm.run, uid: UID, keepLoaded: true })
  assert.deepEqual(rm.calls, [])
  assert.equal(fs.existsSync(plistFile(home)), false)
})

test('the server wires launchd: the CLI boots the job out, the web Join and Leave never boot out a loaded job', async () => {
  assert.equal(modeDeps().launchd, L, 'the CLI (connect, disconnect, uninstall) uses lib/launchd.js as is')
  const web = webModeDeps().launchd
  const home = tmpHome()
  const on = fakeRun({ print: { code: 0 } })
  await web.install({ home, node: NODE, script: '/x/app/server.js', run: on.run, uid: UID })
  assert.deepEqual(on.subs(), ['print'], 'web Join: the loaded job (maybe this very process) is kept')
  const rm = fakeRun()
  await web.remove({ home, run: rm.run, uid: UID })
  assert.deepEqual(rm.calls, [], 'web Leave: no bootout; the request is answered by a process that keeps running')
  assert.equal(fs.existsSync(plistFile(home)), false, 'web Leave: the plist is gone, so the job ends at logout')
})
