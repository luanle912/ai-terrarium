// GĐ4b Task 6 (docs/plans/2026-11-24-island-builder-gd4b-plan.md, Q6, Q7, Q8, Q10): the pavilion and the fishing
// chair are pieces of their own (the "Lakes & mountains" tab, movable); each lake has four switches (ducks, fish,
// duckweed, lotus); with no lake there is no bathing and no fishing.
//   - the default as it was: its chair hidden (no node, no art), its fishing spot today's, nothing open
//   - the builder: the default's hidden chair is picked and shown dashed; moved a cell, it is drawn (hide dropped) and
//     its art has no rod; the angler still holds one (office-draw-people.js drawRod)
//   - a second pavilion on a lake: pavilion.one; a pavilion moved to another lake: both lakes' life worked out again,
//     the land (its bake) new once
//   - the switches: one command each, one build; ducks off: none of that lake's ducks (the other lake keeps its own);
//     fish and duckweed likewise; lotus off: the land made again, no lotus pad drawn
//   - no lake: no bath or fishing spot (a chair facing the lawn gives none either), no rink at Christmas, nobody keeps
//     a bath or a fishing spot after the adopt, 600 steps of 16 people throw nothing
//   - a chair put down facing a lake: a new fishing spot; facing the lawn: red (chair.water)
//   - Task 5 carries: a lake moved along the shore with its falls riding (still poured); a falls left inland drawn dim
//     in the builder (and the status says how to select it)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadWeb } from './web.mjs'
import { SEED } from './scene-oplog.mjs'

globalThis.React ??= { createElement: () => null, Component: class {} }
globalThis.document ??= { documentElement: {} }
const { I18n } = loadWeb('i18n')
I18n.setLang('en', { persist: false })
const { EditPick } = loadWeb('edit-pick')
const { EditState } = loadWeb('edit-state')
const { EditProps } = loadWeb('edit-props')
const { EditText } = loadWeb('edit-text')
const { EditInventory } = loadWeb('edit-inventory')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutOps } = loadWeb('layout-ops')
const { LayoutReach } = loadWeb('layout-reach')
const { LayoutRules } = loadWeb('layout-rules')
const { IslandLakeLife } = loadWeb('island-lake-life')
const { drawLakeDecor } = loadWeb('island-art-lake')
const { painter } = loadWeb('island-art')
const { painted } = loadWeb('office-draw-paint')
const { officeG } = loadWeb('office-util')
const S = loadWeb('office-scene')

const run = promisify(execFile)
const rebuild = (doc, prev) => {
  const built = LayoutBuild.build(doc, { own: true, prev: prev ? prev.built : null })
  return { built, issues: LayoutRules.check(doc, built, { before: prev ? LayoutReach.of(prev.built) : null }) }
}
const reduce = (s, ...actions) => actions.reduce((q, a) => EditState.reduce(q, a), s)
const tile = (x, y) => ({ x, y, z: 0 })
const item = (doc, id) => doc.items.find(it => it.id === id)
const open = list => list.filter(q => q.cls === 'reject' || q.cls === 'pending')
const spotsOf = (b, act) => b.spots.filter(s => s.act === act)
// a build counted (the switches: one build a click)
function counter() {
  const c = { n: 0 }
  c.rebuild = (doc, prev) => (c.n++, rebuild(doc, prev))
  return c
}
const stateOf = (doc, rb = rebuild) => EditState.init({ base: doc, baseRev: 0, rebuild: rb })

