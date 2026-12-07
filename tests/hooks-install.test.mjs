import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const {
  binDir, installBin, hookCommand, commandNode, stableNodePath, isOurs, planJson, applyPlan, restore, BACKUP_EXT, STATE_EXT,
} = require('../lib/hooks/install.js')

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'thi-'))
const read = (f) => fs.readFileSync(f, 'utf8')
const mode = (f) => fs.statSync(f).mode & 0o777
const OURS = '"/n/node" "/h/.claude-terrarium/bin/terrarium-hook.js" claude'
const addOurs = (o) => { o.hooks = o.hooks || {}; o.hooks.Stop = [{ hooks: [{ type: 'command', command: OURS }] }]; return o }
const removeOurs = (o) => {
  if (!o.hooks) return o
  for (const [ev, list] of Object.entries(o.hooks)) {
    const kept = list.filter((g) => !g.hooks.some((h) => isOurs(h.command)))
    if (kept.length) o.hooks[ev] = kept; else delete o.hooks[ev]
  }
  if (!Object.keys(o.hooks).length) delete o.hooks
  return o
}
const leftovers = (dir) => fs.readdirSync(dir).filter((n) => n.endsWith('.tmp'))

test('planJson on a missing file plans to create it and applyPlan makes parent dirs', () => {
  const file = path.join(tmp(), 'a', 'b', 'settings.json')
  const plan = planJson(file, addOurs)
  assert.equal(plan.exists, false)
  assert.equal(plan.before, null)
  assert.equal(plan.changed, true)
  assert.equal(plan.refuse, undefined)
  assert.equal(fs.existsSync(file), false, 'planning writes nothing')
  applyPlan(plan)
  assert.deepEqual(JSON.parse(read(file)), addOurs({}))
  assert.equal(mode(file), 0o600)
  assert.equal(fs.existsSync(file + BACKUP_EXT), false, 'nothing to back up for a new file')
})

test('planJson refuses a symlink, invalid JSON, and JSON with comments', () => {
  const dir = tmp()
  const real = path.join(dir, 'real.json')
  fs.writeFileSync(real, '{}\n')
  const link = path.join(dir, 'link.json')
  fs.symlinkSync(real, link)
  const bad = path.join(dir, 'bad.json')
  fs.writeFileSync(bad, '{"a": 1,,}')
  const jsonc = path.join(dir, 'c.json')
  fs.writeFileSync(jsonc, '{\n  // mine\n  "a": "http://x" /* note */\n}\n')
  const arr = path.join(dir, 'arr.json')
  fs.writeFileSync(arr, '[1]')
  for (const [f, re] of [[link, /symlink/], [bad, /invalid JSON/], [jsonc, /comment/], [arr, /object/]]) {
    const p = planJson(f, addOurs)
    assert.match(p.refuse, re, f)
    assert.equal(p.changed, false)
    assert.equal(p.after, null)
    assert.throws(() => applyPlan(p), /refuse|symlink|JSON|comment|object/)
  }
  assert.equal(read(real), '{}\n', 'the symlink target is untouched')
  assert.equal(read(jsonc), '{\n  // mine\n  "a": "http://x" /* note */\n}\n')
})

test('a url with // inside a string is not mistaken for a comment', () => {
  const file = path.join(tmp(), 's.json')
  fs.writeFileSync(file, '{"url": "http://a/*b*/"}')
  const p = planJson(file, addOurs)
  assert.equal(p.refuse, undefined)
  assert.equal(JSON.parse(p.after).url, 'http://a/*b*/')
})

test('applyPlan backs up once and never overwrites an existing backup', () => {
  const file = path.join(tmp(), 'settings.json')
  const original = '{\n    "model": "x"\n}\n'
  fs.writeFileSync(file, original)
  applyPlan(planJson(file, addOurs))
  assert.equal(read(file + BACKUP_EXT), original)
  assert.equal(mode(file + BACKUP_EXT), 0o600)
  applyPlan(planJson(file, (o) => { o.other = 1; return o }))
  assert.equal(read(file + BACKUP_EXT), original, 'second apply keeps the first backup')
  fs.writeFileSync(file + BACKUP_EXT, 'someone else')
  applyPlan(planJson(file, (o) => { o.other = 2; return o }))
  assert.equal(read(file + BACKUP_EXT), 'someone else')
})

