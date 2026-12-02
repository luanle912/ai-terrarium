import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { translate } = require('../lib/hooks/translate.js')
const { listen } = require('../lib/hooks/ipc.js')
const { VENDORS } = require('../lib/hooks/vendors.js')
const { runCommand } = require('../lib/terrarium-config.js')

const ROOT = path.join(import.meta.dirname, '..')
const PLUGIN_SRC = path.join(ROOT, 'hook', 'opencode-plugin.js')
const fixture = (name) => JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/hooks/opencode', name + '.json'), 'utf8'))
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tho-'))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

// The plugin is ESM and the repo is CommonJS, so load a copy named .mjs. It reads TERRARIUM_DIR on every send.
async function loadPlugin(dir, input = { directory: '/home/user/proj' }) {
  const copy = path.join(tmp(), 'terrarium.mjs')
  fs.copyFileSync(PLUGIN_SRC, copy)
  const mod = await import(copy)
  process.env.TERRARIUM_DIR = dir
  return mod.TerrariumPlugin(input)
}

async function withServer(fn) {
  const dir = tmp()
  const lines = []
  const server = await listen(dir, (l) => lines.push(l))
  const prev = process.env.TERRARIUM_DIR
  try {
    const hooks = await loadPlugin(dir)
    const settle = async (n) => { for (let i = 0; i < 100 && lines.length < n; i++) await wait(10) }
    await fn({ hooks, lines, settle })
  } finally {
    if (prev === undefined) delete process.env.TERRARIUM_DIR; else process.env.TERRARIUM_DIR = prev
    await server.close()
  }
}

const events = [
  ['session.created', 'start'], ['session.deleted', 'end'], ['session.idle', 'idle'], ['session.error', 'error'],
]

for (const [name, kind] of events) {
  test(`OpenCode ${name} becomes ${kind}`, async () => {
    await withServer(async ({ hooks, lines, settle }) => {
      assert.equal(await hooks.event({ event: fixture(name) }), undefined)
      await settle(1)
      assert.equal(lines.length, 1)
      assert.equal(lines[0].vendor, 'opencode')
      assert.equal(translate(lines[0]).kind, kind)
    })
  })
}

for (const name of ['permission.updated', 'permission.asked']) {
  test(`OpenCode ${name} waits for permission`, async () => {
    await withServer(async ({ hooks, lines, settle }) => {
      await hooks.event({ event: fixture(name) })
      await settle(1)
      const e = translate(lines[0])
      assert.deepEqual({ kind: e.kind, waitReason: e.waitReason }, { kind: 'wait', waitReason: 'permission' })
    })
  })
}

test('OpenCode question.asked waits for an answer', async () => {
  await withServer(async ({ hooks, lines, settle }) => {
    await hooks.event({ event: fixture('question.asked') })
    await settle(1)
    const e = translate(lines[0])
    assert.deepEqual({ kind: e.kind, waitReason: e.waitReason }, { kind: 'wait', waitReason: 'question' })
  })
})

test('OpenCode tool hooks become tool start and end with a standard tool name', async () => {
  await withServer(async ({ hooks, lines, settle }) => {
    assert.equal(await hooks['tool.execute.before'](fixture('tool.execute.before'), { args: {} }), undefined)
    assert.equal(await hooks['tool.execute.after'](fixture('tool.execute.after'), { title: '', output: 'x', metadata: {} }), undefined)
    assert.equal(await hooks['chat.message'](fixture('chat.message'), { message: {}, parts: [] }), undefined)
    await settle(3)
    const out = lines.map(translate)
    assert.deepEqual(out.map((e) => e.kind), ['tool_start', 'tool_end', 'prompt'])
    assert.equal(out[0].tool, 'Bash')
    assert.equal(out[0].cwd, '/home/user/proj')
  })
})

test('a child session shows as a sub-agent of its parent and its events carry the child id', async () => {
  await withServer(async ({ hooks, lines, settle }) => {
    const child = fixture('session.created-child')
    const childId = child.properties.info.id
    const parentId = child.properties.info.parentID
    await hooks.event({ event: child })
    await hooks['tool.execute.before']({ tool: 'task', sessionID: childId, callID: 'c1' }, { args: {} })
    await hooks.event({ event: { type: 'session.idle', properties: { sessionID: childId } } })
    await hooks.event({ event: { type: 'session.deleted', properties: { info: child.properties.info } } })
    await settle(4)
    const out = lines.map(translate)
    assert.deepEqual(out.map((e) => e.kind), ['sub_start', 'tool_start', 'sub_end', 'sub_end'])
    for (const e of out) assert.deepEqual([e.sid, e.aid, e.parent], [parentId, childId, parentId])
    assert.equal(out[1].tool, 'Task')
  })
})

