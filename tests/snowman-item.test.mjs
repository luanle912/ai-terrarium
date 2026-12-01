// R6 (PO 2026-11-25): winter's snowmen are an item the user places ("người tuyết", event.snowman), not ones the game
// lays round the island by itself. The item shows, can be placed and is listed in the Event tab while the island's
// shown season is winter or an event is on (its `when`: SceneLayout.occasions carries the season into the build's
// events); at other times it stays in the document, hidden and not drawn, as the big tree outside Christmas. A user's
// own island has no automatic snowmen any more (the island, the sky and hub views, the bake); the untouched default
// keeps today's.
import './page-env.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'

globalThis.React ??= { createElement: () => null, Component: class {} }

const S = loadWeb('office-scene')
const { Catalog } = loadWeb('catalog')
const { ItemPaint } = loadWeb('item-paint')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutRules } = loadWeb('layout-rules')
const { LayoutOps } = loadWeb('layout-ops')
const { SceneLayout } = loadWeb('scene-layout')
const { EditInventory } = loadWeb('edit-inventory')
const { SeasonIsland } = loadWeb('season-island')
const { SeasonLogic } = loadWeb('season-logic')
const { SkyRender } = loadWeb('sky-render')
const { IslandScenery } = loadWeb('island-scenery')
const { ClaudeOffice } = loadWeb('office')
const { I18n } = loadWeb('i18n')
const Sky = loadWeb('sky-island')
loadWeb('office-draw')

const ID = 'event.snowman'
const K = (x, y) => x + ',' + y
const codes = list => list.map(q => q.code)
const rejects = list => list.filter(q => q.cls === 'reject').map(q => q.code)
// the user's own copy of today's island (its lake, floors and trails) and a blank one
const mine = () => structuredClone(LayoutDefault.make())
const build = (doc, events, own = true) => LayoutBuild.build(doc, { events, own })
// the first lawn cell the rules take a snowman on, scanning from (x0, y0)
function lawnCell(doc, x0 = -10, y0 = 14) {
  const b = build(doc, ['winter'])
  for (let y = y0; y < y0 + 30; y++)
    for (let x = x0; x < x0 + 40; x++) if (!LayoutRules.fits(b, { d: ID, x, y }).length) return [x, y]
  throw new Error('no lawn for a snowman')
}
const withSnowman = (doc, [x, y], c) => LayoutOps.addItem(doc, { d: ID, x, y, ...(c ? { c } : {}) })
// today's three on the default (SeasonIsland.snowmanTiles before R6): [x, y, look]
const TODAY = [[39, 16, 2], [1, 16, 0], [8, 16, 1]]
const cellsOfCard = (gs, d) => gs.flatMap(g => g.items.map(c => ({ ...c, g: g.id }))).find(c => c.def.id === d)

test('the definition: one cell on the lawn, movable, solid, three looks, max 6, in the event group', () => {
  const d = Catalog.get(ID)
  assert.ok(d, 'registered')
  assert.deepEqual([d.size, d.mask, d.ground, d.layer, d.block], [[1, 1], ['#'], 'grass', 'stand', 'mask'])
  assert.equal(d.movable, true)
  assert.equal(d.group, 'event')
  assert.equal(d.event, null, 'no event of its own: not one a document, and the game never places it')
  assert.deepEqual(d.when, ['christmas', 'winter'])
  assert.equal(d.max, 6)
  assert.equal(d.colors.length, 1)
  assert.equal(d.colors[0].length, 3, 'three looks to pick from')
  assert.equal(d.asset, 'outdoor.snowman')
  assert.ok(ItemPaint.get(ID), 'its painter')
  assert.deepEqual(Catalog.problems(), [])
  for (const size of ['xs', 's', 'm', 'l']) assert.ok(Catalog.maxOf(d, size) >= 1, size)
})

test('Catalog.shownIn: always without `when`; with it, while one of its events or seasons is on', () => {
  const d = Catalog.get(ID)
  assert.equal(Catalog.shownIn(d, []), false)
  assert.equal(Catalog.shownIn(d, ['winter']), true)
  assert.equal(Catalog.shownIn(d, new Set(['christmas'])), true)
  assert.equal(Catalog.shownIn(Catalog.get('event.big-tree'), ['winter']), false)
  assert.equal(Catalog.shownIn(Catalog.get('event.big-tree'), ['christmas']), true)
  assert.equal(Catalog.shownIn(Catalog.get('bush'), []), true)
})

