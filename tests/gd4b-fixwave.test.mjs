// GĐ4b's fix wave (.superpowers/sdd/2026-11-24-island-builder-gd4b-plan/fix-wave-brief.md): the big scenery in the
// builder after the whole-branch review and the user-story audit.
//   - B-04 / M6: Ctrl+D copies a lake or a mountain as it copies any piece (beside it, where it fits as a placed one
//     would; at its cap the limit says so; with no room near, the status says that, never "Overlaps")
//   - B-13 / M1: a lake's move ghost holds what rides it (its fishing chair, its pavilion, its falls) where each would
//     land: every green move of every lake of the default (its chair shown), terrain('l') and terrain('s') within 8
//     cells is taken on the drop
//   - B-14: a lake whose water meets the sea only on its east side (+x): since GĐ5 Q16 a flipped falls pours there,
//     so it is put down, pending (lake.spill, args.east), the words saying to put a waterfall there and press R; a
//     lake meeting the sea on its south side is put down, and lake.spill says to put a waterfall on its edge
//   - M3: a mountain whose shadow would cover the landing (where people come onto the island) is refused, its ghost
//     and check() alike (fit.shadow, args.landing), with words that say so
//   - M4: a lake put down is given its shape tile s (where it is put), so the migration's seed (LayoutShrink.seed,
//     keyed on GĐ4a's place) never takes it for a GĐ4a lake on reload; its picture is the same either way
//   - M5: the schema takes a lake's options o only on a lake, its keys the four switches, each true or false; the
//     island's image key and the drawing read them the same way (a switch is off only when false)
//   - M7: the land's and the land art's numbers by key are the last few kept (as the shell's): a key seen again soon
//     keeps its number, one dropped long ago gets a new one (its land only built again)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { oldBlank } from './gd4a-docs.mjs'
import { terrain } from '../tools/fixtures/terrain-layout.js'

globalThis.React ??= { createElement: () => null, Component: class {} }
globalThis.document ??= { documentElement: {} }
const { I18n } = loadWeb('i18n')
I18n.setLang('en', { persist: false })
const { EditState } = loadWeb('edit-state')
const { EditText } = loadWeb('edit-text')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutMigrate } = loadWeb('layout-migrate')
const { LayoutOps } = loadWeb('layout-ops')
const { LayoutReach } = loadWeb('layout-reach')
const { LayoutRules } = loadWeb('layout-rules')

const rebuild = (doc, prev) => {
  const built = LayoutBuild.build(doc, { own: true, prev: prev ? prev.built : null })
  return { built, issues: LayoutRules.check(doc, built, { before: prev ? LayoutReach.of(prev.built) : null }) }
}
const stateOf = doc => EditState.init({ base: doc, baseRev: 0, rebuild })
const reduce = (s, ...actions) => actions.reduce((q, a) => EditState.reduce(q, a), s)
const rejects = issues => issues.filter(q => q.cls === 'reject')
const add = (doc, d, x, y) => LayoutOps.addItem(doc, { d, x, y })

test('B-04: Ctrl+D on a lake or a mountain on the large island: one command, a copy beside it, no reject', () => {
  for (const [d, at] of [
    ['scenery.lake.s', [14, 10]],
    ['scenery.mountain.s', [14, 10]],
    ['scenery.lake.l', [10, 6]],
    ['scenery.mountain.l', [10, 6]],
  ]) {
    const put = add(LayoutDefault.blank('l'), d, ...at)
    let s = stateOf(put.doc)
    assert.deepEqual(rejects(s.issues), [], d + ' placed clean')
    s = reduce(s, { type: 'select', ids: [put.id] }, { type: 'dup' })
    assert.equal(s.status, null, d + ': ' + (s.status && EditText.issue(s.status.issue)))
    assert.equal(s.past.length, 1, d + ': one command')
    const copies = s.draft.items.filter(it => it.d === d)
    assert.equal(copies.length, 2, d)
    assert.deepEqual(s.sel, [copies[1].id], 'the copy selected')
    assert.deepEqual(rejects(s.issues), [], d + ': the copy breaks no rule')
  }
})

