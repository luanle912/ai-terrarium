import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { loadWorldLogic } from './load-world-logic.mjs'

const require = createRequire(import.meta.url)
const { createPublicView, kindOf, repoId, createRepoIds, KINDS, MAX_AGENTS } = require('../lib/public-view.js')
const { cleanPacket } = require('../hub/packet.js')

const DEV = 'a1'.repeat(32)
const ACCT = 'b2'.repeat(32)
const SESSION_UUID = '3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f'
const mk = (o = {}) => ({
  id: SESSION_UUID, parentId: null, name: 'secret-session-name', project: 'secret-repo', cwd: '/Users/kiet/secret-repo',
  model: 'claude-x', tokens: 123, status: 'working', tool: 'Bash',
  detail: 'curl -H "Authorization: Bearer XYZ" sk-ant-api03-SECRET', talkingTo: '', _sendTo: { name: 'x' },
  recent: [{ t: '10:00:00', text: 'sk-ant-api03-SECRET' }], updatedAt: 1000, ...o,
})
const snap = (sessions) => ({ at: 1, sessions, usage: { token: 'sk-ant-api03-SECRET' }, version: '1.3.4' })
const snapshotWith = (o) => snap([mk(o)])
const hmac16 = (keyHex, s) => crypto.createHmac('sha256', Buffer.from(keyHex, 'hex')).update(s).digest('hex').slice(0, 16)
const tmp = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pv-test-')))

// A repo on disk: <root>/<name>/.git/config with an optional origin url.
function repo(root, name, url) {
  const dir = path.join(root, name)
  fs.mkdirSync(path.join(dir, '.git'), { recursive: true })
  const cfg = '[core]\n\tbare = false\n' + (url ? `[remote "upstream"]\n\turl = https://example.com/other/thing.git\n[remote "origin"]\n\turl = ${url}\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n` : '')
  fs.writeFileSync(path.join(dir, '.git', 'config'), cfg)
  return dir
}

test('the packet has only v, seq, vendors, agents and each agent only its six keys', () => {
  const view = createPublicView(DEV, ACCT)
  const p = view(snap([mk(), mk({ id: 'child-1', parentId: SESSION_UUID, status: 'permission' })]), 7)
  assert.deepEqual(Object.keys(p).sort(), ['agents', 'seq', 'v', 'vendors'])
  assert.equal(p.v, 1)
  assert.equal(p.seq, 7)
  assert.deepEqual(p.vendors, ['claude'])
  assert.equal(p.agents.length, 2)
  for (const a of p.agents) {
    assert.deepEqual(Object.keys(a).sort(), ['key', 'parent', 'room', 'state', 'toolKind', 'waitReason'])
    assert.match(a.key, /^[0-9a-f]{16}$/)
    assert.match(a.room, /^[0-9a-f]{16}$/)
  }
  assert.equal(p.agents[1].parent, p.agents[0].key)
  // the hub's own check takes it unchanged
  const r = cleanPacket(JSON.parse(JSON.stringify(p)))
  assert.equal(r.ok, true)
  assert.deepEqual(r.value, p)
})

test('no project name, path, tool name, model or session id appears in the packet', () => {
  const view = createPublicView(DEV, ACCT)
  const text = JSON.stringify(view(snapshotWith({ cwd: '/Users/kiet/secret-repo', tool: 'Bash', model: 'claude-x' })))
  for (const s of ['secret-repo', 'kiet', 'Bash', 'claude-x', SESSION_UUID, 'secret-session-name', 'sk-ant', 'XYZ'])
    assert.ok(!text.includes(s), s)
})

test('key = HMAC(deviceSecret, vendor|sessionId) and a missing vendor is claude', () => {
  const view = createPublicView(DEV, ACCT)
  const [a, b] = view(snap([mk(), mk({ id: 'other', vendor: 'codex' })])).agents
  assert.equal(a.key, hmac16(DEV, 'claude|' + SESSION_UUID))
  assert.equal(b.key, hmac16(DEV, 'codex|other'))
  assert.deepEqual(view(snap([mk(), mk({ id: 'other', vendor: 'codex' })])).vendors, ['claude', 'codex'])
  // another device secret gives other keys
  assert.notEqual(createPublicView('c3'.repeat(32), ACCT)(snap([mk()])).agents[0].key, a.key)
})

