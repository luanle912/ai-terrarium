'use strict'
// The `hooks status | install | uninstall` and `doctor` subcommands of server.js (routed by runCommand in
// lib/terrarium-config.js). Everything that touches the machine comes in through `ctx` so tests run in temp dirs:
// { dir, home, env, repoRoot, execPath, stdin, isTTY, log, ask? }. Exit codes: 0 done, 1 refused / not confirmed /
// doctor found a problem, 2 bad syntax. We never run an agent's CLI and never read its login files.

const fs = require('fs')
const net = require('net')
const path = require('path')
const { spawnSync } = require('child_process')
const { VENDORS } = require('./vendors.js')
const { BACKUP_EXT, binDir, installBin, hookCommand, commandNode, isOurs, planJson, applyPlan, restore,
  planFile, applyFilePlan, removeFile } = require('./install.js')
const { SOCK } = require('./ipc.js')

const HOOK_REL = path.join('hook', 'terrarium-hook.js')
const USAGE = 'usage: server.js hooks status | hooks install [--vendor claude|codex|opencode|gemini]... [--yes]'
  + ' | hooks uninstall [--vendor claude|codex|opencode|gemini]... | doctor'
const clean = (v) => String(v).replace(/[\x00-\x1f\x7f-\x9f]/g, '')

// { vendors, yes } or a string saying what is wrong
function parseFlags(args, allowYes) {
  const ids = []
  let yes = false
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === '--yes' && allowYes) { yes = true; continue }
    if (a !== '--vendor') return 'unknown option ' + clean(a)
    const id = args[++i]
    if (!id) return '--vendor needs an id'
    if (!Object.hasOwn(VENDORS, id)) return 'unknown vendor ' + clean(id) + ' (known: ' + Object.keys(VENDORS).join(', ') + ')'
    if (!ids.includes(id)) ids.push(id)
  }
  return { ids, yes }
}

const ourHandlers = (obj, ev) => {
  const list = obj && obj.hooks && typeof obj.hooks === 'object' && Array.isArray(obj.hooks[ev]) ? obj.hooks[ev] : []
  return list.flatMap((g) => (g && Array.isArray(g.hooks) ? g.hooks : [])).filter((h) => h && isOurs(h.command))
}

// A copied-file vendor counts as 1 of 1 when the file is ours; stale says it differs from this checkout's copy.
function fileCoverage(v, file, ctx) {
  const src = readOrNull(path.join(ctx.repoRoot, v.source))
  if (src === null && !fs.existsSync(file)) return { n: 0, exists: false }
  if (src === null) return { refuse: clean(path.join(ctx.repoRoot, v.source)) + ' is missing from this checkout' }
  const plan = planFile(file, src.toString('utf8'))
  if (plan.refuse) return { refuse: plan.refuse }
  return { n: plan.exists ? 1 : 0, exists: plan.exists, stale: plan.exists && plan.changed }
}

// How many of the vendor's events have one of our handlers, or { refuse } when the file cannot be read safely.
function coverage(v, file, ctx) {
  if (v.kind === 'file') return fileCoverage(v, file, ctx)
  const plan = planJson(file, (o) => o)
  if (plan.refuse) return { refuse: plan.refuse }
  const obj = plan.before && plan.before.trim() ? JSON.parse(plan.before) : {}
  // an entry whose node is gone (a Homebrew Cellar path after an upgrade, say) still counts as ours, but is out of date
  const stale = v.events.some((ev) => ourHandlers(obj, ev).some((h) => {
    const node = commandNode(h.command)
    return !node || !fs.existsSync(node)
  }))
  return { n: v.events.filter((ev) => ourHandlers(obj, ev).length).length, exists: plan.exists, stale }
}

function parse(text) { return text && text.trim() ? JSON.parse(text) : {} }

function readAnswer(stdin) {
  return new Promise((resolve) => {
    let buf = ''
    const done = () => {
      stdin.off('data', onData); stdin.off('end', done); stdin.off('close', done)
      if (typeof stdin.pause === 'function') stdin.pause()
      resolve(buf.split('\n')[0].trim())
    }
    const onData = (d) => { buf += String(d); if (buf.includes('\n')) done() }
    stdin.on('data', onData); stdin.on('end', done); stdin.on('close', done)
    if (typeof stdin.resume === 'function') stdin.resume()
  })
}

function status(ctx) {
  for (const v of Object.values(VENDORS)) {
    const file = v.configFile(ctx.home, ctx.env)
    const c = coverage(v, file, ctx)
    const total = v.events.length
    let state
    if (c.refuse) state = 'cannot read (' + clean(c.refuse) + ')'
    else if (c.stale) state = 'installed but out of date (run: node server.js hooks install --vendor ' + v.id + ')'
    else if (v.kind === 'file' && c.n === total) state = 'installed'
    else if (c.n === total) state = 'installed (' + total + '/' + total + ' events)'
    else if (c.n > 0) state = 'partial (' + c.n + '/' + total + ' events)'
    else state = v.detect(ctx.home, ctx.env) ? 'not installed' : 'not found on this machine'
    ctx.log(v.label + ': ' + state + ' - ' + clean(file))
  }
  return 0
}