test('applyPlan keeps the file mode and writes atomically', () => {
  const dir = tmp()
  const file = path.join(dir, 'settings.json')
  fs.writeFileSync(file, '{}')
  fs.chmodSync(file, 0o640)
  const inode = fs.statSync(file).ino
  applyPlan(planJson(file, addOurs))
  assert.equal(mode(file), 0o640)
  assert.notEqual(fs.statSync(file).ino, inode, 'replaced by rename, not rewritten in place')
  assert.deepEqual(leftovers(dir), [])
})

test('applyPlan refuses when the file changed after it was planned', () => {
  const file = path.join(tmp(), 'settings.json')
  fs.writeFileSync(file, '{}')
  const plan = planJson(file, addOurs)
  fs.writeFileSync(file, '{"user": true}')
  assert.throws(() => applyPlan(plan), /changed/)
  assert.equal(read(file), '{"user": true}')
})

test('applyPlan never writes through a symlink swapped in after planning', () => {
  const dir = tmp()
  const file = path.join(dir, 'settings.json')
  const target = path.join(dir, 'target.json')
  fs.writeFileSync(target, '{}')
  fs.writeFileSync(file, '{}')
  const plan = planJson(file, addOurs)
  fs.rmSync(file)
  fs.symlinkSync(target, file)
  assert.throws(() => applyPlan(plan), /symlink/)
  assert.equal(read(target), '{}')
})

test('running the same plan twice changes nothing the second time', () => {
  const file = path.join(tmp(), 'settings.json')
  fs.writeFileSync(file, '{\n\t"model": "x"\n}')
  applyPlan(planJson(file, addOurs))
  const first = read(file)
  assert.match(first, /\n\t"model"/, 'keeps the file indentation')
  const again = planJson(file, addOurs)
  assert.equal(again.changed, false)
  assert.equal(again.after, first)
  applyPlan(again)
  assert.equal(read(file), first)
})

test('a no-op edit keeps the user formatting byte for byte', () => {
  const file = path.join(tmp(), 'settings.json')
  fs.writeFileSync(file, '{"a":1,   "b":[1,2]}')
  const p = planJson(file, (o) => o)
  assert.equal(p.changed, false)
  assert.equal(p.after, p.before)
})

test('restore gives the original bytes back when only our entries were added', () => {
  const file = path.join(tmp(), 'settings.json')
  const original = '{ "model": "x",\n  "theme": "y" }'
  fs.writeFileSync(file, original)
  fs.chmodSync(file, 0o644)
  applyPlan(planJson(file, addOurs))
  applyPlan(planJson(file, (o) => { o.hooks.Stop[0].hooks[0].command = OURS.replace('/n/', '/m/'); return o }))
  assert.equal(restore(file, removeOurs), 'restored')
  assert.equal(read(file), original)
  assert.equal(mode(file), 0o644)
  assert.equal(fs.existsSync(file + BACKUP_EXT), false)
  assert.equal(fs.existsSync(file + STATE_EXT), false)
  assert.equal(restore(file, removeOurs), 'untouched')
})

test('restore deletes a file we created when nobody touched it since', () => {
  const file = path.join(tmp(), 'hooks.json')
  applyPlan(planJson(file, addOurs))
  assert.equal(restore(file, removeOurs), 'restored')
  assert.equal(fs.existsSync(file), false)
  assert.equal(fs.existsSync(file + STATE_EXT), false)
})

test('restore deletes a file we created even after a second apply', () => {
  const file = path.join(tmp(), 'hooks.json')
  applyPlan(planJson(file, addOurs))
  applyPlan(planJson(file, (o) => { o.hooks.Stop[0].hooks[0].command = OURS.replace('/n/', '/m/'); return o }))
  assert.equal(fs.existsSync(file + BACKUP_EXT), false, 'our own first version is not an original to back up')
  assert.equal(restore(file, removeOurs), 'restored')
  assert.equal(fs.existsSync(file), false)
  assert.equal(fs.existsSync(file + STATE_EXT), false)
})