test('the same repo in a worktree, a subfolder and a clone via ssh or https gives one room', () => {
  const root = tmp()
  const main = repo(root, 'Main', 'git@github.com:Org/Repo.git')
  fs.mkdirSync(path.join(main, 'src', 'deep'), { recursive: true })
  // a worktree: .git is a file pointing at <main>/.git/worktrees/wt
  fs.mkdirSync(path.join(main, '.git', 'worktrees', 'wt'), { recursive: true })
  const wt = path.join(root, 'elsewhere', 'wt')
  fs.mkdirSync(path.join(wt, 'pkg'), { recursive: true })
  fs.writeFileSync(path.join(wt, '.git'), `gitdir: ${path.join(main, '.git', 'worktrees', 'wt')}\n`)
  const https = repo(root, 'clone-https', 'https://user@github.com/org/repo')
  const ssh = repo(root, 'clone-ssh', 'ssh://git@github.com/org/repo.git/')
  const ids = [main, path.join(main, 'src', 'deep'), wt, path.join(wt, 'pkg'), https, ssh].map((d) => repoId(d))
  for (const id of ids) assert.equal(id, 'github.com/org/repo')
  const view = createPublicView(DEV, ACCT)
  const rooms = new Set(view(snap(ids.map((_, i) => mk({ id: 's' + i, cwd: [main, path.join(main, 'src', 'deep'), wt, path.join(wt, 'pkg'), https, ssh][i] })))).agents.map((a) => a.room))
  assert.equal(rooms.size, 1)
  assert.equal([...rooms][0], hmac16(ACCT, 'github.com/org/repo'))
})

test('a relative gitdir pointer is followed too', () => {
  const root = tmp()
  const main = repo(root, 'main', 'https://example.com/Team/App.git')
  fs.mkdirSync(path.join(main, '.git', 'worktrees', 'feat'), { recursive: true })
  const wt = path.join(root, 'feat')
  fs.mkdirSync(wt)
  fs.writeFileSync(path.join(wt, '.git'), 'gitdir: ../main/.git/worktrees/feat')
  assert.equal(repoId(wt), 'example.com/team/app')
})

test('two machines with one account secret give the same room; different accounts differ', () => {
  const root = tmp()
  const d = repo(root, 'r', 'https://example.com/a/b.git')
  const one = createPublicView(DEV, ACCT)(snapshotWith({ cwd: d })).agents[0]
  const two = createPublicView('d4'.repeat(32), ACCT)(snapshotWith({ cwd: d })).agents[0]
  const other = createPublicView(DEV, 'e5'.repeat(32))(snapshotWith({ cwd: d })).agents[0]
  assert.equal(one.room, two.room)
  assert.notEqual(one.key, two.key, 'keys stay per device')
  assert.notEqual(one.room, other.room)
})

test('a folder that is not a repo uses its own name; no remote uses the repo folder name', () => {
  const root = tmp()
  const plain = path.join(root, 'just-a-folder')
  fs.mkdirSync(plain)
  assert.equal(repoId(plain), 'just-a-folder')
  const local = repo(root, 'Local-Only', null)
  fs.mkdirSync(path.join(local, 'sub'))
  assert.equal(repoId(path.join(local, 'sub')), 'Local-Only')
  // a worktree of a repo without a remote names the main repo's folder
  fs.mkdirSync(path.join(local, '.git', 'worktrees', 'w2'), { recursive: true })
  const wt = path.join(root, 'w2')
  fs.mkdirSync(wt)
  fs.writeFileSync(path.join(wt, '.git'), `gitdir: ${path.join(local, '.git', 'worktrees', 'w2')}\n`)
  assert.equal(repoId(wt), 'Local-Only')
  // no cwd at all: no room
  assert.equal(createPublicView(DEV, ACCT)(snapshotWith({ cwd: '' })).agents[0].room, null)
})

test('repoIds are cached by cwd for 60 s', () => {
  const root = tmp()
  const d = path.join(root, 'grows-a-repo')
  fs.mkdirSync(d)
  const clock = { t: 0 }
  const ids = createRepoIds({ now: () => clock.t })
  assert.equal(ids(d), 'grows-a-repo')
  fs.mkdirSync(path.join(d, '.git'))
  fs.writeFileSync(path.join(d, '.git', 'config'), '[remote "origin"]\n\turl = https://example.com/x/y\n')
  clock.t += 59_000
  assert.equal(ids(d), 'grows-a-repo', 'still cached')
  clock.t += 2_000
  assert.equal(ids(d), 'example.com/x/y')
})

