// The builder and the big scenery (docs/plans/2026-11-24-island-builder-gd4b-plan.md, Task 4; Q6, Q14): the lake and
// the mountain are pieces like any other, picked by their masks, moved, put down and taken away, what stands on a lake
// (its pavilion, its falls, the fishing chair facing it) going with it, one command; their ghost is their definition's
// picture made once (web/scenery-ghost.js), and a move's ghost floods as a new piece's does (G9: the moved piece and
// what rides it off their old cells first).
//   - pick: a click on the water picks the lake; on the pavilion, the falls: they, never the lake under them (the falls
//     selected since GĐ4b Task 5, the pavilion's lock hint)
//   - the default's lake moved a cell by EditState (one command, its riders along, undone); the large island's lake
//     (GĐ4a's blank, its five kept pieces) dragged into the middle: red, its falls would pour onto the land (GĐ5 FW5
//     B5); put there by the op, its falls no longer pours (falls.shore, pending: Done is off, the status says why);
//     deleted: its pavilion, falls and chair go, no bath or fishing spot left
//   - the mountain moved into the middle of the large island: its shadow refuses a tree (fit.shadow), people do not
//     walk it
//   - lake.l put down from the "Lakes & mountains" tab on blank('m'): at its max (1) the tool is Select again
//   - G9: a desk dragged across the only way into a room is red before the drop, and the drop does nothing; a desk
//     moved a cell over its own old cells is green (its old cells free first)
//   - 120 pointer moves dragging the lake: no water painted, no build, a flood per hovered cell only
//   - the inventory's cards of the lake, the mountain, the pavilion and the fishing chair: at least 200 px each
// The real page by mouse and by finger: the worker at the end (as tests/office-touch.test.mjs runs the page).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { loadWeb } from './web.mjs'
import { loadPage } from './scene-oplog.mjs'
import { oldBlank } from './gd4a-docs.mjs'