test('SceneLayout.occasions: the event on, and the season shown when a definition asks for it', () => {
  assert.deepEqual(SceneLayout.occasions(null, 'winter'), ['winter'])
  assert.deepEqual(SceneLayout.occasions('christmas', 'winter'), ['christmas', 'winter'])
  assert.deepEqual(SceneLayout.occasions('christmas', 'summer'), ['christmas'])
  assert.deepEqual(SceneLayout.occasions(null, 'summer'), [])
  assert.deepEqual(SceneLayout.occasions(null, 'spring'), [])
})

test('the inventory: listed in winter, and during Christmas in another season; not in summer', () => {
  const doc = mine()
  const winter = cellsOfCard(EditInventory.groups({ doc, events: ['winter'] }), ID)
  assert.equal(winter.g, 'event')
  assert.equal(winter.why, null)
  const xmas = cellsOfCard(EditInventory.groups({ doc, events: ['christmas'] }), ID)
  assert.equal(xmas.why, null)
  const summer = EditInventory.groups({ doc, events: [] })
  assert.ok(!summer.some(g => g.id === 'event'), 'no Event tab in summer for an island with no event piece')
  // an island holding one: the tab shows, the snowman greyed with why
  const held = withSnowman(doc, lawnCell(doc)).doc
  const c = cellsOfCard(EditInventory.groups({ doc: held, events: [] }), ID)
  assert.equal(c.why.code, 'when.hidden')
  I18n.setLang('en', { persist: false })
  const { EditText } = loadWeb('edit-text')
  assert.equal(EditText.issue(c.why), 'Only in winter or during an event')
  // a season is no event: no "new for the event" badge on the user's own island in winter alone
  SceneLayout.use(mine(), true)
  try {
    assert.equal(EditInventory.eventNew(['winter']), false)
    assert.equal(EditInventory.eventNew(['christmas', 'winter']), true)
  } finally {
    SceneLayout.use(LayoutDefault.make())
  }
})

test('placed in winter: built, blocking its cell, drawn; summer: kept in the document, not built, not drawn', () => {
  const doc0 = mine(), at = lawnCell(doc0)
  const before = build(doc0, ['winter'])
  assert.ok(before.legacy.LAWN_WALK.has(K(...at)), 'the lawn cell is walked before')
  const { doc, id } = withSnowman(doc0, at, [2])
  const w = build(doc, ['winter'])
  const p = w.items.find(q => q.it.id === id)
  assert.ok(p, 'built in winter')
  assert.deepEqual(p.it.c, [2])
  assert.ok(!w.legacy.LAWN_WALK.has(K(...at)), 'nobody walks through it')
  assert.ok(w.draw.nodes.some(n => n.ref && n.ref.it && n.ref.it.id === id), 'in the draw order')
  // its painter draws its look: the scarf of look 2 (green)
  const fills = []
  const ctx = new Proxy({}, {
    get: (o, k) => (k in o ? o[k] : typeof k === 'string' && /^[a-z]/.test(k) ? () => {} : undefined),
    set: (o, k, v) => ((o[k] = v), k === 'fillStyle' && fills.push(v), true),
  })
  const K0 = { ctx, ox: 0, oy: 0, PG: (x, y, z = 0) => [(x - y) * 16, (x + y) * 8 - z], C: c => c }
  ItemPaint.get(ID)(K0, { id: ID, x: at[0], y: at[1], c: [2], nudge: [0, 0] }, 0, {})
  assert.ok(fills.includes('#46a758'), 'the green scarf')
  // with the Christmas event alone it stands too
  assert.ok(build(doc, ['christmas']).items.some(q => q.it.id === id))
  const s = build(doc, [])
  assert.ok(!s.items.some(q => q.it.id === id), 'not built in summer')
  assert.deepEqual(s.hidden.map(h => h.id), [id], 'kept, hidden')
  assert.ok(doc.items.some(it => it.id === id), 'still in the document')
  assert.ok(!s.draw.nodes.some(n => n.ref && n.ref.it && n.ref.it.id === id), 'not drawn')
  assert.ok(s.legacy.LAWN_WALK.has(K(...at)), 'its cell walked over while hidden')
  assert.ok(codes(LayoutRules.check(doc, s, {})).includes('warn.eventHidden'))
})