test('status and tool map to state, toolKind and waitReason as the table says', () => {
  const view = createPublicView(DEV, ACCT)
  const one = (o) => { const a = view(snapshotWith(o)).agents[0]; return [a.state, a.toolKind, a.waitReason] }
  assert.deepEqual(one({ status: 'working', tool: 'Bash' }), ['tool', 'shell', null])
  assert.deepEqual(one({ status: 'working', tool: 'Edit' }), ['tool', 'edit', null])
  assert.deepEqual(one({ status: 'working', tool: 'Write' }), ['tool', 'edit', null])
  assert.deepEqual(one({ status: 'working', tool: 'Read' }), ['tool', 'read', null])
  assert.deepEqual(one({ status: 'working', tool: 'Grep' }), ['tool', 'search', null])
  assert.deepEqual(one({ status: 'working', tool: 'Glob' }), ['tool', 'search', null])
  assert.deepEqual(one({ status: 'working', tool: 'WebFetch' }), ['tool', 'web', null])
  assert.deepEqual(one({ status: 'working', tool: 'mcp__srv__fn' }), ['tool', 'mcp', null])
  assert.deepEqual(one({ status: 'working', tool: 'Agent' }), ['tool', 'subagent', null])
  assert.deepEqual(one({ status: 'working', tool: 'Task' }), ['tool', 'subagent', null])
  assert.deepEqual(one({ status: 'working', tool: 'SomethingNew' }), ['tool', 'other', null])
  assert.deepEqual(one({ status: 'working', tool: '' }), ['tool', 'other', null])
  assert.deepEqual(one({ status: 'thinking', tool: 'Bash' }), ['thinking', null, null])
  assert.deepEqual(one({ status: 'talking' }), ['talking', null, null])
  assert.deepEqual(one({ status: 'permission' }), ['waiting_human', null, 'permission'])
  // a local 'waiting' is a wait on another agent (lib/status.js: a pending Task/Agent, a working root with busy
  // sub-agents, a SendMessage target), never on the human: it leaves as a sub-agent tool call (QA H-02 follow-up)
  assert.deepEqual(one({ status: 'waiting' }), ['tool', 'subagent', null])
  assert.deepEqual(one({ status: 'waiting', tool: 'Task' }), ['tool', 'subagent', null])
  assert.deepEqual(one({ status: 'waiting', tool: '' }), ['tool', 'subagent', null])
  assert.deepEqual(one({ status: 'idle' }), ['idle', null, null])
  assert.deepEqual(one({ status: 'done' }), ['done', null, null])
  assert.deepEqual(one({ status: 'error' }), ['error', null, null])
  assert.deepEqual(one({ status: 'exploding' }), ['idle', null, null])
  assert.deepEqual(KINDS, ['read', 'edit', 'shell', 'search', 'web', 'mcp', 'subagent', 'other'])
  assert.equal(kindOf(undefined), 'other')
})

// Only an agent that truly waits for the human (permission) shows as waiting on the hub: one waiting on its own
// sub-agent is at work there (hub/packet.js viewerState 'working', toolKind subagent), never "waiting for a reply".
test('an agent waiting on its sub-agent is published as at work; only permission is a wait for the human', () => {
  const { viewerState } = require('../hub/packet.js')
  const sid = '9e1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f'
  const out = createPublicView(DEV, ACCT)(snap([
    mk({ status: 'waiting', tool: 'Task' }),
    mk({ id: 'sub-1', parentId: SESSION_UUID, status: 'working', tool: 'Read' }),
    mk({ id: sid, status: 'permission', tool: 'Bash' }),
  ]))
  const clean = cleanPacket(out)
  assert.equal(clean.ok, true)
  const [parent, sub, asks] = clean.value.agents
  assert.deepEqual([parent.state, parent.toolKind, parent.waitReason], ['tool', 'subagent', null])
  assert.equal(viewerState(parent), 'working')
  assert.equal(viewerState(sub), 'working')
  assert.equal(sub.parent, parent.key)
  assert.deepEqual([asks.state, asks.waitReason], ['waiting_human', 'permission'])
  assert.equal(viewerState(asks), 'permission')
  assert.ok(!clean.value.agents.some((a) => viewerState(a) === 'waiting'), 'no "waiting for a reply" from a sub-agent wait')
  // the world page takes it as at work with a sub-agent (web/world-logic.js clientAgents), not a wait for the human
  const W = loadWorldLogic()
  const [p] = W.clientAgents(clean.value.agents.map((a) => ({ ...a, state: viewerState(a), zone: 'A' })))
  assert.deepEqual([p.status, p.tool, 'waitHuman' in p], ['working', 'subagent', false])
})