// A canvas context that writes down what it is told (name(args), name=value).
function recorder() {
  const ops = []
  const image = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) })
  const own = {
    createImageData: image,
    getImageData: (x, y, w, h) => image(w, h),
    measureText: s => ({ width: String(s).length * 5 }),
    createLinearGradient: (...a) => (ops.push('createLinearGradient'), { addColorStop() {} }),
    createRadialGradient: (...a) => (ops.push('createRadialGradient'), { addColorStop() {} }),
    toDataURL: () => '',
  }
  const t = { canvas: { width: 64, height: 64 }, globalAlpha: 1 }
  const ctx = new Proxy(t, {
    get: (o, k) => (k === 'ops' ? ops : k in own ? own[k] : k in o ? o[k]
      : (...a) => ops.push(String(k) + '(' + a.map(v => (typeof v === 'number' ? Math.round(v * 1e3) / 1e3 : typeof v))
        .join(',') + ')')),
    set: (o, k, v) => ((o[k] = v), ops.push(String(k) + '=' + (typeof v === 'object' ? 'obj' : v)), true),
  })
  return ctx
}
// The builder's overlay on a recording canvas, its frame run at once.
function overlay() {
  const { EditOverlay } = loadWeb('edit-overlay')
  const ctx = recorder()
  const canvas = () => ({ width: 0, height: 0, style: {}, getContext: () => ctx, toDataURL: () => '' })
  const had = globalThis.document
  globalThis.document = { documentElement: {}, createElement: canvas }
  const wrap = { ownerDocument: globalThis.document, appendChild() {}, removeChild() {} }
  const O = EditOverlay.create(wrap, { raf: f => (f(), 1), caf() {} })
  const host = { theme: { _day: 1 }, env: { season: 'summer' }, look: null, snowShown: 0 }
  return {
    ctx, O, view: { rk: 2, host, t: 0, day: 10 },
    done: () => (O.destroy(), (globalThis.document = had)),
  }
}

// ---- the default ----
test('the default as it was: its chair hidden (no node, not drawn), today\'s fishing spot, nothing open', () => {
  const d = LayoutDefault.make(), b = LayoutBuild.build(d)
  assert.equal(item(d, 'fish').hide, true, 'the chair keeps hide (Q8)')
  assert.ok(!b.draw.nodes.some(n => n.ref && n.ref.it && n.ref.it.id === 'fish'), 'no node: not drawn')
  assert.deepEqual(spotsOf(b, 'fish').map(s => s.key), ['fish#0'], 'its fishing spot, today\'s')
  assert.deepEqual(spotsOf(b, 'bath').map(s => s.key), ['lake#0', 'lake#1'])
  assert.deepEqual(open(LayoutRules.check(d, b)), [])
  // (the scene's fixture and the op-log are tests/scene-default and scene-oplog's: unchanged)
})

// ---- the builder and the hidden chair ----
test('the builder: the hidden chair is picked and dashed; moved a cell it is drawn (hide dropped), with no rod', () => {
  const d = LayoutDefault.make(), s0 = stateOf(d), b = s0.built
  const { OX, OY, LW, LH } = b.frame
  const view = { k: 2, OX, OY, LW, LH, cam: { z: 1, tx: 0, ty: 0 }, rect: { left: 0, top: 0, width: LW * 2 } }
  const fish = item(d, 'fish')
  const at = EditPick.tileToScreen(fish.x + 0.5, fish.y + 0.5, 2, view)
  assert.equal(EditPick.pickItem(b, view, ...at), 'fish', 'the hidden chair is picked')
  assert.ok(EditPick.box(b, 'fish', new Float64Array(7)), 'it has a box (the selection is drawn round it)')
  // dashed in the overlay: its cell's diamond in the hidden colour
  const { EditOverlayShell } = loadWeb('edit-overlay-shell')
  const ov = overlay()
  try {
    ov.O.draw(s0, ov.view)
    const ops = ov.ctx.ops, top = `moveTo(${OX + (fish.x - fish.y) * 16},${OY + (fish.x + fish.y) * 8})`
    const k = ops.lastIndexOf('strokeStyle=' + EditOverlayShell.PALETTE.hidden)
    assert.ok(k > 0, 'the hidden cells are stroked')
    assert.ok(ops.slice(0, k).includes(top), 'the chair\'s cell among them')
    assert.ok(ops.slice(0, k).some(o => o.startsWith('setLineDash(')), 'dashed')
  } finally {
    ov.done()
  }
  // moved (0, +1): still facing the water, one command; the document drops hide; it is drawn (a node)
  let s = reduce(s0, { type: 'down', tile: tile(fish.x, fish.y), id: 'fish' })
  s = reduce(s, { type: 'move', tile: tile(fish.x, fish.y + 1), id: null })
  assert.equal(s.drag.ok, true, s.drag.why && s.drag.why.code)
  s = reduce(s, { type: 'up' })
  assert.equal(s.past.length, 1, 'one command')
  const moved = item(s.draft, 'fish')
  assert.deepEqual([moved.x, moved.y, 'hide' in moved], [fish.x, fish.y + 1, false])
  const node = s.built.draw.nodes.find(n => n.ref && n.ref.it && n.ref.it.id === 'fish')
  assert.ok(node, 'drawn now')
  assert.deepEqual(spotsOf(s.built, 'fish').map(q => q.tile), [[fish.x, fish.y + 1]], 'its fishing spot with it')
  // its art: the chair, no rod (no line, no float: the angler holds the rod)
  const ctx = recorder(), p = s.built.byId.get('fish'), o = painted(p, s.built.byId)
  const G = Object.assign(officeG(ctx, S.P, S.THEMES.day), { ctx, th: S.THEMES.day, t: 1.5, df: 1, look: null })
  o.draw(G, {})
  const fills = ctx.ops.filter(q => q.startsWith('fillStyle=') || q.startsWith('strokeStyle='))
  assert.ok(ctx.ops.length > 10, 'the chair is drawn')
  for (const c of ['#6b4428', '#e6e9ef', '#e5484d', '#f6f4ee']) assert.ok(!fills.includes('fillStyle=' + c) &&
    !fills.includes('strokeStyle=' + c), 'no rod, line or float: ' + c)
  // the angler draws their own rod (one rod, B9): drawPerson calls drawRod for 'fish', in its figure's part
  // (drawFigure since GĐ5 Task 14; its frames are the op-log's, tests/scene-oplog: unchanged)
  loadWeb('office-draw-people')
  const people = loadWeb('office').ClaudeOffice.prototype
  assert.equal(typeof people.drawRod, 'function')
  assert.match(String(people.drawFigure), /act === 'fish'\) this\.drawRod\(/)
  // a ride on the lake keeps hide (only the chair's own edit shows it)
  const rode = LayoutOps.moveItems(d, ['lake'], -1, 0)
  assert.equal(item(rode, 'fish').hide, true)
  // a restyle is a first edit too (setItem): the chair has no colours, so its shape tile
  assert.equal('hide' in item(LayoutOps.setItem(d, 'fish', { s: [fish.x, fish.y] }), 'fish'), false)
})

