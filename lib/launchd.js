'use strict'
// The LaunchAgent that keeps one terrarium server running in hub mode (GĐ6c Task 3, spec A2.3).
//   LABEL; plist({node, script, logDir}) -> the plist's XML
//   install({home, node, script, run, uid, keepLoaded}) -> Promise<void>: writes the plist, then
//     launchctl bootout gui/<uid>/<LABEL> ("not loaded" is fine) and launchctl bootstrap gui/<uid> <plist>
//   remove({home, run, uid, keepLoaded}) -> Promise<void>: launchctl bootout, then the plist deleted
//   state({home, run, uid}) -> 'loaded' | 'not_loaded' | 'no_plist'
// keepLoaded (the local page's Join and Leave, which run inside the server): a loaded job is never booted out, since
// this very process may be that job. install then only writes the plist when the job is loaded (same paths, so the
// job is already what the plist says); remove only deletes the plist (the job leaves launchd at logout).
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

async function install({ home, node, script, run = realRun, uid, keepLoaded = false }) {
  if (typeof node !== 'string' || !path.isAbsolute(node)) throw new Error('node must be an absolute path')
  if (typeof script !== 'string' || !path.isAbsolute(script)) throw new Error('script must be an absolute path')
  const u = uidOf(uid), logDir = logDirOf(home)
  fs.mkdirSync(logDir, { recursive: true })
  const file = writePlist(home, plist({ node, script, logDir }))
  if (keepLoaded && await isLoaded(run, u)) return
  await bootout(run, u)
  const r = await run([LAUNCHCTL, 'bootstrap', `gui/${u}`, file])
  if (r.code !== 0) throw new Error(`launchctl bootstrap failed: ${why(r)}`)
}

async function remove({ home, run = realRun, uid, keepLoaded = false }) {
  let err = null
  if (!keepLoaded) { try { await bootout(run, uidOf(uid)) } catch (e) { err = e } }
  fs.rmSync(plistPath(home), { force: true })
  if (err) throw err
}

async function state({ home, run = realRun, uid }) {
  if (!fs.existsSync(plistPath(home))) return 'no_plist'
  return (await isLoaded(run, uidOf(uid))) ? 'loaded' : 'not_loaded'
}

module.exports = { LABEL, plist, install, remove, state, realRun, plistPath }
