// The terrain (tools/fixtures/terrain-layout.js; docs/plans/2026-11-24-island-builder-gd4b-plan.md, Task 8, Q3): the
// scenery at each island size's caps (the large island's four lakes, two mountains, two falls, four pavilions and
// fishing chairs; the small one's two, one, one, two, two), buildings A and D of town(size), desks to the size's cap,
// for the gates of many lakes. A document the game accepts, the same every time, small enough to inline in an --eval,
// one the build takes whole: nothing to reject or mend, every seat reached; town(size) not changed by a byte. Its
// timings: the build cold and with prev, check, lakeAt of its four lakes cold and kept while a desk moves.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import vm from 'node:vm'
import { loadWeb } from './web.mjs'
import { steady, timed } from './timing.mjs'
import { terrain, evalSource, TERRAIN_BOXES } from '../tools/fixtures/terrain-layout.js'
import { town, BOXES } from '../tools/fixtures/town-layout.js'

const { LayoutSchema } = loadWeb('layout-schema')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutRules } = loadWeb('layout-rules')
const { LayoutReach } = loadWeb('layout-reach')
const { Catalog } = loadWeb('catalog')
const { SceneryStamp } = loadWeb('scenery-stamp')

// as the page shows it (the user's own), with and without the Christmas event, and as a document of the default's
const OPTS = [{ own: true }, { own: true, events: ['christmas'] }, {}, { events: ['christmas'] }]
// (the default's event pieces left out at Christmas: on the medium island only, GĐ4b D9 adds none on 's' or 'l')
const left = (opts, size = 'm') =>
  !opts.own && opts.events && size === 'm'
    ? [
        ['event.blocked', 'xmas-tree'],
        ['event.blocked', 'church'],
      ]
    : []
const n = (doc, d) => doc.items.filter(it => it.d === d).length
const inBox = ([x, y], [x0, y0, x1, y1]) => x >= x0 && y >= y0 && x < x1 && y < y1

// what each size holds: lakes by size, mountains by size, the desks, the agents of its eval
const SIZES = {
  s: { lake: { l: 1, s: 1 }, mountain: { l: 1, s: 0 }, desk: 16, agents: 32 },
  l: { lake: { l: 2, s: 2 }, mountain: { l: 1, s: 1 }, desk: 38, agents: 48 },
}
// town(size) at 9ce8f8e (this task's base): the sha-256 of its JSON, which terrain(size) must not change
const TOWN_SHA = {
  s: '1dc2c5fa96c46db59422ab85a81aca5c98f6c650664c960e214c253263f82370',
  l: '29151a4391bb455c7818e28e17878147d1a71588100ca00a25e34293762cef54',
}