test('the plugin writes only the allowed keys and a session without a parent has no aid', async () => {
  await withServer(async ({ hooks, lines, settle }) => {
    await hooks.event({ event: fixture('session.created') })
    await hooks['tool.execute.before'](fixture('tool.execute.before'), { args: { secret: 'x' } })
    await settle(2)
    const allowed = new Set(['v', 'vendor', 'ev', 'sid', 'aid', 'atype', 'parent', 'tool', 'ntype', 'cwd', 'ts'])
    for (const l of lines) {
      for (const k of Object.keys(l)) assert.ok(allowed.has(k), k)
      assert.equal(l.aid, undefined)
    }
    assert.ok(!JSON.stringify(lines).includes('secret'))
  })
})

test('every handler returns undefined and junk or a missing server never throws', async () => {
  const hooks = await loadPlugin(path.join(tmp(), 'nothing-listens'))
  assert.deepEqual(Object.keys(hooks).sort(), ['chat.message', 'event', 'tool.execute.after', 'tool.execute.before'])
  for (const junk of [undefined, null, 1, 'x', {}, { type: 'session.idle' }, { type: 'session.created', properties: {} },
    { type: 'session.idle', properties: { sessionID: 5 } }]) {
    assert.equal(await hooks.event({ event: junk }), undefined)
  }
  assert.equal(await hooks.event({ event: fixture('session.idle') }), undefined)
  for (const name of ['tool.execute.before', 'tool.execute.after', 'chat.message']) {
    assert.equal(await hooks[name](undefined, undefined), undefined)
    assert.equal(await hooks[name]({ tool: 'bash', sessionID: 's' }), undefined)
  }
  await wait(50)
})

test('translate drops unknown OpenCode events and maps its tool names', () => {
  const line = (ev, extra) => ({ v: 1, vendor: 'opencode', ev, sid: 's', ts: 1, ...extra })
  assert.equal(translate(line('message.updated')), null)
  const tool = (t) => translate(line('tool.execute.before', { tool: t })).tool
  assert.deepEqual(['bash', 'edit', 'write', 'read', 'grep', 'glob', 'list', 'webfetch', 'task', 'patch', 'mystery', 'srv_tool'].map(tool),
    ['Bash', 'Edit', 'Edit', 'Read', 'Grep', 'Grep', 'Grep', 'WebFetch', 'Task', 'Edit', 'Other', 'Other'])
})

// ---- install, status, uninstall of the plugin file

function world() {
  const root = tmp()
  const home = path.join(root, 'h')
  fs.mkdirSync(path.join(home, '.config', 'opencode'), { recursive: true })
  const repo = path.join(root, 'r')
  fs.mkdirSync(path.join(repo, 'hook'), { recursive: true })
  fs.copyFileSync(PLUGIN_SRC, path.join(repo, 'hook', 'opencode-plugin.js'))
  fs.writeFileSync(path.join(repo, 'hook', 'terrarium-hook.js'), '// stand-in\n')
  return { root, home, repo, dir: path.join(root, 'c'), file: path.join(home, '.config', 'opencode', 'plugins', 'terrarium.js') }
}
async function run(w, argv) {
  const lines = []
  const code = await runCommand(argv, { home: w.home, dir: w.dir, env: {}, repoRoot: w.repo,
    execPath: process.execPath, isTTY: false, stdin: new PassThrough(), log: (m) => lines.push(String(m)) })
  return { code, out: lines.join('\n') }
}

test('OpenCode is a file vendor at ~/.config/opencode/plugins/terrarium.js', () => {
  const v = VENDORS.opencode
  assert.equal(v.kind, 'file')
  assert.equal(v.configFile('/h'), path.join('/h', '.config', 'opencode', 'plugins', 'terrarium.js'))
  assert.equal(v.detect(tmp()), false)
})

test('install copies the plugin, status sees it, uninstall deletes it', async () => {
  const w = world()
  assert.match((await run(w, ['hooks', 'status'])).out, /OpenCode: not installed/)
  const r = await run(w, ['hooks', 'install', '--vendor', 'opencode', '--yes'])
  assert.equal(r.code, 0, r.out)
  assert.equal(fs.readFileSync(w.file, 'utf8'), fs.readFileSync(PLUGIN_SRC, 'utf8'))
  assert.equal(fs.readdirSync(path.dirname(w.file)).length, 1)
  assert.match((await run(w, ['hooks', 'status'])).out, /OpenCode: installed - /)
  assert.match((await run(w, ['hooks', 'install', '--vendor', 'opencode', '--yes'])).out, /already up to date/)
  const u = await run(w, ['hooks', 'uninstall', '--vendor', 'opencode'])
  assert.equal(u.code, 0, u.out)
  assert.equal(fs.existsSync(w.file), false)
})

