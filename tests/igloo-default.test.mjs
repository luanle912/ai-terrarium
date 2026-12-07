// GĐ5 Task 13 (G7, Q17 option B): the default island's igloo is written wn: 1 ("winter only"), as the fishing chair is
// written hide: it is drawn only in winter, whether the island is the untouched default (layout: null) or the same
// document saved as the user's own; in the builder out of winter it shows dashed, can be picked, and says so; its first
// edit drops wn and it is drawn all year. A saved document with no wn (GĐ4b's) draws the igloo all year as it did; wn on
// any other piece, or any value but 1, is dropped by LayoutSchema.clean (the document kept). The bears stay winter's.
import './page-env.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { loadWeb } from './web.mjs'
import { recordScene } from './scene-oplog.mjs'

const JULY = '2026-07-20T12:00:00',
  OCT = '2026-10-20T12:00:00',
  DEC = '2026-12-20T12:00:00'
const iglooOf = doc => doc.items.find(it => it.d === 'igloo')
const noWn = doc => ({ ...doc, items: doc.items.map(({ wn, ...it }) => it) })

// ---- in a worker: a frame of the page, counting what it draws of the igloo and the bears ----
if (!isMainThread && workerData && workerData.frame) {
  const { at, doc, own } = workerData.frame
  let igloos = 0,
    bears = 0
  const afterLoad = () => {
    const { ClaudeOffice } = loadWeb('office')
    for (const [name, bump] of [['drawIgloo', () => igloos++], ['drawBear', () => bears++]]) {
      const was = ClaudeOffice.prototype[name]
      ClaudeOffice.prototype[name] = function (...a) {
        bump()
        return was.apply(this, a)
      }
    }
    if (doc) loadWeb('office-scene').adopt(loadWeb('scene-layout').SceneLayout.use(doc, own).legacy)
  }
  recordScene({ at, agents: 0, seed: 1, sleigh: false }, { afterLoad, each: () => ((igloos = 0), (bears = 0)), steps: 20 })
  parentPort.postMessage({ igloos, bears })
}
const frame = (at, doc, own = true) =>
  new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { frame: { at, doc, own } } })
    w.once('message', resolve)
    w.once('error', reject)
  })

// ---- in a worker: the builder's overlay in a month, the dashed cells of its hidden pieces ----
if (!isMainThread && workerData && workerData.overlay) {
  const { at, doc } = workerData.overlay
  const calls = []
  let said = null
  const tap = { put: s => said && said.push(s), wipe() {} }
  const { recordingCanvas } = await import('./scene-oplog.mjs')
  const wrap = { ownerDocument: { createElement: () => recordingCanvas(null, tap) }, appendChild() {}, removeChild() {} }
  let queue = []
  const out = {}
  const each = (i, o) => {
    if (i !== 2) return
    const { EditOverlay } = loadWeb('edit-overlay'),
      { EditState } = loadWeb('edit-state'),
      { LayoutBuild } = loadWeb('layout-build'),
      { LayoutRules } = loadWeb('layout-rules')
    const rebuild = d => {
      const built = LayoutBuild.build(d, { own: true })
      return { built, issues: LayoutRules.check(d, built, { before: null }) }
    }
    const ov = EditOverlay.create(wrap, { raf: f => queue.push(f), caf() {} })
    const s = EditState.init({ base: doc, baseRev: 1, rebuild }),
      view = { rk: o.k || 2, host: o, t: 10 }
    said = []
    ov.draw(s, view)
    for (const f of queue.splice(0)) f(0)
    // the cells of the one dashed stroke in the hidden colour: the moveTo calls since the path began
    const at = said.findIndex(c => c.startsWith('stroke(') && c.includes('#b07cf0'))
    let from = at
    while (from > 0 && !said[from].startsWith('beginPath(')) from--
    out.dashed = at < 0 ? 0 : said.slice(from, at).filter(c => c.startsWith('moveTo(')).length
    out.winter = !!(o.look && o.look.extras.has('igloo'))
    calls.push(1)
  }
  recordScene({ at, agents: 0, seed: 1, sleigh: false }, { afterLoad: () => {}, each, steps: 5 })
  parentPort.postMessage(out)
}
const overlay = (at, doc) =>
  new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { overlay: { at, doc } } })
    w.once('message', resolve)
    w.once('error', reject)
  })