test('B-04: the copy of a lake is the lake alone (Q6): its pavilion, falls and chair stay with the first', () => {
  // GĐ4a's large blank: the default's lake with its pavilion, falls and fishing chair
  let s = stateOf(LayoutMigrate.up(oldBlank('l')).doc)
  const before = s.draft.items.length
  s = reduce(s, { type: 'select', ids: ['lake'] }, { type: 'dup' })
  assert.equal(s.status, null, s.status && EditText.issue(s.status.issue))
  assert.equal(s.draft.items.length, before + 1, 'one new item')
  assert.equal(s.draft.items.at(-1).d, 'scenery.lake.l')
  assert.deepEqual(rejects(s.issues), [])
})

test('B-04: at its cap the limit refuses the copy; with no room near, the status says so, never "Overlaps"', () => {
  // the small island holds two lakes: a third is the limit's
  let doc = LayoutDefault.blank('s')
  const a = add(doc, 'scenery.lake.s', 6, 6)
  const b = add(a.doc, 'scenery.lake.s', 16, 6)
  let s = reduce(stateOf(b.doc), { type: 'select', ids: [a.id] }, { type: 'dup' })
  assert.equal(s.past.length, 0)
  assert.match(s.status.issue.code, /^limit\./)
  // the default lake and mountain on the crowded default island: nowhere near is free
  for (const id of ['lake', 'mountain']) {
    s = reduce(stateOf(LayoutDefault.make()), { type: 'select', ids: [id] }, { type: 'dup' })
    assert.equal(s.past.length, 0)
    assert.equal(s.status.issue.code, 'dup.room')
    assert.equal(EditText.issue(s.status.issue), I18n.tr('build.dup.room'))
    assert.doesNotMatch(EditText.issue(s.status.issue), /Overlaps/)
  }
})

test('B-13: a lake\'s move ghost is green only where the drop takes it, what rides it included', () => {
  const unhide = d => ({ ...d, items: d.items.map(({ hide, ...it }) => it) })
  for (const [name, doc] of [
    ['default, its chair shown', unhide(LayoutDefault.make({ events: [] }))],
    ['terrain(l)', terrain('l')],
    ['terrain(s)', terrain('s')],
  ]) {
    const s0 = stateOf(doc)
    let green = 0
    const wrong = []
    for (const lake of doc.items.filter(it => it.d.startsWith('scenery.lake.'))) {
      const from = { x: lake.x, y: lake.y, z: 0 }
      const held = reduce(s0, { type: 'down', tile: from, id: lake.id })
      assert.ok(held.drag && held.drag.rides.length, name + ' ' + lake.id + ' has riders')
      for (let dx = -8; dx <= 8; dx++)
        for (let dy = -8; dy <= 8; dy++) {
          if (!dx && !dy) continue
          const s = reduce(held, { type: 'move', tile: { x: lake.x + dx, y: lake.y + dy, z: 0 }, id: lake.id })
          if (!s.drag.ok) continue
          green++
          const done = reduce(s, { type: 'up' })
          if (done.past.length !== 1) wrong.push(`${lake.id} ${dx},${dy} ${done.status && done.status.code}`)
        }
    }
    assert.ok(green > 0, name)
    assert.deepEqual(wrong, [], name + ': green, then refused on the drop')
  }
})