test('an outdated plugin file is reported and updated by install', async () => {
  const w = world()
  await run(w, ['hooks', 'install', '--vendor', 'opencode', '--yes'])
  fs.appendFileSync(w.file, '// old\n')
  assert.match((await run(w, ['hooks', 'status'])).out, /OpenCode: installed but out of date/)
  assert.equal((await run(w, ['doctor'])).code, 1)
  assert.equal((await run(w, ['hooks', 'install', '--vendor', 'opencode', '--yes'])).code, 0)
  assert.equal(fs.readFileSync(w.file, 'utf8'), fs.readFileSync(PLUGIN_SRC, 'utf8'))
})

test('a file that is not ours is never replaced or deleted', async () => {
  const w = world()
  fs.mkdirSync(path.dirname(w.file), { recursive: true })
  fs.writeFileSync(w.file, 'export const Mine = async () => ({})\n')
  const r = await run(w, ['hooks', 'install', '--vendor', 'opencode', '--yes'])
  assert.equal(r.code, 1)
  assert.match(r.out, /not a Terrarium file/)
  const u = await run(w, ['hooks', 'uninstall', '--vendor', 'opencode'])
  assert.equal(u.code, 0)
  assert.equal(fs.readFileSync(w.file, 'utf8'), 'export const Mine = async () => ({})\n')
})

test('a symlinked plugin file is refused and left alone', async () => {
  const w = world()
  const target = path.join(w.root, 'elsewhere.js')
  fs.writeFileSync(target, 'keep\n')
  fs.mkdirSync(path.dirname(w.file), { recursive: true })
  fs.symlinkSync(target, w.file)
  assert.equal((await run(w, ['hooks', 'install', '--vendor', 'opencode', '--yes'])).code, 1)
  assert.equal((await run(w, ['hooks', 'uninstall', '--vendor', 'opencode'])).code, 1)
  assert.equal(fs.readFileSync(target, 'utf8'), 'keep\n')
  assert.ok(fs.lstatSync(w.file).isSymbolicLink())
})

test('install without --vendor picks OpenCode only when its config dir exists', async () => {
  const w = world()
  assert.equal((await run(w, ['hooks', 'install', '--yes'])).code, 0)
  assert.ok(fs.existsSync(w.file))
  const w2 = world()
  fs.rmSync(path.join(w2.home, '.config'), { recursive: true })
  await run(w2, ['hooks', 'install', '--yes'])
  assert.equal(fs.existsSync(w2.file), false)
})

test('an idle child session ends its sub-agent but a top-level idle stays idle', () => {
  const line = (extra) => ({ v: 1, vendor: 'opencode', ev: 'session.idle', sid: 'p', ts: 1, ...extra })
  assert.equal(translate(line({ aid: 'c', parent: 'p' })).kind, 'sub_end')
  assert.equal(translate(line({})).kind, 'idle')
})

test('a child that ended on idle reappears after the tombstone when it works again', () => {
  const { createHookTable } = require('../lib/hooks/table.js')
  let t = 1_000_000
  const table = createHookTable({ now: () => t })
  const line = (ev, extra) => translate({ v: 1, vendor: 'opencode', ev, sid: 'p', aid: 'c', parent: 'p', ts: t, ...extra })
  table.apply(translate({ v: 1, vendor: 'opencode', ev: 'session.created', sid: 'p', ts: t }))
  table.apply(line('session.created'))
  assert.equal(table.sessions().length, 2)
  table.apply(line('session.idle'))
  assert.equal(table.sessions().length, 1)
  t += 5_000
  table.apply(line('tool.execute.before', { tool: 'bash' }))
  assert.equal(table.sessions().length, 1, 'a late tool event does not bring it back inside the tombstone')
  t += 31_000
  table.apply(line('tool.execute.before', { tool: 'bash' }))
  assert.deepEqual(table.sessions().map((s) => s.id).sort(), ['opencode:p', 'opencode:p/c'])
})

test('a nested child hangs off the top-most session and a deleted child is still seen as a child', async () => {
  await withServer(async ({ hooks, lines, settle }) => {
    const info = (id, parentID) => ({ id, directory: '/x', ...(parentID ? { parentID } : {}) })
    await hooks.event({ event: { type: 'session.created', properties: { info: info('c1', 'root') } } })
    await hooks.event({ event: { type: 'session.created', properties: { info: info('g1', 'c1') } } })
    await hooks.event({ event: { type: 'session.deleted', properties: { info: info('late', 'root') } } })
    await settle(3)
    assert.deepEqual(lines.map((l) => [l.sid, l.aid]), [['root', 'c1'], ['root', 'g1'], ['root', 'late']])
  })
})
