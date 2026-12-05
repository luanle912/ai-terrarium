'use strict'
// The LaunchAgent that keeps one terrarium server running in hub mode (GĐ6c Task 3, spec A2.3).
//   LABEL; plist({node, script, logDir}) -> the plist's XML
//   install({home, node, script, run, uid, keepLoaded, env, sleep}) -> Promise<void>: writes the plist, then
//     launchctl bootout gui/<uid>/<LABEL> ("not loaded" is fine) and launchctl bootstrap gui/<uid> <plist>; a bootstrap
//     that launchd refuses while it still tears the old job down (5 "Input/output error", 37 "Operation already in
//     progress") is tried twice more, sleep(500) apart. A bootstrap that still fails deletes the plist (the plugin and
//     the wallpaper app then start the server themselves) and throws.
//   remove({home, run, uid, keepLoaded, env}) -> Promise<void>: launchctl bootout, then the plist deleted
//   state({home, run, uid}) -> 'loaded' (launchctl print knows the job, plist or not) | 'not_loaded' | 'no_plist'
// keepLoaded (the local page's Join and Leave, which run inside the server): the job this very process runs as is
// never booted out (it would kill the process before it answers). launchd sets XPC_SERVICE_NAME to the job's label in
// the job's environment: install then only writes the plist when env.XPC_SERVICE_NAME is LABEL (same paths, so the
// job is already what the plist says), and otherwise boots out and bootstraps as usual (a stale job, e.g. node moved,
// is replaced); remove likewise only skips bootout when env.XPC_SERVICE_NAME is LABEL (the job leaves launchd at
// logout), and otherwise boots out as usual so a non-job server never leaves a stale loaded job without a plist.
// Every launchctl call goes through run(argv) -> Promise<{code, stdout, stderr}> (never rejects); the real one is
// execFile with argv, no shell. No pid file: the server's port is the single-instance lock (server.js listenWithRetry),
// so a job started while another server holds the port waits for it. The plist holds paths only, never a secret.
const fs = require('fs'), path = require('path')

const LABEL = 'click.openlabs.terrarium'
const LAUNCHCTL = '/bin/launchctl'
const PORT = '4317'
const plistPath = (home) => path.join(home, 'Library', 'LaunchAgents', LABEL + '.plist')
const logDirOf = (home) => path.join(home, 'Library', 'Logs', 'Terrarium')
// bootout of a service that is not loaded: "3: No such process" (older macOS) or 113 "Could not find service"
const NOT_LOADED = /No such process|Could not find (specified )?service/i
// bootstrap right after a bootout, while launchd still tears the old job down
const BUSY = new Set([5, 37])
const BOOTSTRAP_TRIES = 3, BOOTSTRAP_WAIT_MS = 500
const notLoaded = (r) => r.code === 3 || r.code === 113 || NOT_LOADED.test(r.stderr || '')

const XML = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => XML[c])
const str = (s) => `<string>${esc(s)}</string>`

function plist({ node, script, logDir }) {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    '<dict>',
    `  <key>Label</key>${str(LABEL)}`,
    '  <key>ProgramArguments</key>',
    `  <array>${str(node)}${str(script)}</array>`,
    '  <key>RunAtLoad</key><true/>',
    '  <key>KeepAlive</key><true/>',
    '  <key>ThrottleInterval</key><integer>10</integer>',
    `  <key>ProcessType</key>${str('Background')}`,
    `  <key>StandardOutPath</key>${str(path.join(logDir, 'server.log'))}`,
    `  <key>StandardErrorPath</key>${str(path.join(logDir, 'server-error.log'))}`,
    '  <key>EnvironmentVariables</key>',
    `  <dict><key>PORT</key>${str(PORT)}</dict>`,
    '</dict>',
    '</plist>',
    '',
  ].join('\n')
}

// The real launchctl: execFile with argv (no shell); resolves with the exit code, never rejects.
function realRun(argv) {
  return new Promise((resolve) => {
    require('child_process').execFile(argv[0], argv.slice(1), { timeout: 30000 }, (err, stdout, stderr) => {
      const code = !err ? 0 : Number.isInteger(err.code) ? err.code : 1
      resolve({ code, stdout: String(stdout || ''), stderr: String(stderr || (err && !Number.isInteger(err.code) ? err.message : '')) })
    })
  })
}

const uidOf = (uid) => (uid === undefined ? process.getuid() : uid)
const why = (r) => String(r.stderr || r.stdout || '').trim().split('\n').pop().slice(0, 200) || `exit ${r.code}`

async function bootout(run, uid) {
  const r = await run([LAUNCHCTL, 'bootout', `gui/${uid}/${LABEL}`])
  if (r.code !== 0 && !notLoaded(r)) throw new Error(`launchctl bootout failed: ${why(r)}`)
}
const isLoaded = async (run, uid) => (await run([LAUNCHCTL, 'print', `gui/${uid}/${LABEL}`])).code === 0

// The plist written whole (temp file, then rename), 0644 like any LaunchAgent; the log dir made.
function writePlist(home, text) {
  const file = plistPath(home), dir = path.dirname(file)
  fs.mkdirSync(dir, { recursive: true })
  const tmp = path.join(dir, `.${LABEL}.${process.pid}.tmp`)
  try {
    fs.writeFileSync(tmp, text, { mode: 0o644 })
    fs.chmodSync(tmp, 0o644)
    fs.renameSync(tmp, file)
  } catch (e) { try { fs.unlinkSync(tmp) } catch {} throw e }
  return file
}

async function install({ home, node, script, run = realRun, uid, keepLoaded = false, env = process.env,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  if (typeof node !== 'string' || !path.isAbsolute(node)) throw new Error('node must be an absolute path')
  if (typeof script !== 'string' || !path.isAbsolute(script)) throw new Error('script must be an absolute path')
  const u = uidOf(uid), logDir = logDirOf(home)
  fs.mkdirSync(logDir, { recursive: true })
  const file = writePlist(home, plist({ node, script, logDir }))
  if (keepLoaded && env && env.XPC_SERVICE_NAME === LABEL) return   // this process is the job
  await bootout(run, u)
  let r
  for (let i = 1; ; i++) {
    r = await run([LAUNCHCTL, 'bootstrap', `gui/${u}`, file])
    if (r.code === 0) return
    if (!BUSY.has(r.code) || i >= BOOTSTRAP_TRIES) break
    await sleep(BOOTSTRAP_WAIT_MS)
  }
  fs.rmSync(file, { force: true })
  throw new Error(`launchctl bootstrap failed: ${why(r)}; the background job was not installed`)
}

async function remove({ home, run = realRun, uid, keepLoaded = false, env = process.env }) {
  let err = null
  const self = keepLoaded && env && env.XPC_SERVICE_NAME === LABEL   // this process is the job
  if (!self) { try { await bootout(run, uidOf(uid)) } catch (e) { err = e } }
  fs.rmSync(plistPath(home), { force: true })
  if (err) throw err
}

async function state({ home, run = realRun, uid }) {
  if (await isLoaded(run, uidOf(uid))) return 'loaded'   // after a web Leave the job runs on with no plist
  return fs.existsSync(plistPath(home)) ? 'not_loaded' : 'no_plist'
}

module.exports = { LABEL, plist, install, remove, state, realRun, plistPath }
