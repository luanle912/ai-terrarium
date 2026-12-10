// The user's own templates and kits on the local server (lib/preset-files.js, server.js /api/presets; spec
// 2026-12-09 §5): one file each in <config>/presets/, guarded as the layout is (our own origin, X-Terrarium: presets), checked
// with the page's PresetSchema, at most 50, refused in hub mode. Temporary directories only.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import { createRequire } from 'node:module'
import { loadWeb } from './web.mjs'
import { readPreset } from './load-presets.mjs'
const require = createRequire(import.meta.url)
const { createHandler } = require('../server.js')
const { createPresetFiles, MAX_FILES, MAX_BODY } = require('../lib/preset-files.js')
const { LayoutDefault } = loadWeb('layout-default')

const tmpDir = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'terr-presets-')), 'presets')
const island = (id = 'u-mine', o = {}) => ({ v: 1, kind: 'island', id, name: 'Mine', sizes: { s: LayoutDefault.make({ size: 's' }) }, ...o })
const kit = (id = 'u-kit') => ({ ...readPreset('kit-garden'), id, name: 'My garden' })

function request(port, { method = 'GET', path: p = '/', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const text = body === undefined ? null : typeof body === 'string' ? body : JSON.stringify(body)
    if (text !== null) headers = { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text), ...headers }
    const req = http.request({ host: '127.0.0.1', port, method, path: p, headers }, res => {
      let out = ''
      res.setEncoding('utf8')
      res.on('data', c => (out += c))
      res.on('end', () => resolve({ status: res.statusCode, body: out }))
    })
    req.on('error', e => (e.code === 'ECONNRESET' || e.code === 'EPIPE' ? null : reject(e)))
    if (text !== null) req.write(text)
    req.end()
  })
}
async function rig({ hub = false } = {}) {
  const dir = tmpDir()
  const files = await createPresetFiles(dir)
  const srv = http.createServer()
  await new Promise(r => srv.listen(0, '127.0.0.1', r))
  const port = srv.address().port
  const mode = () => ({ mode: hub ? 'hub' : 'local', link: null })
  srv.on('request', createHandler({ snapshot: () => ({}), scan: () => {}, port, presets: () => files, mode }))
  const host = { host: `localhost:${port}` }
  const ok = { ...host, 'x-terrarium': 'presets', origin: `http://localhost:${port}` }
  const call = (method, p, body, headers = ok) => request(port, { method, path: p, headers, body })
  return { dir, files, call, host, ok, close: () => new Promise(r => srv.close(r)) }
}
const json = r => JSON.parse(r.body)

test('save, list, read, delete: the file is the template itself, newest first', async () => {
  const r = await rig()
  try {
    assert.deepEqual(json(await r.call('GET', '/api/presets')), { presets: [] }, 'no folder yet: none')
    // (saved kit first, so newest first is not the folder's alphabetical order)
    assert.equal((await r.call('PUT', '/api/presets/u-kit', { preset: kit() })).status, 200)
    await new Promise(res => setTimeout(res, 15))
    const a = await r.call('PUT', '/api/presets/u-mine', { preset: island() })
    assert.equal(a.status, 200)
    assert.equal(json(a).ok, true)
    assert.equal(json(a).id, 'u-mine')
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(r.dir, 'u-mine.json'), 'utf8')).id, 'u-mine')
    assert.equal(fs.statSync(path.join(r.dir, 'u-mine.json')).mode & 0o777, 0o600)
    const list = json(await r.call('GET', '/api/presets')).presets
    assert.deepEqual(list.map(p => [p.id, p.kind]), [['u-mine', 'island'], ['u-kit', 'kit']])
    assert.deepEqual(list[0].sizes, ['s'])
    assert.deepEqual(list[1].box, kit().box)
    assert.ok(list.every(p => Number.isFinite(p.savedAt) && p.bytes > 0))
    const one = json(await r.call('GET', '/api/presets/u-mine'))
    assert.equal(one.preset.name, 'Mine')
    assert.equal((await r.call('DELETE', '/api/presets/u-mine')).status, 200)
    assert.equal(fs.existsSync(path.join(r.dir, 'u-mine.json')), false)
    assert.equal((await r.call('GET', '/api/presets/u-mine')).status, 404)
    assert.equal((await r.call('DELETE', '/api/presets/u-mine')).status, 404)
  } finally {
    await r.close()
  }
})

test('403 without the header, with another action\'s, from another origin; nothing written', async () => {
  const r = await rig()
  try {
    for (const [method, p, body] of [['GET', '/api/presets'], ['GET', '/api/presets/u-mine'], ['PUT', '/api/presets/u-mine', { preset: island() }], ['DELETE', '/api/presets/u-mine']]) {
      assert.equal((await r.call(method, p, body, r.host)).status, 403, `${method} ${p} no header`)
      assert.equal((await r.call(method, p, body, { ...r.host, 'x-terrarium': 'layout' })).status, 403, `${method} ${p}`)
      assert.equal((await r.call(method, p, body, { ...r.ok, origin: 'http://evil.example' })).status, 403, `${method} ${p}`)
    }
    assert.equal(fs.existsSync(r.dir), false)
  } finally {
    await r.close()
  }
})