if (isMainThread) {
  globalThis.React ??= { createElement: () => null, Component: class {} }
  globalThis.document ??= { documentElement: {} }
  const { I18n } = loadWeb('i18n')
  I18n.setLang('en', { persist: false })
  const { EditPick } = loadWeb('edit-pick')
  const { EditState } = loadWeb('edit-state')
  const { EditInventory } = loadWeb('edit-inventory')
  const { LayoutBuild } = loadWeb('layout-build')
  const { LayoutDefault } = loadWeb('layout-default')
  const { LayoutMigrate } = loadWeb('layout-migrate')
  const { LayoutOps } = loadWeb('layout-ops')
  const { LayoutReach } = loadWeb('layout-reach')
  const { LayoutRules } = loadWeb('layout-rules')
  const { BuildGrid } = loadWeb('build-grid')
  const { SceneryStamp } = loadWeb('scenery-stamp')

  const rebuild = (doc, prev) => {
    const built = LayoutBuild.build(doc, { own: true, prev: prev ? prev.built : null })
    return { built, issues: LayoutRules.check(doc, built, { before: prev ? LayoutReach.of(prev.built) : null }) }
  }
  const stateOf = doc => EditState.init({ base: doc, baseRev: 0, rebuild })
  const reduce = (s, ...actions) => actions.reduce((q, a) => EditState.reduce(q, a), s)
  const tile = (x, y) => ({ x, y, z: 0 })
  // a drag of the item id from cell (x, y) by (dx, dy), a move a cell at a time
  const drag = (s, id, [x, y], [dx, dy]) => {
    s = reduce(s, { type: 'down', tile: tile(x, y), id })
    const n = Math.max(Math.abs(dx), Math.abs(dy))
    for (let i = 1; i <= n; i++)
      s = reduce(s, { type: 'move', tile: tile(x + Math.round((dx * i) / n), y + Math.round((dy * i) / n)), id })
    return s
  }
  const item = (doc, id) => doc.items.find(it => it.id === id)
  const large = () => LayoutMigrate.up(oldBlank('l')).doc
  // a cell of the lake's water away from its pavilion (row 8, column 3 of its mask)
  const WATER = [3, 8]

  test('pick: the water picks the lake, the pavilion and the falls themselves, never the lake', () => {
    const built = LayoutBuild.build(LayoutDefault.make())
    const { OX, OY, LW, LH } = built.frame
    const view = { k: 2, OX, OY, LW, LH, cam: { z: 1.5, tx: -40, ty: 25 }, rect: { left: 10, top: 5, width: LW * 2 } }
    // as the page asks (web/office-build-input.js buildPoint): the movable item, and the fixed one in front of it
    const point = (x, y, z = 0) => {
      const [sx, sy] = EditPick.tileToScreen(x, y, z, view)
      let id = EditPick.pickItem(built, view, sx, sy), lock = EditPick.pickAny(built, view, sx, sy)
      if (lock === id) lock = null
      else id = null
      return { id, lock }
    }
    const lake = built.byId.get('lake').it
    assert.deepEqual(point(lake.x + WATER[0] + 0.5, lake.y + WATER[1] + 0.5), { id: 'lake', lock: null })
    const pav = built.byId.get('pavilion').it
    // (movable since GĐ4b Task 6: picked itself)
    assert.deepEqual(point(pav.x + 0.5, pav.y + 0.5, 30), { id: 'pavilion', lock: null }, 'the pavilion, not its lake')
    const falls = built.byId.get('falls').it
    // (movable since GĐ4b Task 5: picked itself)
    assert.deepEqual(point(falls.x + 0.5, falls.y + 0.5), { id: 'falls', lock: null }, 'the falls, not its lake')
    const m = built.byId.get('mountain').it, S = SceneryStamp.of('scenery.mountain.l')
    assert.deepEqual(point(m.x + S.cells[40][0] + 0.5, m.y + S.cells[40][1] + 0.5), { id: 'mountain', lock: null })
    // its shadow too: the mountain is drawn over it
    // (on the default only its two walkable cells lie on the land: 6,-16 and 7,-13)
    const [sx, sy] = S.walkable[0]
    assert.equal(point(m.x + sx + 0.5, m.y + sy + 0.5).id, 'mountain')
  })

  test('riders: what stands on a lake goes with it; a mountain, a desk carry nothing; a chair by two lakes stays', () => {
    const d = LayoutDefault.make()
    assert.deepEqual(LayoutOps.riders(d, 'lake').sort(), ['falls', 'fish', 'pavilion'])
    assert.deepEqual(LayoutOps.riders(d, 'mountain'), [])
    assert.deepEqual(LayoutOps.riders(d, 'desk.0'), [])
    // a fishing chair facing this lake that also touches another lake's water is no rider
    const lake = item(d, 'lake'), fish = item(d, 'fish')
    // (its water's east end on row 6 just west of the chair)
    const [a, b] = SceneryStamp.of('scenery.lake.l').cells.filter(c => c[1] === 6).sort((p, q) => q[0] - p[0])[0]
    const other = { id: 'other', d: 'scenery.lake.l', x: fish.x - 1 - a, y: fish.y - b }
    assert.deepEqual(LayoutOps.riders({ ...d, items: [...d.items, other] }, 'lake').sort(), ['falls', 'pavilion'])
    // moved and removed with the lake, one edit each; the copy of a lake is the lake alone (Q6), here past its max
    const moved = LayoutOps.moveItems(d, ['lake'], -1, -1)
    for (const id of ['lake', 'falls', 'fish', 'pavilion']) {
      const a = item(d, id), b = item(moved, id)
      assert.deepEqual([b.x, b.y, b.s], [a.x - 1, a.y - 1, [a.x, a.y]], id)
    }
    assert.equal(item(moved, 'fish').hide, true, 'the default\'s chair stays hidden (Task 6)')
    const gone = LayoutOps.removeItems(d, ['lake'])
    assert.deepEqual(['lake', 'falls', 'fish', 'pavilion'].filter(id => item(gone, id)), [])
    assert.equal(gone.items.length, d.items.length - 4)
    assert.equal(lake.d, 'scenery.lake.l')
  })

  test('the default\'s lake moved a cell: one command, its pavilion, falls and chair along, undone exactly', () => {
    const base = LayoutDefault.make()
    let s = stateOf(base)
    const lake = item(base, 'lake'), at = [lake.x + WATER[0], lake.y + WATER[1]]
    s = reduce(s, { type: 'down', tile: tile(...at), id: 'lake' }, { type: 'up' })
    assert.deepEqual(s.sel, ['lake'], 'a click selects it')
    assert.equal(s.past.length, 0)
    // (a cell west: its falls still pours over the sea; north-west it would pour onto the land, refused: GĐ5 FW5 B5)
    assert.equal(drag(s, 'lake', at, [-1, -1]).drag.why.code, 'falls.carried')
    s = drag(s, 'lake', at, [-1, 0])
    assert.equal(s.drag.ok, true, s.drag.why && s.drag.why.code)
    assert.deepEqual([...s.drag.rides].sort(), ['falls', 'fish', 'pavilion'])
    s = reduce(s, { type: 'up' })
    assert.equal(s.past.length, 1, 'one command')
    for (const id of ['lake', 'falls', 'fish', 'pavilion'])
      assert.deepEqual([item(s.draft, id).x, item(s.draft, id).y], [item(base, id).x - 1, item(base, id).y], id)
    const L = s.built.island.lakes[0]
    assert.equal(L.pavilion.id, 'pavilion', 'the pavilion still stands on it')
    s = reduce(s, { type: 'undo' })
    assert.equal(s.draft, base, 'undone: the very document')
  })

  test('the large island\'s lake dragged into the middle: its falls would pour onto the land, so the drag is red and ' +
    'the drop does nothing (GĐ5 FW5 B5); moved there by the op, its falls pours no more (falls.shore, pending: Done ' +
    'off, the status says why); dragged back, it pours again', () => {
    const base = large()
    let s = stateOf(base)
    assert.deepEqual(s.issues.filter(q => q.cls !== 'warn'), [], 'GĐ4a\'s blank is clean')
    const lake = item(base, 'lake'), at = [lake.x + WATER[0], lake.y + WATER[1]]
    s = drag(s, 'lake', at, [-15, -15])
    assert.equal(s.drag.ok, false, 'red')
    assert.equal(s.drag.why.code, 'falls.carried')
    s = reduce(s, { type: 'up' })
    assert.equal(s.past.length, 0, 'no command')
    assert.equal(s.draft, base)
    // a document holding it so (an older draft, the op itself: moveItems takes the riders along)
    const moved = LayoutOps.moveItems(base, ['lake'], -15, -15)
    s = stateOf(moved)
    for (const id of ['lake', 'falls', 'fish', 'pavilion'])
      assert.deepEqual([item(s.draft, id).x, item(s.draft, id).y], [item(base, id).x - 15, item(base, id).y - 15], id)
    const open = s.issues.filter(q => q.cls === 'pending' || q.cls === 'reject')
    assert.deepEqual(open.map(q => [q.code, q.cls, q.id]), [['falls.shore', 'pending', 'falls']])
    assert.deepEqual(s.built.island.falls, [], 'not drawn')
    const { EditText } = loadWeb('edit-text')
    assert.ok(EditText.issue(open[0]).length > 10, 'the status line says why')
    // dragged back by hand (its falls back over the sea: green), it pours again
    s = drag(s, 'lake', [at[0] - 15, at[1] - 15], [15, 15])
    assert.equal(s.drag.ok, true, s.drag.why && s.drag.why.code)
    s = reduce(s, { type: 'up' })
    assert.deepEqual(s.issues.filter(q => q.cls === 'pending'), [])
    s = reduce(s, { type: 'undo' })
    assert.equal(s.draft, moved)
  })

  test('the default\'s lake deleted: its pavilion, falls and fishing chair go with it, one command; no bath, no ' +
    'fishing', () => {
    let s = stateOf(LayoutDefault.make())
    const before = s.built.spots.filter(p => p.act === 'bath' || p.act === 'fish').length
    assert.equal(before, 3)
    s = reduce(s, { type: 'select', ids: ['lake'] }, { type: 'delete' })
    assert.equal(s.past.length, 1, 'one command')
    assert.deepEqual(['lake', 'falls', 'fish', 'pavilion'].filter(id => item(s.draft, id)), [])
    assert.deepEqual(s.built.spots.filter(p => p.act === 'bath' || p.act === 'fish'), [])
    assert.deepEqual(s.built.island.lakes, [])
    assert.equal(s.built.island.rest.fish, null)
    s = reduce(s, { type: 'undo' })
    assert.equal(s.built.spots.filter(p => p.act === 'bath' || p.act === 'fish').length, 3)
  })

  test('the mountain moved into the middle of the large island: a tree in its shadow is refused (fit.shadow), ' +
    'nobody walks it', () => {
    let s = stateOf(LayoutOps.removeItems(large(), ['lake']))
    const m = item(s.draft, 'mountain'), S = SceneryStamp.of('scenery.mountain.l')
    const at = [m.x + S.cells[40][0], m.y + S.cells[40][1]]
    s = reduce(drag(s, 'mountain', at, [22, 22]), { type: 'up' })
    assert.equal(s.past.length, 1)
    const M = item(s.draft, 'mountain')
    assert.deepEqual([M.x, M.y], [m.x + 22, m.y + 22])
    const g = s.built.grid
    const cells = S.clear.map(([a, b]) => [M.x + a, M.y + b]).filter(([x, y]) => s.built.island.cells.has(x + ',' + y))
    assert.ok(cells.length > 20, cells.length + ' shadow cells on the land')
    for (const [x, y] of cells) assert.equal(g.has(x + ',' + y, BuildGrid.PERSON), false, `${x},${y} walked`)
    // a tree put there: red, fit.shadow
    s = reduce(s, { type: 'pick', d: 'tree' }, { type: 'move', tile: tile(...cells[0]) })
    assert.equal(s.placing.ok, false)
    assert.equal(s.placing.why.code, 'fit.shadow')
  })

  test('lake.l from the "Lakes & mountains" tab onto blank(\'m\'): put down, still placing (1 of 3)', () => {
    let s = stateOf(LayoutDefault.blank('m'))
    const gs = EditInventory.groups({ doc: s.draft, events: [] })
    const tab = gs.find(g => g.id === 'scenery')
    // (the falls since GĐ4b Task 5: tests/falls-item.test.mjs; the fishing chair and the pavilion since Task 6:
    // tests/lake-pieces.test.mjs; the small lake and mountain since Task 7, each after its large one; Task 10: in Q14's
    // order, the pavilion before the fishing chair)
    assert.deepEqual(tab.items.map(c => c.def.id), ['scenery.lake.l', 'scenery.lake.s', 'scenery.mountain.l',
      'scenery.mountain.s', 'scenery.falls', 'pavilion', 'fishing-chair'])
    assert.ok(tab.items.every(c => c.note && !c.off))
    s = reduce(s, { type: 'pick', d: 'scenery.lake.l' }, { type: 'move', tile: tile(14, 2) })
    assert.equal(s.placing.ok, true, s.placing.why && s.placing.why.code)
    s = reduce(s, { type: 'down', tile: tile(14, 2) })
    assert.equal(s.past.length, 1)
    // (GĐ4b Task 8: the medium island holds three lakes: 1 of 3, still placing; the third puts Select back,
    // tests/limits-size.test.mjs)
    assert.equal(s.tool, 'place', '1 of 3: still placing')
    assert.ok(s.placing)
    assert.equal(s.built.island.lakes.length, 1)
    assert.equal(s.built.spots.filter(p => p.act === 'bath').length, 2, 'people bathe there now')
    const again = EditInventory.groups({ doc: s.draft, events: [] }).find(g => g.id === 'scenery')
    assert.equal(again.items[0].off, false)
    assert.deepEqual([again.items[0].n, again.items[0].max], [1, 3])
  })

  // A room of floor three cells wide and six deep, walled round, its only door in the north wall at (X0, Y0), the
  // desks given; wall: a wall inside it between its second and third columns down its first four rows (a corridor
  // two wide from the door to its far end).
  const X0 = 10, Y0 = 4
  const room = (desks, wall = false) => {
    let doc = LayoutDefault.blank('m')
    doc = LayoutOps.paintFloor(doc, [X0, Y0, X0 + 3, Y0 + 6], { st: 'wood-light' })
    doc = LayoutOps.drawWall(doc, `${X0},${Y0},n`, 3, { k: 'wall', st: 'white' })
    doc = LayoutOps.drawWall(doc, `${X0},${Y0 + 6},n`, 3, { k: 'wall', st: 'white' })
    doc = LayoutOps.drawWall(doc, `${X0},${Y0},w`, 6, { k: 'wall', st: 'white' })
    doc = LayoutOps.drawWall(doc, `${X0 + 3},${Y0},w`, 6, { k: 'wall', st: 'white' })
    if (wall) doc = LayoutOps.drawWall(doc, `${X0 + 2},${Y0},w`, 4, { k: 'wall', st: 'white' })
    doc = LayoutOps.addItem(doc, { d: 'door.plain', at: `${X0},${Y0},n` }).doc
    for (const [x, y] of desks) doc = LayoutOps.addItem(doc, { d: 'desk', x, y }).doc
    return doc
  }
  const open = s => s.issues.filter(q => q.cls === 'reject' || q.cls === 'pending')

  test('G9: a desk dragged across the only way into a room is red before the drop (reach.cut); the drop does nothing',
    () => {
      // the desk at the room's far end is reached down the corridor only; the other one stands on the lawn
      const doc = room([[X0 + 1, Y0 + 4], [X0 - 6, Y0 + 2]], true)
      let s = stateOf(doc)
      assert.deepEqual(open(s), [], 'the room is sound')
      const B = doc.items.find(it => it.d === 'desk' && it.x === X0 - 6).id
      s = drag(s, B, [X0 - 6, Y0 + 2], [6, 0])
      assert.equal(s.drag.ok, false, 'red before the drop')
      assert.equal(s.drag.why.code, 'reach.cut')
      s = reduce(s, { type: 'up' })
      assert.equal(s.past.length, 0, 'no command')
      assert.equal(s.draft, doc)
    })

  test('G9: a desk moved a cell over its own old cells is green: they are free first; the click takes it', () => {
    // in the middle row it leaves the third column free; moved one along, the first (where it stood)
    const doc = room([[X0, Y0 + 4], [X0, Y0 + 2]])
    let s = stateOf(doc)
    assert.deepEqual(open(s), [])
    const B = doc.items.find(it => it.d === 'desk' && it.y === Y0 + 2).id
    s = drag(s, B, [X0, Y0 + 2], [1, 0])
    assert.equal(s.drag.ok, true, s.drag.why && s.drag.why.code)
    s = reduce(s, { type: 'up' })
    assert.equal(s.past.length, 1, 'taken')
    assert.deepEqual(open(s), [])
  })

  test('G9 for a group (fix round 1): two desks moved together are one flood, both off their old cells: green, ' +
    'one command', () => {
    // a room four wide and seven deep; moved (0, +1) together. Each checked alone, with the other on its old cells,
    // the far desk's seat was cut (review I2: a false red)
    let doc = LayoutDefault.blank('m')
    const W = 4, H = 7
    doc = LayoutOps.paintFloor(doc, [X0, Y0, X0 + W, Y0 + H], { st: 'wood-light' })
    doc = LayoutOps.drawWall(doc, `${X0},${Y0},n`, W, { k: 'wall', st: 'white' })
    doc = LayoutOps.drawWall(doc, `${X0},${Y0 + H},n`, W, { k: 'wall', st: 'white' })
    doc = LayoutOps.drawWall(doc, `${X0},${Y0},w`, H, { k: 'wall', st: 'white' })
    doc = LayoutOps.drawWall(doc, `${X0 + W},${Y0},w`, H, { k: 'wall', st: 'white' })
    doc = LayoutOps.addItem(doc, { d: 'door.plain', at: `${X0},${Y0},n` }).doc
    for (const [x, y] of [[X0, Y0 + 1], [X0 + 2, Y0 + 3]]) doc = LayoutOps.addItem(doc, { d: 'desk', x, y }).doc
    let s = stateOf(doc)
    assert.deepEqual(open(s), [])
    const ids = doc.items.filter(it => it.d === 'desk').map(it => it.id)
    s = { ...s, sel: ids }
    let floods = 0
    const many = LayoutReach.ghostMany
    LayoutReach.ghostMany = (...a) => (floods++, many(...a))
    try {
      s = drag(s, ids[0], [X0, Y0 + 1], [0, 1])
    } finally {
      LayoutReach.ghostMany = many
    }
    assert.equal(s.drag.ok, true, s.drag.why && s.drag.why.code)
    assert.equal(floods, 1, 'one flood for the group')
    s = reduce(s, { type: 'up' })
    assert.equal(s.past.length, 1)
    assert.deepEqual(open(s), [])
  })

  test('a GĐ4a small or large lake (seeded s and art offset a) draws as GĐ4a did; moved, its picture goes along', () => {
    for (const z of ['s', 'l']) {
      const doc = LayoutMigrate.up(oldBlank(z)).doc, L = item(doc, 'lake')
      assert.deepEqual([L.s, L.a], [[28, 17], [L.x - 28, L.y - 17]], z)
      assert.equal(LayoutBuild.build(doc, { own: true }).island.lakes[0].shift, undefined, z + ': hashed where it stands')
      const moved = LayoutOps.moveItems(doc, ['lake'], 2, 1), M = item(moved, 'lake')
      assert.deepEqual([M.s, M.a], [L.s, L.a], z + ': kept')
      assert.deepEqual(LayoutBuild.build(moved, { own: true }).island.lakes[0].shift, [-2, -1], z)
      assert.deepEqual(LayoutMigrate.up(moved).doc.items.find(it => it.id === 'lake'), M, z + ': seeded once')
    }
  })

  test('the art offset a: a whole-cell pair on a lake only (the schema)', () => {
    const { LayoutSchema } = loadWeb('layout-schema')
    const d = LayoutDefault.make(), with_ = (id, a) => ({ ...d, items: d.items.map(it => (it.id === id ? { ...it, a } : it)) })
    assert.equal(LayoutSchema.clean(with_('lake', [3, 3])).ok, true)
    assert.equal(LayoutSchema.clean(with_('lake', [0.5, 3])).ok, false)
    assert.equal(LayoutSchema.clean(with_('desk.0', [3, 3])).ok, false)
  })

  test('120 pointer moves dragging the lake: no water painted, no build, a flood only when the hovered cell changes',
    () => {
      const { SceneryGhost } = loadWeb('scenery-ghost')
      const { EditOverlay } = loadWeb('edit-overlay')
      const base = large()
      let builds = 0
      const counted = (doc, prev) => (builds++, rebuild(doc, prev))
      let s = EditState.init({ base, baseRev: 0, rebuild: counted })
      // the overlay on a canvas that does nothing, its frame run at once
      const noop = () => {}
      const image = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) })
      // (a gradient for the falls riding the lake, drawn by its painter since GĐ4b Task 5)
      const grad = { addColorStop: noop }
      const ctx = new Proxy(
        { createImageData: image, getImageData: (x, y, w, h) => image(w, h), createLinearGradient: () => grad },
        { get: (t, k) => (k in t ? t[k] : noop), set: (t, k, v) => ((t[k] = v), true) },
      )
      const canvas = () => ({ width: 0, height: 0, style: {}, getContext: () => ctx, toDataURL: () => '' })
      const had = globalThis.document
      globalThis.document = { documentElement: {}, createElement: canvas }
      const wrap = { ownerDocument: globalThis.document, appendChild() {}, removeChild() {} }
      const O = EditOverlay.create(wrap, { raf: f => (f(), 1), caf() {} })
      const host = { theme: { _day: 1 }, env: { season: 'summer' }, look: null, snowShown: 0 }
      const view = { rk: 2, host, t: 0, day: 10 }
      let floods = 0
      const ghost = LayoutReach.ghost, ghostMany = LayoutReach.ghostMany
      LayoutReach.ghost = (...a) => (floods++, ghost(...a))
      // (a lake with riders floods once with them where they land: the group's flood, B-13)
      LayoutReach.ghostMany = (...a) => (floods++, ghostMany(...a))
      try {
        const lake = item(base, 'lake'), at = [lake.x + WATER[0], lake.y + WATER[1]]
        s = reduce(s, { type: 'down', tile: tile(...at), id: 'lake' })
        s = reduce(s, { type: 'move', tile: tile(at[0] - 1, at[1]), id: null })
        O.draw(s, view)
        const painted = SceneryGhost.STATS.painted, b0 = builds, f0 = floods
        assert.ok(painted >= 1, 'the ghost is the lake\'s picture, painted once')
        let cells = 0, last = s.drag.to
        for (let i = 0; i < 120; i++) {
          // eight moves inside a cell, then the next cell
          const t = tile(at[0] - 1 - Math.floor(i / 8), at[1] - Math.floor(i / 16))
          s = reduce(s, { type: 'move', tile: t, id: null })
          if (s.drag.to !== last) cells++, (last = s.drag.to)
          O.draw(s, view)
        }
        assert.ok(cells >= 14, cells + ' cells')
        assert.equal(SceneryGhost.STATS.painted - painted, 0, 'no water painted')
        assert.equal(builds - b0, 0, 'no build')
        assert.ok(floods - f0 <= cells, `${floods - f0} floods for ${cells} cells`)
        assert.ok(floods - f0 >= 1, 'it floods')
      } finally {
        LayoutReach.ghost = ghost
        LayoutReach.ghostMany = ghostMany
        O.destroy()
        globalThis.document = had
      }
    })

  test('the ghost\'s flood for a move is cheap: the lake on town(\'l\') at most 0.3 ms (median of nine)', async t => {
    const { steady, timed } = await import('./timing.mjs')
    const { town } = await import('../tools/fixtures/town-layout.js')
    const doc = town('l'), B = LayoutBuild.build(doc, { own: true })
    const lake = doc.items.find(it => it.d === 'scenery.lake.l'), rides = LayoutOps.riders(doc, lake.id)
    let floods = 0
    const ghost = LayoutReach.ghost
    LayoutReach.ghost = (...a) => (floods++, ghost(...a))
    let k = 0, calls = 0
    try {
      const c = steady(timed(() => {
        calls++
        LayoutRules.fits(B, { id: lake.id, d: lake.d, x: lake.x - (k++ % 2), y: lake.y, f: 0, rides })
      }), 0.3)
      t.diagnostic(c.said)
      assert.ok(c.ok, c.said)
    } finally {
      LayoutReach.ghost = ghost
    }
    assert.ok(floods >= calls / 2, `${floods} floods for ${calls} calls`)
  })
}

