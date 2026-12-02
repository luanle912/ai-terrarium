import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { translate } = require('../lib/hooks/translate.js')
const { pick, FIELDS } = require('../hook/terrarium-hook.js')
const { VENDORS } = require('../lib/hooks/vendors.js')
const { hookCommand, isOurs, planJson, applyPlan, restore } = require('../lib/hooks/install.js')

const ROOT = path.join(import.meta.dirname, '..')
const DIR = path.join(ROOT, 'tests/fixtures/hooks/gemini')
const HOOK = path.join(ROOT, 'hook', 'terrarium-hook.js')
const names = fs.readdirSync(DIR).filter((n) => n.endsWith('.json')).map((n) => n.replace(/\.json$/, ''))
const fixture = (n) => JSON.parse(fs.readFileSync(path.join(DIR, n + '.json'), 'utf8'))
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'thg-'))
const lineOf = (n) => pick('gemini', fixture(n))
const cmd = () => hookCommand({ node: '/usr/bin/node', hook: '/h/.claude-terrarium/bin/terrarium-hook.js', vendor: 'gemini' })

test('there is a fixture for every Gemini event we listen to', () => {
  assert.deepEqual([...names].sort(), [...VENDORS.gemini.events].sort())
})

test('FIELDS for gemini match the key names in the docs', () => {
  assert.deepEqual(FIELDS.gemini, { ev: 'hook_event_name', sid: 'session_id', tool: 'tool_name', ntype: 'notification_type', cwd: 'cwd' })
})

for (const [ev, kind] of [['SessionStart', 'start'], ['BeforeAgent', 'prompt'], ['BeforeTool', 'tool_start'],
  ['AfterTool', 'tool_end'], ['Notification', 'wait'], ['AfterAgent', 'idle'], ['SessionEnd', 'end']]) {
  test(`Gemini ${ev} becomes ${kind}`, () => {
    const e = translate(lineOf(ev))
    assert.equal(e.kind, kind)
    assert.equal(e.vendor, 'gemini')
    assert.equal(e.sid, 'sess-123')
    assert.equal(e.aid, null)
    assert.equal(e.parent, null)
    assert.equal(e.cwd, '/home/u/proj')
    if (ev === 'Notification') assert.equal(e.waitReason, 'permission')
    else assert.equal('waitReason' in e, false)
  })
}

test('a Gemini Notification of another type is ignored', () => {
  assert.equal(translate({ ...lineOf('Notification'), ntype: 'Other' }), null)
  assert.equal(translate({ ...lineOf('Notification'), ntype: undefined }), null)
})

test('Gemini events we do not use are ignored', () => {
  for (const ev of ['BeforeModel', 'AfterModel', 'PreCompress', 'BeforeToolSelection']) {
    assert.equal(translate({ ...lineOf('BeforeTool'), ev }), null, ev)
  }
})

test('Gemini tool names are grouped', () => {
  const group = { run_shell_command: 'Bash', write_file: 'Edit', replace: 'Edit', read_file: 'Read', read_many_files: 'Read',
    search_file_content: 'Grep', glob: 'Grep', web_fetch: 'WebFetch', google_web_search: 'WebFetch',
    mcp_server_tool: 'Other', anything_else: 'Other' }
  for (const [tool, want] of Object.entries(group)) {
    assert.equal(translate({ ...lineOf('BeforeTool'), tool }).tool, want, tool)
  }
  assert.equal(translate({ ...lineOf('BeforeTool'), tool: 'mcp__x' }).tool, 'mcp__hook')
  assert.equal('tool' in translate(lineOf('SessionStart')), false)
})

test('the hook prints exactly {} for every Gemini fixture and exits 0 without stderr', () => {
  const dir = tmp()
  for (const n of names) {
    const r = spawnSync(process.execPath, [HOOK, 'gemini'], { input: fs.readFileSync(path.join(DIR, n + '.json')), env: { ...process.env, TERRARIUM_DIR: dir } })
    assert.equal(r.status, 0, n)
    assert.equal(r.stdout.toString(), '{}', n)
    assert.equal(r.stderr.toString(), '', n)
  }
})

test('the hook prints {} even for input that is not JSON', () => {
  const r = spawnSync(process.execPath, [HOOK, 'gemini'], { input: 'nope', env: { ...process.env, TERRARIUM_DIR: tmp() } })
  assert.equal(r.status, 0)
  assert.equal(r.stdout.toString(), '{}')
})

