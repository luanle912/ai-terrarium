import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { VENDORS } = require('../lib/hooks/vendors.js')
const { hookCommand, isOurs, planJson, applyPlan } = require('../lib/hooks/install.js')

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'thv-'))
const clone = (o) => JSON.parse(JSON.stringify(o))
const cmd = (vendor, node = '/abs/node') =>
  hookCommand({ node, hook: '/home/u/.claude-terrarium/bin/terrarium-hook.js', vendor })
const TOOL_EVENTS = { claude: ['PreToolUse', 'PostToolUse', 'PostToolUseFailure'], codex: ['PreToolUse', 'PostToolUse'], gemini: [] }
const ours = (obj, ev) => (obj.hooks[ev] || []).flatMap((g) => g.hooks).filter((h) => isOurs(h.command))
const userHooks = () => ({
  hooks: {
    PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: '/usr/local/bin/guard.sh' }] }],
    Stop: [{ hooks: [{ type: 'command', command: 'say done', timeout: 5 }] }],
    CustomEvent: [{ hooks: [{ type: 'command', command: 'x' }] }],
  },
})

test('the vendors describe their config files, events and sync-only events', () => {
  assert.deepEqual(Object.keys(VENDORS), ['claude', 'codex', 'gemini', 'opencode'])
  const { claude, codex } = VENDORS
  assert.equal(claude.id, 'claude')
  assert.equal(codex.id, 'codex')
  assert.equal(claude.configFile('/h'), path.join('/h', '.claude', 'settings.json'))
  assert.equal(codex.configFile('/h'), path.join('/h', '.codex', 'hooks.json'))
  assert.deepEqual(claude.events, ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse',
    'PostToolUseFailure', 'PermissionRequest', 'Notification', 'SubagentStart', 'SubagentStop', 'Stop',
    'StopFailure', 'SessionEnd'])
  assert.deepEqual(claude.syncOnly, ['SessionEnd'])
  assert.deepEqual(codex.events, ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse',
    'PermissionRequest', 'SubagentStart', 'SubagentStop', 'Stop', 'Interrupt', 'SessionEnd'])
  assert.deepEqual(codex.syncOnly, ['SessionEnd', 'Interrupt'])
  assert.equal(codex.note, 'Run /hooks in Codex and approve the Terrarium entries.')
  assert.equal(claude.note, undefined)
  for (const v of [claude, codex]) assert.equal(typeof v.label, 'string')
})

test('detect is true only when the vendor config directory exists', () => {
  const home = tmp()
  assert.equal(VENDORS.claude.detect(home), false)
  assert.equal(VENDORS.codex.detect(home), false)
  fs.mkdirSync(path.join(home, '.codex'))
  assert.equal(VENDORS.codex.detect(home), true)
  assert.equal(VENDORS.claude.detect(home), false)
  fs.writeFileSync(path.join(home, '.claude'), 'not a dir')
  assert.equal(VENDORS.claude.detect(home), false)
})