test('planJson refuses instead of throwing when mutate throws or gives no object', () => {
  const file = path.join(tmp(), 'settings.json')
  fs.writeFileSync(file, '{"hooks": "oops"}')
  const p = planJson(file, () => { throw new Error('hooks is not an object') })
  assert.match(p.refuse, /hooks is not an object/)
  assert.equal(p.changed, false)
  assert.equal(p.after, null)
  assert.match(planJson(file, () => [1]).refuse, /object/)
  assert.throws(() => applyPlan(p), /refused/)
  assert.equal(read(file), '{"hooks": "oops"}')
})

test('restore removes only our entries when the user edited the file since', () => {
  const file = path.join(tmp(), 'settings.json')
  fs.writeFileSync(file, '{"model": "x"}')
  applyPlan(planJson(file, addOurs))
  const edited = JSON.parse(read(file))
  edited.theme = 'dark'
  edited.hooks.Stop.push({ hooks: [{ type: 'command', command: 'say done' }] })
  fs.writeFileSync(file, JSON.stringify(edited))
  assert.equal(restore(file, removeOurs), 'edited')
  assert.deepEqual(JSON.parse(read(file)), {
    model: 'x', theme: 'dark', hooks: { Stop: [{ hooks: [{ type: 'command', command: 'say done' }] }] },
  })
  assert.equal(fs.existsSync(file + BACKUP_EXT), false)
  assert.equal(fs.existsSync(file + STATE_EXT), false)
})

test('a user edit between two installs is never rolled back by restore', () => {
  const file = path.join(tmp(), 'settings.json')
  fs.writeFileSync(file, '{"model": "x"}')
  applyPlan(planJson(file, addOurs))
  const edited = JSON.parse(read(file))
  edited.theme = 'dark'
  fs.writeFileSync(file, JSON.stringify(edited))
  applyPlan(planJson(file, (o) => { o.hooks.Stop[0].hooks[0].command = OURS.replace('/n/', '/m/'); return o }))
  assert.equal(restore(file, removeOurs), 'edited')
  assert.deepEqual(JSON.parse(read(file)), { model: 'x', theme: 'dark' })
})

test('restore of a file with nothing of ours is untouched and writes nothing', () => {
  const dir = tmp()
  const file = path.join(dir, 'settings.json')
  assert.equal(restore(file, removeOurs), 'untouched')
  assert.equal(fs.existsSync(file), false)
  fs.writeFileSync(file, '{"a":1}')
  assert.equal(restore(file, removeOurs), 'untouched')
  assert.equal(read(file), '{"a":1}')
  assert.deepEqual(fs.readdirSync(dir), ['settings.json'])
})

test('restore throws rather than guess when the edited file is no longer plain JSON', () => {
  const file = path.join(tmp(), 'settings.json')
  fs.writeFileSync(file, '{}')
  applyPlan(planJson(file, addOurs))
  const now = read(file).replace('{', '{ // mine\n')
  fs.writeFileSync(file, now)
  assert.throws(() => restore(file, removeOurs), /comment/)
  assert.equal(read(file), now)
  assert.equal(read(file + BACKUP_EXT), '{}', 'backup kept for the user')
})

test('hookCommand quotes paths with spaces and refuses a quote or newline in a path', () => {
  assert.equal(hookCommand({ node: '/opt/my node/node', hook: '/Users/a b/.claude-terrarium/bin/terrarium-hook.js', vendor: 'claude' }),
    '"/opt/my node/node" "/Users/a b/.claude-terrarium/bin/terrarium-hook.js" claude')
  assert.ok(isOurs(hookCommand({ node: '/n', hook: '/h/bin/terrarium-hook.js', vendor: 'codex' })))
  for (const bad of ['/a"b', '/a\nb', '/a\rb', '/a$b', '/a`b', '/a\\b'])
    assert.throws(() => hookCommand({ node: bad, hook: '/h/bin/terrarium-hook.js', vendor: 'claude' }), /path/)
  assert.throws(() => hookCommand({ node: '/n', hook: '/h"x', vendor: 'claude' }), /path/)
  assert.throws(() => hookCommand({ node: '/n', hook: '/h', vendor: 'cl aude' }), /vendor/)
})

