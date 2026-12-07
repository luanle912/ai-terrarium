'use strict'
// The in-RAM table of agents seen through hooks (HookEvent, see translate.js), merged into the local snapshot.
// Claude sessions never become rows here (they come from transcripts); for them only a short-lived hint is kept.

const { projectOf } = require('../status.js')

const DONE_MS = 60_000
const ERROR_MS = 30_000
const STALE_MS = 15 * 60_000
const MAX_AGENTS = 64
const TOMB_MS = 30_000

function createHookTable({ now = Date.now } = {}) {
  const agents = new Map()
  const hintMap = new Map()
  const hookSeen = new Map() // id -> when a hook (not a transcript) last spoke for it: the hook wins for STALE_MS
  const tombs = new Map() // id -> when it was removed by end / sub_end: a late event must not bring it back

  const idOf = (ev) => ev.vendor + ':' + ev.sid + (ev.aid ? '/' + ev.aid : '')

  function sweep(t) {
    for (const [id, a] of agents) if (t - a.updatedAt > STALE_MS) agents.delete(id)
    for (const [id, at] of tombs) if (t - at > TOMB_MS) tombs.delete(id)
    for (const [id, at] of hookSeen) if (t - at > STALE_MS) hookSeen.delete(id)
    for (const [id, h] of hintMap) if (t - h.at > STALE_MS) hintMap.delete(id)
  }

  function ensure(ev, t) {
    const id = idOf(ev)
    let a = agents.get(id)
    if (!a) {
      const parentId = ev.aid ? ev.vendor + ':' + ev.sid : null
      const cwd = ev.cwd || (parentId && agents.get(parentId) ? agents.get(parentId).cwd : null)
      a = { id, parentId, vendor: ev.vendor, cwd, status: 'idle', tool: '', at: t, updatedAt: t }
      agents.set(id, a)
      while (agents.size > MAX_AGENTS) {
        let oldest = null
        for (const x of agents.values()) if (x !== a && (!oldest || x.updatedAt < oldest.updatedAt)) oldest = x
        agents.delete(oldest.id)
      }
    }
    if (ev.cwd) a.cwd = ev.cwd
    a.updatedAt = t
    // a sub-agent at work keeps its parent alive: the parent may be silent while it waits, and sessions() hides a
    // child whose parent was swept
    const parent = a.parentId && agents.get(a.parentId)
    if (parent) parent.updatedAt = t
    return a
  }

  function applyClaude(ev, t) {
    if (ev.kind === 'wait') hintMap.set(ev.sid, { status: 'permission', at: t })
    else if (['tool_end', 'idle', 'prompt', 'end'].includes(ev.kind)) hintMap.delete(ev.sid)
  }

  function remove(id, t) {
    const gone = [id]
    for (const [k, a] of agents) if (a.parentId === id) gone.push(k)
    for (const k of gone) {
      agents.delete(k)
      tombs.delete(k) // re-insert so the oldest entry is first
      tombs.set(k, t)
    }
    while (tombs.size > 4 * MAX_AGENTS) tombs.delete(tombs.keys().next().value)
  }

  function apply(ev) {
    const t = now()
    sweep(t)
    if (ev.vendor === 'claude') return applyClaude(ev, t)
    const id = idOf(ev)
    if (ev.source === 'transcript') {
      // rollout events replay old lines too: only recent ones count, and never over an agent a hook is speaking for
      if (t - ev.ts > STALE_MS || hookSeen.has(id)) return
    } else hookSeen.set(id, t)
    if (ev.kind === 'end' || ev.kind === 'sub_end') return agents.has(id) || ev.kind === 'end' ? remove(id, t) : undefined
    if (tombs.has(id)) {
      if (ev.kind !== 'start' && ev.kind !== 'prompt') return
      tombs.delete(id)
    }
    const a = ensure(ev, t)
    const set = (status, tool = '') => { a.status = status; a.tool = tool; a.at = t }
    switch (ev.kind) {
      case 'start': set('idle'); break
      case 'prompt': set('thinking'); break
      case 'tool_start': set('working', ev.tool || 'Other'); break
      case 'tool_end': set('thinking'); break
      case 'wait': set('permission'); break
      case 'idle': set('done'); break
      case 'error': set('error'); break
      default: break // sub_start: the row now exists
    }
  }

  function statusOf(a, t) {
    if (a.status === 'done' && t - a.at > DONE_MS) return 'idle'
    if (a.status === 'error' && t - a.at > ERROR_MS) return 'idle'
    return a.status
  }

  function sessions(t = now()) {
    sweep(t)
    return [...agents.values()].filter((a) => !a.parentId || agents.has(a.parentId)).map((a) => {
      const project = projectOf(a.cwd)
      return {
        id: a.id, parentId: a.parentId, name: project || a.vendor, project, cwd: a.cwd, model: null, tokens: 0,
        status: statusOf(a, t), tool: a.tool, detail: '', talkingTo: '', recent: [], updatedAt: a.updatedAt, vendor: a.vendor,
      }
    })
  }

  function hints(t = now()) {
    sweep(t)
    return new Map(hintMap)
  }

  return { apply, sessions, hints, size: () => agents.size }
}

// Claude sessions first, hint applied where the transcript says working/thinking, then the hook agents.
function mergeSessions(claude, hook, hints) {
  const base = claude.map((s) => {
    const h = hints && hints.get(s.id)
    return h && (s.status === 'working' || s.status === 'thinking') ? { ...s, status: h.status } : s
  })
  return base.concat(hook)
}

// Starts the hook socket and keeps trying every retryMs if it cannot (another live server, bad dir). Never throws.
function startHookListener({ dir, table, translate, listen, log = () => {}, retryMs = 10_000 }) {
  let handle = null, timer = null, stopped = false
  const attempt = async () => {
    timer = null
    try {
      const h = await listen(dir, (line) => { const ev = translate(line); if (ev) table.apply(ev) }, { log })
      if (stopped) { await h.close(); return }
      handle = h
    } catch (e) {
      log('hook socket: ' + e.message + '; retrying in ' + retryMs + ' ms')
      if (!stopped) { timer = setTimeout(attempt, retryMs); timer.unref() }
    }
  }
  attempt()
  return {
    stop: async () => {
      stopped = true
      if (timer) clearTimeout(timer)
      if (handle) await handle.close()
    },
  }
}

module.exports = { createHookTable, mergeSessions, startHookListener, DONE_MS, ERROR_MS, STALE_MS, MAX_AGENTS, TOMB_MS }