// ---- the pavilion ----
test('a second pavilion on a lake: pavilion.one (red, refused); the tab offers the pavilion and the chair', () => {
  const d = LayoutDefault.make()
  let s = stateOf(d)
  const tab = EditInventory.groups({ doc: s.draft, events: [] }).find(g => g.id === 'scenery')
  for (const id of ['pavilion', 'fishing-chair']) {
    const c = tab.items.find(q => q.def.id === id)
    assert.ok(c && c.note && !c.off, id)
    assert.equal(c.max, 3, id + ': as many as the medium island\'s lakes (Q3)')
  }
  s = reduce(s, { type: 'pick', d: 'pavilion' }, { type: 'move', tile: tile(33, 18) })
  assert.equal(s.placing.ok, false)
  assert.equal(s.placing.why.code, 'pavilion.one')
  const same = s.draft
  s = reduce(s, { type: 'down', tile: tile(33, 18) })
  assert.equal(s.draft, same, 'nothing put down')
})

// two lakes on the large island: one on its south-west shore (its falls at the sea), one in the middle
const SW = [12, 20], MID = [-2, -6], PAV = [7, 6]
function twoLakes() {
  const doc = LayoutDefault.blank('l')
  doc.items.push({ id: 'a', d: 'scenery.lake.l', x: SW[0], y: SW[1] })
  doc.items.push({ id: 'fa', d: 'scenery.falls', x: 23, y: 32 })
  doc.items.push({ id: 'b', d: 'scenery.lake.l', x: MID[0], y: MID[1] })
  doc.items.push({ id: 'p', d: 'pavilion', x: SW[0] + PAV[0], y: SW[1] + PAV[1] })
  return doc
}
test('a pavilion moved to another lake: both lakes\' stones, lotus and lanes made again, the land new once', () => {
  const doc = twoLakes(), B = LayoutBuild.build(doc, { own: true })
  const [A0, B0] = B.island.lakes
  assert.ok(A0.pavilion && !B0.pavilion, 'on lake a')
  assert.ok(A0.pavilion.path.length, 'its stones')
  const moved = LayoutOps.moveItems(doc, ['p'], MID[0] - SW[0], MID[1] - SW[1])
  const B2 = LayoutBuild.build(moved, { own: true, prev: B })
  const [A1, B1] = B2.island.lakes
  assert.ok(!A1.pavilion && B1.pavilion, 'on lake b now')
  assert.notEqual(B2.rev.land, B.rev.land, 'the land (and its bake) made again')
  // the pavilion's ring of lotus and stones went with it: each lake's life is the one it has alone with what is on it
  const { SceneryStamp } = loadWeb('scenery-stamp')
  const def = loadWeb('catalog').Catalog.get('scenery.lake.l')
  const alone = it => SceneryStamp.lakeAt({ it, def }, {})
  assert.deepEqual(A1.lotus, alone(item(moved, 'a')).lotus, 'lake a as with no pavilion')
  assert.notDeepEqual(A1.lotus, A0.lotus)
  assert.notDeepEqual(B1.lotus, B0.lotus)
  assert.notDeepEqual(B1.lanes, B0.lanes)
  assert.ok(B1.pavilion.path.length, 'stones on lake b')
  // the same document again with prev: the land kept (no second bake)
  assert.equal(LayoutBuild.build(moved, { own: true, prev: B2 }).rev.land, B2.rev.land)
})

