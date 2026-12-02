'use strict'
// Local terrarium config (~/.claude-terrarium/config.json) and the server.js subcommands.
const fs = require('fs'), path = require('path'), os = require('os')

const FILE = 'config.json'
// The hub `terrarium connect` and the page's Join use when none is named (TERRARIUM_HUB overrides it).
const DEFAULT_HUB = 'https://terrarium.openlabs.click'

function configDir(home) { return path.join(home || os.homedir(), '.claude-terrarium') }

// Tighten permissions if they are looser than 0700 (dir) / 0600 (file). A symbolic link is left alone (lstat, never
// followed): chmod would change what it points to, which may lie outside the config dir.
function repairModes(dir, file, warn) {
  for (const [p, want] of [[dir, 0o700], [file, 0o600]]) {
    try {
      const st = fs.lstatSync(p)
      if (st.isSymbolicLink()) continue
      const cur = st.mode & 0o777
      if (cur & ~want & 0o777) { fs.chmodSync(p, want); warn(`terrarium: tightened ${p} from ${cur.toString(8)} to ${want.toString(8)}`) }
    } catch {}
  }
}

function readConfig(dir, log) {
  const file = path.join(dir, FILE)
  let raw
  try { raw = fs.readFileSync(file, 'utf8') } catch { return null }
  repairModes(dir, file, log || (() => {}))
  try { const c = JSON.parse(raw); return c && typeof c === 'object' ? c : null } catch { return null }
}

function writeConfig(dir, cfg) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  try { fs.chmodSync(dir, 0o700) } catch {}
  const file = path.join(dir, FILE), tmp = path.join(dir, `.${FILE}.${process.pid}.tmp`)
  fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2) + '\n', { mode: 0o600 })
  fs.chmodSync(tmp, 0o600)
  fs.renameSync(tmp, file)
}

function validHubUrl(url) {
  if (typeof url !== 'string') return false
  let u
  try { u = new URL(url) } catch { return false }
  if (u.username || u.password) return false
  if (u.protocol === 'https:') return !!u.hostname
  return u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1')
}

// Strip terminal control characters (C0, DEL, C1) from anything that did not come from our own code.
const clean = (v) => String(v).replace(/[\x00-\x1f\x7f-\x9f]/g, '')

const HEX64 = /^[0-9a-f]{64}$/i

// 'paired' (a config this version publishes with: {hub, token, viewToken, deviceId, islandId, islandName,
// accountSecret, deviceSecret}, with mode 'hub' or, paired in GĐ6a, no mode), 'local' (mode 'local': terrarium
// disconnect, nothing is published), 'old' (written by a version before GĐ6, with salt / share / projects, or broken:
// the machine has to join again) or 'none'.
function configState(cfg) {
  if (!cfg || typeof cfg !== 'object') return 'none'
  if (cfg.mode === 'local') return 'local'
  const ok = validHubUrl(cfg.hub) && typeof cfg.token === 'string' && !!cfg.token &&
    typeof cfg.deviceSecret === 'string' && HEX64.test(cfg.deviceSecret) &&
    typeof cfg.accountSecret === 'string' && HEX64.test(cfg.accountSecret)
  return ok ? 'paired' : 'old'
}
const JOIN_AGAIN = 'This machine was paired by an older version; run: server.js join <hub-url>'

// The subcommands. connect / join / disconnect / leave / uninstall go to lib/mode.js (deps passed through: dir, home,
// repoRoot, execPath, env, fetch, log, ask, openBrowser, sleep, run, launchd, stdin, isTTY).
async function runCommand(argv, deps = {}) {
  const [cmd, ...rest] = argv
  if (['connect', 'join', 'disconnect', 'leave', 'uninstall'].includes(cmd)) return require('./mode.js').runModeCommand(argv, deps)
  if (cmd === 'hooks' || cmd === 'doctor') {
    const home = deps.home || os.homedir()
    return require('./hooks/cli.js').runHooksCommand(argv, {
      home, dir: deps.dir || configDir(home), env: deps.env || process.env, log: deps.log || console.log,
      repoRoot: deps.repoRoot || path.join(__dirname, '..'), execPath: deps.execPath || require('./hooks/install.js').stableNodePath(),
      stdin: deps.stdin || process.stdin, isTTY: deps.isTTY ?? !!process.stdin.isTTY,
    })
  }
  if (cmd === 'open') {
    const env = deps.env || process.env
    return require('./local-auth.js').runOpenCommand(rest, { dir: deps.dir || configDir(deps.home), port: +env.PORT || 4317,
      log: deps.log || console.log, openBrowser: deps.openBrowser })
  }
  if (!['status', 'share', 'private'].includes(cmd)) return null
  const dir = deps.dir || configDir(deps.home)
  const log = deps.log || console.log

  if (cmd === 'share') { log('share: removed; others only ever see the filtered view (no names, no folders)'); return 1 }

  const cfg = readConfig(dir, log)
  const state = configState(cfg)
  // No part of any token or secret is ever printed (not even a tail).
  if (cmd === 'status') {
    if (state === 'old') { log(JOIN_AGAIN); return 0 }
    if (state === 'none' || state === 'local') { log('Mode: local'); log('Not joined to any hub.'); return 0 }
    log('Mode: hub')
    log(`hub: ${clean(cfg.hub)}`)
    if (typeof cfg.islandName === 'string' && cfg.islandName) log(`island: ${clean(cfg.islandName)}`)
    if (cfg.revoked) log('revoked: this device was removed by the hub')
    return 0
  }
  // private on|off: a flag of the whole island, kept by the hub (POST /api/v1/device/private)
  if (state === 'none' || state === 'local') { log('Not joined yet - run: server.js join <hub-url>'); return 1 }
  if (rest[0] !== 'on' && rest[0] !== 'off') { log('usage: private on|off'); return 1 }
  if (state === 'old' || cfg.revoked) { log('This machine has to join again first - run: server.js join <hub-url>'); return 1 }
  if (typeof deps.setPrivate !== 'function') { log('private: not available'); return 1 }
  let result = 'failed'
  try { result = await deps.setPrivate(cfg.hub, cfg.token, rest[0] === 'on') } catch {}
  if (result === 'ok') { log(`private: ${rest[0]}`); return 0 }
  if (result === 'gone') { log('This device was removed on the hub; join again - run: server.js join <hub-url>'); return 1 }
  log('Could not reach the hub; private is unchanged.')
  return 1
}

module.exports = { DEFAULT_HUB, clean, configDir, readConfig, writeConfig, validHubUrl, runCommand, repairModes, configState }