test('placement: refused on water, a floor, a trail and another item; taken on open lawn', () => {
  const doc = mine(), b = build(doc, ['winter'])
  const lake = [...IslandScenery.of(b.island).lakes[0].cells][0].split(',').map(Number)
  assert.ok(rejects(LayoutRules.fits(b, { d: ID, x: lake[0], y: lake[1] })).length > 0, 'water')
  const f = b.legacy.shell.floors[0]
  assert.deepEqual(rejects(LayoutRules.fits(b, { d: ID, x: f.x, y: f.y })), ['fit.ground'], 'a floor')
  const path = [...b.island.paths.cells].map(k => k.split(',').map(Number))
    .find(([x, y]) => !rejects(LayoutRules.fits(b, { d: 'bush', x, y })).length)
  assert.ok(path, 'a trail cell a bush may stand on')
  assert.deepEqual(rejects(LayoutRules.fits(b, { d: ID, x: path[0], y: path[1] })), ['fit.ground'], 'a path')
  const bush = doc.items.find(it => it.d === 'bush')
  assert.ok(rejects(LayoutRules.fits(b, { d: ID, x: bush.x, y: bush.y })).includes('fit.overlap'), 'another item')
  const [x, y] = lawnCell(doc)
  assert.deepEqual(LayoutRules.fits(b, { d: ID, x, y }), [], 'open lawn')
})

test('placement: refused on a run of path tiles', () => {
  const blank = LayoutDefault.blank('m'), [x, y] = lawnCell(blank, 4, 4)
  const doc = { ...blank, paths: [{ id: 'p9', k: 'tiles', y, x, n: 2, st: 'stone' }], nextId: blank.nextId + 1 }
  const b = build(doc, ['winter'])
  assert.deepEqual(rejects(LayoutRules.fits(b, { d: ID, x, y })), ['fit.ground'])
  assert.deepEqual(LayoutRules.fits(b, { d: ID, x, y: y + 1 }).filter(q => q.code === 'fit.ground'), [])
})

// The env a bake of the scene in `season` is handed (ClaudeOffice rebakeIsland's light), the renderers stubbed.
function bakeEnv(built, season = 'winter') {
  S.adopt(built.legacy)
  let env = null
  const ri = SkyRender.renderIsland, rp = SkyRender.renderProps
  SkyRender.renderIsland = (island, frame, k, e) => ((env = e), { width: 1, height: 1 })
  SkyRender.renderProps = () => []
  try {
    ClaudeOffice.prototype.rebakeIsland.call({ islandCache: null }, built, S.currentScene(), 1, 10, 7, season,
      SeasonLogic.look(season), null, null, { key: 'k', imgK: 'i', lookK: 'l' })
  } finally {
    SkyRender.renderIsland = ri
    SkyRender.renderProps = rp
  }
  return env
}

test('a user\'s own island with no snowman item has no snowmen in winter: the island, the sky view, the bake', () => {
  for (const doc of [mine(), LayoutDefault.blank('s'), LayoutDefault.blank('xs')]) {
    const built = build(doc, ['winter'])
    const env = bakeEnv(built)
    assert.equal(env.block.own, true)
    assert.deepEqual(Sky.snowmenOf(built.island, env.block), [], doc.size)
    assert.ok(!built.items.some(p => p.def.id === ID))
  }
})

test('the default island in winter keeps today\'s snowmen, on the same tiles', () => {
  const built = build(LayoutDefault.make(), ['winter'], false)
  const env = bakeEnv(built)
  assert.equal(env.block.own, false)
  const men = Sky.snowmenOf(built.island, env.block)
  assert.deepEqual(men, SeasonIsland.snowmanTiles(built.island, 27, 14))
  // today's three, pinned
  assert.deepEqual(men.map(m => [m.x, m.y, m.look]), TODAY)
  assert.ok(!LayoutDefault.make().items.some(it => it.d === ID), 'no snowman item in the default document')
})

