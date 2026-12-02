'use strict'
// Codex agents seen through their rollout files (~/.codex/sessions/YYYY/MM/DD/rollout-<time>-<uuid>.jsonl), used until
// the user has approved our hooks in Codex. One parsed line in, HookEvents out (see lib/hooks/translate.js for the
// shape). Only line types and tool names are read: no text field of the rollout ever reaches an event.

const { standardTool } = require('./hooks/translate.js')

const ROLLOUT_RE = /^rollout-\d{4}-\d{2}-\d{2}T[\d-]+-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jsonl$/

// payload.type of a response_item that starts a tool call, and of the ones that finish it
const TOOL_START = new Set(['function_call', 'custom_tool_call'])
const TOOL_END = new Set(['function_call_output', 'custom_tool_call_output', 'mcp_tool_call_end'])

function sidOf(file) {
  const m = ROLLOUT_RE.exec(String(file).split(/[\\/]/).pop())
  return m ? m[1] : null
}

function rolloutEvents(entry, file) {
  const sid = sidOf(file)
  if (!sid || !entry || typeof entry !== 'object') return []
  const p = entry.payload
  if (!p || typeof p !== 'object') return []
  const ts = Date.parse(entry.timestamp)
  if (!Number.isFinite(ts)) return []
  const cwd = typeof p.cwd === 'string' && p.cwd ? p.cwd : null
  const ev = (kind, extra) => [{ vendor: 'codex', sid, aid: null, parent: null, cwd, ts, kind, ...extra, source: 'transcript' }]

  // turn_context repeats cwd on every turn, so an agent whose session_meta was missed (old file, tail read, swept while
  // idle) still gets its project; it comes just before the turn's prompt, which moves the status on
  if (entry.type === 'session_meta' || entry.type === 'turn_context') return ev('start')
  if (entry.type === 'response_item' && TOOL_START.has(p.type)) {
    const mcp = typeof p.namespace === 'string' && p.namespace.startsWith('mcp__')
    return ev('tool_start', { tool: mcp ? 'mcp__hook' : standardTool('codex', p.name) || 'Other' })
  }
  if (entry.type === 'response_item' && TOOL_END.has(p.type)) return ev('tool_end')
  if (entry.type !== 'event_msg') return []
  switch (p.type) {
    case 'user_message': return ev('prompt')
    case 'mcp_tool_call_end': return ev('tool_end')
    case 'task_complete': case 'turn_aborted': return ev('idle')
    default: return []
  }
}

module.exports = { rolloutEvents, ROLLOUT_RE, sidOf }