for (const v of Object.values(VENDORS).filter((x) => x.kind !== 'file')) {
  test(`${v.id}: add puts one entry per event and keeps every existing user hook untouched`, () => {
    const before = userHooks()
    const after = v.add(clone(before), cmd(v.id))
    for (const ev of v.events) assert.equal(ours(after, ev).length, 1, ev)
    for (const [ev, list] of Object.entries(before.hooks)) {
      assert.deepEqual(after.hooks[ev].slice(0, list.length), list, ev + ' keeps the user groups first, as they were')
    }
    if (v.id !== 'gemini') {
      assert.deepEqual(v.add({}, cmd(v.id)).hooks.PreToolUse,
        [{ matcher: '*', hooks: [{ type: 'command', command: cmd(v.id), async: true }] }])
    }
  })

  test(`${v.id}: add twice leaves exactly one of our entries per event`, () => {
    const once = v.add(userHooks(), cmd(v.id))
    const twice = v.add(clone(once), cmd(v.id))
    assert.deepEqual(twice, once)
  })

  test(`${v.id}: add after the node path changed replaces our entry instead of adding a second`, () => {
    if (v.id === 'gemini') return // these two use Stop; tests/hooks-gemini.test.mjs covers the same for Gemini
    const old = v.add(userHooks(), cmd(v.id, '/old/node'))
    old.hooks.Stop.push({ hooks: [{ type: 'command', command: 'added later by the user' }] })
    const now = v.add(clone(old), cmd(v.id, '/new/node'))
    for (const ev of v.events) {
      const mine = ours(now, ev)
      assert.equal(mine.length, 1, ev)
      assert.equal(mine[0].command, cmd(v.id, '/new/node'))
    }
    assert.equal(now.hooks.Stop.length, 3)
    assert.ok(isOurs(now.hooks.Stop[1].hooks[0].command), 'our entry stays where it was')
    assert.equal(now.hooks.Stop[2].hooks[0].command, 'added later by the user')
  })

  test(`${v.id}: remove deletes only entries where isOurs(command), and drops arrays and keys it emptied`, () => {
    if (v.id === 'gemini') return // these two use Stop; tests/hooks-gemini.test.mjs covers the same for Gemini
    const mixed = v.add(userHooks(), cmd(v.id))
    // a user hook sharing a group with ours keeps its group
    mixed.hooks.Stop[1].hooks.unshift({ type: 'command', command: 'mine too' })
    const out = v.remove(clone(mixed))
    const want = userHooks()
    want.hooks.Stop.push({ hooks: [{ type: 'command', command: 'mine too' }] })
    assert.deepEqual(out, want)
    assert.deepEqual(v.remove(v.add({ model: 'x' }, cmd(v.id))), { model: 'x' })
    assert.deepEqual(v.remove({ a: 1 }), { a: 1 })
  })

  test(`${v.id}: SessionEnd has no async flag; tool events carry matcher "*"; others have no matcher`, () => {
    const obj = v.add({}, cmd(v.id))
    assert.deepEqual(Object.keys(obj.hooks), v.events)
    for (const ev of v.events) {
      assert.equal(obj.hooks[ev].length, 1)
      const [group] = obj.hooks[ev]
      const [h] = group.hooks
      assert.equal(group.hooks.length, 1)
      assert.equal(h.type, 'command')
      assert.equal(h.command, cmd(v.id))
      if (v.syncOnly.includes(ev)) assert.equal('async' in h, false, ev)
      else assert.equal(h.async, true, ev)
      if (v.id === 'gemini') assert.equal(group.matcher, '*', ev)
      else if (TOOL_EVENTS[v.id].includes(ev)) assert.equal(group.matcher, '*', ev)
      else assert.equal('matcher' in group, false, ev)
    }
    assert.equal('async' in obj.hooks.SessionEnd[0].hooks[0], false)
  })

  test(`${v.id}: a settings file with other top-level keys keeps them byte-for-byte in order`, () => {
    const file = path.join(tmp(), 'settings.json')
    const orig = { model: 'opus', env: { A: '1', B: 'two' }, permissions: { allow: ['Bash(ls)'] }, z: [1, 2] }
    const text = JSON.stringify(orig, null, 2) + '\n'
    fs.writeFileSync(file, text)
    const plan = planJson(file, (o) => v.add(o, cmd(v.id)))
    assert.equal(plan.changed, true)
    applyPlan(plan)
    const got = JSON.parse(fs.readFileSync(file, 'utf8'))
    assert.deepEqual(Object.keys(got), [...Object.keys(orig), 'hooks'])
    const { hooks, ...rest } = got
    assert.equal(JSON.stringify(rest, null, 2) + '\n', text)
    assert.ok(hooks)
    const back = planJson(file, (o) => v.remove(o))
    assert.equal(back.after, text)
  })

  test(`${v.id}: add and remove refuse a hooks value that is not an object of arrays`, () => {
    assert.throws(() => v.add({ hooks: [] }, cmd(v.id)), /hooks/)
    assert.throws(() => v.add({ hooks: { Stop: {} } }, cmd(v.id)), /Stop/)
    assert.throws(() => v.remove({ hooks: 'x' }), /hooks/)
  })
}
