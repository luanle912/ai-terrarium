// GĐ6b Task 11: a layout file from one's machine imported into the builder on the hub (own mode, /build). The island
// page of the builder has "Import layout from file" (an <input type="file" accept="application/json">) in own mode
// only; the file is read (FileReader), held to LayoutSchema.MAX_BYTES, parsed, unwrapped from the local server's file
// form {rev, savedAt, layout}, vetted and stripped of its zones' projects, then becomes the draft (unsaved: Done as
// usual). Each refusal is one line in the builder's status, the builder left as it was.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { loadPage, recordingCanvas } from './scene-oplog.mjs'

// h() is React.createElement as the modules load: a fake that keeps the element tree (loadPage sets React)
const realFetch = globalThis.fetch
let R
Object.defineProperty(globalThis, 'React', {
  configurable: true,
  get: () => R,
  set: v => {
    R = { ...v, createElement: (type, props, ...kids) => ({ type, props: props || {}, kids: kids.flat(Infinity) }) }
  },
})
loadPage()
globalThis.requestAnimationFrame = f => setTimeout(() => f(0), 0)
globalThis.cancelAnimationFrame = id => clearTimeout(id)
const { ClaudeOffice } = loadWeb('office')
const { EditUi } = loadWeb('edit-ui')
const { tr, I18N_STRINGS } = loadWeb('i18n')
const scene = loadWeb('office-scene')
const { OWN_LAYOUT, OwnImport } = loadWeb('own-boot')
const { EditPages } = loadWeb('edit-pages')
const { LayoutSchema } = loadWeb('layout-schema')

const ID = 'abcdefghijklmnop'
const settle = async (n = 6) => { for (let i = 0; i < n; i++) await new Promise(r => setTimeout(r, 0)) }
const nodes = (el, pred, out = []) => {
  if (!el || typeof el !== 'object') return out
  if (Array.isArray(el)) return (el.forEach(n => nodes(n, pred, out)), out)
  if (el.props && pred(el.props)) out.push(el)
  ;(el.kids || []).forEach(n => nodes(n, pred, out))
  return out
}
const texts = el => {
  const out = []
  const walk = n => {
    if (n == null || n === false) return
    if (typeof n === 'string' || typeof n === 'number') return void out.push(String(n))
    if (Array.isArray(n)) return n.forEach(walk)
    ;(n.kids || []).forEach(walk)
  }
  walk(el)
  return out.join(' ')
}

const replaced = []
globalThis.history = { state: null, replaceState: (s, t, u) => replaced.push(u), pushState() {} }

// The page's globals for one run: fetch answers as the hub would (each write's status from `srv.put` / `srv.draftPut`)
function rig({ rev = 0, layout = null } = {}) {
  const asked = [], streams = []
  const cfg = { mode: 'own', v: 1, csrf: 'tok', me: { islandId: ID, role: 'member' } }
  const srv = { rev, layout, draft: null, put: null, draftPut: null, config: null, cfg }
  const res = (status, body, hdr = {}) => ({
    ok: status === 200, status, headers: { get: k => hdr[k.toLowerCase()] ?? null }, json: async () => body,
  })
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url), m = opts.method || 'GET', body = opts.body ? JSON.parse(opts.body) : null
    asked.push({ url: u, m, body })
    if (u.startsWith('/api/config')) {
      if (srv.config) return srv.config()
      return res(200, srv.cfg, { 'content-type': 'application/json' })
    }
    if (u === OWN_LAYOUT + '/prev') return res(200, null)
    if (u === OWN_LAYOUT && m === 'GET') return res(200, { rev: srv.rev, layout: srv.layout })
    if (u === OWN_LAYOUT + '/draft' && m === 'PUT') {
      if (srv.draftPut) return srv.draftPut(res, body)
      srv.draft = body
      return res(200, { ok: true, at: Date.now() })
    }
    if (u === OWN_LAYOUT + '/draft' && m === 'DELETE') { srv.draft = null; return res(200, { ok: true }) }
    if (u === OWN_LAYOUT + '/draft/touch') return res(200, { ok: true, at: Date.now() })
    if (u === OWN_LAYOUT && m === 'PUT') {
      if (srv.put) return srv.put(res, body)
      srv.rev++
      srv.draft = null
      return res(200, { ok: true, rev: srv.rev })
    }
    return res(404, null)
  }
  class FakeES {
    constructor(url) { this.url = url; this.on = {}; this.closed = false; streams.push(this) }
    addEventListener(n, fn) { this.on[n] = fn }
    close() { this.closed = true }
    emit(n, d) { this.on[n]({ data: JSON.stringify(d) }) }
  }
  globalThis.EventSource = FakeES
  return { asked, streams, srv, res }
}

