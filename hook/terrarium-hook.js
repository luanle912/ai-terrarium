'use strict'
// Standalone agent hook: reads the agent's JSON from stdin, keeps a few short
// string fields, writes ONE line to the terrarium socket, prints nothing, exits 0.
// Must run on Node 18, so it uses only Node core.

const net = require('net')
const os = require('os')
const path = require('path')

const IPC_VERSION = 1
const MAX_LINE = 2048
const SEND_TIMEOUT_MS = 150
const SOCK = 'run/hook.sock'
const MAX_LEN = { ev: 64, sid: 128, aid: 128, atype: 64, tool: 64, ntype: 64, cwd: 1024 }

// line key -> payload key, per vendor (top-level keys only)
const FIELDS = {
  claude: { ev: 'hook_event_name', sid: 'session_id', aid: 'agent_id', atype: 'agent_type', tool: 'tool_name', ntype: 'notification_type', cwd: 'cwd' },
  codex: { ev: 'hook_event_name', sid: 'session_id', aid: 'agent_id', atype: 'agent_type', tool: 'tool_name', cwd: 'cwd' },
  gemini: { ev: 'hook_event_name', sid: 'session_id', tool: 'tool_name', ntype: 'notification_type', cwd: 'cwd' },
}

function pick(vendor, payload) {
  const map = FIELDS[vendor]
  if (!map || !payload || typeof payload !== 'object' || Array.isArray(payload)) return null
  const line = { v: IPC_VERSION, vendor }
  for (const key of Object.keys(map)) {
    const val = payload[map[key]]
    if (typeof val === 'string' && val) line[key] = val.slice(0, MAX_LEN[key])
  }
  if (!line.ev || !line.sid) return null
  line.ts = Date.now()
  return line
}

function encode(line) {
  let text = JSON.stringify(line)
  if (Buffer.byteLength(text) + 1 > MAX_LINE && line.cwd) {
    delete line.cwd
    text = JSON.stringify(line)
  }
  return Buffer.byteLength(text) + 1 > MAX_LINE ? null : text + '\n'
}

function send(text, sockPath) {
  try {
    const c = net.connect(sockPath)
    const t = setTimeout(() => c.destroy(), SEND_TIMEOUT_MS)
    c.on('error', () => { clearTimeout(t); c.destroy() })
    c.on('close', () => clearTimeout(t))
    c.end(text)
  } catch (e) { /* silent by design */ }
}

function main() {
  process.exitCode = 0
  const vendor = process.argv[2]
  process.stdout.on('error', () => {})
  process.stderr.on('error', () => {})
  const chunks = []
  process.stdin.on('data', (d) => chunks.push(d))
  process.stdin.on('error', () => {})
  process.stdin.on('end', () => {
    try {
      if (vendor === 'gemini') process.stdout.write('{}')
    } catch (e) { /* silent by design */ }
    try {
      const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      const line = pick(vendor, payload)
      const text = line && encode(line)
      if (!text) return
      const dir = process.env.TERRARIUM_DIR || path.join(os.homedir(), '.claude-terrarium')
      send(text, path.join(dir, SOCK))
    } catch (e) { /* silent by design */ }
  })
}

if (require.main === module) main()
else module.exports = { pick, FIELDS, IPC_VERSION, MAX_LINE, SEND_TIMEOUT_MS, SOCK }