test('isOurs matches only our hook path', () => {
  assert.equal(isOurs(OURS), true)
  assert.equal(isOurs('node /x/terrarium-hook.js'), false)
  assert.equal(isOurs('say done'), false)
  assert.equal(isOurs(undefined), false)
})

test('installBin copies the hook with mode 0600 in a 0700 dir and records the node path', () => {
  const repoRoot = tmp()
  fs.mkdirSync(path.join(repoRoot, 'hook'))
  fs.writeFileSync(path.join(repoRoot, 'hook', 'terrarium-hook.js'), '// hook v1\n')
  const dir = path.join(tmp(), '.claude-terrarium')
  const out = installBin(dir, { repoRoot, execPath: '/usr/local/bin/node' })
  assert.equal(binDir(dir), path.join(dir, 'bin'))
  assert.deepEqual(out, { hook: path.join(dir, 'bin', 'terrarium-hook.js'), node: '/usr/local/bin/node' })
  assert.equal(mode(binDir(dir)), 0o700)
  assert.equal(mode(out.hook), 0o600)
  assert.equal(read(out.hook), '// hook v1\n')
  assert.equal(read(path.join(dir, 'bin', 'node-path')), '/usr/local/bin/node')
  fs.chmodSync(binDir(dir), 0o755)
  fs.writeFileSync(path.join(repoRoot, 'hook', 'terrarium-hook.js'), '// hook v2\n')
  installBin(dir, { repoRoot, execPath: '/opt/node' })
  assert.equal(mode(binDir(dir)), 0o700, 'tightens an existing bin dir')
  assert.equal(read(out.hook), '// hook v2\n')
  assert.equal(read(path.join(dir, 'bin', 'node-path')), '/opt/node')
  assert.deepEqual(leftovers(binDir(dir)), [])
})

test('installBin refuses a bin path that is a symlink', () => {
  const repoRoot = tmp()
  fs.mkdirSync(path.join(repoRoot, 'hook'))
  fs.writeFileSync(path.join(repoRoot, 'hook', 'terrarium-hook.js'), '//\n')
  const dir = tmp()
  const elsewhere = tmp()
  fs.symlinkSync(elsewhere, path.join(dir, 'bin'))
  assert.throws(() => installBin(dir, { repoRoot, execPath: '/n' }), /symlink|directory/)
  assert.deepEqual(fs.readdirSync(elsewhere), [])
})

// ---- a node path that survives a Homebrew upgrade ----
const CELLAR = '/opt/homebrew/Cellar/node@24/24.22.1/bin/node'
const fakeReal = (links) => (p) => {
  if (!Object.hasOwn(links, p)) { const e = new Error('ENOENT'); e.code = 'ENOENT'; throw e }
  return links[p]
}

test('stableNodePath takes the node on PATH when it resolves to the running node', () => {
  const realpath = fakeReal({ [CELLAR]: CELLAR, '/opt/homebrew/bin/node': CELLAR, '/usr/bin/node': '/usr/bin/node' })
  const got = stableNodePath({ execPath: CELLAR, envPath: ['relative/bin', '/usr/bin', '/opt/homebrew/bin'].join(path.delimiter), realpath })
  assert.equal(got, '/opt/homebrew/bin/node')
})

test('stableNodePath skips relative PATH entries even when they would match', () => {
  const realpath = fakeReal({ [CELLAR]: CELLAR, 'bin/node': CELLAR })
  assert.equal(stableNodePath({ execPath: CELLAR, envPath: 'bin', realpath }), CELLAR)
})