function office({ hash = '', narrow = false } = {}) {
  globalThis.location.pathname = '/build'
  globalThis.location.hash = hash
  const o = new ClaudeOffice({})
  o.setState = (p, cb) => {
    Object.assign(o.state, typeof p === 'function' ? p(o.state, o.props) : p)
    if (cb) cb()
  }
  o.forceUpdate = () => {}
  o.narrowMq = { matches: narrow }
  o.canvas = recordingCanvas()
  o.canvas.clientWidth = scene.LW
  o.backCanvas = recordingCanvas()
  o.frontCanvas = recordingCanvas()
  o.stageEl = { clientWidth: 1600, clientHeight: 1400, addEventListener() {}, removeEventListener() {} }
  const kids = []
  o.wrapEl = { offsetLeft: 0, offsetTop: 60, offsetWidth: scene.LW, offsetHeight: scene.LH, style: {},
    appendChild: c => kids.push(c), removeChild: c => kids.splice(kids.indexOf(c), 1), kids }
  return o
}
async function booted(opts = {}) {
  const r = rig(opts)
  const o = office(opts)
  o.boot()
  await settle()
  return { o, ...r }
}
const frame = (rev = 0) => ({ id: ID, rev, state: 'online', agents: [] })
// own mode in the builder: the stream's first frame, the layout pulled, Build entered and its first draft saved
async function building(opts) {
  const b = await booted(opts)
  b.streams[0].onopen()
  b.streams[0].emit('island', frame(b.srv.rev))
  await settle()
  assert.equal(await b.o.enterBuild(), true)
  await b.o.buildSavingP
  await settle()
  return b
}
const noteOf = o => o.buildNote && o.buildNote.key
const drops = asked => asked.filter(a => a.m === 'DELETE')

// A file as the browser hands it, and a FileReader that reads it as text (or fails)
const fileOf = (text, { size = Buffer.byteLength(text), fail = false } = {}) =>
  ({ name: 'layout.json', size, text, fail })
class FakeReader {
  readAsText(f) {
    setTimeout(() => {
      if (f.fail) return void (this.onerror && this.onerror(new Error('unreadable')))
      this.result = f.text
      this.onload && this.onload()
    }, 0)
  }
}
const env = { FileReader: FakeReader }
// a layout as the local server keeps it: its zones name projects, and a key no layout knows
function localDoc(base) {
  return { ...base, items: base.items.slice(1), zones: [{ cell: [3, 4], project: 'secret-project' }], junk: 1 }
}
const projectless = doc => !JSON.stringify(doc).includes('secret-project') && !JSON.stringify(doc).includes('"project"')

test('the island page offers "Import layout from file" in own mode only, a JSON file input', async () => {
  const { o } = await building()
  const own = nodes(EditPages.island(o, false), p => p['data-action'] === 'import-layout')
  assert.equal(own.length, 1)
  const input = nodes(EditPages.island(o, false), p => p.type === 'file')
  assert.equal(input.length, 1)
  assert.equal(input[0].type, 'input')
  assert.equal(input[0].props.accept, 'application/json')
  assert.ok(texts(EditPages.island(o, false)).includes(tr('build.import.button')))
  o.ownMode = false
  assert.equal(nodes(EditPages.island(o, false), p => p.type === 'file').length, 0, 'not on the local page')
  assert.equal(nodes(EditPages.island(o, false), p => p['data-action'] === 'import-layout').length, 0)
  o.ownMode = true
  o.buildStop()
})

