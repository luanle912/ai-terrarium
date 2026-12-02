import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { createHookTable, mergeSessions, startHookListener, DONE_MS, ERROR_MS, STALE_MS, MAX_AGENTS, TOMB_MS } = require('../lib/hooks/table.js')

let t = 1_000_000
const mk = () => { t = 1_000_000; return createHookTable({ now: () => t }) }
const ev = (kind, o = {}) => ({ vendor: 'codex', sid: 's1', aid: null, parent: null, cwd: '/w/proj', ts: t, kind, ...o })
const one = (table, id = 'codex:s1') => table.sessions(t).find((s) => s.id === id)

test('start creates an idle agent with the vendor-prefixed id', () => {
  const table = mk(); table.apply(ev('start'))
  assert.equal(one(table).status, 'idle')
  assert.equal(table.size(), 1)
})

test('prompt makes the agent thinking', () => {
  const table = mk(); table.apply(ev('start')); table.apply(ev('prompt'))
  assert.equal(one(table).status, 'thinking')
})

test('tool_start makes it working with the standard tool name, tool_end goes back to thinking', () => {
  const table = mk(); table.apply(ev('tool_start', { tool: 'Bash' }))
  assert.equal(one(table).status, 'working'); assert.equal(one(table).tool, 'Bash')
  table.apply(ev('tool_end'))
  assert.equal(one(table).status, 'thinking'); assert.equal(one(table).tool, '')
})

test('wait makes it permission for all three reasons', () => {
  for (const waitReason of ['permission', 'question', 'input']) {
    const table = mk(); table.apply(ev('wait', { waitReason }))
    assert.equal(one(table).status, 'permission', waitReason)
  }
})

test('idle is done for 60 seconds and then idle', () => {
  const table = mk(); table.apply(ev('idle'))
  assert.equal(one(table).status, 'done')
  t += DONE_MS - 1; assert.equal(one(table).status, 'done')
  t += 2; assert.equal(one(table).status, 'idle')
})

test('error is error for 30 seconds and then idle', () => {
  const table = mk(); table.apply(ev('error'))
  assert.equal(one(table).status, 'error')
  t += ERROR_MS + 1; assert.equal(one(table).status, 'idle')
})

test('sub_start adds a child agent and sub_end removes it', () => {
  const table = mk(); table.apply(ev('start'))
  table.apply(ev('sub_start', { aid: 'a1', parent: 's1' }))
  assert.equal(one(table, 'codex:s1/a1').parentId, 'codex:s1')
  table.apply(ev('sub_end', { aid: 'a1', parent: 's1' }))
  assert.equal(one(table, 'codex:s1/a1'), undefined)
  assert.ok(one(table))
})

test('sub_end without a sub_start is ignored', () => {
  const table = mk(); table.apply(ev('sub_end', { aid: 'zz', parent: 's1' }))
  assert.equal(table.size(), 0)
})

test('end removes the agent and all its children', () => {
  const table = mk(); table.apply(ev('start'))
  table.apply(ev('sub_start', { aid: 'a1', parent: 's1' })); table.apply(ev('sub_start', { aid: 'a2', parent: 's1' }))
  table.apply(ev('end'))
  assert.equal(table.size(), 0)
})

test('any event for an unknown id creates the agent', () => {
  const table = mk(); table.apply(ev('tool_start', { tool: 'Read' }))
  assert.equal(one(table).status, 'working')
})

test('tool_end before tool_start does not throw and leaves thinking', () => {
  const table = mk(); table.apply(ev('tool_end'))
  assert.equal(one(table).status, 'thinking')
})

test('events after end start a fresh agent, not a ghost with old state', () => {
  const table = mk(); table.apply(ev('tool_start', { tool: 'Bash' })); table.apply(ev('end'))
  table.apply(ev('prompt'))
  assert.equal(one(table).status, 'thinking'); assert.equal(one(table).tool, '')
})

test('an agent with no event for 15 minutes is dropped', () => {
  const table = mk(); table.apply(ev('start'))
  t += STALE_MS + 1
  assert.equal(table.sessions(t).length, 0)
  assert.equal(table.size(), 0)
})

test('over 64 agents the one with the oldest update goes', () => {
  const table = mk()
  for (let i = 0; i < MAX_AGENTS + 1; i++) { t += 1; table.apply(ev('start', { sid: 'n' + i })) }
  assert.equal(table.size(), MAX_AGENTS)
  assert.equal(one(table, 'codex:n0'), undefined)
  assert.ok(one(table, 'codex:n64'))
})

test('same sid from two vendors gives two agents', () => {
  const table = mk(); table.apply(ev('start')); table.apply(ev('start', { vendor: 'gemini' }))
  assert.equal(table.size(), 2)
})

test('project comes from projectOf(cwd), name is the project name', () => {
  const table = mk(); table.apply(ev('start', { cwd: '/w/repo/.claude/worktrees/x' }))
  const s = one(table)
  assert.equal(s.project, 'repo'); assert.equal(s.name, 'repo')
  assert.equal(s.model, null); assert.equal(s.tokens, 0); assert.equal(s.vendor, 'codex')
})

