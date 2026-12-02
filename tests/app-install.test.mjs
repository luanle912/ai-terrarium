// lib/app-install.js: the stable copy of the app in <dir>/app that hooks and the background job point at.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { installApp, appState } = require('../lib/app-install.js')

// A package like ours, small: package.json with `files`, a dir entry and file entries.
function pkg(root, version, extra = {}) {
  const from = path.join(root, 'pkg-' + version)
  fs.mkdirSync(path.join(from, 'hook'), { recursive: true })
  fs.mkdirSync(path.join(from, 'lib', 'deep'), { recursive: true })
  fs.writeFileSync(path.join(from, 'package.json'), JSON.stringify({ name: '@x/cli', version, files: ['hook', 'lib', 'server.js'] }))
  fs.writeFileSync(path.join(from, 'hook', 'terrarium-hook.js'), '// hook ' + version + '\n')
  fs.writeFileSync(path.join(from, 'lib', 'a.js'), 'a ' + version)
  fs.writeFileSync(path.join(from, 'lib', 'deep', 'b.js'), 'b ' + version)
  fs.writeFileSync(path.join(from, 'server.js'), '// server ' + version + '\n')
  fs.writeFileSync(path.join(from, 'not-listed.txt'), 'left out')
  for (const [rel, text] of Object.entries(extra)) fs.writeFileSync(path.join(from, rel), text)
  return from
}
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tapp-'))
const read = (p) => fs.readFileSync(p, 'utf8')

test('installApp swaps the app dir atomically and a crash mid-copy leaves the old app in place', () => {
  const root = tmp(), dir = path.join(root, 'c')
  const v1 = pkg(root, '1.0.0')
  const r = installApp(dir, { from: v1, execPath: '/opt/node/bin/node' })
  assert.deepEqual(r, { dir: path.join(dir, 'app'), version: '1.0.0', node: '/opt/node/bin/node' })
  assert.equal(read(path.join(dir, 'app', 'server.js')), '// server 1.0.0\n')
  assert.equal(read(path.join(dir, 'app', 'lib', 'deep', 'b.js')), 'b 1.0.0')
  assert.equal(JSON.parse(read(path.join(dir, 'app', 'package.json'))).version, '1.0.0')
  assert.equal(fs.existsSync(path.join(dir, 'app', 'not-listed.txt')), false, 'only the package files are copied')
  assert.deepEqual(fs.readdirSync(dir).sort(), ['app'], 'no app.new / app.old left behind')

  // a newer package with a listed file missing: the copy fails, the old app is untouched, no half copy stays
  const v2 = pkg(root, '2.0.0')
  fs.rmSync(path.join(v2, 'server.js'))
  assert.throws(() => installApp(dir, { from: v2, execPath: '/n' }), /server\.js/)
  assert.equal(read(path.join(dir, 'app', 'server.js')), '// server 1.0.0\n')
  assert.deepEqual(fs.readdirSync(dir).sort(), ['app'])
  assert.equal(appState(dir, { from: v1 }), 'current')

  // a process killed mid-copy leaves app.new behind: the next install starts it over
  fs.mkdirSync(path.join(dir, 'app.new', 'lib'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'app.new', 'lib', 'junk.js'), 'half')
  const v3 = pkg(root, '3.0.0')
  assert.equal(installApp(dir, { from: v3, execPath: '/n' }).version, '3.0.0')
  assert.equal(fs.existsSync(path.join(dir, 'app', 'lib', 'junk.js')), false)
  assert.deepEqual(fs.readdirSync(dir).sort(), ['app'])

  // killed between the two renames: the old app is aside in app.old and there is no app; it is put back, then replaced
  fs.renameSync(path.join(dir, 'app'), path.join(dir, 'app.old'))
  assert.equal(appState(dir, { from: v3 }), 'current', 'the app set aside still counts')
  const v4 = pkg(root, '4.0.0')
  assert.equal(installApp(dir, { from: v4, execPath: '/n' }).version, '4.0.0')
  assert.deepEqual(fs.readdirSync(dir).sort(), ['app'])
})

test('appState tells missing, current, older, newer and broken (a file missing)', () => {
  const root = tmp(), dir = path.join(root, 'c')
  const v1 = pkg(root, '1.2.0'), v2 = pkg(root, '1.10.0')
  assert.equal(appState(dir, { from: v1 }), 'missing')
  installApp(dir, { from: v1, execPath: '/n' })
  assert.equal(appState(dir, { from: v1 }), 'current')
  assert.equal(appState(dir, { from: v2 }), 'older', '1.2.0 is older than 1.10.0 (numbers, not text)')
  installApp(dir, { from: v2, execPath: '/n' })
  assert.equal(appState(dir, { from: v1 }), 'newer')
  fs.rmSync(path.join(dir, 'app', 'lib', 'deep', 'b.js'))
  assert.equal(appState(dir, { from: v2 }), 'broken')
  fs.rmSync(path.join(dir, 'app'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'app'))
  assert.equal(appState(dir, { from: v2 }), 'broken', 'an app dir with no record of its files')
})

test('the real package installs: every path in package.json files is there', () => {
  const root = tmp(), dir = path.join(root, 'c')
  const repo = path.join(path.dirname(new URL(import.meta.url).pathname), '..')
  const version = JSON.parse(read(path.join(repo, 'package.json'))).version
  const r = installApp(dir, { from: repo, execPath: process.execPath })
  assert.equal(r.version, version)
  for (const f of ['server.js', 'bin/terrarium.js', 'hook/terrarium-hook.js', 'lib/mode.js', 'package.json']) {
    assert.ok(fs.existsSync(path.join(dir, 'app', f)), f)
  }
  assert.equal(appState(dir, { from: repo }), 'current')
  fs.rmSync(root, { recursive: true, force: true })
})
