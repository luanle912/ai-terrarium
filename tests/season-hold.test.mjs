// GĐ5 final review (2026-12-01): a piece hidden out of its season holds its box (I1), the dock's rule on a saved
// document is a warning (M1), the EXIT dropped back on its own edge keeps its u (M2), the inventory's places question
// is kept per (draft, events, text, tab) (M5).
// I1: out of season the stroke's preview and the commit refuse a wall through a hidden piece's box and a floor erased
// under a floor piece (fit.hidden; the commit by the warnings an edit may not bring, EditCommit.HOLD). A document saved
// so before is a warning on the page with the event on (warn.shownGround, warn.shownEdge) and on the server with none
// (warn.hiddenBare, warn.hiddenEdge): the same rejects both ways, Done allowed, the store takes it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { loadWeb } from './web.mjs'

globalThis.React ??= { createElement: () => null, Component: class {} }
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutRules } = loadWeb('layout-rules')
const { LayoutOps } = loadWeb('layout-ops')
const { LayoutSeed } = loadWeb('layout-seed')
const { LayoutDefault } = loadWeb('layout-default')
const { EditState } = loadWeb('edit-state')
const { EditCommit } = loadWeb('edit-commit')
const { EditText } = loadWeb('edit-text')
const { EditInventory } = loadWeb('edit-inventory')
const { BuildLand } = loadWeb('build-land')
const { I18n } = loadWeb('i18n')
const { createLayoutStore } = createRequire(import.meta.url)('../lib/layout-store.js')

const XMAS = ['christmas', 'winter'] // (12-20: SceneLayout.events())
const build = (doc, events) => LayoutBuild.build(doc, { events, own: true })
const check = (doc, events) => LayoutRules.check(doc, build(doc, events), {})
const open = list => list.filter(q => q.cls === 'reject' || q.cls === 'pending').map(q => q.code + ' ' + q.id)
const codes = (list, id) => list.filter(q => q.id === id).map(q => q.cls + ' ' + q.code)
// the default's big tree as a fresh Build open at 12-20 gives it, saved as the user's own
const seeded = () => LayoutSeed.dflt(XMAS)
const treeOf = doc => doc.items.find(it => it.d === 'event.big-tree')
// the builder on doc with the events, building as the page does (own, the events on, the rules' check)
const stateOn = (doc, events) =>
  EditState.init({
    base: doc,
    baseRev: 1,
    events,
    rebuild: (d, prev) => {
      const built = build(d, events)
      return { built, issues: LayoutRules.check(d, built, { before: null }), doc: d }
    },
  })
// the two edits of out of season: the floor under the tree erased, a wall through its box
const erased = (doc, t) => LayoutOps.eraseFloor(doc, [t.x, t.y, t.x + 1, t.y + 1])
const walled = (doc, t) => LayoutOps.drawWall(doc, `${t.x + 1},${t.y},w`, 2, { k: 'wall', st: 'white' })