// R6 fix round 1: the untouched default's own snowmen join its Build base as snowman items while they show
// (web/office-build.js buildOpen, BuildEvent.snowmen), so after Done the user's own island shows the same three
test('BuildEvent.snowmen: the default\'s three as items on today\'s tiles and looks, in winter or an event',
  () => {
  const { BuildEvent } = loadWeb('build-event')
  const b = build(LayoutDefault.make(), ['winter'], false)
  const men = BuildEvent.snowmen(b, ['winter'])
  assert.deepEqual(men.map(it => [it.d, it.x, it.y, (it.c && it.c[0]) || 0]), TODAY.map(m => [ID, ...m]))
  assert.deepEqual(BuildEvent.snowmen(b, ['christmas']).length, 3)
  assert.deepEqual(BuildEvent.snowmen(b, []), [], 'none out of season')
  // they pass the rules on the user's own copy, stand in winter and nothing the game lays stays beside them
  const doc = { ...LayoutDefault.make(), items: [...LayoutDefault.make().items, ...men] }
  const own = build(doc, ['winter'])
  assert.deepEqual(LayoutRules.check(doc, own, {}).filter(q => q.cls === 'reject').map(q => q.code), [])
  assert.deepEqual(own.items.filter(p => p.def.id === ID).map(p => [p.it.x, p.it.y]), TODAY.map(([x, y]) => [x, y]))
  assert.equal(new Set(men.map(it => it.id)).size, 3)
  assert.ok(men.every(it => !LayoutDefault.make().items.some(q => q.id === it.id)), 'ids of their own')
})

// R6 fix round 2 (M2): a piece hidden out of season keeps its cells: a floor, a run of tiles or an item laid over a
// hidden snowman is refused (fit.hidden, fit.overlap), so the layout never turns into a reject when winter comes back
test('a hidden snowman keeps its cells: no floor, path tile or item over it out of season', () => {
  const doc0 = mine(), [x, y] = lawnCell(doc0)
  const { doc, id } = withSnowman(doc0, [x, y])
  const b = build(doc, [])
  assert.deepEqual(b.hidden.map(h => h.id), [id])
  const shell = (kind, rect) => LayoutRules.fitsShell(b, { kind, rect }).filter(q => q.code === 'fit.hidden')
  assert.equal(shell('floor', [x - 1, y - 1, x + 2, y + 2]).length, 1, 'a floor stroke over it')
  assert.deepEqual(shell('floor', [x - 1, y - 1, x + 2, y + 2])[0].cells, [[x, y]])
  assert.equal(shell('path', [x - 1, y, x + 2, y + 1]).length, 1, 'a path stroke over it')
  assert.deepEqual(shell('path', [x + 1, y, x + 3, y + 1]), [], 'beside it')
  assert.ok(rejects(LayoutRules.fits(b, { d: 'bush', x, y })).includes('fit.overlap'), 'an item on it')
  // the whole check: a document with a run of tiles over it, saved in summer, is refused in summer already
  const tiles = { ...doc, paths: [...doc.paths, { id: 'pz', k: 'tiles', y, x: x - 1, n: 3, st: 'stone' }] }
  const off = LayoutRules.check(tiles, build(tiles, []), {}).filter(q => q.code === 'fit.hidden')
  assert.deepEqual(off.map(q => [q.cls, q.id, q.cells]), [['reject', id, [[x, y]]]])
  const floor = { ...doc, floors: [...doc.floors, { y, x: x - 1, n: 3, st: 'tile', lv: 0 }]
    .sort((p, q) => p.y - q.y || p.x - q.x) }
  assert.deepEqual(LayoutRules.check(floor, build(floor, []), {}).filter(q => q.code === 'fit.hidden').map(q => q.id),
    [id])
  // standing (winter) it is the usual rules': nothing hidden to keep
  assert.deepEqual(LayoutRules.check(doc, build(doc, ['winter']), {}).filter(q => q.code === 'fit.hidden'), [])
  I18n.setLang('en', { persist: false })
  const { EditText } = loadWeb('edit-text')
  assert.equal(EditText.issue(off[0]), 'A piece hidden until its season stands here')
})