// ---- the switches ----
test('the switches: one command, one build each; ducks, fish, duckweed off on that lake only; lotus redraws', () => {
  const c = counter()
  let s = stateOf(twoLakes(), c.rebuild)
  s = reduce(s, { type: 'select', ids: ['a'] })
  const m = EditProps.model(s)
  assert.deepEqual(m.lake, { o: { ducks: true, fish: true, weed: true, lotus: true } })
  assert.equal(EditProps.model(reduce(s, { type: 'select', ids: ['p'] })).lake, undefined, 'a pavilion has none')
  const life = I => ({
    ducks: IslandLakeLife.ducks(I, 1, 1, false, false).length,
    fish: IslandLakeLife.fish(I, 1, false).length,
    weed: IslandLakeLife.weed(I, 1, false).length,
  })
  const one = id => {
    const doc = LayoutDefault.blank('l'), src = twoLakes()
    doc.items.push(item(src, id))
    if (id === 'a') doc.items.push(item(src, 'fa'), item(src, 'p'))
    return life(LayoutBuild.build(doc, { own: true }).island)
  }
  const A = one('a'), Bl = one('b'), all = life(s.built.island)
  assert.deepEqual(all, { ducks: A.ducks + Bl.ducks, fish: A.fish + Bl.fish, weed: A.weed + Bl.weed })
  assert.ok(A.ducks && A.fish && A.weed && Bl.ducks, JSON.stringify([A, Bl]))
  let n = c.n, past = s.past.length, land = s.built.rev.land
  const art = s.built.rev.art
  assert.ok(art !== undefined)
  const flip = (st, k) => {
    const o = EditProps.model(st).lake.o
    return reduce(st, { type: 'prop', id: 'a', patch: { o: { ...o, [k]: !o[k] } } })
  }
  s = flip(s, 'ducks')
  assert.equal(c.n - n, 1, 'one build')
  assert.equal(s.past.length - past, 1, 'one command')
  assert.deepEqual(item(s.draft, 'a').o, { ducks: false })
  assert.deepEqual(life(s.built.island), { ...all, ducks: Bl.ducks }, 'lake a\'s ducks gone, lake b\'s swim')
  // the frame draws only the list's ducks: none at lake a (each duck drawn at its own x, y: none on lake a's water)
  const wet = s.built.island.lakes[0].cells
  for (const o of IslandLakeLife.ducks(s.built.island, 1, 1, false, false))
    assert.ok(!wet.has(Math.floor(o.x) + ',' + Math.floor(o.y)), 'a duck on lake a')
  // the frame reuses its list: the same array each frame (no allocation)
  const I = s.built.island
  assert.equal(IslandLakeLife.ducks(I, 2, 1, false, false), IslandLakeLife.ducks(I, 3, 1, false, false))
  s = flip(flip(s, 'fish'), 'weed')
  assert.deepEqual(life(s.built.island), { ducks: Bl.ducks, fish: Bl.fish, weed: Bl.weed })
  // (Task 10 carry: ducks, fish and duckweed are drawn every frame: the island's image, keyed by rev.art, is kept)
  assert.notEqual(s.built.rev.land, land, 'the land made again (its life lists)')
  assert.equal(s.built.rev.art, art, 'the art the same: no bake for ducks, fish, duckweed')
  // lotus off: the land made again (its bake, once), no lotus pad drawn on lake a
  const lotusOn = s.built.island.lakes[0].lotus.length
  assert.ok(lotusOn > 0)
  const pads = I => {
    const r = recorder(), P = (x, y, z) => [x * 16, y * 8 - z], C = c => c
    drawLakeDecor(painter(r, P), P, C, I, false)
    return r.ops.length
  }
  const with_ = pads(s.built.island)
  land = s.built.rev.land
  n = c.n
  s = flip(s, 'lotus')
  assert.equal(c.n - n, 1)
  assert.notEqual(s.built.rev.land, land, 'the land is new: the bake drawn again once')
  assert.notEqual(s.built.rev.art, art, 'lotus is in the image: its art new')
  assert.equal(s.built.island.lakes[0].lotus.length, 0, 'no lotus on lake a')
  assert.ok(s.built.island.lakes[1].lotus.length > 0, 'lake b keeps its own')
  assert.ok(pads(s.built.island) < with_, 'lake a\'s lotus pads not drawn')
  assert.deepEqual(item(s.draft, 'a').o, { ducks: false, fish: false, weed: false, lotus: false })
  // every switch back on: no o written (as the default writes none), the very lake it was
  for (const k of ['ducks', 'fish', 'weed', 'lotus']) s = flip(s, k)
  assert.equal('o' in item(s.draft, 'a'), false)
  assert.equal(s.built.island.lakes[0].lotus.length, lotusOn)
  assert.equal(pads(s.built.island), with_)
})

