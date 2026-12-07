'use strict'
// publicView: the only code path that decides what leaves this machine (packet v1, spec C5).
//   createPublicView(deviceSecret, accountSecret, {repoIds?}) -> view(snapshot, seq = 0)
//     -> {v: 1, seq, vendors, agents: [{key, parent, state, toolKind, waitReason, room}]}
//   key  = HMAC-SHA256(deviceSecret, vendor + '|' + sessionId) for a session, vendor + '|' + parentId + '|' + id for a
//     sub-agent (spec A2.3), first 16 hex; vendor = session.vendor, else 'claude'
//   room = HMAC-SHA256(accountSecret, repoId(session.cwd)), first 16 hex (null without a cwd)
//   repoId(cwd): the normalised `origin` url of the repo cwd is in (worktrees and subfolders lead to the main repo), else
//     the repo's folder name, else cwd's own folder name. Reads only `.git` (file or folder), the `gitdir:` pointer it
//     holds and `<git dir>/config`; never sent or logged, only its HMAC is. createRepoIds caches it per cwd for 60 s.
// Every output object is BUILT from an allowlist; nothing is copied and then deleted. No name, path, tool, model or
// session id leaves: only the HMACs and the enums below.
const crypto = require('crypto'), fs = require('fs'), path = require('path')

const MAX_AGENTS = 32
const KINDS = ['read', 'edit', 'shell', 'search', 'web', 'mcp', 'subagent', 'other']
const VENDORS = ['claude', 'codex', 'opencode', 'gemini', 'antigravity'] // as hub/packet.js knows them
const HEX64 = /^[0-9a-f]{64}$/i
const REPO_TTL_MS = 60_000
const REPO_CACHE_MAX = 512
const MAX_DEPTH = 64
const GIT_FILE_MAX = 4096
const GIT_CONFIG_MAX = 256 * 1024

const KIND_BY_TOOL = {
  Bash: 'shell', BashOutput: 'shell', KillShell: 'shell',
  Edit: 'edit', Write: 'edit', MultiEdit: 'edit', NotebookEdit: 'edit',
  Read: 'read', LS: 'read',
  Grep: 'search', Glob: 'search',
  WebFetch: 'web', WebSearch: 'web',
  Agent: 'subagent', Task: 'subagent', SendMessage: 'subagent',
}

function kindOf(tool) {
  if (typeof tool !== 'string' || !tool) return 'other'
  if (tool.startsWith('mcp__')) return 'mcp'
  return Object.prototype.hasOwnProperty.call(KIND_BY_TOOL, tool) ? KIND_BY_TOOL[tool] : 'other'
}

// The local status (lib/status.js) as the packet's state, toolKind and waitReason. A local 'waiting' is a wait on
// another agent (a pending Task/Agent, busy sub-agents, a SendMessage target), never on the human: it leaves as a
// sub-agent tool call, so the hub shows it at work; only 'permission' is waiting_human (QA H-02).
function stateOf(s) {
  switch (s.status) {
    case 'working': return ['tool', kindOf(s.tool), null]
    case 'permission': return ['waiting_human', null, 'permission']
    case 'waiting': return ['tool', 'subagent', null]
    case 'thinking': case 'talking': case 'idle': case 'done': case 'error': return [s.status, null, null]
    default: return ['idle', null, null]
  }
}

// A small file read whole, or null (missing, a folder, too big, unreadable).
function readSmall(p, max) {
  try {
    const st = fs.statSync(p)
    if (!st.isFile() || st.size > max) return null
    return fs.readFileSync(p, 'utf8')
  } catch { return null }
}

// The url of [remote "origin"] in a git config text, or ''.
function originUrl(text) {
  let inOrigin = false
  for (const line of String(text).split(/\r?\n/)) {
    const sec = /^\s*\[([^\]]*)\]/.exec(line)
    if (sec) { inOrigin = /^\s*remote\s+"origin"\s*$/.test(sec[1]); continue }
    if (!inOrigin) continue
    const m = /^\s*url\s*=\s*(.*?)\s*$/.exec(line)
    if (m) return m[1].replace(/^"(.*)"$/, '$1')
  }
  return ''
}

// Protocol, user@ and a trailing .git go; the first ':' after the host becomes '/'; all lower case.
function normalizeRemote(url) {
  let u = String(url).trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').replace(/^[^@/]*@/, '')
  const colon = u.indexOf(':'), slash = u.indexOf('/')
  if (colon >= 0 && (slash < 0 || colon < slash)) u = u.slice(0, colon) + '/' + u.slice(colon + 1)
  return u.replace(/\/+$/, '').replace(/\.git$/i, '').replace(/\/+$/, '').toLowerCase()
}

