'use strict'
// What each agent vendor needs from us: where its hook config lives, which events we listen to, and how to add
// or take out our entries. Claude Code (~/.claude/settings.json), Codex (~/.codex/hooks.json) and Gemini CLI
// (~/.gemini/settings.json) use the same nesting: { hooks: { <Event>: [ { matcher?, hooks: [ { type: 'command',
// command, async? } ] } ] } }. Gemini has no async flag; its handlers carry a name and a timeout in milliseconds.
// add/remove only ever touch handlers whose command isOurs(); every other group, handler and key is kept as is.

const fs = require('fs')
const path = require('path')
const { isOurs } = require('./install.js')

const isDir = (p) => { try { return fs.statSync(p).isDirectory() } catch { return false } }
const isOurHandler = (h) => !!h && typeof h === 'object' && isOurs(h.command)
const isGroup = (g) => !!g && typeof g === 'object' && Array.isArray(g.hooks)

// obj.hooks as an object of arrays, or throws: we never guess at a shape we do not know.
function hooksOf(obj, file) {
  const hooks = obj.hooks
  if (hooks === undefined) return null
  if (!hooks || typeof hooks !== 'object' || Array.isArray(hooks)) {
    throw new Error('"hooks" in ' + file + ' is not an object; edit it by hand')
  }
  for (const [ev, list] of Object.entries(hooks)) {
    if (!Array.isArray(list)) throw new Error('"hooks.' + ev + '" in ' + file + ' is not an array; edit it by hand')
  }
  return hooks
}

// The list without our handlers; groups we emptied are dropped. `fresh`, when given, takes the place of the
// first group we had a handler in (or goes last), so re-adding does not move our entry.
function sweep(list, fresh) {
  const out = []
  let placed = !fresh
  for (const g of list) {
    if (!isGroup(g) || !g.hooks.some(isOurHandler)) { out.push(g); continue }
    const rest = g.hooks.filter((h) => !isOurHandler(h))
    if (rest.length) out.push({ ...g, hooks: rest })
    if (!placed) { out.push(fresh); placed = true }
  }
  if (!placed) out.push(fresh)
  return out
}

// envDir names an env var that moves the vendor's whole config dir (Codex reads $CODEX_HOME when set).
function makeVendor({ id, label, dir, envDir, file, events, syncOnly, matched, note, handlerExtra }) {
  const base = (home, env) => (envDir && env && env[envDir] ? path.resolve(env[envDir]) : path.join(home, dir))
  const configFile = (home, env) => path.join(base(home, env), file)
  const where = '~/' + dir + '/' + file
  const group = (ev, command) => {
    const handler = { ...handlerExtra, type: 'command', command }
    if (!handlerExtra && !syncOnly.includes(ev)) handler.async = true
    return matched.includes(ev) ? { matcher: '*', hooks: [handler] } : { hooks: [handler] }
  }
  function add(obj, command) {
    const hooks = hooksOf(obj, where) || (obj.hooks = {})
    for (const ev of events) hooks[ev] = sweep(hooks[ev] || [], group(ev, command))
    return obj
  }
  function remove(obj) {
    const hooks = hooksOf(obj, where)
    if (!hooks) return obj
    for (const [ev, list] of Object.entries(hooks)) {
      if (!list.some((g) => isGroup(g) && g.hooks.some(isOurHandler))) continue
      const kept = sweep(list, null)
      if (kept.length) hooks[ev] = kept; else delete hooks[ev]
    }
    if (!Object.keys(hooks).length) delete obj.hooks
    return obj
  }
  const v = { id, label, detect: (home, env) => isDir(base(home, env)), configFile, events, syncOnly, add, remove }
  if (note) v.note = note
  return v
}

// OpenCode takes plugins from ~/.config/opencode/plugins/*.js. There is no JSON to edit: we copy one file
// (kind 'file'); `events` is just the single "file in place" check the CLI counts.
const OPENCODE_DIR = path.join('.config', 'opencode')
const opencode = {
  id: 'opencode', label: 'OpenCode', kind: 'file', source: path.join('hook', 'opencode-plugin.js'),
  detect: (home) => isDir(path.join(home, OPENCODE_DIR)),
  configFile: (home) => path.join(home, OPENCODE_DIR, 'plugins', 'terrarium.js'),
  events: ['plugin'], syncOnly: [],
}

const VENDORS = {
  claude: makeVendor({
    id: 'claude', label: 'Claude Code', dir: '.claude', file: 'settings.json',
    events: ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure',
      'PermissionRequest', 'Notification', 'SubagentStart', 'SubagentStop', 'Stop', 'StopFailure', 'SessionEnd'],
    syncOnly: ['SessionEnd'],
    matched: ['PreToolUse', 'PostToolUse', 'PostToolUseFailure'],
  }),
  codex: makeVendor({
    id: 'codex', label: 'Codex', dir: '.codex', envDir: 'CODEX_HOME', file: 'hooks.json',
    events: ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PermissionRequest',
      'SubagentStart', 'SubagentStop', 'Stop', 'Interrupt', 'SessionEnd'],
    syncOnly: ['SessionEnd', 'Interrupt'],
    matched: ['PreToolUse', 'PostToolUse'],
    note: 'Run /hooks in Codex and approve the Terrarium entries.',
  }),
  // Gemini CLI 0.40.1, from its docs (not captured). It needs a JSON answer on stdout, so every call is synchronous
  // and the hook program prints {}. timeout is in milliseconds. A matcher on a lifecycle event is an exact string;
  // '*' matches all. Antigravity CLI, which replaced Gemini CLI for many users, is not supported: its hooks are
  // unverified.
  gemini: makeVendor({
    id: 'gemini', label: 'Gemini CLI', dir: '.gemini', file: 'settings.json',
    events: ['SessionStart', 'BeforeAgent', 'BeforeTool', 'AfterTool', 'Notification', 'AfterAgent', 'SessionEnd'],
    syncOnly: ['SessionStart', 'BeforeAgent', 'BeforeTool', 'AfterTool', 'Notification', 'AfterAgent', 'SessionEnd'],
    matched: ['SessionStart', 'BeforeAgent', 'BeforeTool', 'AfterTool', 'Notification', 'AfterAgent', 'SessionEnd'],
    handlerExtra: { name: 'terrarium', timeout: 5000 },
  }),
  opencode,
}

module.exports = { VENDORS }