if (isMainThread) {
  const { LayoutDefault } = loadWeb('layout-default')
  const { LayoutSchema } = loadWeb('layout-schema')
  const { LayoutOps } = loadWeb('layout-ops')
  const { LayoutBuild } = loadWeb('layout-build')
  const { EditPick } = loadWeb('edit-pick')
  const { I18n } = loadWeb('i18n')
  I18n.setLang('en', { persist: false })

  test('make() writes wn: 1 on the igloo and on nothing else', () => {
    const doc = LayoutDefault.make()
    assert.equal(iglooOf(doc).wn, 1)
    assert.deepEqual(doc.items.filter(it => 'wn' in it).map(it => it.d), ['igloo'])
    // (the events' own pieces carry none either)
    assert.deepEqual(LayoutDefault.make({ events: ['christmas'] }).items.filter(it => 'wn' in it).map(it => it.d), ['igloo'])
    assert.equal(LayoutSchema.clean(doc).ok, true)
  })

  test('the schema drops wn from any piece but the igloo, and any value but 1; the document is kept', () => {
    const doc = LayoutDefault.make()
    const mess = {
      ...doc,
      items: doc.items.map(it => (it.d === 'tree' ? { ...it, wn: 1 } : it.d === 'igloo' ? { ...it, wn: 2 } : it)),
    }
    const r = LayoutSchema.clean(mess)
    assert.equal(r.ok, true, JSON.stringify(r.errors))
    assert.equal(r.doc.items.some(it => 'wn' in it), false, 'every stray wn is gone')
    assert.equal(r.doc.items.length, doc.items.length, 'no item lost')
    for (const bad of [true, 0, '1', null]) {
      const q = LayoutSchema.clean({ ...doc, items: doc.items.map(it => (it.d === 'igloo' ? { ...it, wn: bad } : it)) })
      assert.equal(q.ok, true)
      assert.equal('wn' in iglooOf(q.doc), false, String(bad))
    }
    assert.equal(iglooOf(LayoutSchema.clean(doc).doc).wn, 1, 'wn: 1 on the igloo stays')
  })

  test('the igloo\'s first edit (a move) drops wn; a move of another piece leaves it', () => {
    const doc = LayoutDefault.make(),
      ig = iglooOf(doc)
    const moved = LayoutOps.moveItems(doc, [ig.id], 1, 0)
    assert.equal('wn' in iglooOf(moved), false, 'moved')
    assert.equal(iglooOf(moved).x, ig.x + 1)
    const tree = doc.items.find(it => it.d === 'tree')
    assert.equal(iglooOf(LayoutOps.moveItems(doc, [tree.id], 1, 0)).wn, 1, 'a tree moved')
    // (the igloo has no colour to restyle; a patch that changes nothing is no edit)
    assert.equal(iglooOf(LayoutOps.setItem(doc, ig.id, {})).wn, 1, 'a patch that changes nothing')
    assert.equal('wn' in iglooOf(LayoutSchema.clean(moved).doc), false)
  })

  test('layout: null and the default saved as the user\'s own draw the igloo in winter only; the bears too', async () => {
    const doc = LayoutDefault.make()
    for (const [name, d, own] of [['layout: null', null, false], ['saved make()', doc, true]]) {
      const july = await frame(JULY, d, own),
        oct = await frame(OCT, d, own),
        dec = await frame(DEC, d, own)
      assert.equal(july.igloos, 0, name + ': no igloo in July')
      assert.equal(oct.igloos, 0, name + ': none in October')
      assert.ok(dec.igloos > 0, name + ': the igloo in December')
      assert.equal(july.bears, 0, name + ': no bear in July')
    }
  })

  test('the igloo moved is drawn in July; a saved document with no wn draws it all year as GĐ4b did', async () => {
    const doc = LayoutDefault.make(),
      ig = iglooOf(doc)
    const moved = LayoutOps.moveItems(doc, [ig.id], 1, 0)
    assert.ok((await frame(JULY, moved)).igloos > 0, 'moved: July')
    assert.ok((await frame(DEC, moved)).igloos > 0, 'moved: December')
    const old = noWn(doc)
    assert.ok((await frame(JULY, old)).igloos > 0, 'no wn: July (not upgraded)')
    assert.equal('wn' in iglooOf(old), false)
    assert.equal((await frame(JULY, old)).bears, 0, 'its bears still winter\'s')
  })

  test('in the builder out of winter the igloo is dashed, in winter it is not; it can be picked', async () => {
    const doc = LayoutDefault.make()
    const oct = await overlay(OCT, doc),
      dec = await overlay(DEC, doc),
      oldOct = await overlay(OCT, noWn(doc))
    assert.equal(oct.winter, false)
    assert.equal(dec.winter, true)
    const feet = 4 // the igloo's 2 x 2 cells
    assert.equal(oct.dashed, dec.dashed + feet, 'October: the igloo\'s cells dashed beside the chair\'s')
    assert.equal(oldOct.dashed, dec.dashed, 'a document with no wn: nothing more dashed')
    // picked at its cell with the pointer (a pick box of its own, drawn or not)
    const built = LayoutBuild.build(doc, { own: true }),
      ig = iglooOf(doc),
      { OX, OY, LW, LH } = built.frame,
      view = { k: 2, OX, OY, LW, LH, cam: { z: 1, tx: 0, ty: 0 }, rect: { left: 0, top: 0, width: LW * 2 } },
      [sx, sy] = EditPick.tileToScreen(ig.x + 1, ig.y + 1, 0, view)
    const hit = EditPick.pickItem(built, view, sx, sy)
    assert.equal(hit, ig.id)
  })

  test('selected out of winter the igloo says what it is: build.igloo.winter; in winter, or edited, nothing', () => {
    globalThis.React ??= { createElement: () => null, Component: class {} }
    const real = globalThis.React.createElement
    globalThis.React.createElement = (type, props, ...kids) => ({ type, props: props || {}, kids: kids.flat(Infinity) })
    try {
      const { EditProps } = loadWeb('edit-props')
      const { EditState } = loadWeb('edit-state')
      const { LayoutRules } = loadWeb('layout-rules')
      const rebuild = d => {
        const built = LayoutBuild.build(d, { own: true })
        return { built, issues: LayoutRules.check(d, built, { before: null }) }
      }
      const doc = LayoutDefault.make(),
        ig = iglooOf(doc)
      const text = (el, out = []) => {
        if (el == null || el === false) return out
        if (typeof el === 'string') return (out.push(el), out)
        if (Array.isArray(el)) return (el.forEach(n => text(n, out)), out)
        ;(el.kids || []).forEach(n => text(n, out))
        return out
      }
      const panelOf = (d, look) => {
        let s = EditState.init({ base: d, baseRev: 1, rebuild })
        s = { ...s, sel: [ig.id] }
        return text(EditProps.panel({ edit: s, look, buildDo() {} }, { thumb: () => null })).join('|')
      }
      const note = I18n.tr('build.igloo.winter')
      assert.notEqual(note, 'build.igloo.winter', 'the string exists')
      assert.ok(panelOf(doc, { extras: new Set() }).includes(note), 'October')
      assert.ok(!panelOf(doc, { extras: new Set(['igloo', 'bear']) }).includes(note), 'winter')
      assert.ok(!panelOf(noWn(doc), { extras: new Set() }).includes(note), 'no wn')
    } finally {
      globalThis.React.createElement = real
    }
  })
}