test('B-13: a fishing chair\'s ghost in a mountain\'s shadow is fit.shadow, as any piece\'s (its lake taking it there)',
  () => {
  const doc = LayoutDefault.blank('l')
  doc.items.push({ id: 'm', d: 'scenery.mountain.l', x: 10, y: 6 })
  const built = LayoutBuild.build(doc, { own: true })
  // a shadow cell no one walks: the first the tree's ghost is refused on
  const S = loadWeb('scenery-stamp').SceneryStamp.of('scenery.mountain.l')
  const [dx, dy] = S.shadow.find(([a, b]) => !S.walkable.some(([p, q]) => p === a && q === b))
  const at = { x: 10 + dx, y: 6 + dy, f: 0 }
  assert.ok(LayoutRules.fits(built, { d: 'tree', ...at }).some(q => q.code === 'fit.shadow'))
  const chair = LayoutRules.fits(built, { d: 'fishing-chair', ...at })
  assert.ok(chair.some(q => q.code === 'fit.shadow' && q.cls === 'reject'), JSON.stringify(chair.map(q => q.code)))
  // check() keeps finding it as the mountain's, once
  doc.items.push({ id: 'c', d: 'fishing-chair', ...at })
  const all = LayoutRules.check(doc, LayoutBuild.build(doc, { own: true }), {}).filter(q => q.code === 'fit.shadow')
  assert.deepEqual(all.map(q => q.id), ['m'])
})

// (GĐ5 Task 12, Q16 turned B-14 round: a flipped falls pours over its +x side, so the east-only lake is mended where it
// is; tests/mirror-flip.test.mjs has the rest)
test('B-14 (GĐ5 Q16): a lake meeting the sea only to the east goes down, pending, and takes a flipped falls; one ' +
  'meeting it to the south takes a falls', () => {
  const tile = (x, y) => ({ x, y, z: 0 })
  // blank('s'): lake.s at (28, 0) meets the sea on its east side only; at (3, 9) on its south side
  let s = stateOf(LayoutDefault.blank('s'))
  s = reduce(s, { type: 'pick', d: 'scenery.lake.s' }, { type: 'move', tile: tile(28, 0) })
  assert.equal(s.placing.ok, true, s.placing.why && s.placing.why.code)
  // the same lake put there by a document (a draft from before): check() says pending, east, and how to mend it
  const doc = LayoutDefault.blank('s')
  doc.items.push({ id: 'k', d: 'scenery.lake.s', x: 28, y: 0 })
  const B = LayoutBuild.build(doc, { own: true }),
    q = LayoutRules.check(doc, B, {}).find(q => q.code === 'lake.spill')
  assert.equal(q.cls, 'pending')
  assert.equal(q.args.east, true)
  const east = EditText.issue(q)
  assert.equal(east, I18n.tr('rules.lake.spill.east'))
  assert.match(east, /press R/)
  // a falls on one of its edge cells: unflipped it pours south onto land (falls.shore), flipped it fits
  const fits = f => q.cells.map(([x, y]) => LayoutRules.fits(B, { d: 'scenery.falls', x, y, f }))
  const clean = out => !out.some(q => q.cls === 'reject' || q.code === 'falls.shore')
  assert.ok(!fits(0).some(clean), 'no unflipped falls fits there')
  assert.ok(fits(1).some(clean), 'a flipped falls fits there')
  s = reduce(s, { type: 'down', tile: tile(28, 0) })
  assert.equal(s.past.length, 1, 'put down')
  // to the south: green, put down; check() asks for a falls, whose ghost on that edge is green
  s = reduce(s, { type: 'move', tile: tile(3, 9) })
  assert.equal(s.placing.ok, true, s.placing.why && s.placing.why.code)
  s = reduce(s, { type: 'down', tile: tile(3, 9) })
  assert.equal(s.past.length, 2)
  const south = s.issues.find(q => q.code === 'lake.spill' && !(q.args && q.args.east))
  assert.ok(south)
  assert.equal(EditText.issue(south), I18n.tr('rules.lake.spill'))
  const fallsAt = south.cells.map(([x, y]) => LayoutRules.fits(s.built, { d: 'scenery.falls', x, y, f: 0 }))
  assert.ok(fallsAt.some(clean), 'a falls fits there')
})