// Each vendor's hooks in one word, for `terrarium status`: installed | partial | not installed (plus 'out of date' and
// 'cannot read', which say what to fix). ctx as status().
function hookStates(ctx) {
  return Object.values(VENDORS).map((v) => {
    let c
    try { c = coverage(v, v.configFile(ctx.home, ctx.env), ctx) } catch (e) { c = { refuse: e.message } }
    const state = c.refuse ? 'cannot read' : c.stale ? 'out of date' : c.n === v.events.length ? 'installed' : c.n > 0 ? 'partial' : 'not installed'
    return { id: v.id, label: v.label, state }
  })
}

async function install(ctx, { ids, yes }) {
  const repoHook = path.join(ctx.repoRoot, HOOK_REL)
  if (!fs.existsSync(repoHook)) {
    ctx.log('hooks install: ' + clean(repoHook) + ' is missing; this checkout cannot install hooks yet. Nothing written.')
    return 1
  }
  const vendors = ids.length ? ids.map((id) => VENDORS[id]) : Object.values(VENDORS).filter((v) => v.detect(ctx.home, ctx.env))
  if (!vendors.length) { ctx.log('No supported agent found (looked for ' + Object.values(VENDORS).map((v) => v.label).join(', ') + '). Nothing to do.'); return 0 }
  const bin = binDir(ctx.dir)
  const hook = path.join(bin, path.basename(HOOK_REL))
  const plans = []
  for (const v of vendors) {
    const file = v.configFile(ctx.home, ctx.env)
    let plan
    try {
      if (v.kind === 'file') {
        const src = readOrNull(path.join(ctx.repoRoot, v.source))
        plan = src === null ? { file, refuse: clean(path.join(ctx.repoRoot, v.source)) + ' is missing from this checkout' } : planFile(file, src.toString('utf8'))
      } else plan = planJson(file, (o) => v.add(o, hookCommand({ node: ctx.execPath, hook, vendor: v.id })))
    } catch (e) { plan = { file, refuse: e.message } }
    plans.push({ v, plan })
  }
  ctx.log('bin: ' + clean(bin) + ' (hook program and node path)')
  for (const { v, plan } of plans) {
    const where = v.label + ': ' + clean(plan.file)
    if (plan.refuse) { ctx.log(where + ': will skip - ' + clean(plan.refuse)); continue }
    if (!plan.changed) { ctx.log(where + ': already up to date'); continue }
    if (v.kind === 'file') {
      ctx.log(where + ': ' + (plan.exists ? 'will update' : 'will create') + ' the plugin file')
      ctx.log('  backup: none (the file is ours; uninstall deletes it)')
      continue
    }
    const before = parse(plan.before), after = parse(plan.after)
    const n = v.events.filter((ev) => JSON.stringify(ourHandlers(before, ev)) !== JSON.stringify(ourHandlers(after, ev))).length
    ctx.log(where + ': ' + (plan.exists ? 'will edit' : 'will create') + ', ' + n + ' hook entries to add or update')
    ctx.log('  backup: ' + (plan.exists ? clean(plan.file + BACKUP_EXT) : 'none (new file; uninstall deletes it)'))
  }
  if (!yes) {
    // ctx.ask (terrarium connect: lib/mode.js) asks in its place: (question) -> Promise<answer | null>
    if (typeof ctx.ask === 'function') {
      if (!/^y(es)?$/i.test(String((await ctx.ask('Proceed? [y/N]')) ?? '').trim())) { ctx.log('Nothing written.'); return 1 }
    } else {
      if (!ctx.isTTY) { ctx.log('Not a terminal: nothing written. Re-run with --yes to apply.'); return 1 }
      ctx.log('Proceed? [y/N]')
      if (!/^y(es)?$/i.test(await readAnswer(ctx.stdin))) { ctx.log('Nothing written.'); return 1 }
    }
  }
  try { installBin(ctx.dir, { repoRoot: ctx.repoRoot, execPath: ctx.execPath }) }
  catch (e) { ctx.log('hooks install: ' + clean(e.message) + '. No agent config changed.'); return 1 }
  let code = 0
  for (const { v, plan } of plans) {
    const where = v.label + ': ' + clean(plan.file)
    if (plan.refuse) { ctx.log(where + ': skipped - ' + clean(plan.refuse)); code = 1; continue }
    if (!plan.changed) { ctx.log(where + ': unchanged'); continue }
    try { (v.kind === 'file' ? applyFilePlan : applyPlan)(plan) } catch (e) { ctx.log(where + ': skipped - ' + clean(e.message)); code = 1; continue }
    ctx.log(where + ': ' + (plan.exists ? 'edited' : 'created'))
    // a changed command has to be approved again in Codex, so the note goes with every write, not only the first
    if (v.note) ctx.log('  ' + v.note)
  }
  return code
}