// ---- no lake ----
test('no lake: no bath or fishing spot (a chair facing the lawn gives none), no rink at Christmas', () => {
  const d = LayoutDefault.make(), none = LayoutOps.removeItems(d, ['lake'])
  assert.ok(!none.items.some(it => ['scenery.lake.l', 'pavilion', 'fishing-chair', 'scenery.falls'].includes(it.d)),
    'the chair went with its lake')
  for (const events of [[], ['christmas']]) {
    const b = LayoutBuild.build(none, { own: true, events })
    assert.equal(spotsOf(b, 'bath').length, 0)
    assert.equal(spotsOf(b, 'fish').length, 0)
    assert.equal(spotsOf(b, 'skate').length, 0, 'no rink')
  }
  // a chair put on the lawn of an island with no lake: no fishing spot, and pending (chair.water)
  const lone = LayoutOps.addItem(none, { d: 'fishing-chair', x: 30, y: 10 }).doc,
    b = LayoutBuild.build(lone, { own: true })
  assert.equal(spotsOf(b, 'fish').length, 0)
  assert.deepEqual(open(LayoutRules.check(lone, b)).map(q => q.code), ['chair.water'])
})

test('a chair put down facing a lake: a new fishing spot; facing the lawn: red (chair.water), nothing put down', () => {
  let s = stateOf(LayoutDefault.make())
  s = reduce(s, { type: 'pick', d: 'fishing-chair' }, { type: 'move', tile: tile(30, 10) })
  assert.equal(s.placing.ok, false)
  assert.equal(s.placing.why.code, 'chair.water', 'red (Q8, Task 5 carry M3)')
  const was = s.draft
  s = reduce(s, { type: 'down', tile: tile(30, 10) })
  assert.equal(s.draft, was)
  s = reduce(s, { type: 'move', tile: tile(29, 19) })
  assert.equal(s.placing.ok, true, s.placing.why && s.placing.why.code)
  s = reduce(s, { type: 'down', tile: tile(29, 19) })
  const fish = spotsOf(s.built, 'fish').map(q => q.tile.join(','))
  assert.deepEqual(fish.sort(), ['28,20', '29,19'], 'the default\'s and the new one')
  assert.ok(s.built.draw.nodes.some(n => n.ref && n.ref.it && n.ref.it.d === 'fishing-chair'), 'a new chair is drawn')
})