for (const [z, want] of Object.entries(SIZES)) {
  test(`terrain('${z}') passes the schema, is the same every time and under 40 KB`, () => {
    const doc = terrain(z),
      r = LayoutSchema.clean(doc)
    assert.equal(r.ok, true, JSON.stringify(r.errors))
    assert.equal(doc.size, z)
    const a = JSON.stringify(doc)
    assert.equal(a, JSON.stringify(terrain(z)))
    assert.ok(a.length < 40 * 1024, `${a.length} bytes`)
  })

  test(`terrain('${z}') holds the scenery at the size's caps, ${want.desk} desks`, () => {
    const doc = terrain(z),
      L = Catalog.limitsOf(z),
      c = LayoutRules.counts(doc)
    assert.deepEqual([c.lake, c.mountain, c.falls], [L.lake, L.mountain, L.falls])
    assert.deepEqual([n(doc, 'pavilion'), n(doc, 'fishing-chair')], [L.lake, L.lake], 'one of each a lake')
    assert.deepEqual([n(doc, 'scenery.lake.l'), n(doc, 'scenery.lake.s')], [want.lake.l, want.lake.s])
    assert.deepEqual([n(doc, 'scenery.mountain.l'), n(doc, 'scenery.mountain.s')], [want.mountain.l, want.mountain.s])
    assert.equal(c.desk, want.desk)
    assert.equal(c.desk, L.desk, "the size's cap")
    for (const it of doc.items) assert.ok(n(doc, it.d) <= Catalog.maxOf(it.d, z), it.d)
    assert.ok(c.total <= L.total)
    assert.deepEqual(doc.critters, { dogs: 3, bears: 2, birds: true })
    // built: each lake its pavilion and chair, the falls poured, every lake's people bathing
    const B = LayoutBuild.build(doc, { own: true }),
      I = B.island
    assert.equal(I.lakes.length, L.lake)
    assert.ok(I.lakes.every(l => l.pavilion && l.pavilion.path.length), 'a pavilion and its stones on each lake')
    assert.equal(I.falls.length, L.falls)
    assert.equal(I.mountains.length, L.mountain)
    assert.equal(B.spots.filter(s => s.act === 'bath').length, 2 * L.lake)
    assert.equal(B.spots.filter(s => s.act === 'fish').length, L.lake)
  })

  test(`terrain('${z}'): built whole, nothing to reject or mend, its ${want.desk} seats reached`, () => {
    const doc = terrain(z)
    for (const opts of OPTS) {
      const built = LayoutBuild.build(doc, opts),
        r = LayoutReach.of(built),
        out = LayoutRules.check(doc, built, { before: r })
      assert.deepEqual(
        built.issues.map(i => [i.code, i.id]),
        left(opts, z),
        JSON.stringify(opts),
      )
      assert.deepEqual(built.draw.issues, [], JSON.stringify(opts))
      assert.deepEqual(built.zoneIssues, [], JSON.stringify(opts))
      assert.deepEqual(
        out.filter(i => i.cls === 'reject' || i.cls === 'pending' || i.code === 'warn.unreached'),
        [],
        JSON.stringify(opts),
      )
      assert.equal(r.targets.filter(t => t.kind === 'seat').length, want.desk)
      assert.ok(
        r.targets.every(t => t.ok),
        JSON.stringify(r.targets.filter(t => !t.ok)),
      )
    }
  })

  test(`terrain('${z}'): A and D of town('${z}'), whole (moved where the land needs it); the town as it was`, () => {
    const doc = terrain(z),
      T = town(z),
      built = LayoutBuild.build(doc, { own: true }),
      B = TERRAIN_BOXES[z]
    assert.equal(createHash('sha256').update(JSON.stringify(T)).digest('hex'), TOWN_SHA[z])
    assert.equal(built.buildings.length, 2)
    for (const [name, lv] of [
      ['A', 1],
      ['D', 0],
    ]) {
      const b = built.buildings.find(q => q.box.join() === B[name].join())
      assert.ok(b, name)
      assert.equal(b.lv, lv, name)
      // what of the town stands in the building, moved by the same whole
      const [dx, dy] = [B[name][0] - BOXES[z][name][0], B[name][1] - BOXES[z][name][1]]
      const at = it => `${it.d}@${it.x},${it.y}`
      const mine = T.items.filter(it => Number.isInteger(it.x) && inBox([it.x, it.y], BOXES[z][name]))
      const there = new Set(doc.items.filter(it => Number.isInteger(it.x)).map(at))
      for (const it of mine) assert.ok(there.has(at({ d: it.d, x: it.x + dx, y: it.y + dy })), `${name}: ${it.id}`)
    }
    // the moves the header gives: A in place; D under no lake on the large island
    assert.deepEqual(B.A, BOXES[z].A)
    if (z === 's') assert.deepEqual(B.D, BOXES.s.D)
    else assert.deepEqual(B.D, [0, 11, 10, 18])
    const wc = doc.items.find(it => it.d === 'block.restroom')
    assert.deepEqual([wc.x, wc.y], [B.D[2], B.D[1]], "against D's east edge")
    assert.equal(n(doc, 'desk') - doc.items.filter(it => it.d === 'desk' && inBox([it.x, it.y], B.A)).length,
      want.desk - (z === 's' ? 12 : 16), 'the rest on the lawn')
  })
}

test('the evals are current; run, they show their terrain and its agents (48 on the large island)', async () => {
  for (const [file, size, agents, cam] of [
    ['terrain-s', 's', 32, null],
    ['terrain-l', 'l', 48, null],
    ['terrain-l-fit', 'l', 48, { z: 1, tx: 0, ty: 0 }],
  ]) {
    const src = readFileSync(new URL(`../tools/fixtures/${file}-eval.js`, import.meta.url), 'utf8')
    assert.equal(src, evalSource(file), 'run: node tools/fixtures/terrain-layout.js')
    const seen = {}
    const __office = {
      useLayout: d => (seen.doc = d),
      setState: s => (seen.state = s),
      setCam: c => (seen.cam = c),
    }
    const ctx = vm.createContext({ window: { __office }, __office, setTimeout: f => f() })
    assert.equal(await vm.runInContext(src, ctx), `${file} layout shown, ${agents} agents`)
    assert.equal(JSON.stringify(seen.doc), JSON.stringify(terrain(size)))
    assert.equal(JSON.stringify(seen.state), JSON.stringify({ dataSource: 'sim', agentCount: agents }))
    assert.equal(JSON.stringify(seen.cam), JSON.stringify(cam ?? undefined), `${file}: the camera`)
  }
})

// ---- timings (the plan's gates: "Điều kiện xong GĐ4b", Task 8) ----