test('M3: a mountain\'s shadow over the landing is refused (fit.shadow, landing), under the mouse and in check', () => {
  const { SceneryStamp } = loadWeb('scenery-stamp')
  for (const size of ['s', 'm', 'l'])
    for (const d of ['scenery.mountain.l', 'scenery.mountain.s']) {
      const doc = LayoutDefault.blank(size)
      const B = LayoutBuild.build(doc, { own: true })
      const [lx, ly] = B.landing
      let n = 0
      for (const [sx, sy] of SceneryStamp.of(d).shadow) {
        const x = lx - sx, y = ly - sy
        const g = LayoutRules.fits(B, { d, x, y, f: 0 })
        const q = g.find(q => q.code === 'fit.shadow')
        assert.ok(q && q.cls === 'reject', `${size} ${d} ${x},${y}: ${JSON.stringify(g.map(q => q.code))}`)
        if (g.some(o => o.cls === 'reject' && o.code !== 'fit.shadow')) continue
        n++
        assert.equal(q.args.landing, true)
        assert.ok(q.cells.some(([a, b]) => a === lx && b === ly))
        assert.equal(EditText.issue(q), I18n.tr('rules.fit.shadow.landing'))
        const more = { ...doc, items: [{ id: 'm', d, x, y }] }
        const out = LayoutRules.check(more, LayoutBuild.build(more, { own: true }), {})
        const c = out.find(q => q.code === 'fit.shadow')
        assert.ok(c && c.id === 'm' && c.args.landing === true, `${size} ${d}: ${JSON.stringify(out)}`)
      }
      assert.ok(n > 0, `${size} ${d}: some place has nothing else against it`)
    }
  // the default: its mountain's shadow nowhere near the landing, nothing to say
  const D = LayoutDefault.make()
  assert.equal(LayoutRules.check(D, LayoutBuild.build(D, { own: true }), {}).some(q => q.code === 'fit.shadow'), false)
})

test('M4: a lake put down at GĐ4a\'s place on a small or large island keeps its look through a reload', () => {
  const { LayoutShrink } = loadWeb('layout-shrink')
  const { SceneryStamp } = loadWeb('scenery-stamp')
  for (const size of ['s', 'l']) {
    const [x, y] = LayoutShrink.AT[size]['scenery.lake.l']
    const put = add(LayoutDefault.blank(size), 'scenery.lake.l', x, y)
    const it = put.doc.items.find(q => q.id === put.id)
    assert.deepEqual(it.s, [x, y], size + ': its shape tile where it is put')
    const up = LayoutMigrate.up(put.doc).doc
    assert.deepEqual(up.items.find(q => q.id === put.id), it, size + ': the reload leaves it as it is')
    assert.equal(LayoutShrink.seed(put.doc), put.doc)
    // the same picture as a lake with no s there (lakeAt reads it.s ?? [x, y])
    const def = { id: 'scenery.lake.l' }
    assert.deepEqual(SceneryStamp.lakeAt({ it, def }), SceneryStamp.lakeAt({ it: { ...it, s: undefined }, def }))
  }
  // the small lake too; not a mountain, nor any other piece
  const s = add(LayoutDefault.blank('l'), 'scenery.lake.s', 14, 10)
  assert.deepEqual(s.doc.items.find(q => q.id === s.id).s, [14, 10])
  const m = add(LayoutDefault.blank('l'), 'scenery.mountain.s', 14, 10)
  assert.equal(m.doc.items.find(q => q.id === m.id).s, undefined)
  const t = add(LayoutDefault.blank('l'), 'tree', 14, 10)
  assert.equal(t.doc.items.find(q => q.id === t.id).s, undefined)
})