test('no lake while people bathe and fish: they let go of those spots at the adopt (office-rebuilt)', async () => {
  const env = { ...process.env }
  delete env.TERRARIUM_SCENE_INJECT
  const RUNNER = new URL('./fixtures/rebuilt-run.mjs', import.meta.url).pathname
  const scene = { at: '2026-07-20T12:00:00', agents: 16, seed: SEED, sleigh: false }
  const { stdout } = await run(process.execPath, [RUNNER, JSON.stringify({ scene, kase: 'nolake' })],
    { env, maxBuffer: 1 << 26 })
  const r = JSON.parse(stdout), of = (l, id) => l.find(a => a.id === id)
  assert.deepEqual(r.warned, [])
  assert.ok(!r.spotKeys.some(k => /^(lake|fish)#/.test(k)), 'no bath or fishing spot in the scene')
  for (const id of r.setup.gone) {
    const a = of(r.now, id)
    assert.equal(a.spotKey, null, id)
    assert.equal(a.idleSpot, null, id)
    assert.ok(!/^(lake|fish)#/.test(String(of(r.after, id).spotKey)), id + ' after')
  }
  for (const a of r.after) assert.ok(!/^(lake|fish)#/.test(String(a.spotKey)), a.id)
  assert.equal(of(r.now, r.setup.kept).spotKey, 'bench#0', 'the bench kept')
})

test('600 steps of 16 people with no lake, summer and Christmas, throw nothing', async () => {
  const RUNNER = new URL('./fixtures/adopt-run.mjs', import.meta.url).pathname,
    dir = mkdtempSync(join(tmpdir(), 'terrarium-nolake-')),
    DOCS = join(dir, 'docs.json')
  writeFileSync(DOCS, JSON.stringify([LayoutOps.removeItems(LayoutDefault.make(), ['lake'])]))
  const env = { ...process.env }
  delete env.TERRARIUM_SCENE_INJECT
  try {
    for (const at of ['2026-07-20T12:00:00', '2026-12-20T21:00:00']) {
      const scene = { at, agents: 16, seed: SEED, sleigh: false, docs: DOCS }
      const { stdout } = await run(process.execPath, [RUNNER, 'sizes', JSON.stringify(scene), '600'],
        { env, maxBuffer: 1 << 30 })
      const out = JSON.parse(stdout)
      assert.equal(out.length, 1, at)
      assert.equal(out[0].threw, undefined, at + ' ' + out[0].threw)
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// ---- Task 5's carries ----
test('M1: the lake moved along the shore with its falls riding: the falls still pours, on the lip', () => {
  const doc = LayoutDefault.blank('l')
  doc.items.push({ id: 'a', d: 'scenery.lake.l', x: SW[0], y: SW[1] }, { id: 'fa', d: 'scenery.falls', x: 23, y: 32 })
  let s = stateOf(doc)
  assert.deepEqual(open(s.issues), [])
  s = reduce(s, { type: 'down', tile: tile(SW[0] + 5, SW[1] + 5), id: 'a' })
  assert.deepEqual(s.drag.rides, ['fa'])
  s = reduce(s, { type: 'move', tile: tile(SW[0] + 6, SW[1] + 5), id: null })
  assert.equal(s.drag.ok, true, s.drag.why && s.drag.why.code)
  s = reduce(s, { type: 'up' })
  assert.equal(s.past.length, 1)
  assert.deepEqual([item(s.draft, 'fa').x, item(s.draft, 'fa').y, item(s.draft, 'fa').s], [24, 32, [23, 32]])
  assert.deepEqual(s.built.island.falls, [{ id: 'fa', x: 24, y: 32, s: [23, 32] }], 'poured from its new lip')
  assert.deepEqual(open(s.issues), [])
})

test('M4: a falls left inland is drawn dim in the builder; the status says to click it to select it', () => {
  const doc = LayoutDefault.blank('l')
  doc.items.push({ id: 'a', d: 'scenery.lake.l', x: SW[0], y: SW[1] }, { id: 'fa', d: 'scenery.falls', x: 23, y: 32 })
  const s = stateOf(LayoutOps.moveItems(doc, ['a'], -15, -15))
  assert.deepEqual(s.built.island.falls, [], 'not poured')
  const q = open(s.issues).find(i => i.code === 'falls.shore')
  assert.ok(q && q.id === 'fa')
  assert.match(EditText.open(q), /click it/)
  assert.equal(EditText.issue(q), I18n.tr('rules.falls.shore'), 'the issue\'s own line elsewhere')
  const ov = overlay()
  try {
    ov.O.draw(s, ov.view)
    const ops = ov.ctx.ops
    assert.ok(ops.includes('globalAlpha=0.55'), 'drawn dimmed')
    assert.ok(ops.includes('createLinearGradient'), 'its sheet (the falls\' painter)')
  } finally {
    ov.done()
  }
  // with every falls poured, the overlay draws none
  const ok = overlay()
  try {
    ok.O.draw(stateOf(doc), ok.view)
    assert.ok(!ok.ctx.ops.includes('globalAlpha=0.55'))
  } finally {
    ok.done()
  }
})
