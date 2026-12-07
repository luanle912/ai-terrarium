import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { translate, TOOL_NAMES, EVENTS } = require('../lib/hooks/translate.js')
const { pick } = require('../hook/terrarium-hook.js')
const { kindOf } = require('../lib/public-view.js')

const dir = path.join(import.meta.dirname, 'fixtures/hooks')
const fixture = (vendor, name, patch = {}) =>
  ({ ...JSON.parse(fs.readFileSync(path.join(dir, vendor, name + '.json'), 'utf8')), ...patch })
// payload -> hook line -> HookEvent, the whole chain
const run = (vendor, name, patch) => translate(pick(vendor, fixture(vendor, name, patch)))
const shape = (e) => e && { kind: e.kind, waitReason: e.waitReason }

test('the event tables list every event of the plan', () => {
  assert.equal(Object.keys(EVENTS.claude).length, 11)
  assert.equal(Object.keys(EVENTS.codex).length, 10)
  assert.ok(TOOL_NAMES.has('mcp__hook') && TOOL_NAMES.has('Other'))
})

for (const v of ['claude', 'codex']) {
  test(`${v} start, prompt, tool start, tool end, stop, sub-agent and end events`, () => {
    assert.equal(run(v, 'SessionStart').kind, 'start')
    assert.equal(run(v, 'UserPromptSubmit').kind, 'prompt')
    assert.equal(run(v, 'PreToolUse').kind, 'tool_start')
    assert.equal(run(v, 'PostToolUse').kind, 'tool_end')
    assert.equal(run(v, 'Stop').kind, 'idle')
    assert.equal(run(v, 'SubagentStart').kind, 'sub_start')
    assert.equal(run(v, 'SubagentStop').kind, 'sub_end')
    assert.equal(run(v, 'SessionEnd').kind, 'end')
  })
  test(`${v} PermissionRequest waits for permission`, () => {
    assert.deepEqual(shape(run(v, 'PermissionRequest')), { kind: 'wait', waitReason: 'permission' })
  })
}

test('Claude PostToolUseFailure is a tool end', () => {
  assert.equal(run('claude', 'PostToolUse', { hook_event_name: 'PostToolUseFailure' }).kind, 'tool_end')
})

test('Claude StopFailure is an error', () => {
  assert.equal(run('claude', 'Stop', { hook_event_name: 'StopFailure' }).kind, 'error')
})

test('Claude Notification maps by its type', () => {
  assert.deepEqual(shape(run('claude', 'Notification')), { kind: 'wait', waitReason: 'permission' })
  const n = (t) => shape(run('claude', 'Notification', { notification_type: t }))
  assert.deepEqual(n('elicitation_dialog'), { kind: 'wait', waitReason: 'question' })
  assert.deepEqual(n('agent_needs_input'), { kind: 'wait', waitReason: 'question' })
  assert.deepEqual(n('idle_prompt'), { kind: 'idle', waitReason: undefined })
  assert.equal(n('something_else'), null)
})

test('Codex Interrupt is idle', () => {
  assert.equal(run('codex', 'Stop', { hook_event_name: 'Interrupt' }).kind, 'idle')
})

test('Codex has no Notification, StopFailure or PostToolUseFailure', () => {
  for (const ev of ['Notification', 'StopFailure', 'PostToolUseFailure']) {
    assert.equal(run('codex', 'Stop', { hook_event_name: ev }), null)
  }
})

test('Claude SubagentStop with an empty agent type is dropped', () => {
  assert.equal(run('claude', 'SubagentStop', { agent_type: '' }), null)
  assert.equal(run('claude', 'SubagentStart', { agent_type: undefined }), null)
})

test('an event with aid set and kind tool_start belongs to the sub-agent', () => {
  const e = run('claude', 'PreToolUse', { agent_id: 'a1b2', agent_type: 'general-purpose' })
  assert.equal(e.kind, 'tool_start')
  assert.equal(e.aid, 'a1b2')
  assert.equal(e.parent, e.sid)
  const top = run('claude', 'PreToolUse')
  assert.equal(top.aid, null)
  assert.equal(top.parent, null)
  assert.equal(translate({ v: 1, vendor: 'claude', ev: 'Stop', sid: 's', ts: 1 }).cwd, null)
  assert.equal('atype' in top, false)
})

test('unknown ev returns null; unknown tool becomes Other; mcp__x__y becomes mcp__hook', () => {
  assert.equal(run('claude', 'Stop', { hook_event_name: 'Brand_new' }), null)
  assert.equal(translate({ v: 1, vendor: 'gemini', ev: 'Stop', sid: 's', ts: 1 }), null)
  assert.equal(translate(null), null)
  assert.equal(run('claude', 'PreToolUse', { tool_name: 'Frobnicate' }).tool, 'Other')
  assert.equal(run('claude', 'PreToolUse', { tool_name: 'mcp__x__y' }).tool, 'mcp__hook')
})

test('the raw tool name never appears in the HookEvent', () => {
  for (const [vendor, raw] of [['claude', 'Frobnicate'], ['claude', 'mcp__secret_server__do'], ['claude', 'MultiEdit'], ['codex', 'exec_command']]) {
    const e = run(vendor, 'PreToolUse', { tool_name: raw })
    assert.ok(TOOL_NAMES.has(e.tool), raw)
    assert.ok(!JSON.stringify(e).includes(raw), raw)
  }
})

test('Claude tool names group into the standard names', () => {
  const t = (name) => run('claude', 'PreToolUse', { tool_name: name }).tool
  assert.equal(t('Bash'), 'Bash')
  for (const n of ['Edit', 'Write', 'MultiEdit', 'NotebookEdit']) assert.equal(t(n), 'Edit')
  assert.equal(t('Read'), 'Read')
  for (const n of ['Grep', 'Glob']) assert.equal(t(n), 'Grep')
  for (const n of ['WebFetch', 'WebSearch']) assert.equal(t(n), 'WebFetch')
  for (const n of ['Task', 'Agent']) assert.equal(t(n), 'Task')
})

test('Codex tool names group into the standard names', () => {
  const t = (name) => run('codex', 'PreToolUse', { tool_name: name }).tool
  for (const n of ['Bash', 'shell', 'local_shell', 'exec_command']) assert.equal(t(n), 'Bash')
  assert.equal(t('apply_patch'), 'Edit')
  for (const n of ['read_file', 'view_image']) assert.equal(t(n), 'Read')
  assert.equal(t('web_search'), 'WebFetch')
  assert.equal(t('Grep'), 'Other')
  assert.equal(t('Task'), 'Other')
})

test('kindOf gives the v1 kinds (shell, edit, read, search, web, subagent, mcp) for the standard names, else other', () => {
  const k = (n) => kindOf(translate({ v: 1, vendor: 'claude', ev: 'PreToolUse', sid: 's', ts: 1, tool: n }).tool)
  assert.equal(k('Bash'), 'shell')
  assert.equal(k('Write'), 'edit')
  assert.equal(k('Read'), 'read')
  assert.equal(k('Glob'), 'search')
  assert.equal(k('WebSearch'), 'web')
  assert.equal(k('Agent'), 'subagent')
  assert.equal(k('mcp__a__b'), 'mcp')
  assert.equal(k('Nope'), 'other')
  assert.equal(kindOf(translate({ v: 1, vendor: 'claude', ev: 'Stop', sid: 's', ts: 1 }).tool), 'other')
})

test('the real Claude subagent tool name Agent is a Task', () => {
  assert.equal(run('claude', 'PreToolUse', { tool_name: 'Agent' }).tool, 'Task')
})