test('M5: o only on a lake, its keys the four switches, each a boolean; the art key and the drawing agree', () => {
  const { LayoutSchema } = loadWeb('layout-schema')
  const d = LayoutDefault.make()
  const with_ = (id, o) => ({ ...d, items: d.items.map(it => (it.id === id ? { ...it, o } : it)) })
  assert.equal(LayoutSchema.clean(with_('lake', { lotus: false })).ok, true)
  assert.equal(LayoutSchema.clean(with_('lake', { ducks: true, fish: false, weed: false, lotus: true })).ok, true)
  assert.equal(LayoutSchema.clean(with_('lake', {})).ok, true)
  for (const bad of [{ lotus: 0 }, { ducks: 'no' }, { junk: { a: 1 } }, { lotus: null }, [false], 'x'])
    assert.equal(LayoutSchema.clean(with_('lake', bad)).ok, false, JSON.stringify(bad))
  assert.equal(LayoutSchema.clean(with_('desk.0', { x: 1 })).ok, false, 'a desk has no options')
  assert.equal(LayoutSchema.clean(with_('desk.0', { lotus: false })).ok, false)
  assert.equal(LayoutSchema.clean(with_('mountain', { lotus: false })).ok, false)
  const small = LayoutOps.addItem(LayoutDefault.blank('l'), { d: 'scenery.lake.s', x: 14, y: 10 })
  const sm = { ...small.doc, items: small.doc.items.map(it => ({ ...it, o: { weed: false } })) }
  assert.equal(LayoutSchema.clean(sm).ok, true, 'the small lake too')
  // the drawing reads a switch as off only when it is false, as the island image's key does (layout-build landKey)
  const { SceneryStamp } = loadWeb('scenery-stamp')
  const def = { id: 'scenery.lake.l' }, it = d.items.find(q => q.id === 'lake')
  const lake = o => SceneryStamp.lakeAt({ it: { ...it, o }, def })
  assert.deepEqual(lake({ lotus: 0, ducks: 'no' }).o, { ducks: true, fish: true, weed: true, lotus: true })
  assert.ok(lake({ lotus: 0 }).lotus.length > 0, 'not false: the lotus drawn')
  assert.equal(lake({ lotus: false }).lotus.length, 0)
})

test('M7: the land\'s keys are the last few kept: one seen again soon keeps its number, one long gone a new one',
  () => {
  const at = x => {
    const doc = LayoutDefault.blank('l')
    doc.items.push({ id: 'k', d: 'scenery.lake.s', x, y: 10 })
    return LayoutBuild.build(doc, { own: true }).rev
  }
  const a = at(4)
  at(5)
  const again = at(4)
  assert.equal(again.land, a.land, 'seen again soon: the same land')
  assert.equal(again.art, a.art)
  for (let x = 6; x < 6 + 60; x++) at(x % 30 === 4 ? 3 : x)
  const late = at(4)
  assert.notEqual(late.land, a.land, 'long gone: a new number (its land built again)')
  assert.notEqual(late.art, a.art)
})

test('B-04 round 2: a lone falls or fishing chair copied where its own rule holds; else its own words', () => {
  // GĐ4a's large blank: its falls at the lake's south lip, a copy one or two cells west along it
  let s = stateOf(LayoutMigrate.up(oldBlank('l')).doc)
  s = reduce(s, { type: 'select', ids: ['falls'] }, { type: 'dup' })
  assert.equal(s.status, null, s.status && EditText.issue(s.status.issue))
  const copy = s.draft.items.at(-1)
  assert.equal(copy.d, 'scenery.falls')
  assert.deepEqual(s.issues.filter(q => q.cls !== 'warn').filter(q => q.id === copy.id), [], 'it pours')
  // on a bare lawn no copy can face a lake or pour: the rule's own words, not "Overlaps"
  for (const [d, code] of [['fishing-chair', 'chair.water'], ['scenery.falls', 'falls.shore']]) {
    const put = add(LayoutDefault.blank('l'), d, 14, 10)
    const t = reduce(stateOf(put.doc), { type: 'select', ids: [put.id] }, { type: 'dup' })
    assert.equal(t.past.length, 0, d)
    assert.equal(t.status.issue.code, code, d)
    assert.equal(EditText.issue(t.status.issue), EditText.issue({ code }))
  }
})