// a build cold, as the page meets it (after its boot: the default built), the size's land not made yet, as the user's
// own: the lowest of up to ten processes (as tests/town-layout.test.mjs); 110 ms on the large island, 70 on the small
const COLD_LIMIT = { s: 70, l: 110 }
const COLD = `
const doc = JSON.parse(process.argv[1])
const { LayoutDefault } = require(process.argv[2] + 'layout-default.js')
const { LayoutBuild } = require(process.argv[2] + 'layout-build.js')
LayoutBuild.build(LayoutDefault.make())
const t0 = performance.now()
LayoutBuild.build(doc, { own: true })
process.stdout.write(String(performance.now() - t0))
`
const cold = (doc, limit) => {
  const web = new URL('../web/', import.meta.url).pathname,
    ms = []
  while (ms.length < 10 && !(Math.min(...ms) <= limit))
    ms.push(Number(execFileSync(process.execPath, ['-e', COLD, JSON.stringify(doc), web])))
  return { ok: Math.min(...ms) <= limit, said: `cold: ${ms.map(v => v.toFixed(1)).join(', ')} ms` }
}
for (const z of ['s', 'l'])
  test(`terrain('${z}') builds cold in at most ${COLD_LIMIT[z]} ms (the lowest of up to ten processes)`, t => {
    const c = cold(terrain(z), COLD_LIMIT[z])
    t.diagnostic(c.said)
    assert.ok(c.ok, c.said)
  })

// one lawn desk moved by a cell (the editor's command), built over the build before
const deskMoved = doc => {
  const i = doc.items.findIndex(it => it.id.startsWith('desk.lawn.'))
  return { ...doc, items: doc.items.map((it, k) => (k === i ? { ...it, x: it.x + 1 } : it)) }
}
for (const z of ['s', 'l'])
  test(`terrain('${z}') builds in at most 20 ms with prev, a desk moved (median of nine)`, t => {
    const doc = terrain(z),
      moved = deskMoved(doc)
    let B = LayoutBuild.build(doc, { own: true }),
      flip = 0
    const p = steady(() => {
      const t0 = performance.now()
      B = LayoutBuild.build(flip++ % 2 ? doc : moved, { own: true, prev: B })
      return performance.now() - t0
    }, 20)
    t.diagnostic('with prev: ' + p.said)
    assert.ok(p.ok, 'with prev: ' + p.said)
  })

for (const z of ['s', 'l'])
  test(`check() on terrain('${z}') takes at most 2 ms (median of nine)`, t => {
    const doc = terrain(z),
      built = LayoutBuild.build(doc, { own: true }),
      before = LayoutReach.of(built)
    const c = steady(
      timed(() => LayoutRules.check(doc, { ...built }, { before })),
      2,
    )
    t.diagnostic('check: ' + c.said)
    assert.ok(c.ok, 'check: ' + c.said)
  })

// lakeAt: what the build asks of it for terrain('l')'s four lakes (each with its pavilion, falls, chair), asked again
// with ids it has not seen (nothing kept): at most 12 ms for the four (median of nine); and a desk moved with prev
// asks it for nothing new: every lake the same object, the land (and so its bake) kept
test("lakeAt: terrain('l')'s four lakes cold in at most 12 ms; none made again when a desk moves (prev)", t => {
  const doc = terrain('l'),
    asked = [],
    made = new Set(),
    real = SceneryStamp.lakeAt
  let B
  try {
    SceneryStamp.lakeAt = (p, o) => {
      asked.push([p, o])
      const lake = real(p, o)
      made.add(lake)
      return lake
    }
    B = LayoutBuild.build(doc, { own: true })
    assert.equal(asked.length, 4, 'one call a lake')
    const first = new Set(made)
    asked.length = 0
    made.clear()
    let P = B
    for (const d of [deskMoved(doc), doc, deskMoved(doc)]) {
      P = LayoutBuild.build(d, { own: true, prev: P })
      assert.equal(P.rev.land, B.rev.land, 'the land kept')
      P.island.lakes.forEach((l, i) => assert.equal(l, B.island.lakes[i], `${l.id} the same`))
    }
    assert.ok([...made].every(l => first.has(l)), 'no lake made again')
  } finally {
    SceneryStamp.lakeAt = real
  }
  // cold: the four asked again under ids never seen
  const calls = []
  SceneryStamp.lakeAt = (p, o) => (calls.push([p, o]), real(p, o))
  try {
    LayoutBuild.build(doc, { own: true })
  } finally {
    SceneryStamp.lakeAt = real
  }
  assert.equal(calls.length, 4)
  let k = 0
  const c = steady(() => {
    k++
    const t0 = performance.now()
    for (const [p, o] of calls) real({ ...p, it: { ...p.it, id: `${p.it.id}.cold${k}` } }, o)
    return performance.now() - t0
  }, 12)
  t.diagnostic('lakeAt, four lakes cold: ' + c.said)
  assert.ok(c.ok, 'lakeAt, four lakes cold: ' + c.said)
})