function repoId(cwd) {
  if (typeof cwd !== 'string' || !cwd) return ''
  let dir = path.resolve(cwd)
  for (let i = 0; i < MAX_DEPTH; i++) {
    const dotGit = path.join(dir, '.git')
    let st = null
    try { st = fs.statSync(dotGit) } catch {}
    if (st && (st.isDirectory() || st.isFile())) {
      let gitDir = dotGit
      if (st.isFile()) {
        const m = /^gitdir:\s*(.+?)\s*$/m.exec(readSmall(dotGit, GIT_FILE_MAX) || '')
        if (!m) return path.basename(dir)
        gitDir = path.resolve(dir, m[1])
        // a worktree's git dir is <main>/.git/worktrees/<name>: the main repo's own git dir holds the config
        if (path.basename(path.dirname(gitDir)) === 'worktrees') gitDir = path.dirname(path.dirname(gitDir))
      }
      const url = originUrl(readSmall(path.join(gitDir, 'config'), GIT_CONFIG_MAX) || '')
      if (url) { const n = normalizeRemote(url); if (n) return n }
      return path.basename(gitDir) === '.git' ? path.basename(path.dirname(gitDir)) : path.basename(dir)
    }
    const up = path.dirname(dir)
    if (up === dir) break
    dir = up
  }
  return path.basename(path.resolve(cwd))
}

function createRepoIds({ now = Date.now, ttlMs = REPO_TTL_MS, max = REPO_CACHE_MAX } = {}) {
  const cache = new Map() // cwd -> {id, at}
  return (cwd) => {
    const t = now()
    const hit = cache.get(cwd)
    if (hit && t - hit.at < ttlMs) return hit.id
    if (hit) cache.delete(cwd)
    const id = repoId(cwd)
    while (cache.size >= max) cache.delete(cache.keys().next().value)
    cache.set(cwd, { id, at: t })
    return id
  }
}

const vendorOf = (s) => (typeof s.vendor === 'string' && s.vendor ? s.vendor : 'claude')

function createPublicView(deviceSecret, accountSecret, { repoIds = createRepoIds() } = {}) {
  if (typeof deviceSecret !== 'string' || !HEX64.test(deviceSecret)) throw new Error('createPublicView: deviceSecret must be 64 hex characters')
  if (typeof accountSecret !== 'string' || !HEX64.test(accountSecret)) throw new Error('createPublicView: accountSecret must be 64 hex characters')
  const devKey = Buffer.from(deviceSecret, 'hex'), acctKey = Buffer.from(accountSecret, 'hex')
  const mac = (k, s) => crypto.createHmac('sha256', k).update(s).digest('hex').slice(0, 16)

  return function view(snapshot, seq = 0) {
    const all = Array.isArray(snapshot && snapshot.sessions) ? snapshot.sessions.filter((s) => s && typeof s.id === 'string' && s.id) : []
    // the first copy of each vendor|id: a parent link points at it (two vendors may use the same native session id)
    const byId = new Map()
    for (const s of all) { const k = vendorOf(s) + '|' + s.id; if (!byId.has(k)) byId.set(k, s) }
    const sub = (s) => typeof s.parentId === 'string' && s.parentId !== ''
    // Spec A2.3: a sub-agent is vendor|sessionId|agentId (one agent id under two sessions is two agents); a session
    // of its own is vendor|id.
    const keyOf = (s) => mac(devKey, vendorOf(s) + '|' + (sub(s) ? s.parentId + '|' : '') + s.id)

    // Roots first, then newest. A key leaves once: the best-ranked copy wins. Then cap; the original order is kept.
    const rank = all.map((s, i) => ({ s, i, key: keyOf(s), root: s.parentId ? 1 : 0, at: Number(s.updatedAt) || 0 }))
    rank.sort((a, b) => a.root - b.root || b.at - a.at || a.i - b.i)
    const seen = new Set()
    const picked = rank.filter((r) => (seen.has(r.key) ? false : (seen.add(r.key), true))).slice(0, MAX_AGENTS).sort((a, b) => a.i - b.i)
    const keys = new Set(picked.map((r) => r.key))

    const vendors = []
    const agents = picked.map(({ s, key }) => {
      const v = vendorOf(s)
      if (VENDORS.includes(v) && !vendors.includes(v)) vendors.push(v)
      let parent = null
      if (sub(s)) {
        const p = byId.get(vendorOf(s) + '|' + s.parentId)
        const pk = p ? keyOf(p) : null
        if (pk && pk !== key && keys.has(pk)) parent = pk
      }
      const [state, toolKind, waitReason] = stateOf(s)
      const id = typeof s.cwd === 'string' && s.cwd ? repoIds(s.cwd) : ''
      return { key, parent, state, toolKind, waitReason, room: id ? mac(acctKey, id) : null }
    })
    return { v: 1, seq, vendors, agents }
  }
}

module.exports = { createPublicView, createRepoIds, repoId, normalizeRemote, kindOf, KINDS, MAX_AGENTS }