test("a local file {rev, savedAt, layout} becomes the draft, its zones' projects gone, unsaved", async () => {
  const { o, srv } = await building()
  const before = o.edit, rev = srv.rev
  const doc = localDoc(before.base)
  const file = fileOf(JSON.stringify({ rev: 7, savedAt: '2026-11-30T10:00:00Z', layout: doc }))
  assert.equal(await o.buildImport(file, env), true)
  const s = o.edit
  assert.notEqual(s.draft, before.draft)
  assert.equal(s.draft.items.length, doc.items.length)
  assert.deepEqual(s.draft.zones, [{ cell: [3, 4] }])
  assert.ok(projectless(s.draft), 'no project name in the draft')
  assert.equal('junk' in s.draft, false)
  assert.equal(s.dirty, true)
  assert.equal(s.base, before.base, 'the base unchanged: nothing saved')
  assert.equal(srv.rev, rev, 'no Done')
  assert.equal(noteOf(o), 'build.import.done')
  assert.equal(o.building, true)
  // the usual draft autosave carries no project either
  await o.buildSaveDraft()
  await settle()
  assert.ok(srv.draft && projectless(srv.draft), 'the saved draft has no project')
  // one step of the history: undo brings the draft before back
  o.buildDo({ type: 'undo' })
  assert.equal(o.edit.draft, before.draft)
  o.buildStop()
})

test('a bare layout document is taken too', async () => {
  const { o } = await building()
  const doc = localDoc(o.edit.base)
  assert.equal(await o.buildImport(fileOf(JSON.stringify(doc)), env), true)
  assert.deepEqual(o.edit.draft.zones, [{ cell: [3, 4] }])
  assert.equal(noteOf(o), 'build.import.done')
  o.buildStop()
})

test("a file whose zones carry no project (exported from the hub) is taken, those zones left out", async () => {
  const { o } = await building()
  const doc = { ...localDoc(o.edit.base), zones: [{ cell: [3, 4] }] }
  assert.equal(await o.buildImport(fileOf(JSON.stringify(doc)), env), true)
  assert.equal(o.edit.draft.items.length, doc.items.length)
  assert.equal(noteOf(o), 'build.import.done')
  o.buildStop()
})

for (const [what, file, key] of [
  ['over MAX_BYTES', () => fileOf('{}', { size: LayoutSchema.MAX_BYTES + 1 }), 'build.import.tooBig'],
  ['over MAX_BYTES once read', () => fileOf('"' + 'x'.repeat(LayoutSchema.MAX_BYTES) + '"', { size: 0 }),
    'build.import.tooBig'],
  ['not JSON', () => fileOf('{"v": 1, size'), 'build.import.notJson'],
  ['refused by vet', () => fileOf(JSON.stringify({ v: 1, size: 'zz', items: 'no' })), 'build.import.invalid'],
  ['not a document', () => fileOf('[1, 2]'), 'build.import.invalid'],
  ['the default layout (layout: null)', () => fileOf(JSON.stringify({ rev: 3, savedAt: null, layout: null })),
    'build.import.default'],
  ['unreadable', () => fileOf('{}', { fail: true }), 'build.import.readFailed'],
]) {
  test(`a file ${what}: one line said, the builder unchanged`, async () => {
    const { o, asked } = await building()
    const before = o.edit, n = asked.length
    assert.equal(await o.buildImport(file(), env), false)
    assert.equal(o.edit, before, 'the builder unchanged')
    assert.equal(noteOf(o), key)
    assert.equal(o.building, true)
    assert.equal(asked.length, n, 'nothing sent')
    o.buildStop()
  })
}

