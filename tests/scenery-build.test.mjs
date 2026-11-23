// GĐ4b Task 3 (docs/plans/2026-11-24-island-builder-gd4b-plan.md, Q2, Q11, Q12, Q13): the lake, the mountain, the
// falls and the pavilion built from their items (web/build-land.js, by their stamps: web/scenery-stamp.js). The
// default builds today's island (the scene's fixture, the lists Task 1 made from the land); the blank islands are
// bare on every size and pass every rule; the small and large lands have no lake or mountain; documents saved in GĐ4a
// (the old blank and town islands, the old large ones of Task 4 and Task 12) still load, their scenery as their items
// where it stood. The builds are timed (the brief's gates).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { loadWeb } from './web.mjs'
import { snapshotScene } from './scene-snapshot.mjs'
import { SEED } from './scene-oplog.mjs'
import { steady, timed } from './timing.mjs'
import { oldBlank } from './gd4a-docs.mjs'
import { town } from '../tools/fixtures/town-layout.js'

const { IslandLand } = loadWeb('island-land')
const { IslandScenery } = loadWeb('island-scenery')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutRules } = loadWeb('layout-rules')
const { LayoutSchema } = loadWeb('layout-schema')
const { LayoutMigrate } = loadWeb('layout-migrate')
const { LayoutShrink } = loadWeb('layout-shrink')
const { SceneLayout } = loadWeb('scene-layout')
const { BuildLand } = loadWeb('build-land')
const { SceneryStamp } = loadWeb('scenery-stamp')
const { LayoutOps } = loadWeb('layout-ops')
const { EditText } = loadWeb('edit-text')
const { EditState } = loadWeb('edit-state')
const { EditCommit } = loadWeb('edit-commit')
const { loadI18n } = await import('./load-i18n.mjs')

const fixture = JSON.parse(readFileSync(new URL('./fixtures/scene-default.json', import.meta.url), 'utf8'))
const json = f => JSON.parse(readFileSync(new URL('./fixtures/' + f, import.meta.url), 'utf8'))
const open = list => list.filter(q => q.cls === 'reject' || q.cls === 'pending')
const K = (x, y) => x + ',' + y
const at = k => k.split(',').map(Number)
const moved = (cells, [dx, dy]) => new Set([...cells].map(k => K(at(k)[0] + dx, at(k)[1] + dy)))
const M = IslandLand.landOf('m')

test("the default: today's scene to the fixture; its lists are Task 1's (made from the land) with the shadow", () => {
  const B = LayoutBuild.build(LayoutDefault.make())
  assert.deepEqual(snapshotScene(), fixture.exports)
  assert.deepEqual(Object.keys(B.island), Object.keys(fixture.exports.ISLAND))
  assert.deepEqual(B.issues, [], 'no scenery.anchor, scenery.missing or any issue')
  // the lists Task 1 made from the land, but for the mountain's shadow (empty then) and the lake's frozen options
  const was = IslandScenery.listsOf(M), I = B.island
  for (const k of ['lakes', 'falls', 'pavilions']) assert.deepEqual(I[k], was[k], k)
  assert.deepEqual(I.mountains.map(({ shadow, ...m }) => m), was.mountains.map(({ shadow, ...m }) => m))
  // the shadow: the stamp's (Q1); occluded their union; the default's on the land exactly 6,-16 and 7,-13
  const S = SceneryStamp.of('scenery.mountain.l')
  assert.deepEqual(I.mountains[0].shadow, new Set(S.shadow.map(([a, b]) => K(a - 5, b - 16))))
  assert.deepEqual(I.occluded, I.mountains[0].shadow)
  assert.deepEqual([...I.occluded].filter(k => M.cells.has(k)).sort(), ['6,-16', '7,-13'])
  // Q13: both still people's lawn (the walking grid as it was)
  for (const k of ['6,-16', '7,-13']) assert.ok(B.legacy.LAWN_WALK_ALL.has(k), k)
  // its own copy: nothing shared with the stamps' kept lake (a poisoned scene must not reach the next build)
  assert.notEqual(I.lakes[0], SceneryStamp.lakeAt({ it: { id: 'lake', d: 'scenery.lake.l', x: 28, y: 17 },
    def: { id: 'scenery.lake.l' } }))
  assert.notEqual(I.lakes[0].cells, LayoutBuild.build(LayoutDefault.make()).island.lakes[0].cells)
})