test('out of season, the big tree hidden: an erase over its floor and a wall through its box are refused', () => {
  const doc = seeded(),
    t = treeOf(doc),
    b = build(doc, [])
  assert.deepEqual(b.hidden.filter(h => h.d === 'event.big-tree').map(h => h.id), [t.id])
  const shell = cand => LayoutRules.fitsShell(b, cand).filter(q => q.code === 'fit.hidden')
  // the stroke's preview
  const er = shell({ kind: 'floor', rect: [t.x - 1, t.y - 1, t.x + 3, t.y + 3], erase: true })
  assert.deepEqual(er.map(q => [q.cls, q.cells.length]), [['reject', 4]], 'the erase over its four cells')
  assert.deepEqual(shell({ kind: 'floor', rect: [t.x + 3, t.y, t.x + 5, t.y + 2], erase: true }), [], 'beside it')
  assert.deepEqual(shell({ kind: 'path', rect: [t.x, t.y, t.x + 2, t.y + 2], erase: true }), [], 'a path erased')
  const w = shell({ kind: 'wall', e: `${t.x + 1},${t.y - 1},w`, n: 4, erase: false })
  assert.deepEqual(w.map(q => [q.cls, q.cells]), [['reject', [[t.x, t.y], [t.x, t.y + 1]]]], 'two edges inside')
  assert.deepEqual(shell({ kind: 'wall', e: `${t.x},${t.y + 1},n`, n: 2, erase: false }).length, 1, 'an n line')
  assert.deepEqual(shell({ kind: 'wall', e: `${t.x},${t.y},n`, n: 2, erase: false }), [], 'on its rim')
  assert.deepEqual(shell({ kind: 'wall', e: `${t.x + 2},${t.y},w`, n: 2, erase: false }), [], 'beside it')
  I18n.setLang('en', { persist: false })
  assert.equal(EditText.issue(w[0]), 'A piece hidden until its season stands here')
  // the commit (whatever made the edit): refused with its warning, the draft kept
  const s = stateOn(doc, [])
  for (const [op, code] of [[erased, 'warn.hiddenBare'], [walled, 'warn.hiddenEdge']]) {
    const r = EditCommit.commit(s, d => op(d, t))
    assert.equal(r.draft, s.draft, code)
    assert.equal(r.status.code, code)
    assert.ok(EditCommit.HOLD.has(code))
  }
  // an edit elsewhere is taken
  const ok = EditCommit.commit(s, d => LayoutOps.addItem(d, { d: 'bush', x: 2, y: 18 }).doc)
  assert.notEqual(ok.draft, s.draft)
  assert.equal(ok.status, null)
})

test('at Christmas, the big tree standing: the same two edits are refused at the commit (warn.shown*)', () => {
  const doc = seeded(),
    t = treeOf(doc),
    s = stateOn(doc, XMAS)
  assert.deepEqual(open(s.issues), [])
  for (const [op, code] of [[erased, 'warn.shownGround'], [walled, 'warn.shownEdge']]) {
    const r = EditCommit.commit(s, d => op(d, t))
    assert.equal(r.draft, s.draft, code)
    assert.equal(r.status.code, code)
  }
  // the ghost of the tree dragged onto the lawn or across a wall: refused as ever
  const b = build(walled(doc, t), XMAS)
  assert.ok(LayoutRules.fits(b, { id: t.id, d: t.d, x: t.x, y: t.y }).some(q => q.code === 'fit.edge'))
})

// The PO's case: a document saved before the fix, its tree's floor erased or a wall run through its box out of
// season, opened at 12-20. The page (the event on) and the server (none) give the same rejects (none), each a warning;
// Done is allowed and the store takes the document.
for (const [name, op, page, server] of [
  ['floor erased', erased, 'warn.shownGround', 'warn.hiddenBare'],
  ['wall through the box', walled, 'warn.shownEdge', 'warn.hiddenEdge'],
])
  test(`the default's big tree, ${name} while hidden, at 12-20: a warning, Done allowed, the store takes it`,
    async () => {
      const doc = op(seeded(), treeOf(seeded())),
        id = treeOf(doc).id
      const on = check(doc, XMAS),
        off = check(doc, [])
      assert.deepEqual(codes(on, id), ['warn ' + page], 'the page at 12-20')
      assert.deepEqual(codes(off, id).filter(c => c !== 'warn warn.eventHidden'), ['warn ' + server], 'the server')
      assert.deepEqual(open(on), [], 'Done allowed (nothing pending, nothing refused)')
      assert.deepEqual(open(off), [])
      // parity: the same reject codes with no event and with Christmas
      const rej = list => [...new Set(list.filter(q => q.cls === 'reject').map(q => q.code))].sort()
      assert.deepEqual(rej(on), rej(off))
      // the builder opened on it at 12-20: Done on, and an edit elsewhere taken (the warning was there before)
      const s = stateOn(doc, XMAS)
      assert.deepEqual(open(s.issues), [])
      const next = EditCommit.commit(s, d => LayoutOps.addItem(d, { d: 'bush', x: 2, y: 18 }).doc)
      assert.equal(next.status, null)
      assert.deepEqual(codes(next.issues, id), ['warn ' + page])
      I18n.setLang('en', { persist: false })
      assert.ok(EditText.issue(on.find(q => q.code === page)).length > 10)
      // the server's store (its worker checks with no event on): the draft and Done's put
      const store = await createLayoutStore(fs.mkdtempSync(path.join(os.tmpdir(), 'terr-hold-')))
      assert.equal((await store.putDraft(doc, { tab: 'A', baseRev: 0 })).ok, true, 'the draft taken')
      const put = await store.put(doc, 0, { tab: 'A' })
      assert.equal(put.ok, true, 'Done saves it: ' + JSON.stringify(put))
    })