test('nothing happens outside own mode or out of the builder', async () => {
  const { o } = await building()
  const doc = JSON.stringify(localDoc(o.edit.base))
  o.ownMode = false
  const before = o.edit
  assert.equal(await o.buildImport(fileOf(doc), env), false)
  assert.equal(o.edit, before)
  o.ownMode = true
  o.buildStop()
  assert.equal(await o.buildImport(fileOf(doc), env), false)
})

test('the pure reading: unwrap, vet, strip', () => {
  const base = { v: 1, size: 'm', items: [], zones: [{ cell: [1, 1], project: 'p' }] }
  const a = OwnImport.read(JSON.stringify({ rev: 1, savedAt: 'x', layout: base }))
  const b = OwnImport.read(JSON.stringify(base))
  assert.deepEqual(a.doc.zones, [{ cell: [1, 1] }])
  assert.ok(projectless(a.doc))
  assert.deepEqual(a, b)
  assert.deepEqual(OwnImport.read('nope'), { key: 'build.import.notJson' })
  assert.deepEqual(OwnImport.read('{"rev":1,"savedAt":null,"layout":null}'), { key: 'build.import.default' })
})

test('every new line has its words in all 7 languages, and the note shows them', () => {
  const keys = ['build.import.button', 'build.import.done', 'build.import.tooBig', 'build.import.notJson',
    'build.import.invalid', 'build.import.default', 'build.import.readFailed']
  for (const l of Object.keys(I18N_STRINGS)) for (const k of keys) assert.ok(I18N_STRINGS[l][k], l + ' ' + k)
  assert.match(I18N_STRINGS.en['build.import.tooBig'], /\{kb\}/)
  for (const key of keys.slice(1)) {
    const args = key === 'build.import.tooBig' ? { kb: 256 } : null
    const el = EditUi.note({ building: true, buildNote: { key, args, at: Date.now() }, buildSay() {} })
    assert.ok(texts(el).includes(tr(key, args ? { kb: '256' } : undefined)), key)
  }
})

// I1 (the final review): the import's bare zones ({cell}, no project) are what the hub's own store takes at Done
test('an imported zoned local file is saved by the hub store: draft and Done both 200', async () => {
  const { createRequire } = await import('node:module')
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path')
  const require = createRequire(import.meta.url)
  const { openData } = require('../hub/data.js')
  const { createLayouts } = require('../hub/layouts.js')
  const db = openData(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'own-import-')), 'hub.sqlite'))
  const u = db.createUser({ googleSub: 'imp', email: 'imp@example.com', accountSecretEnc: new Uint8Array([1]),
    ip: '10.0.0.1', now: 1000 })
  const id = db.createIsland({ id: 'islimp', userId: u.id, name: 'Imp', nameKey: 'imp', color: '#fff', now: 1000 }).id
  const store = createLayouts({ db, live: { setRev() {} }, deps: { now: Date.now }, names: { banned: [] } },
    { check: async () => [], migrate: loadWeb('layout-migrate').LayoutMigrate, schema: LayoutSchema })
  const { o } = await building()
  assert.equal(await o.buildImport(fileOf(JSON.stringify(localDoc(o.edit.base))), env), true)
  const doc = o.edit.draft
  assert.deepEqual(doc.zones, [{ cell: [3, 4] }])
  o.buildStop()
  const d = await store.saveDraft(id, u.id, { tab: 'tabA', baseRev: 0, layout: doc })
  assert.equal(d.status, 200, JSON.stringify(d.body).slice(0, 200))
  const r = await store.save(id, u.id, { tab: 'tabA', baseRev: 0, layout: doc })
  assert.deepEqual(r.body, { ok: true, rev: 1 })
  assert.deepEqual(JSON.parse(db.getLayout(id).doc).zones, [{ cell: [3, 4] }])
  await store.close()
  db.close()
})
