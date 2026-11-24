// GĐ4b's fix wave (.superpowers/sdd/2026-11-24-island-builder-gd4b-plan/fix-wave-brief.md): the big scenery in the
// builder after the whole-branch review and the user-story audit.
//   - B-04 / M6: Ctrl+D copies a lake or a mountain as it copies any piece (beside it, where it fits as a placed one
//     would; at its cap the limit says so; with no room near, the status says that, never "Overlaps")
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { oldBlank } from './gd4a-docs.mjs'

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

test('B-04: at its cap the copy is refused by the limit; with no room near, the status says so, never "Overlaps"', () => {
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