test('the Gemini vendor describes ~/.gemini/settings.json and has no async anywhere', () => {
  const v = VENDORS.gemini
  assert.equal(v.configFile('/h'), path.join('/h', '.gemini', 'settings.json'))
  assert.equal(v.label, 'Gemini CLI')
  const obj = v.add({}, cmd())
  assert.deepEqual(Object.keys(obj.hooks), v.events)
  for (const ev of v.events) {
    assert.deepEqual(obj.hooks[ev], [{ matcher: '*', hooks: [{ name: 'terrarium', type: 'command', command: cmd(), timeout: 5000 }] }], ev)
    assert.equal('async' in obj.hooks[ev][0].hooks[0], false)
  }
  assert.ok(isOurs(obj.hooks.BeforeTool[0].hooks[0].command))
})

test('install keeps user hooks, is repeatable, and uninstall restores the file', () => {
  const home = tmp()
  const file = VENDORS.gemini.configFile(home)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const text = JSON.stringify({ theme: 'x', hooks: { BeforeTool: [{ matcher: 'run_shell_command', hooks: [{ type: 'command', command: 'guard.sh' }] }] } }, null, 2) + '\n'
  fs.writeFileSync(file, text)
  const plan = planJson(file, (o) => VENDORS.gemini.add(o, cmd()))
  applyPlan(plan)
  const got = JSON.parse(fs.readFileSync(file, 'utf8'))
  assert.equal(got.hooks.BeforeTool.length, 2)
  assert.equal(got.hooks.BeforeTool[0].hooks[0].command, 'guard.sh')
  assert.equal(planJson(file, (o) => VENDORS.gemini.add(o, cmd())).changed, false)
  assert.equal(restore(file, (o) => VENDORS.gemini.remove(o)), 'restored')
  assert.equal(fs.readFileSync(file, 'utf8'), text)
})

test('install refuses a settings.json with comments or a symlink', () => {
  const home = tmp()
  const file = VENDORS.gemini.configFile(home)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, '{\n // mine\n "theme": "x"\n}\n')
  assert.match(planJson(file, (o) => VENDORS.gemini.add(o, cmd())).refuse, /comments/)
  fs.unlinkSync(file)
  fs.writeFileSync(file + '.real', '{}')
  fs.symlinkSync(file + '.real', file)
  assert.match(planJson(file, (o) => VENDORS.gemini.add(o, cmd())).refuse, /symlink/)
})

test('the sync hook answers in under 50 ms (median of 20 runs)', () => {
  const dir = tmp()
  const input = fs.readFileSync(path.join(DIR, 'BeforeTool.json'))
  const times = []
  for (let i = 0; i < 20; i++) {
    const t = process.hrtime.bigint()
    spawnSync(process.execPath, [HOOK, 'gemini'], { input, env: { ...process.env, TERRARIUM_DIR: dir } })
    times.push(Number(process.hrtime.bigint() - t) / 1e6)
  }
  times.sort((a, b) => a - b)
  const median = (times[9] + times[10]) / 2
  console.log('median ms', median.toFixed(1))
  assert.ok(median < 50, 'median ' + median)
})

test('add after the node path changed replaces our Gemini entry; remove takes only ours', () => {
  const v = VENDORS.gemini
  const user = () => ({ hooks: { AfterAgent: [{ hooks: [{ type: 'command', command: 'say done' }] }], Custom: [{ hooks: [] }] } })
  const old = v.add(user(), hookCommand({ node: '/old/node', hook: '/h/.claude-terrarium/bin/terrarium-hook.js', vendor: 'gemini' }))
  old.hooks.AfterAgent[1].hooks.unshift({ type: 'command', command: 'mine too' })
  const now = v.add(JSON.parse(JSON.stringify(old)), cmd())
  for (const ev of v.events) {
    const mine = now.hooks[ev].flatMap((g) => g.hooks).filter((h) => isOurs(h.command))
    assert.equal(mine.length, 1, ev)
    assert.equal(mine[0].command, cmd(), ev)
  }
  assert.equal(now.hooks.AfterAgent[0].hooks[0].command, 'say done')
  const out = v.remove(now)
  assert.deepEqual(out.hooks.AfterAgent, [user().hooks.AfterAgent[0], { matcher: '*', hooks: [{ type: 'command', command: 'mine too' }] }])
  assert.deepEqual(Object.keys(out.hooks).sort(), ['AfterAgent', 'Custom'])
})
