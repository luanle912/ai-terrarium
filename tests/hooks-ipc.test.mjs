import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { listen, cleanLine, IPC_VERSION, MAX_LINE, SOCK } = require('../lib/hooks/ipc.js')

const tmp = () => fs.mkdtempSync('/tmp/th-')
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const send = (p, data) => new Promise((resolve, reject) => {
  const c = net.connect(p, () => { for (const d of [].concat(data)) c.write(d); c.end() })
  c.on('error', reject)
  c.on('close', resolve)
})
const good = (o = {}) => JSON.stringify({ v: 1, vendor: 'claude', ev: 'PreToolUse', sid: 's1', ts: 1, ...o })

test('constants match the hook contract', () => {
  assert.equal(IPC_VERSION, 1)
  assert.equal(MAX_LINE, 2048)
  assert.equal(SOCK, 'run/hook.sock')
})

test('listen creates run/ with mode 0700 and a socket inside', async () => {
  const dir = tmp()
  const s = await listen(dir, () => {}, { log() {} })
  try {
    assert.equal(s.path, path.join(dir, SOCK))
    assert.ok(fs.statSync(s.path).isSocket())
    assert.equal(fs.statSync(path.join(dir, 'run')).mode & 0o777, 0o700)
  } finally { await s.close() }
})

test('a stale socket file from a dead server is replaced', async () => {
  const dir = tmp()
  fs.mkdirSync(path.join(dir, 'run'), { recursive: true })
  fs.writeFileSync(path.join(dir, SOCK), 'stale')
  const got = []
  const s = await listen(dir, (l) => got.push(l), { log() {} })
  try {
    await send(s.path, good() + '\n')
    await wait(50)
    assert.equal(got.length, 1)
  } finally { await s.close() }
})

test('a live socket of another server is not stolen', async () => {
  const dir = tmp()
  const got = []
  const s = await listen(dir, (l) => got.push(l), { log() {} })
  try {
    await assert.rejects(listen(dir, () => {}, { log() {} }), /hook socket in use/)
    await send(s.path, good() + '\n')
    await wait(50)
    assert.equal(got.length, 1)
  } finally { await s.close() }
})

test('listen rejects with a clear error when the socket path is too long', async () => {
  const dir = fs.mkdtempSync('/tmp/th-' + 'x'.repeat(100))
  await assert.rejects(listen(dir, () => {}, { log() {} }), /too long/)
})

test('cleanLine keeps only the eleven known keys, strings and ts number', () => {
  const full = { v: 1, vendor: 'codex', ev: 'e', sid: 's', aid: 'a', atype: 't', parent: 'p', tool: 'Bash', ntype: 'n', cwd: '/x', ts: 5 }
  assert.deepEqual(cleanLine(JSON.stringify({ ...full, extra: 'no', more: 1 })), full)
  assert.equal(cleanLine(JSON.stringify({ ...full, aid: 3 })), null)
  assert.equal(cleanLine(JSON.stringify({ ...full, ts: '5' })), null)
  assert.equal(cleanLine(JSON.stringify({ ...full, v: '1' })), null)
  assert.equal(cleanLine('not json'), null)
  assert.equal(cleanLine('[1]'), null)
  assert.equal(cleanLine('null'), null)
})

test('cleanLine drops v != 1, unknown vendor, missing ev or sid, lines over 2048 bytes', () => {
  const ok = { v: 1, vendor: 'gemini', ev: 'e', sid: 's', ts: 1 }
  assert.ok(cleanLine(JSON.stringify(ok)))
  assert.equal(cleanLine(JSON.stringify({ ...ok, v: 2 })), null)
  assert.equal(cleanLine(JSON.stringify({ ...ok, vendor: 'other' })), null)
  assert.equal(cleanLine(JSON.stringify({ ...ok, ev: undefined })), null)
  assert.equal(cleanLine(JSON.stringify({ ...ok, sid: undefined })), null)
  assert.equal(cleanLine(JSON.stringify({ ...ok, cwd: 'x'.repeat(2100) })), null)
})

test('two lines in one connection, and a line split across chunks, are both delivered', async () => {
  const dir = tmp()
  const got = []
  const s = await listen(dir, (l) => got.push(l), { log() {} })
  try {
    await send(s.path, [good({ sid: 'a' }) + '\n' + good({ sid: 'b' }) + '\n'])
    const split = good({ sid: 'c' }) + '\n'
    await new Promise((resolve) => {
      const c = net.connect(s.path, async () => {
        c.write(split.slice(0, 10)); await wait(30); c.write(split.slice(10)); c.end()
      })
      c.on('close', resolve)
    })
    await wait(50)
    assert.deepEqual(got.map((l) => l.sid), ['a', 'b', 'c'])
  } finally { await s.close() }
})

test('an oversized stream without newline is destroyed and the server survives', async () => {
  const dir = tmp()
  const got = []
  const s = await listen(dir, (l) => got.push(l), { log() {} })
  try {
    await send(s.path, ['x'.repeat(MAX_LINE * 5)]).catch(() => {})
    await send(s.path, good() + '\n')
    await wait(50)
    assert.equal(got.length, 1)
  } finally { await s.close() }
})

test('close resolves even while a silent connection stays open', async () => {
  const dir = tmp()
  const s = await listen(dir, () => {}, { log() {} })
  const c = net.connect(s.path)
  c.on('error', () => {})
  await new Promise((r) => c.on('connect', r))
  await Promise.race([s.close(), wait(1500).then(() => { throw new Error('close hung') })])
  c.destroy()
})