test('hub mode: every route 409 hub_mode', async () => {
  const r = await rig({ hub: true })
  try {
    for (const [method, p] of [['GET', '/api/presets'], ['PUT', '/api/presets/u-mine'], ['DELETE', '/api/presets/u-mine']]) {
      const res = await r.call(method, p, { preset: island() })
      assert.equal(res.status, 409, `${method} ${p}`)
      assert.deepEqual(json(res), { error: 'hub_mode' })
    }
  } finally {
    await r.close()
  }
})

test('400 for a body that is not a save; 422 with the reasons for a file the check refuses', async () => {
  const r = await rig()
  try {
    for (const body of ['{"preset":', { nope: 1 }, { preset: island('u-other') }, { preset: 'x' }])
      assert.equal((await r.call('PUT', '/api/presets/u-mine', body)).status, 400, JSON.stringify(body).slice(0, 40))
    assert.equal((await r.call('PUT', '/api/presets/mine', { preset: island('mine') })).status, 400, 'a saved id starts u-')
    assert.equal((await r.call('PUT', '/api/presets/u-../x', { preset: island() })).status, 400)
    for (const p of [island('u-mine', { v: 2 }), island('u-mine', { kind: 'tower' }), island('u-mine', { sizes: 'default' })]) {
      const res = await r.call('PUT', '/api/presets/u-mine', { preset: p })
      assert.equal(res.status, 422)
      assert.ok(json(res).errors.length >= 1 && json(res).errors.length <= 20)
    }
    assert.equal(fs.existsSync(path.join(r.dir, 'u-mine.json')), false)
  } finally {
    await r.close()
  }
})

test('413 for a body over the body cap (a file\'s 64 KiB and its { preset } wrapper)', async () => {
  const r = await rig()
  try {
    const res = await r.call('PUT', '/api/presets/u-mine', { preset: island('u-mine', { pad: 'x'.repeat(70 * 1024) }) })
    assert.equal(res.status, 413)
    const { PresetSchema } = loadWeb('preset-schema')
    assert.equal(MAX_BODY, PresetSchema.MAX_BYTES + 1024)
  } finally {
    await r.close()
  }
})

test('50 at most: the 51st new one is 409 full; saving over one of the 50 still works', async () => {
  const r = await rig()
  try {
    assert.equal(MAX_FILES, 50)
    for (let i = 0; i < 50; i++) await r.files.put(island('u-n' + i))
    const res = await r.call('PUT', '/api/presets/u-n50', { preset: island('u-n50') })
    assert.equal(res.status, 409)
    assert.deepEqual(json(res), { ok: false, error: 'full', max: 50 })
    assert.equal((await r.call('PUT', '/api/presets/u-n3', { preset: island('u-n3', { name: 'again' }) })).status, 200)
  } finally {
    await r.close()
  }
})

test('a file in the folder that does not read as a template is left out of the list, never served', async () => {
  const r = await rig()
  try {
    await r.files.put(island())
    fs.writeFileSync(path.join(r.dir, 'u-broken.json'), '{"v":1,')
    fs.writeFileSync(path.join(r.dir, 'u-wrong.json'), JSON.stringify(island('u-other')))
    fs.writeFileSync(path.join(r.dir, 'notes.txt'), 'hi')
    assert.deepEqual(json(await r.call('GET', '/api/presets')).presets.map(p => p.id), ['u-mine'])
    assert.equal((await r.call('GET', '/api/presets/u-broken')).status, 404)
    assert.equal((await r.call('GET', '/api/presets/u-wrong')).status, 404)
  } finally {
    await r.close()
  }
})

test('a template over 64 KiB that fits the body cap: refused 413, nothing written; a broken file can still be deleted', async () => {
  const r = await rig()
  try {
    // a file a little over 64 KiB whose { preset } body is still under the body cap
    const pad = 'x'.repeat(65536 - JSON.stringify(island()).length + 100)
    const res = await r.call('PUT', '/api/presets/u-mine', { preset: island('u-mine', { pad }) })
    assert.equal(res.status, 413)
    assert.equal(res.body, 'Payload Too Large')
    assert.equal(fs.existsSync(path.join(r.dir, 'u-mine.json')), false)
    assert.equal((await r.files.put(island('u-mine', { pad }))).status, 413, 'the store refuses it too')
    // a file dropped in by hand that does not read as a template: not listed, but Delete takes it away
    fs.mkdirSync(r.dir, { recursive: true })
    fs.writeFileSync(path.join(r.dir, 'u-broken.json'), '{"v":1,')
    assert.equal((await r.call('DELETE', '/api/presets/u-broken')).status, 200)
    assert.equal(fs.existsSync(path.join(r.dir, 'u-broken.json')), false)
  } finally {
    await r.close()
  }
})
