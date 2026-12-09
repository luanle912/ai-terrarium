// The page's side of saved templates (web/preset-sync.js, PresetStore.useMine; contract v0.2 §3–§4): pulling the
// user's own, saving, deleting, reading a file picked for import, a kit made of a selection, a fresh id from a name
// (TC16–TC20).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { loadPresets, readPreset } from './load-presets.mjs'

for (const c of ['office', 'pantry', 'outdoor', 'scenery', 'build', 'event']) loadWeb('catalog-' + c)
const { PresetSync } = loadWeb('preset-sync')
const { PresetStore } = loadWeb('preset-store')
const { PresetSchema } = loadWeb('preset-schema')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutSeed } = loadWeb('layout-seed')

const mine = (id = 'u-mine') => ({ v: 1, kind: 'island', id, name: 'Mine', sizes: { s: LayoutDefault.make({ size: 's' }) } })
const res = (status, body) => ({ ok: status === 200, status, json: async () => body })
function fakeServer(files = {}) {
  const log = []
  const fetch = async (url, o = {}) => {
    const m = o.method || 'GET', body = o.body ? JSON.parse(o.body) : null
    log.push({ m, url, headers: o.headers || {}, body })
    const id = url.split('/api/presets/')[1]
    if (m === 'GET' && !id)
      return res(200, { presets: Object.values(files).map(p => ({ id: p.id, kind: p.kind, name: p.name, savedAt: 1 })) })
    if (m === 'GET') return files[id] ? res(200, { preset: files[id], savedAt: 1 }) : res(404, { ok: false })
    if (m === 'PUT') return (files[id] = body.preset), res(200, { ok: true, id, savedAt: 2 })
    if (m === 'DELETE') return files[id] ? (delete files[id], res(200, { ok: true })) : res(404, { ok: false })
    return res(405, {})
  }
  return { fetch, log, files }
}

test('pull: the user\'s own come after the shipped ones, in the store; the shipped ones stay', async () => {
  loadPresets()
  const srv = fakeServer({ 'u-mine': mine(), 'u-kit': { ...readPreset('kit-garden'), id: 'u-kit', name: 'G' } })
  assert.equal(await PresetSync.pull({ fetch: srv.fetch }), 'ok')
  assert.deepEqual(PresetStore.list('island').map(p => p.id).slice(-1), ['u-mine'])
  assert.ok(PresetStore.get('techlab'), 'shipped kept')
  assert.deepEqual(PresetStore.list('kit').map(p => p.id).slice(-1), ['u-kit'])
  assert.ok(srv.log.every(l => l.headers['X-Terrarium'] === 'presets'))
  assert.equal(PresetStore.mine('u-mine'), true)
  assert.equal(PresetStore.mine('techlab'), false)
})

test('pull on a server without the routes (404) or in hub mode (409): off, nothing changes', async () => {
  loadPresets()
  for (const status of [404, 409]) {
    const out = await PresetSync.pull({ fetch: async () => res(status, {}) })
    assert.equal(out, 'off')
  }
  assert.equal(await PresetSync.pull({ fetch: async () => Promise.reject(new Error('down')) }), 'off')
})

test('save sends PUT /api/presets/<id> { preset }; its answers become a note key (TC16, TC20)', async () => {
  const srv = fakeServer()
  assert.deepEqual(await PresetSync.save(mine(), { fetch: srv.fetch }), { ok: true })
  const put = srv.log.find(l => l.m === 'PUT')
  assert.equal(put.url, '/api/presets/u-mine')
  assert.equal(put.headers['Content-Type'], 'application/json')
  assert.deepEqual(put.body, { preset: mine() })
  const full = async () => res(409, { ok: false, error: 'full', max: 50 })
  assert.deepEqual(await PresetSync.save(mine(), { fetch: full }), { ok: false, key: 'build.presetFile.full' })
  const refused = async () => res(422, { ok: false, errors: ['sizes.s.items[0].x: not a number'] })
  assert.deepEqual(await PresetSync.save(mine(), { fetch: refused }), { ok: false, key: 'build.presetFile.bad', args: { why: 'sizes.s.items[0].x: not a number' } })
  assert.deepEqual(await PresetSync.save(mine(), { fetch: async () => res(500, {}) }), { ok: false, key: 'build.presetFile.failed' })
})