test('blank(size): no items, saves, passes every rule, no lake or mountain, nobody bathes or fishes', () => {
  for (const z of ['s', 'm', 'l']) {
    const doc = LayoutDefault.blank(z)
    assert.deepEqual(doc.items, [], z)
    assert.equal(LayoutSchema.clean(doc).ok, true, z)
    for (const own of [true, false])
      for (const events of [[], ['christmas']]) {
        let B
        assert.doesNotThrow(() => (B = LayoutBuild.build(doc, { own, events })), `${z} ${own} ${events}`)
        const at = `${z} own ${own} ${events}`
        // (the rules as the user's own, as a blank island always is, with no event on: built as the default's, the
        // medium land's own places stand in for a missing bench, restroom or smoking corner, build.failed pending,
        // and with Christmas on the small and large islands get the event's pieces at the medium island's places,
        // off their land: GĐ4a D9, phase 4b's Task 10)
        if (own && !events.length) assert.deepEqual(open(LayoutRules.check(doc, B)), [], at)
        assert.deepEqual([B.island.lakes, B.island.mountains, B.island.falls, B.island.pavilions], [[], [], [], []], at)
        assert.equal(B.island.pond.cells.size + B.island.mountain.cells.size, 0, at)
        assert.equal(B.spots.filter(s => s.act === 'bath' || s.act === 'fish').length, 0, at)
        assert.equal(B.legacy.FATE_PLACES.lake.length, 0, at)
      }
  }
})

test("landOf('s' | 'l'): no lake, no mountain", () => {
  for (const z of ['s', 'l']) {
    const I = IslandLand.landOf(z)
    assert.equal(I.pond.cells.size, 0, z)
    assert.equal(I.mountain.cells.size, 0, z)
    assert.equal(I.mountain.pool.cells.size, 0, z)
    assert.deepEqual([I.lakes, I.mountains], [[], []], z)
  }
})

// GĐ4a's documents: the old blank and town islands (their scenery at Task 12's places), Task 4's large town and the
// two old large defaults (before Task 12: LayoutShrink moves their scenery there)
const GD4A = [
  ["GĐ4a blank('s')", oldBlank('s')],
  ["GĐ4a blank('l')", oldBlank('l')],
  ["GĐ4a town('l')", town('l')],
  ['town-l-task4', json('town-l-task4.json')],
  ['old-l-default-w7', json('old-l-default-w7.json')],
  ['old-l-default-w6s4', json('old-l-default-w6s4.json')],
]
test("GĐ4a's documents load: clean, shown (why null), built with no issue, the lake and mountain where they stood", () => {
  for (const [name, saved] of GD4A) {
    const m = LayoutMigrate.up(saved), c = LayoutSchema.clean(m.doc)
    assert.ok(c.ok, name + ' ' + JSON.stringify(c.errors))
    assert.equal(SceneLayout.take(saved).why, null, name)
    const doc = c.doc, z = doc.size, B = LayoutBuild.build(doc, { own: true })
    assert.deepEqual(B.issues.map(i => i.code), [], name)
    // where they stood: Task 12's places (moved there by LayoutShrink for the documents before it)
    const item = d => doc.items.find(it => it.d === d)
    assert.deepEqual(item('scenery.lake.l') && [item('scenery.lake.l').x, item('scenery.lake.l').y],
      [...LayoutShrink.AT[z]['scenery.lake.l']], name)
    const L = B.island.lakes[0], Mt = B.island.mountains[0]
    assert.deepEqual([L.x, L.y], [...LayoutShrink.AT[z]['scenery.lake.l']], name)
    assert.deepEqual([Mt.x, Mt.y], [...LayoutShrink.AT[z]['scenery.mountain.l']], name)
    // the lake's water GĐ4a's: the medium lake moved whole; the mountain's within GĐ4a's (the medium one moved, and
    // every land cell behind its ridge), what it no longer holds in its shadow
    const dl = [L.x - 28, L.y - 17], dm = [Mt.x + 5, Mt.y + 16]
    assert.deepEqual(L.cells, moved(M.pond.cells, dl), name + ' lake')
    const peaks = M.mountain.peaks.map(p => ({ ...p, x: p.x + dm[0], y: p.y + dm[1] })),
      [a, b] = peaks,
      ridge = Math.max(a.x + a.y, b.x + b.y) + 1,
      land = IslandLand.landOf(z).cells,
      old = moved(M.mountain.cells, dm)
    for (const k of land) {
      const [x, y] = at(k)
      if (x + y + 1 < ridge && x - y >= a.x - a.y - a.R && x - y <= b.x - b.y + b.R) old.add(k)
    }
    assert.deepEqual([...Mt.cells].filter(k => !old.has(k)), [], name + ' mountain within the old')
    const gone = [...old].filter(k => land.has(k) && !Mt.cells.has(k) && !Mt.pool.cells.has(k))
    assert.deepEqual(gone.filter(k => !Mt.shadow.has(k)), [], name + ' what it lost, in its shadow')
  }
})