// ---- the real page: the large island's lake dragged by mouse and by finger ----
function quietCanvas() {
  const noop = () => {}
  const image = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) })
  const ctx = new Proxy(
    { createImageData: image, getImageData: (x, y, w, h) => image(w, h), measureText: () => ({ width: 6 }) },
    { get: (t, k) => (k in t ? t[k] : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop: noop }) : noop),
      set: (t, k, v) => ((t[k] = v), true) },
  )
  const cv = { width: 0, height: 0, clientWidth: 0, clientHeight: 0, style: {}, getContext: () => ctx }
  ctx.canvas = cv
  return cv
}
async function page({ kind, SW, SH }) {
  const { clockShim } = await import('../tools/cdp.mjs')
  const clock = clockShim(globalThis, new Date('2026-07-20T12:00:00').getTime())
  globalThis.requestAnimationFrame = f => setTimeout(() => f(0), 0)
  globalThis.cancelAnimationFrame = id => clearTimeout(id)
  loadPage()
  const { ClaudeOffice } = loadWeb('office')
  const { LayoutSync } = loadWeb('layout-sync')
  const { CameraLogic } = loadWeb('camera-logic')
  const { LayoutMigrate } = loadWeb('layout-migrate')
  const scene = loadWeb('office-scene')
  const { SceneLayout } = loadWeb('scene-layout')
  const o = new ClaudeOffice({})
  o.setState = (p, cb) => {
    Object.assign(o.state, typeof p === 'function' ? p(o.state, o.props) : p)
    if (cb) cb()
  }
  const style = { setProperty(k, v) { this[k] = v } }
  const fit = () => Object.assign(style, CameraLogic.fitStyle(scene.LW, scene.LH, scene.FH))
  fit()
  const lay = () => {
    const [lw, lh] = style.aspectRatio.split(' / ').map(Number),
      fh = Number(/ \/ (\d+)\)\)$/.exec(style.width)[1]),
      cw = Math.min(SW, (SH * lw) / fh)
    return { cw, h: (cw * lh) / lw, ox: (SW - cw) / 2, oy: (SH - (cw * fh) / lw) / 2 }
  }
  o.wrapEl = {
    style, appendChild() {}, removeChild() {}, contains: () => true,
    get offsetWidth() { return lay().cw },
    get offsetHeight() { return lay().h },
    get offsetLeft() { return lay().ox },
    get offsetTop() { return lay().oy },
    getBoundingClientRect() {
      const l = lay(), c = o.cam
      return { left: l.ox + c.tx, top: l.oy + c.ty, width: l.cw * c.z, height: l.h * c.z }
    },
  }
  o.canvas = quietCanvas()
  Object.defineProperty(o.canvas, 'clientWidth', { get: () => lay().cw })
  o.backCanvas = quietCanvas()
  o.frontCanvas = quietCanvas()
  const panel = { left: SW - 350, right: SW - 10, top: 10, bottom: SH - 10 }
  o.stageEl = {
    clientWidth: SW, clientHeight: SH, addEventListener() {}, removeEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0 }), setPointerCapture() {},
    querySelector: q => (q === '[data-section="panel"]' ? { getBoundingClientRect: () => panel } : null),
  }
  o.forceUpdate = () => {}
  Object.assign(o.state, { dataSource: 'sim', agentCount: 0 })
  o.localBoot = true
  o.startSource()
  const doc = LayoutMigrate.up(oldBlank('l')).doc
  const res = (status, b) => ({ ok: status === 200, status, json: async () => b })
  const fetch = async (url, opts = {}) =>
    (opts.method || 'GET') === 'GET' ? res(200, { rev: 1, layout: doc }) : res(200, { ok: true, at: Date.now(), rev: 2 })
  const store = new Map()
  LayoutSync.start(o, {
    adopt: scene.adopt, fetch,
    storage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
  })
  let ts = 1000
  const frames = n => {
    for (let i = 0; i < n; i++) clock.tick(16), o.frame((ts += 16))
  }
  const tick = () => new Promise(r => setTimeout(r, 0))
  // (a snapshot with a new layoutRev: the page asks for the document)
  LayoutSync.receive(o, { layoutRev: 1 }, '/api/layout')
  for (let i = 0; i < 20 && SceneLayout.doc().size !== 'l'; i++) await tick(), frames(1)
  fit()
  frames(3)
  const out = { size: SceneLayout.doc().size }
  out.entered = await o.enterBuild()
  o.stagePad = 360
  const at = (x, y) => {
    const r = o.wrapEl.getBoundingClientRect(), k = r.width / scene.LW, [px, py] = scene.PG(x + 0.5, y + 0.5, 0)
    return [r.left + k * px, r.top + k * py]
  }
  const fire = (type, [x, y]) => {
    let stopped = false
    const e = {
      button: 0, pointerId: 1, isPrimary: true, pointerType: kind, clientX: x, clientY: y, target: o.canvas,
      type: 'pointer' + type, stopPropagation() { stopped = true }, stopImmediatePropagation() { stopped = true },
      preventDefault() {},
    }
    if (type === 'down') (o.buildPointerDown(e), stopped || o.onDown(e))
    if (type === 'move') (o.buildPointerMove(e), stopped || o.onDrag(e))
    if (type === 'up') (o.buildPointerUp(e), stopped || o.onUp(e))
  }
  const lake = doc.items.find(it => it.id === 'lake'), from = [lake.x + 3, lake.y + 8], to = [from[0] - 15, from[1] - 15]
  const a = at(...from), b = at(...to)
  out.inView = [a, b].every(([x, y]) => x > 0 && y > 0 && x < panel.left && y < SH)
  out.under = o.buildPoint({ clientX: a[0], clientY: a[1] }).id
  const p0 = o.edit.past.length
  fire('down', a)
  for (let i = 1; i <= 12; i++) fire('move', [a[0] + ((b[0] - a[0]) * i) / 12, a[1] + ((b[1] - a[1]) * i) / 12])
  out.ok = o.edit.drag && o.edit.drag.ok
  out.why = o.edit.drag && o.edit.drag.why ? o.edit.drag.why.code : null
  fire('up', b)
  out.commands = o.edit.past.length - p0
  out.moved = ['lake', 'falls', 'fish', 'pavilion'].map(id => {
    const was = doc.items.find(it => it.id === id), now = o.edit.draft.items.find(it => it.id === id)
    return [id, now.x - was.x, now.y - was.y]
  })
  out.open = o.edit.issues.filter(q => q.cls === 'pending' || q.cls === 'reject').map(q => q.code)
  out.drag = o.edit.drag
  // then two cells west, its falls still over the sea: green, one command, its riders along (fix round 1, F5)
  const c = at(from[0] - 2, from[1]), p1 = o.edit.past.length
  fire('down', a)
  for (let i = 1; i <= 6; i++) fire('move', [a[0] + ((c[0] - a[0]) * i) / 6, a[1] + ((c[1] - a[1]) * i) / 6])
  out.ok2 = o.edit.drag && o.edit.drag.ok
  fire('up', c)
  out.commands2 = o.edit.past.length - p1
  out.moved2 = ['lake', 'falls', 'fish', 'pavilion'].map(id => {
    const was = doc.items.find(it => it.id === id), now = o.edit.draft.items.find(it => it.id === id)
    return [id, now.x - was.x, now.y - was.y]
  })
  out.open2 = o.edit.issues.filter(q => q.cls === 'pending' || q.cls === 'reject').map(q => q.code)
  out.drag2 = o.edit.drag
  return out
}
if (!isMainThread && workerData?.scenery)
  page(workerData.scenery).then(r => parentPort.postMessage(r), e => parentPort.postMessage({ error: e.stack }))