test('remove sends DELETE and drops it from the store (TC22)', async () => {
  loadPresets()
  const srv = fakeServer({ 'u-mine': mine() })
  await PresetSync.pull({ fetch: srv.fetch })
  assert.equal(await PresetSync.remove('u-mine', { fetch: srv.fetch }), true)
  assert.equal(PresetStore.get('u-mine'), null)
  assert.equal(srv.log.at(-1).m, 'DELETE')
})

test('read(): too big, not JSON, refused by the check: one key each; a good file comes back as a saved one (TC19)', () => {
  assert.deepEqual(PresetSync.read('x'.repeat(PresetSchema.MAX_BYTES + 1)), { key: 'build.presetFile.tooBig' })
  assert.deepEqual(PresetSync.read('{"v":1,'), { key: 'build.presetFile.notJson' })
  assert.equal(PresetSync.read(JSON.stringify({ ...mine(), kind: 'tower' })).key, 'build.presetFile.bad')
  assert.equal(PresetSync.read(JSON.stringify({ ...mine(), sizes: { m: LayoutDefault.make({ size: 's' }) } })).key, 'build.presetFile.bad')
  assert.deepEqual(PresetSync.read(JSON.stringify(mine())).preset, mine())
  // a shipped template exported and picked again: saved as the user's own, under a u- id
  const p = PresetSync.read(JSON.stringify(readPreset('techlab'))).preset
  assert.match(p.id, /^u-techlab/)
  assert.equal(PresetSchema.check(p).ok, true)
})

test('newId(): u-, the name as [a-z0-9-], a short tail; always a valid id', () => {
  for (const name of ['Đảo của tôi', 'My Island!!', '', '島', 'x'.repeat(80)]) {
    const id = PresetSync.newId(name)
    assert.match(id, /^u-/)
    assert.ok(PresetSchema.ID_RE.test(id), id)
  }
  assert.match(PresetSync.newId('Đảo của tôi'), /^u-dao-cua-toi-/)
  assert.notEqual(PresetSync.newId('a'), PresetSync.newId('a'))
})

test('kitOf(): the selected standing pieces from their corner, with what stands on them; none, or too big: why (TC17)', () => {
  const doc = LayoutSeed.dflt([], 'm', 'techlab')
  const desk = doc.items.find(it => it.d === 'desk')
  const lamp = doc.items.find(it => it.on && it.on.includes(desk.id))
  const pot = doc.items.find(it => it.d === 'pot' || it.d === 'plant-monstera')
  const r = PresetSync.kitOf(doc, [desk.id, pot.id], 'Two')
  assert.equal(PresetSchema.check(r.kit).ok, true, JSON.stringify(PresetSchema.check(r.kit).errors))
  assert.equal(r.kit.kind, 'kit')
  const xs = r.kit.items.filter(it => it.x !== undefined)
  assert.equal(Math.min(...xs.map(it => it.x)), 0)
  assert.equal(Math.min(...xs.map(it => it.y)), 0)
  if (lamp) assert.ok(r.kit.items.some(it => it.d === lamp.d && it.on), 'its lamp rides along')
  assert.deepEqual(PresetSync.kitOf(doc, [], 'None'), { key: 'build.presetFile.kitNone' })
  const far = doc.items.filter(it => it.x !== undefined && !it.on)
  const a = far.reduce((p, q) => (q.x < p.x ? q : p)), b = far.reduce((p, q) => (q.x > p.x ? q : p))
  assert.deepEqual(PresetSync.kitOf(doc, [a.id, b.id], 'Wide'), { key: 'build.presetFile.kitBig' })
})

test('islandOf(): the island as a saved template of its own size; a name is needed (TC16)', () => {
  const doc = LayoutSeed.dflt([], 's', 'cafe')
  const r = PresetSync.islandOf(doc, '  Quán của tôi  ')
  assert.equal(PresetSchema.check(r.preset).ok, true)
  assert.equal(r.preset.name, 'Quán của tôi')
  assert.deepEqual(Object.keys(r.preset.sizes), ['s'])
  assert.deepEqual(r.preset.sizes.s, doc)
  assert.deepEqual(PresetSync.islandOf(doc, '   '), { key: 'build.presetFile.nameNeeded' })
  assert.deepEqual(PresetSync.kitOf(doc, [doc.items[0].id], ' '), { key: 'build.presetFile.nameNeeded' })
})