test("600 steps of 16 people on each blank island, summer and Christmas, throw nothing", async () => {
  const run = promisify(execFile),
    RUNNER = new URL('./fixtures/adopt-run.mjs', import.meta.url).pathname,
    dir = mkdtempSync(join(tmpdir(), 'terrarium-scenery-')),
    DOCS = join(dir, 'docs.json')
  writeFileSync(DOCS, JSON.stringify(['s', 'm', 'l'].map(z => LayoutDefault.blank(z))))
  const env = { ...process.env }
  delete env.TERRARIUM_SCENE_INJECT
  try {
    for (const at of ['2026-07-20T12:00:00', '2026-12-20T21:00:00']) {
      const scene = { at, agents: 16, seed: SEED, sleigh: false, docs: DOCS }
      const { stdout } = await run(process.execPath, [RUNNER, 'sizes', JSON.stringify(scene), '600'],
        { env, maxBuffer: 1 << 30 })
      const out = JSON.parse(stdout)
      assert.equal(out.length, 3, at)
      for (const r of out) assert.equal(r.threw, undefined, at + ' ' + r.threw)
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// Step 2's gates (median of nine, up to three batches: tests/timing.mjs)
test('timing: the default with prev <= 20 ms; a lake moved on the large town <= 40 ms; check() <= 2 ms', () => {
  const D = LayoutDefault.make(), B = LayoutBuild.build(D)
  const withPrev = steady(timed(() => LayoutBuild.build(D, { prev: B })), 20)
  assert.ok(withPrev.ok, 'build(make()) with prev: ' + withPrev.said)
  // the large town, its lake moved a cell each time (no land of the build before: the scenery built again)
  const T = town('l'), TB = LayoutBuild.build(T, { own: true })
  let n = 0
  const movedLake = () => {
    const dx = (n++ % 2) + 1
    return { ...T, items: T.items.map(it => (it.id === 'lake' ? { ...it, x: it.x + dx } : it)) }
  }
  const lake = steady(timed(() => LayoutBuild.build(movedLake(), { own: true, prev: TB })), 40)
  assert.ok(lake.ok, "town('l'), a lake moved: " + lake.said)
  const check = steady(timed(() => LayoutRules.check(D, B)), 2)
  assert.ok(check.ok, 'check(make()): ' + check.said)
})

test('the land key: the same land and scenery reuse the land built before (prev), a moved lake builds it anew', () => {
  const D = LayoutDefault.make(), B = LayoutBuild.build(D)
  const again = LayoutBuild.build(D, { prev: B })
  assert.equal(again.rev.land, B.rev.land)
  assert.equal(again.island.lakes, B.island.lakes, 'the land with its scenery taken whole')
  const m = { ...D, items: D.items.map(it => (it.id === 'lake' ? { ...it, s: [28, 17] } : it)) }
  assert.notEqual(LayoutBuild.build(m, { prev: B }).rev.land, B.rev.land, 'its shape tile is in the key')
  const o = { ...D, items: D.items.map(it => (it.id === 'lake' ? { ...it, o: { ducks: false } } : it)) }
  assert.notEqual(LayoutBuild.build(o, { prev: B }).rev.land, B.rev.land, 'its options are in the key')
  const p = { ...D, items: D.items.map(it => (it.id === 'pavilion' ? { ...it, x: it.x - 1 } : it)) }
  assert.notEqual(LayoutBuild.build(p, { prev: B }).rev.land, B.rev.land, 'the pavilion is the land too')
  assert.ok(['scenery.lake.l', 'scenery.mountain.l', 'scenery.falls', 'pavilion', 'fishing-chair']
    .every(d => BuildLand.LAND_DEFS.has(d)))
})

// GĐ4b Task 3 review I1: GĐ4a's own small town (tests/fixtures/town-s-gd4a.json, town('s') at 31a8860) has a zone
// sign and a tree on what is now its mountain's shadow (10..12, -10). It loads and builds; the rules refuse it
// (fit.shadow on the mountain, Q1: the shadow stays), naming the pieces to move (args.with, ds; the panel's line says
// them by name); moved, it is valid.
test("GĐ4a's small town: loads, fit.shadow names the sign and the tree under the mountain; moved, it is valid", () => {
  loadI18n('en')
  const saved = json('town-s-gd4a.json'), m = LayoutMigrate.up(saved), c = LayoutSchema.clean(m.doc)
  assert.ok(c.ok)
  assert.equal(SceneLayout.take(saved).why, null)
  const doc = c.doc, B = LayoutBuild.build(doc, { own: true })
  assert.deepEqual(B.issues, [])
  const bad = open(LayoutRules.check(doc, B))
  assert.deepEqual(bad.map(q => [q.code, q.id, q.cls]), [['fit.shadow', 'mountain', 'reject']])
  assert.deepEqual([...bad[0].args.with].sort(), ['sign.zone.10.-10', 'tree.12.-10'])
  assert.deepEqual([...bad[0].args.ds].sort(), ['sign.zone', 'tree'])
  const line = EditText.issue(bad[0])
  assert.match(line, /move/i)
  assert.ok(!/undefined/.test(line), line)
  // each moved to the nearest cell it fits on (the builder's move), then nothing is in the way of Done
  // in the builder: the refused piece of the document (fit.shadow of the mountain) is no new reject, so each move is
  // taken as a command (kept in the page, undoable) while the draft still holds the reject; the last one clears it
  const rebuild = dd => {
    const built = LayoutBuild.build(dd, { events: [], own: true })
    return { built, issues: LayoutRules.check(dd, built, {}) }
  }
  let st = EditState.init({ base: doc, baseRev: 0, rebuild }), d = doc
  for (const id of bad[0].args.with) {
    const it = d.items.find(q => q.id === id), b = LayoutBuild.build(d, { own: true })
    let to = null
    for (let r = 1; r < 8 && !to; r++)
      for (let dy = -r; dy <= r && !to; dy++)
        for (let dx = -r; dx <= r && !to; dx++)
          if (!open(LayoutRules.fits(b, { id, d: it.d, x: it.x + dx, y: it.y + dy, f: it.f || 0 })).length)
            to = [dx, dy]
    assert.ok(to, id)
    d = LayoutOps.moveItems(d, [id], to[0], to[1])
    d = d.doc || d
    const was = st.past.length
    st = EditCommit.commit(st, D => LayoutOps.moveItems(D, [id], to[0], to[1]))
    assert.equal(st.status, null, id + ': taken')
    assert.equal(st.past.length, was + 1)
    assert.deepEqual(st.draft.items.find(q => q.id === id), d.items.find(q => q.id === id))
  }
  assert.deepEqual(open(st.issues), [], 'the draft savable again')
  assert.deepEqual(open(LayoutRules.check(d, LayoutBuild.build(d, { own: true }))), [])
})

// GĐ4b Task 3 review (Concern 4): a GĐ4a small or large island's lake (at LayoutShrink.AT, no s) takes the medium
// lake's anchor as its shape tile on loading (LayoutShrink.seed): its life is the medium lake's moved, point for
// point, as GĐ4a's land drew it (IslandLandSize.lakeMoved)
test("GĐ4a's small and large lakes, loaded, live as GĐ4a drew them: the medium lake's life moved", () => {
  const r = v => Math.round(v * 100) / 100
  for (const saved of [oldBlank('s'), oldBlank('l'), json('town-s-gd4a.json'), town('l')]) {
    const doc = LayoutMigrate.up(saved).doc, z = doc.size, L = LayoutBuild.build(doc, { own: true }).island.lakes[0],
      [dx, dy] = [L.x - 28, L.y - 17],
      p = q => ({ ...q, x: q.x + dx, y: q.y + dy })
    assert.deepEqual(L.cells, moved(M.pond.cells, [dx, dy]), z)
    assert.deepEqual(L.lotus, M.lotus.map(p), z + ' lotus')
    assert.deepEqual(L.duckweed, M.duckweed.map(p), z + ' duckweed')
    assert.deepEqual(L.lanes, M.ducks.lanes.map(l => l.map(([x, y]) => [r(x + dx), r(y + dy)])), z + ' lanes')
    assert.deepEqual(L.pavilion.path, M.pavilion.path.map(p), z + ' stones')
  }
})