if (isMainThread)
  for (const run of [{ kind: 'mouse', SW: 1440, SH: 900 }, { kind: 'touch', SW: 1180, SH: 820 }])
    test(`the page, by ${run.kind} (${run.SW} x ${run.SH}): the lake dragged into the middle, its falls carried ` +
      'onto the land: red, no command (GĐ5 FW5 B5); two cells west: green, one command, its riders along',
    async () => {
      const R = await new Promise((resolve, reject) => {
        const w = new Worker(new URL(import.meta.url), { workerData: { scenery: run } })
        w.once('message', r => (w.terminate(), resolve(r)))
        w.once('error', reject)
      })
      assert.equal(R.error, undefined, R.error)
      assert.equal(R.size, 'l')
      assert.equal(R.entered, true)
      assert.equal(R.inView, true, 'both cells in view, left of the panel')
      assert.equal(R.under, 'lake', 'the pointer on the water picks the lake')
      // (its falls would pour onto the land: red, the drop does nothing, GĐ5 FW5 B5)
      assert.equal(R.ok, false, 'red')
      assert.equal(R.why, 'falls.carried')
      assert.equal(R.commands, 0)
      assert.deepEqual(R.moved, [['lake', 0, 0], ['falls', 0, 0], ['fish', 0, 0], ['pavilion', 0, 0]])
      assert.deepEqual(R.open, [])
      assert.equal(R.drag, null)
      // two cells west instead: green, one command, the lake's pavilion, falls and chair along, nothing open
      assert.equal(R.ok2, true, 'green')
      assert.equal(R.commands2, 1)
      assert.deepEqual(R.moved2, [['lake', -2, 0], ['falls', -2, 0], ['fish', -2, 0], ['pavilion', -2, 0]])
      assert.deepEqual(R.open2, [])
      assert.equal(R.drag2, null)
    })
