// Back to default on a Tiny or Small island in winter or at Christmas (07/12/2026): the default's own snowmen and
// reindeer (LayoutSeed.seed) were tiled for the medium island and could land behind the Tiny island's mountain
// (fit.shadow) or on the Small island's fountain (fit.overlap): rejects, so the reset was refused and the island
// stayed as it was (empty after a size change). The seed keeps only the pieces that fit.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'

globalThis.React ??= { createElement: () => null, Component: class {} }
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutRules } = loadWeb('layout-rules')
const { LayoutSeed } = loadWeb('layout-seed')
const { LayoutDefault } = loadWeb('layout-default')
const { EditState } = loadWeb('edit-state')

const SETS = [[], ['winter'], ['christmas', 'winter'], ['christmas']]
const build = (doc, events) => LayoutBuild.build(doc, { events, own: true })
const rejects = (doc, events) => LayoutRules.check(doc, build(doc, events), {}).filter(q => q.cls === 'reject')

for (const size of ['xs', 's', 'm'])
  for (const events of SETS)
    test(`the ${size} default seeded with [${events}] has no reject`, () => {
      const doc = LayoutSeed.dflt(events, size)
      assert.equal(doc.size, size)
      assert.deepEqual(rejects(doc, events).map(q => q.code + ' ' + q.id), [])
    })

test('a seed keeps every piece that fits: the medium default keeps its snowmen and reindeer', () => {
  const doc = LayoutSeed.dflt(['christmas', 'winter'], 'm')
  assert.equal(doc.items.filter(it => it.d === 'event.snowman').length, 3)
  assert.equal(doc.items.filter(it => it.d === 'event.reindeer').length, 3)
})

test('a seed drops only the pieces that do not fit, and keeps the default whole', () => {
  for (const size of ['xs', 's']) {
    const base = LayoutDefault.make({ size, events: [] })
    const doc = LayoutSeed.dflt(['christmas', 'winter'], size)
    const ids = new Set(doc.items.map(it => it.id))
    for (const it of base.items) assert.ok(ids.has(it.id), `${size}: ${it.id} kept`)
    assert.ok(doc.items.some(it => it.d === 'event.snowman'), `${size}: some snowman still stands`)
  }
})

for (const size of ['xs', 's'])
  test(`Back to default on an empty ${size} island at Christmas gives that size's default`, () => {
    const events = ['christmas', 'winter']
    let s = EditState.init({
      base: LayoutDefault.blank(size),
      baseRev: 1,
      events,
      rebuild: d => {
        const built = build(d, events)
        return { built, issues: LayoutRules.check(d, built, { before: null }), doc: d }
      },
    })
    s = EditState.reduce(s, { type: 'reset', how: 'default' })
    s = EditState.reduce(s, { type: 'confirmYes' })
    assert.equal(s.draft.size, size)
    assert.ok(s.draft.items.length >= LayoutDefault.make({ size, events: [] }).items.length, 'the default stands')
    assert.ok(s.draft.floors.length > 0, 'with its floors')
  })