function uninstall(ctx, { ids }) {
  let code = 0
  for (const v of (ids.length ? ids.map((id) => VENDORS[id]) : Object.values(VENDORS))) {
    const file = v.configFile(ctx.home, ctx.env)
    const where = v.label + ': ' + clean(file)
    try {
      if (v.kind === 'file') {
        ctx.log(where + ': ' + (removeFile(file) === 'removed' ? 'removed the plugin file' : 'nothing to remove'))
        continue
      }
      const r = restore(file, (o) => v.remove(o))
      ctx.log(where + ': ' + (r === 'restored' ? 'restored the original' : r === 'edited' ? 'removed our entries'
        : r === 'kept-backup' ? 'the file is missing; kept your original at ' + clean(file + BACKUP_EXT) : 'nothing to remove'))
    } catch (e) { ctx.log(where + ': skipped - ' + clean(e.message)); code = 1 }
  }
  return code
}

// True when something accepts a connection on the socket; we close it at once and never write.
function socketAlive(file, ms = 300) {
  return new Promise((resolve) => {
    const c = net.connect(file)
    const done = (alive) => { clearTimeout(t); c.destroy(); resolve(alive) }
    const t = setTimeout(() => done(false), ms)
    c.on('connect', () => done(true))
    c.on('error', () => done(false))
  })
}

const readOrNull = (p) => { try { return fs.readFileSync(p) } catch { return null } }

async function doctor(ctx) {
  const lines = []
  const ok = (m) => lines.push('ok ' + m)
  const problem = (m) => lines.push('problem ' + m)
  const bin = binDir(ctx.dir)

  const nodeFile = readOrNull(path.join(bin, 'node-path'))
  if (nodeFile === null) problem('node: ' + clean(path.join(bin, 'node-path')) + ' is missing (run: node server.js hooks install)')
  else {
    const node = String(nodeFile).trim()
    const r = spawnSync(node, ['--version'], { encoding: 'utf8', timeout: 5000 })
    if (r.status === 0) ok('node: ' + clean(node) + ' (' + clean(r.stdout.trim()) + ')')
    else problem('node: ' + clean(node) + ' does not run (' + clean(r.error ? r.error.code || r.error.message : 'exit ' + r.status) + '); run: node server.js hooks install')
  }

  const mine = readOrNull(path.join(bin, path.basename(HOOK_REL)))
  const repo = readOrNull(path.join(ctx.repoRoot, HOOK_REL))
  if (repo === null) problem('hook: ' + clean(path.join(ctx.repoRoot, HOOK_REL)) + ' is missing from this checkout')
  else if (mine === null) problem('hook: not installed in ' + clean(bin) + ' (run: node server.js hooks install)')
  else if (!mine.equals(repo)) problem('hook: ' + clean(path.join(bin, path.basename(HOOK_REL))) + ' differs from the repo copy (run: node server.js hooks install)')
  else ok('hook: ' + clean(path.join(bin, path.basename(HOOK_REL))) + ' matches the repo')

  const sock = path.join(ctx.dir, SOCK)
  if (process.platform === 'win32') problem('socket: not available on Windows yet')
  else if (await socketAlive(sock)) ok('socket: ' + clean(sock) + ' has a live server')
  else problem('socket: no server listening on ' + clean(sock) + ' (is node server.js running?)')

  for (const v of Object.values(VENDORS)) {
    const file = v.configFile(ctx.home, ctx.env)
    const c = coverage(v, file, ctx)
    const total = v.events.length
    if (c.refuse) { problem(v.label + ': cannot read ' + clean(file) + ' (' + clean(c.refuse) + ')'); continue }
    if (!c.n && !v.detect(ctx.home, ctx.env)) continue
    const msg = v.kind === 'file'
      ? v.label + ': plugin ' + (c.n ? 'in place at ' : 'missing at ') + clean(file) + (c.stale ? ' (out of date)' : '')
      : v.label + ': ' + c.n + '/' + total + ' events have our hook in ' + clean(file) + (c.stale ? ' (its node path is gone)' : '')
    if (c.n === total && !c.stale) ok(msg); else problem(msg + ' (run: node server.js hooks install --vendor ' + v.id + ')')
  }
  for (const l of lines) ctx.log(l)
  return lines.some((l) => l.startsWith('problem ')) ? 1 : 0
}

async function runHooksCommand(argv, ctx) {
  const [cmd, sub, ...rest] = argv
  const bad = (why) => { ctx.log(cmd + ': ' + why); ctx.log(USAGE); return 2 }
  if (cmd === 'doctor') return sub === undefined ? doctor(ctx) : bad('takes no arguments')
  if (sub === 'status') return rest.length ? bad('status takes no arguments') : status(ctx)
  if (sub !== 'install' && sub !== 'uninstall') return bad(sub ? 'unknown subcommand ' + clean(sub) : 'missing subcommand')
  const flags = parseFlags(rest, sub === 'install')
  if (typeof flags === 'string') return bad(flags)
  return sub === 'install' ? install(ctx, flags) : uninstall(ctx, flags)
}

module.exports = { runHooksCommand, readAnswer, hookStates }