test('M1: a saved piece on the dock is a warning (Done on, the store takes it); an edit bringing one is refused', async () => {
  const b = LayoutDefault.blank('s'),
    [x, y] = BuildLand.LANDING.s
  const doc = { ...b, items: [...b.items, { id: 'i900', d: 'pot', x, y }], nextId: 901 }
  const issues = check(doc, [])
  assert.deepEqual(open(issues), [])
  assert.deepEqual(codes(issues, 'i900'), ['warn warn.dock'])
  const store = await createLayoutStore(fs.mkdtempSync(path.join(os.tmpdir(), 'terr-dock-')))
  assert.equal((await store.put(doc, 0, { tab: 'A' })).ok, true)
  // the ghost refuses it; an edit that brings one (a path's tile laid by any way) is refused at the commit
  assert.ok(LayoutRules.fits(build(b, []), { d: 'pot', x, y }).some(q => q.code === 'fit.dock'))
  const s = stateOn(b, [])
  const r = EditCommit.commit(s, d => LayoutOps.paintPath(d, [x, y, x + 1, y + 1], { st: 'stone' }))
  assert.equal(r.draft, s.draft)
  assert.equal(r.status.code, 'warn.dock')
})

test('M2: the EXIT door dropped back on its own edge keeps its u: no change, no command', () => {
  const doc = LayoutDefault.make(),
    exit = doc.items.find(it => it.d === 'door.exit')
  assert.equal(exit.u, -0.5)
  assert.equal(LayoutOps.moveMount(doc, exit.id, exit.at), doc)
})

test('M5: the inventory\'s places question is kept per draft, events, text and tab', () => {
  const s = stateOn(LayoutDefault.make(), [])
  const host = { edit: s, buildTab: 'block', buildFind: '', buildFindIme: false }
  const { CatalogNames } = loadWeb('catalog-names'),
    name = CatalogNames.name
  let n = 0
  CatalogNames.name = d => (n++, name(d))
  try {
    assert.equal(EditInventory.onPlaces(host), true)
    host.buildFind = 'xyz'
    assert.equal(EditInventory.onPlaces(host), false)
    const after = n
    for (let i = 0; i < 50; i++) EditInventory.onPlaces(host)
    assert.equal(n, after, 'asked again: nothing searched')
    host.buildFind = ''
    host.buildTab = 'office'
    assert.equal(EditInventory.onPlaces(host), false, 'another tab')
  } finally {
    CatalogNames.name = name
  }
})

test('out of season, a lake, a mountain or its shadow over the hidden big tree: the ghost refused (fit.hidden)', () => {
  let doc = LayoutOps.reset(LayoutDefault.make(), 'blank')
  const b0 = build(doc, XMAS),
    free = (d, b) => !LayoutRules.fits(b, d).some(q => q.cls === 'reject')
  let at = null
  for (let y = 0; y < 25 && !at; y++)
    for (let x = 0; x < 30 && !at; x++) if (free({ d: 'scenery.lake.s', x, y }, b0)) at = [x, y]
  doc = LayoutOps.addItem(doc, { d: 'event.big-tree', x: at[0] + 1, y: at[1] + 1 }).doc
  const b = build(doc, [])
  assert.equal(b.hidden.length, 1)
  const lake = LayoutRules.fits(b, { d: 'scenery.lake.s', x: at[0], y: at[1] }).filter(q => q.code === 'fit.hidden')
  assert.equal(lake.length, 1, 'the lake over it')
  assert.ok(lake[0].cells.some(([x, y]) => x === at[0] + 1 && y === at[1] + 1))
  // check() of a document saved so is the scenery's as before: nothing new from this rule
  assert.ok(!check(doc, []).some(q => q.code === 'fit.hidden'))
})