test('stableNodePath swaps a Cellar path for the opt link when PATH has none', () => {
  const realpath = fakeReal({ [CELLAR]: CELLAR, '/opt/homebrew/opt/node@24/bin/node': CELLAR })
  assert.equal(stableNodePath({ execPath: CELLAR, envPath: '/usr/bin', realpath }), '/opt/homebrew/opt/node@24/bin/node')
  const intel = '/usr/local/Cellar/node/22.1.0/bin/node'
  const r2 = fakeReal({ [intel]: intel, '/usr/local/opt/node/bin/node': intel })
  assert.equal(stableNodePath({ execPath: intel, envPath: '', realpath: r2 }), '/usr/local/opt/node/bin/node')
})

test('stableNodePath keeps execPath when no candidate is the same node', () => {
  const realpath = fakeReal({ [CELLAR]: CELLAR, '/usr/bin/node': '/usr/bin/node', '/opt/homebrew/opt/node@24/bin/node': '/elsewhere' })
  assert.equal(stableNodePath({ execPath: CELLAR, envPath: '/usr/bin', realpath }), CELLAR)
  assert.equal(stableNodePath({ execPath: '/gone/node', envPath: '/usr/bin', realpath }), '/gone/node')
})

test('stableNodePath skips a candidate hookCommand would refuse', () => {
  const realpath = fakeReal({ [CELLAR]: CELLAR, '/a$b/node': CELLAR, '/opt/homebrew/opt/node@24/bin/node': CELLAR })
  const got = stableNodePath({ execPath: CELLAR, envPath: '/a$b', realpath })
  assert.equal(got, '/opt/homebrew/opt/node@24/bin/node')
  assert.doesNotThrow(() => hookCommand({ node: got, hook: '/h/bin/terrarium-hook.js', vendor: 'codex' }))
})

test('a hook command written with the old Cellar path is still ours, and commandNode reads its node', () => {
  const old = hookCommand({ node: CELLAR, hook: '/h/.claude-terrarium/bin/terrarium-hook.js', vendor: 'codex' })
  assert.equal(isOurs(old), true)
  assert.equal(commandNode(old), CELLAR)
  assert.equal(commandNode('echo hi'), null)
})

// ---- the user's bytes survive exactly ----
test('a config file that is not valid UTF-8 is refused and left byte for byte', () => {
  const file = path.join(tmp(), 'settings.json')
  const bytes = Buffer.concat([Buffer.from('{ "name": "caf'), Buffer.from([0xe9, 0xff]), Buffer.from('" }\n')])
  fs.writeFileSync(file, bytes)
  const plan = planJson(file, addOurs)
  assert.match(plan.refuse, /not valid UTF-8/)
  assert.throws(() => applyPlan(plan), /refused/)
  assert.ok(fs.readFileSync(file).equals(bytes))
  assert.equal(fs.existsSync(file + BACKUP_EXT), false)
})

test('restore puts the backup back as raw bytes', () => {
  const file = path.join(tmp(), 'settings.json')
  const original = '{ "name": "caf\u00e9 \ud83c\udf3f" }'
  fs.writeFileSync(file, original)
  applyPlan(planJson(file, addOurs))
  assert.ok(fs.readFileSync(file + BACKUP_EXT).equals(Buffer.from(original, 'utf8')))
  assert.equal(restore(file, removeOurs), 'restored')
  assert.ok(fs.readFileSync(file).equals(Buffer.from(original, 'utf8')))
})

test('uninstall with the config file gone keeps the backup, the only original', () => {
  const file = path.join(tmp(), 'settings.json')
  fs.writeFileSync(file, '{ "model": "x" }')
  applyPlan(planJson(file, addOurs))
  fs.unlinkSync(file)
  assert.equal(restore(file, removeOurs), 'kept-backup')
  assert.equal(read(file + BACKUP_EXT), '{ "model": "x" }')
  assert.equal(fs.existsSync(file + STATE_EXT), false)
  // a later install creates a fresh file; uninstalling that never deletes the older backup
  applyPlan(planJson(file, addOurs))
  assert.equal(restore(file, removeOurs), 'restored')
  assert.equal(fs.existsSync(file), false)
  assert.equal(read(file + BACKUP_EXT), '{ "model": "x" }')
})