test('Claude events never create a session, only hints', () => {
  const table = mk()
  table.apply(ev('tool_start', { vendor: 'claude', tool: 'Bash' }))
  table.apply(ev('wait', { vendor: 'claude' }))
  assert.equal(table.size(), 0)
  assert.deepEqual(table.hints(t).get('s1'), { status: 'permission', at: t })
  for (const kind of ['tool_end', 'idle', 'prompt', 'end']) {
    table.apply(ev('wait', { vendor: 'claude' })); table.apply(ev(kind, { vendor: 'claude' }))
    assert.equal(table.hints(t).size, 0, kind)
  }
})

test('a Claude hint expires after 15 minutes', () => {
  const table = mk(); table.apply(ev('wait', { vendor: 'claude' }))
  t += STALE_MS + 1
  assert.equal(table.hints(t).size, 0)
})

test('a Claude permission hint overrides the transcript status until the tool ends', () => {
  const table = mk(); table.apply(ev('wait', { vendor: 'claude', sid: 'SID' }))
  const claude = [{ id: 'SID', status: 'working' }, { id: 'other', status: 'working' }, { id: 'idle1', status: 'idle' }]
  let merged = mergeSessions(claude, table.sessions(t), table.hints(t))
  assert.equal(merged.find((s) => s.id === 'SID').status, 'permission')
  assert.equal(merged.find((s) => s.id === 'other').status, 'working')
  table.apply(ev('tool_end', { vendor: 'claude', sid: 'SID' }))
  merged = mergeSessions(claude, table.sessions(t), table.hints(t))
  assert.equal(merged.find((s) => s.id === 'SID').status, 'working')
})

test('a hint does not change a Claude session that is idle', () => {
  const table = mk(); table.apply(ev('wait', { vendor: 'claude', sid: 'SID' }))
  const merged = mergeSessions([{ id: 'SID', status: 'idle' }], [], table.hints(t))
  assert.equal(merged[0].status, 'idle')
})

test('hook sessions come after the Claude ones', () => {
  const table = mk(); table.apply(ev('start'))
  const merged = mergeSessions([{ id: 'c1', status: 'idle' }], table.sessions(t), table.hints(t))
  assert.deepEqual(merged.map((s) => s.id), ['c1', 'codex:s1'])
})

test('the listener retries when the socket is busy and stops cleanly', async () => {
  const table = mk(); const logs = []; let calls = 0, closed = 0, onLine
  const listen = async (dir, cb) => { calls++; if (calls === 1) throw new Error('hook socket in use'); onLine = cb; return { close: async () => { closed++ } } }
  const translate = (l) => l
  const h = startHookListener({ dir: 'd', table, translate, listen, log: (m) => logs.push(m), retryMs: 5 })
  await new Promise((r) => setTimeout(r, 40))
  assert.equal(calls, 2); assert.match(logs[0], /in use/)
  onLine(ev('start')); assert.equal(table.size(), 1)
  await h.stop(); assert.equal(closed, 1)
})

test('tool_end and idle arriving 1 s after end create no row', () => {
  const table = mk(); table.apply(ev('start')); table.apply(ev('end'))
  t += 1000
  table.apply(ev('tool_end')); table.apply(ev('idle')); table.apply(ev('tool_start', { tool: 'Bash' }))
  assert.equal(table.size(), 0)
})

test('a late event for a child removed with its parent makes no row', () => {
  const table = mk(); table.apply(ev('start')); table.apply(ev('sub_start', { aid: 'a1', parent: 's1' }))
  table.apply(ev('end')); t += 1000
  table.apply(ev('tool_end', { aid: 'a1', parent: 's1' }))
  assert.equal(table.size(), 0)
})

test('prompt after end creates a fresh agent with no old state', () => {
  const table = mk(); table.apply(ev('tool_start', { tool: 'Bash' })); table.apply(ev('end'))
  t += 1000; table.apply(ev('prompt'))
  assert.equal(one(table).status, 'thinking'); assert.equal(one(table).tool, '')
})

test('after the tombstone expires an unknown id creates an agent again', () => {
  const table = mk(); table.apply(ev('start')); table.apply(ev('end'))
  t += TOMB_MS + 1; table.apply(ev('tool_end'))
  assert.equal(table.size(), 1)
})

test('a sub-agent at work keeps its silent parent from being swept', () => {
  const table = mk()
  table.apply(ev('tool_start', { tool: 'Task' }))
  for (let i = 0; i < 4; i++) {
    t += STALE_MS / 2
    table.apply(ev('tool_start', { aid: 'c1', tool: 'Bash' }))
  }
  assert.ok(one(table), 'the parent is still there after twice the stale time')
  assert.equal(one(table, 'codex:s1/c1').status, 'working')
  t += STALE_MS + 1
  assert.equal(table.sessions(t).length, 0, 'both go once everything is silent')
})
