// terrarium-opencode-plugin v1 -- managed by Terrarium; `node server.js hooks uninstall` removes this file.
// A passive OpenCode plugin: it watches session events and tool calls, writes ONE short JSON line per event to the
// Terrarium socket and never changes what OpenCode does (every handler returns undefined, every error is swallowed).
// OpenCode loads plugins as ES modules (the @opencode-ai/plugin package is "type": "module"), so this file is ESM and
// uses only Node core. Copied to ~/.config/opencode/plugins/terrarium.js by `hooks install`.
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'

const IPC_VERSION = 1
const MAX_LINE = 2048
const SEND_TIMEOUT_MS = 150
const SOCK = 'run/hook.sock'
const MAX_LEN = { ev: 64, sid: 128, aid: 128, parent: 128, tool: 64, cwd: 1024 }
const MAX_CHILDREN = 500

const str = (v, key) => (typeof v === 'string' && v ? v.slice(0, MAX_LEN[key]) : undefined)

function encode(line) {
  let text = JSON.stringify(line)
  if (Buffer.byteLength(text) + 1 > MAX_LINE && line.cwd) {
    delete line.cwd
    text = JSON.stringify(line)
  }
  return Buffer.byteLength(text) + 1 > MAX_LINE ? null : text + '\n'
}

function send(text) {
  try {
    const dir = process.env.TERRARIUM_DIR || path.join(os.homedir(), '.claude-terrarium')
    const c = net.connect(path.join(dir, SOCK))
    const t = setTimeout(() => c.destroy(), SEND_TIMEOUT_MS)
    if (t.unref) t.unref()
    c.on('error', () => { clearTimeout(t); c.destroy() })
    c.on('close', () => clearTimeout(t))
    c.end(text)
  } catch (e) { /* silent by design */ }
}

export const TerrariumPlugin = async (input) => {
  const defaultCwd = input && typeof input.directory === 'string' ? input.directory : undefined
  const children = new Map() // child session id -> parent session id

  const learn = (info) => {
    if (!info || typeof info.id !== 'string' || typeof info.parentID !== 'string' || !info.parentID) return
    children.delete(info.id)
    children.set(info.id, info.parentID)
    if (children.size > MAX_CHILDREN) children.delete(children.keys().next().value)
  }

  // A child session is shown as a sub-agent: sid is the parent's id and aid the child's.
  function emit(ev, sessionID, extra = {}) {
    try {
      const own = str(sessionID, 'sid')
      if (!own) return
      let parent = children.get(own)
      for (let i = 0; parent && children.has(parent) && i < 8; i++) parent = children.get(parent) // top-most ancestor
      const line = { v: IPC_VERSION, vendor: 'opencode', ev: str(ev, 'ev') }
      if (parent) { line.sid = str(parent, 'sid'); line.aid = own; line.parent = line.sid } else line.sid = own
      const tool = str(extra.tool, 'tool')
      if (tool) line.tool = tool
      const cwd = str(extra.cwd, 'cwd') || str(defaultCwd, 'cwd')
      if (cwd) line.cwd = cwd
      line.ts = Date.now()
      const text = encode(line)
      if (text) send(text)
    } catch (e) { /* silent by design */ }
  }

  function onEvent(event) {
    if (!event || typeof event !== 'object') return
    const p = event.properties && typeof event.properties === 'object' ? event.properties : {}
    switch (event.type) {
      case 'session.created':
        learn(p.info)
        if (p.info) emit('session.created', p.info.id, { cwd: p.info.directory })
        break
      case 'session.updated':
        learn(p.info) // may tell us a session is a child; nothing is sent
        break
      case 'session.deleted':
        learn(p.info)
        if (p.info) emit('session.deleted', p.info.id, { cwd: p.info.directory })
        if (p.info && typeof p.info.id === 'string') children.delete(p.info.id)
        break
      case 'session.idle': emit('session.idle', p.sessionID); break
      case 'session.error': emit('session.error', p.sessionID); break
      // "permission.updated" in the v1 SDK types, "permission.asked" in v2; a reply is permission.replied (ignored)
      case 'permission.updated':
      case 'permission.asked': emit('permission.asked', p.sessionID); break
      case 'question.asked': emit('question.asked', p.sessionID); break
      default: break
    }
  }

  return {
    event: async ({ event }) => { try { onEvent(event) } catch (e) { /* silent by design */ } },
    'chat.message': async (i) => { emit('chat.message', i && i.sessionID) },
    'tool.execute.before': async (i) => { emit('tool.execute.before', i && i.sessionID, { tool: i && i.tool }) },
    'tool.execute.after': async (i) => { emit('tool.execute.after', i && i.sessionID, { tool: i && i.tool }) },
  }
}