test('caps at 32 agents, roots first; duplicates leave once', () => {
  const list = []
  for (let i = 0; i < 35; i++) list.push(mk({ id: 'k' + i, parentId: 'r0', updatedAt: 5000 + i }))
  for (let i = 0; i < 5; i++) list.push(mk({ id: 'r' + i, updatedAt: i }))
  const out = createPublicView(DEV, ACCT)(snap(list)).agents
  assert.equal(out.length, MAX_AGENTS)
  assert.equal(out.filter((x) => x.parent === null).length, 5)
  const dup = createPublicView(DEV, ACCT)(snap([
    mk({ id: 'dup', status: 'idle', updatedAt: 1000 }),
    mk({ id: 'kid', parentId: 'dup', status: 'thinking', updatedAt: 3000 }),
    mk({ id: 'dup', status: 'talking', updatedAt: 2000 }),
  ])).agents
  assert.equal(dup.length, 2)
  const root = dup.find((a) => a.parent === null)
  assert.equal(root.state, 'talking', 'the newer copy is kept')
  assert.equal(dup.find((a) => a.parent).parent, root.key)
  // a parent that is not in the packet becomes null
  assert.equal(createPublicView(DEV, ACCT)(snap([mk({ id: 'orphan', parentId: 'gone' })])).agents[0].parent, null)
})

test('createPublicView rejects secrets that are not 64 hex chars', () => {
  for (const bad of ['', 'zz', 'ab'.repeat(16), 'g'.repeat(64), undefined, null, 5]) {
    assert.throws(() => createPublicView(bad, ACCT), /deviceSecret/, String(bad))
    assert.throws(() => createPublicView(DEV, bad), /accountSecret/, String(bad))
  }
  assert.doesNotThrow(() => createPublicView('AB'.repeat(32), ACCT))
})

test('repoId reads only .git, its gitdir pointer and .git/config', () => {
  const root = tmp()
  const main = repo(root, 'main', 'https://example.com/a/b')
  fs.mkdirSync(path.join(main, '.git', 'worktrees', 'w'), { recursive: true })
  // files repoId must never open
  for (const f of ['HEAD', 'commondir', 'credentials', 'FETCH_HEAD']) fs.writeFileSync(path.join(main, '.git', f), 'x')
  fs.writeFileSync(path.join(main, '.git', 'worktrees', 'w', 'commondir'), '../..')
  const wt = path.join(root, 'w')
  fs.mkdirSync(wt)
  fs.writeFileSync(path.join(wt, '.git'), `gitdir: ${path.join(main, '.git', 'worktrees', 'w')}`)
  const opened = []
  const realRead = fs.readFileSync
  fs.readFileSync = function (p, ...rest) { opened.push(String(p)); return realRead.call(this, p, ...rest) }
  try { repoId(wt); repoId(main) } finally { fs.readFileSync = realRead }
  const allowed = new Set([path.join(wt, '.git'), path.join(main, '.git', 'config')])
  for (const p of opened) assert.ok(allowed.has(p), 'read ' + p)
})

test('a sub-agent\'s key hashes vendor|parentId|id (spec A2.3); its parent link still finds the parent', () => {
  const view = createPublicView(DEV, ACCT)
  const p = view(snap([
    mk({ id: 'root-a' }), mk({ id: 'root-b' }),
    mk({ id: 'sub', parentId: 'root-a' }), mk({ id: 'sub', parentId: 'root-b' }), // same agent id, two sessions
    mk({ id: 'deep', parentId: 'sub' }),
  ]))
  const keys = p.agents.map((a) => a.key)
  assert.equal(keys[0], hmac16(DEV, 'claude|root-a'))
  assert.equal(keys[2], hmac16(DEV, 'claude|root-a|sub'))
  assert.equal(keys[3], hmac16(DEV, 'claude|root-b|sub'))
  assert.notEqual(keys[2], keys[3], 'one agent id under two sessions is two agents')
  assert.equal(p.agents[2].parent, keys[0])
  assert.equal(p.agents[3].parent, keys[1])
  assert.equal(p.agents[4].key, hmac16(DEV, 'claude|sub|deep'))
  assert.equal(p.agents[4].parent, keys[2], 'a sub-agent of a sub-agent points at the first copy of its parent')
})

test('the page settings (weather, event, teleport style) never reach the published view', () => {
  const src = fs.readFileSync(new URL('../lib/public-view.js', import.meta.url), 'utf8')
  assert.ok(!/pageSettings|teleport/.test(src))
})