// R6 fix round 2 (M3): the page's eventNow rebuilds the scene when the shown season changes, with no reload: a placed
// snowman stands in winter, goes to hidden in summer and stands again on its cell back in winter
test('eventNow: the shown season changing rebuilds the scene, the placed snowman going and coming back', () => {
  const doc0 = mine(), at = lawnCell(doc0)
  const { doc, id } = withSnowman(doc0, at, [1])
  S.adopt(SceneLayout.use(doc, true).legacy)
  const host = { moment: { event: null, season: 'winter' } }
  const eventNow = () => ClaudeOffice.prototype.eventNow.call(host)
  const stands = () => SceneLayout.built().items.find(p => p.it.id === id)
  try {
    eventNow()
    assert.deepEqual(SceneLayout.events(), ['winter'])
    assert.ok(stands(), 'standing in winter')
    assert.equal(S.currentScene(), SceneLayout.built().legacy, 'adopted')
    const winter = SceneLayout.built()
    eventNow()
    assert.equal(SceneLayout.built(), winter, 'nothing changed: no build')
    host.moment = { event: null, season: 'summer' }
    eventNow()
    assert.ok(!stands(), 'gone in summer')
    assert.deepEqual(SceneLayout.built().hidden.map(h => h.id), [id])
    assert.equal(S.currentScene(), SceneLayout.built().legacy)
    host.moment = { event: null, season: 'autumn' }
    const summer = SceneLayout.built()
    eventNow()
    assert.equal(SceneLayout.built(), summer, 'autumn asks for nothing: no build')
    host.moment = { event: null, season: 'winter' }
    eventNow()
    assert.deepEqual([stands().it.x, stands().it.y, stands().it.c], [...at, [1]], 'back on its cell')
  } finally {
    SceneLayout.sceneFor(S.currentScene(), [])
    S.adopt(SceneLayout.use(LayoutDefault.make()).legacy)
  }
})

// R6 fix round 3: a hidden floor piece with no floor under it (a big tree whose floor was erased, saved so before
// fit.hidden came) is a warning while it is hidden, not a reject: the document passes check() all year outside its
// event and the server takes its draft; when Christmas comes it stands, warned (warn.shownGround, final review I1)
test('a saved big tree whose floor is gone, outside Christmas: warn.hiddenBare, no reject, its draft taken',
  async () => {
  const doc0 = mine(), [x, y] = lawnCell(doc0)
  const { doc, id } = LayoutOps.addItem(doc0, { d: 'event.big-tree', x, y })
  const off = build(doc, ['winter'])
  assert.deepEqual(off.hidden.map(h => h.id), [id])
  const issues = LayoutRules.check(doc, off, {})
  assert.deepEqual(issues.filter(q => q.cls === 'reject').map(q => q.code), [])
  const bare = issues.filter(q => q.code === 'warn.hiddenBare')
  assert.deepEqual(bare.map(q => [q.cls, q.id]), [['warn', id]])
  assert.ok(!issues.some(q => q.code === 'fit.hidden'))
  I18n.setLang('en', { persist: false })
  const { EditText } = loadWeb('edit-text')
  assert.equal(EditText.issue(bare[0]), 'A piece hidden for its season has no floor under it')
  // at Christmas it stands, on the lawn: a warning too (GĐ5 final review I1: the page with the event on and the
  // server with none agree), warn.shownGround; the ghost of it there is refused (fit.ground)
  const xmas = build(doc, ['christmas', 'winter']), on = LayoutRules.check(doc, xmas, {})
  assert.ok(!on.some(q => q.code === 'fit.ground' && q.id === id))
  assert.ok(on.some(q => q.cls === 'warn' && q.code === 'warn.shownGround' && q.id === id))
  assert.ok(!on.some(q => q.code === 'warn.hiddenBare'))
  assert.ok(rejects(LayoutRules.fits(xmas, { id, d: 'event.big-tree', x, y })).includes('fit.ground'))
  // the server takes it as a document and as a draft
  const { createRequire } = await import('node:module')
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path')
  const { createLayoutStore } = createRequire(import.meta.url)('../lib/layout-store.js')
  const s = await createLayoutStore(fs.mkdtempSync(path.join(os.tmpdir(), 'terr-r6-')))
  assert.equal((await s.putDraft(doc, { tab: 'A', baseRev: 0 })).ok, true, 'the draft taken')
  const put = await s.put(doc, 0, { tab: 'A' })
  assert.equal(put.ok, true, 'Done saves it: ' + JSON.stringify(put))
})
