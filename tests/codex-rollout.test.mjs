import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { rolloutEvents, ROLLOUT_RE } = require('../lib/codex-rollout.js')
const { createHookTable } = require('../lib/hooks/table.js')
const { readAppended } = require('../server.js')

const DIR = new URL('./fixtures/transcripts/codex/', import.meta.url).pathname
const SID = '00000000-0000-4000-8000-000000000001'
const FILE = path.join(DIR, `rollout-2026-01-01T00-00-00-${SID}.jsonl`)
const lines = (f) => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
const eventsOf = (f) => lines(f).flatMap((e) => rolloutEvents(e, f))

test('the rollout name pattern matches Codex file names only', () => {
  assert.ok(ROLLOUT_RE.test(path.basename(FILE)))
  assert.ok(!ROLLOUT_RE.test('notes.jsonl'))
  assert.ok(!ROLLOUT_RE.test('rollout-x.jsonl'))
})

test('a session with tool calls becomes start, prompt, tool starts and ends, then idle', () => {
  const evs = eventsOf(FILE)
  assert.deepEqual(evs.map((e) => e.kind + (e.tool ? ':' + e.tool : '')), [
    'start', 'start', 'prompt', 'tool_start:Bash', 'tool_end', 'tool_start:Edit', 'tool_end',
    'tool_start:mcp__hook', 'tool_end', 'tool_start:Other', 'tool_end', 'idle'])
  for (const e of evs) {
    assert.equal(e.vendor, 'codex'); assert.equal(e.sid, SID); assert.equal(e.aid, null); assert.equal(e.parent, null)
    assert.equal(e.source, 'transcript'); assert.equal(typeof e.ts, 'number')
  }
  assert.equal(evs[0].cwd, '/fake/work/proj'); assert.equal(evs[1].cwd, '/fake/work/proj') // session_meta and turn_context
})

test('an interrupted turn ends as idle', () => {
  const f = path.join(DIR, 'rollout-2026-01-01T00-00-00-00000000-0000-4000-8000-000000000002.jsonl')
  const evs = eventsOf(f)
  assert.equal(evs[evs.length - 1].kind, 'idle')
  assert.equal(evs[evs.length - 2].kind, 'tool_start')
})

test('unknown lines give no events and never throw', () => {
  for (const bad of [null, 1, 'x', {}, { type: 'event_msg' }, { timestamp: 'nope', type: 'session_meta', payload: {} },
    { timestamp: '2026-01-01T00:00:00Z', type: 'event_msg', payload: { type: 'brand_new' } },
    { timestamp: '2026-01-01T00:00:00Z', type: 'weird', payload: { type: 'x' } }]) {
    assert.deepEqual(rolloutEvents(bad, FILE), [])
  }
  assert.deepEqual(rolloutEvents(lines(FILE)[0], 'not-a-rollout.jsonl'), [])
})

test('no text of the rollout appears in any event', () => {
  const blob = JSON.stringify(eventsOf(FILE))
  for (const word of ['fake prompt', 'fake reply', 'fake output', 'fake patch', 'exec_command', 'apply_patch', 'write_stdin', 'fake_tool', 'fake_server']) {
    assert.ok(!blob.includes(word), word)
  }
})

test('a hook event for an agent makes the table ignore its transcript events', () => {
  let t = 10_000_000
  const table = createHookTable({ now: () => t })
  const base = { vendor: 'codex', sid: 's1', aid: null, parent: null, cwd: '/w/p' }
  table.apply({ ...base, ts: t, kind: 'prompt' })
  table.apply({ ...base, ts: t, kind: 'tool_start', tool: 'Bash', source: 'transcript' })
  assert.equal(table.sessions(t)[0].status, 'thinking')
  t += 14 * 60_000
  table.apply({ ...base, ts: t, kind: 'tool_start', tool: 'Edit', source: 'transcript' })
  assert.equal(table.sessions(t)[0].status, 'thinking')
  t += 2 * 60_000 // 16 min since the hook spoke
  table.apply({ ...base, ts: t, kind: 'tool_start', tool: 'Edit', source: 'transcript' })
  assert.equal(table.sessions(t)[0].tool, 'Edit')
})

test('transcript events alone show an agent, and old replayed ones are dropped', () => {
  let t = 10_000_000
  const table = createHookTable({ now: () => t })
  const base = { vendor: 'codex', sid: 's2', aid: null, parent: null, cwd: '/w/p', source: 'transcript' }
  table.apply({ ...base, ts: t - 3_600_000, kind: 'tool_start', tool: 'Bash' })
  assert.equal(table.size(), 0)
  table.apply({ ...base, ts: t - 1000, kind: 'tool_start', tool: 'Bash' })
  assert.equal(table.sessions(t)[0].status, 'working')
})

test('a file over the cap is read from its tail only (readAppended with an offset)', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rollout-')), 'big.jsonl')
  const all = lines(FILE).map((l) => JSON.stringify(l))
  fs.writeFileSync(f, all.join('\n') + '\n')
  const size = fs.statSync(f).size
  const st = { offset: size - Buffer.byteLength(all[all.length - 1]) - 1 - 5, restBuf: null } // lands inside the next-to-last line
  const got = []
  readAppended(f, st, size, (l) => got.push(l))
  assert.equal(got.length, 2) // the cut line (scan skips it, it does not parse) and the last whole one
  assert.throws(() => JSON.parse(got[0]))
  assert.equal(JSON.parse(got[1]).payload.type, 'task_complete')
})

test('scan reads Codex rollouts from $CODEX_HOME/sessions and skips old files (child process, temp home)', () => {
  const { execFileSync } = require('node:child_process')
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-home-'))
  try {
    const day = path.join(home, '.codex', 'sessions', '2026', '01', '01')
    fs.mkdirSync(day, { recursive: true })
    fs.mkdirSync(path.join(home, 'claude-projects'))
    const name = (n) => `rollout-2026-01-01T00-00-00-00000000-0000-4000-8000-00000000000${n}.jsonl`
    const now = new Date().toISOString()
    const body = lines(FILE).map((l) => JSON.stringify({ ...l, timestamp: now })).join('\n') + '\n'
    fs.writeFileSync(path.join(day, name(1)), body)
    fs.writeFileSync(path.join(day, name(2)), body)
    const old = new Date(Date.now() - 24 * 3_600_000)
    fs.utimesSync(path.join(day, name(2)), old, old)
    // a later turn of a session whose session_meta is long gone still knows its project
    const out = execFileSync(process.execPath, ['-e', `
      const s = require(${JSON.stringify(path.join(import.meta.dirname, '..', 'server.js'))})
      s.scan(); console.log(JSON.stringify(s.hookTable.sessions().map(x => [x.id, x.project])))`],
    { env: { ...process.env, HOME: home, CLAUDE_DIR: path.join(home, 'claude-projects'), CODEX_HOME: '' }, encoding: 'utf8' })
    const rows = JSON.parse(out.trim().split('\n').pop())
    assert.deepEqual(rows, [['codex:00000000-0000-4000-8000-000000000001', 'proj']])
  } finally { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 }) }
})

test('a turn_context line gives the agent its project when session_meta is old', () => {
  let t = 10_000_000
  const table = createHookTable({ now: () => t })
  const f = FILE
  const ctx = lines(f).find((l) => l.type === 'turn_context')
  const meta = { ...lines(f)[0], timestamp: new Date(t - 3_600_000).toISOString() }
  for (const l of [meta, { ...ctx, timestamp: new Date(t - 1000).toISOString() }]) for (const e of rolloutEvents(l, f)) table.apply(e)
  assert.equal(table.sessions(t)[0].project, 'proj')
})
