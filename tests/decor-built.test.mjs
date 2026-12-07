// What the look and the office lay on a user's own island (GĐ5 FW1, audit-default-leaks H1, M5, L3): every door's
// wreath on the scene's own doors (not the default's EXIT at 0, 7), items, desk decorations and pots on a floor at that
// floor's own level (not the highest level's FLOOR_Z), the aisle runner cut only where a big tree stands. The
// untouched default as before.
import './page-env.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'
import { town } from '../tools/fixtures/town-layout.js'

loadI18n('vi')
globalThis.React ??= { createElement: () => null, Component: class {} }
const S = loadWeb('office-scene')
const { SceneLayout } = loadWeb('scene-layout')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
loadWeb('office')
const OI = loadWeb('office-instances')
const X = loadWeb('office-draw-xmas')
const F = loadWeb('office-draw-festive')
const { painted } = loadWeb('office-draw-paint')

const rows = (x0, y0, x1, y1, st, lv) => Array.from({ length: y1 - y0 }, (_, i) => ({ y: y0 + i, x: x0, n: x1 - x0, st, lv }))
const adoptOwn = doc => {
  const { built } = SceneLayout.take(doc)
  S.adopt(built.legacy)
  return built
}
const adoptDefault = () => {
  const b = LayoutBuild.build(LayoutDefault.make())
  S.adopt(b.legacy)
  return b
}

test("H1 town m: a wreath on each of the scene's doors, none at the default's EXIT (0, 7)", () => {
  const built = adoptOwn(town('m'))
  const doors = OI.DOORS.filter(d => d.kind === 'exit' || d.kind === 'door')
  assert.deepEqual(doors.map(d => d.id).sort(), built.shell.doors.map(d => 'door.' + d.id).sort())
  // town m's doors: (25, -1) glass, (36, 9) and (6, 18) plain, all on north edges: the wreath over each edge's middle
  assert.deepEqual(doors.map(d => d.at).sort(), [[25.5, -1, 24], [36.5, 9, 24], [6.5, 18, 24]].sort())
  assert.ok(!OI.DOORS.some(d => d.at[0] === 0 && d.at[1] === 7.05))
  assert.deepEqual(X.WREATHS.map(w => w.door), [...OI.DOORS])
})

test('H1 blank s: no door, no EXIT wreath (none floating over the sea)', () => {
  adoptOwn(LayoutDefault.blank('s'))
  assert.deepEqual(OI.DOORS.filter(d => d.kind === 'exit' || d.kind === 'door'), [])
  assert.ok(X.WREATHS.every(w => w.door.kind !== 'exit'))
})

test('H1 an EXIT door on a building of the user\'s own: its wreath hangs on its leaf where it stands', () => {
  // a walled flat building away from the origin, the EXIT door (flipped: on a north edge) in its south wall
  const doc = {
    ...LayoutDefault.blank('s'),
    floors: rows(18, 5, 24, 9, 'tile', 0),
    walls: [
      { e: '18,5,n', n: 6, k: 'wall' },
      { e: '18,5,w', n: 4, k: 'wall' },
      { e: '24,5,w', n: 4, k: 'wall' },
      { e: '18,9,n', n: 2, k: 'wall' },
      { e: '20,9,n', n: 1, k: 'wall', open: 'door' },
      { e: '21,9,n', n: 3, k: 'wall' },
    ],
    // (its leaf on its opening's middle, as the builder puts it there: no u, GĐ5 R8 fix round 1)
    items: [{ id: 'x1', d: 'door.exit', at: '20,9,n', f: 1 }],
    nextId: 5,
  }
  const built = adoptOwn(doc)
  assert.deepEqual(built.shell.doors.map(d => d.at), ['20,9,n'])
  const d = OI.DOORS.find(q => q.kind === 'exit')
  assert.deepEqual(d.at, [20 + 0.5 + 0.05, 9, 24])
  assert.equal(d.lift, 0)
  assert.ok(!OI.DOORS.some(q => q.at[0] === 0 && q.at[1] === 7.05))
})

test("H1 a door the cutaway draws as a sill is lowered: its wreath is left out outside Build, as a wall's garland", () => {
  adoptOwn(town('m'))
  // A's (25, -1) and B's (36, 9) stand in a building's south wall, a front edge; C's (6, 18) in the wall its U's yard
  // looks at, a back one
  const low = Object.fromEntries(OI.DOORS.filter(d => d.kind === 'door').map(d => [d.id, d.lowered]))
  assert.deepEqual(low, { 'door.door.A': true, 'door.door.B': true, 'door.door.C': false })
  // what a frame's xmasItems pushes at Christmas: no wreath on the two lowered doors outside Build, all three in it
  const { Theme } = loadWeb('theme')
  loadWeb('office-draw-cathedral')
  const look = Theme.resolve({ season: 'winter', holiday: null, event: { key: 'christmas', since: 0 }, key: 'u-x' })
  const proto = loadWeb('office').ClaudeOffice.prototype
  const wreaths = building => {
    const items = [], host = { building, env: { reduced: false }, cathedralItems: proto.cathedralItems }
    proto.xmasItems.call(host, { ctx: {}, t: 1, df: 1, look }, items)
    return X.WREATHS.filter(w => w.door.kind === 'door' && items.some(i => i.host === w.host && i.x === w.wx))
      .map(w => w.door.id).sort()
  }
  assert.deepEqual(wreaths(false), ['door.door.C'])
  assert.deepEqual(wreaths(true), ['door.door.A', 'door.door.B', 'door.door.C'])
})

test('H1 the default island: the EXIT wreath where it always hung', () => {
  adoptDefault()
  const exit = OI.DOORS.filter(d => d.kind === 'exit')
  assert.equal(exit.length, 1)
  assert.deepEqual(exit[0].at, [0, 7.05, 24])
  assert.equal(exit[0].lowered, false)
  assert.deepEqual(X.WREATH_SPOT, [0, 7.05, 24])
  assert.equal(OI.DOORS.filter(d => d.kind === 'door').length, 0)
})

// a raised floor and a flat one apart, a desk and a pot on each (the audit's p9 and p4)
const MIXED = {
  ...LayoutDefault.blank('s'),
  floors: [...rows(10, 10, 14, 13, 'tile', 1), ...rows(20, 10, 24, 13, 'tile', 0)].sort((a, b) => a.y - b.y || a.x - b.x),
  items: [
    { id: 'd1', d: 'desk', x: 10, y: 10 },
    { id: 'd2', d: 'desk', x: 20, y: 10 },
    { id: 'p1', d: 'pot', x: 13, y: 12 },
    { id: 'p2', d: 'pot', x: 23, y: 12 },
    { id: 'p3', d: 'pot', x: 15, y: 15 },
  ],
  nextId: 10,
}

test('M5 a flat floor beside a raised one: its desk, desk decoration and pot stand on its own level', () => {
  const built = adoptOwn(MIXED)
  assert.equal(S.FLOOR_Z, 8)
  assert.deepEqual([S.floorLift(10.5, 10.5), S.floorLift(20.5, 10.5)], [8, 0])
  for (const id of ['d1', 'd2']) {
    const p = built.byId.get(id), o = painted(p, built.byId)
    assert.equal(o.oy, S.PA(p.it.x, p.it.y, 0)[1], id)
  }
  S.DESKS.forEach((d, i) => {
    const want = S.PG(d.gx + 1.55, d.gy + 0.25, 15 + S.GROUND(d.gx, d.gy))[1]
    assert.equal(X.DESK_AT[i * 3 + 1], Math.round(want), `desk ${i}`)
  })
  const dz = Object.fromEntries(OI.POTS.map(p => [p.x - 0.5 + ',' + (p.y - 0.5), p.dz || 0]))
  assert.deepEqual(dz, { '13,12': 0, '23,12': -8, '15,15': -8 })
})

test('M5 the live desk is drawn at its floor level: its own projection on a lower floor', () => {
  adoptOwn(MIXED)
  const { sceneItems } = loadWeb('office-draw-items')
  const [d1, d2] = sceneItems().desks
  assert.equal(d1.PF, undefined, 'the raised floor: the office P')
  assert.deepEqual(d2.PF(d2.gx + 1, d2.gy + 1, 15), S.PA(d2.gx + 1, d2.gy + 1, 15))
  // the page's desk pass (deskItems) hands each desk's workstation that projection, the office's P where none
  const { OfficeDecor } = loadWeb('office-decor')
  const proto = loadWeb('office').ClaudeOffice.prototype, was = OfficeDecor.deskWorkstation, seen = []
  OfficeDecor.deskWorkstation = (ctx, P, d) => (seen.push([d, P]), [])
  try {
    Object.assign(Object.create(proto), { agents: [] }).deskItems({ ctx: {}, t: 0 }, [])
  } finally {
    OfficeDecor.deskWorkstation = was
  }
  assert.equal(seen.length, 2)
  assert.equal(seen[1][0], d2)
  assert.equal(seen[1][1], d2.PF)
  assert.equal(seen[0][1], S.P, 'the raised floor: the office P')
})

test('M5 the default island: desks, decorations and pots as before (one raised floor)', () => {
  const built = adoptDefault()
  S.DESKS.forEach((d, i) => {
    const want = S.P(d.gx + 1.55, d.gy + 0.25, 15)[1]
    assert.ok(Math.abs(X.DESK_AT[i * 3 + 1] - Math.round(want)) === 0, `desk ${i}`)
  })
  for (const p of built.items.filter(q => q.def.ground === 'floor' && !q.it.at && !q.it.hide)) {
    const o = painted(p, built.byId)
    if (o) assert.equal(o.oy, S.P(p.it.x + (p.it.nudge || [0, 0])[0], p.it.y + (p.it.nudge || [0, 0])[1], 0)[1], p.it.id)
  }
  assert.ok(OI.POTS.every(p => p.dz === undefined || p.dz === -S.FLOOR_Z))
  assert.ok(loadWeb('office-draw-items').sceneItems().desks.every(d => d.PF === undefined))
})

test("L3 the user's own copy of the default, no big tree: the aisle runner runs on over (9, 6) and (9, 7)", () => {
  adoptOwn(LayoutDefault.make())
  assert.equal(SceneLayout.treeOf(S.currentScene()), null)
  const col9 = F.RUNNER.filter(([x0, y0, x1]) => x0 < 9.5 && x1 > 9.5)
  assert.ok(col9.length > 0)
  assert.ok(col9.some(([, y0, , y1]) => y0 <= 6 && y1 >= 8), JSON.stringify(col9))
})

test('L3 the default island without the event: the runner cut at the big tree cells as before', () => {
  adoptDefault()
  const col9 = F.RUNNER.filter(([x0, y0, x1]) => x0 < 9.5 && x1 > 9.5)
  assert.ok(col9.length > 0)
  assert.ok(!col9.some(([, y0, , y1]) => y0 <= 6 && y1 >= 8), JSON.stringify(col9))
})

// FW1 review 1: the pot plant drawn by its node (staticDraw's own piece, drawFixture) stands on its own floor's level,
// where its Christmas dressing (POTS dz) is laid
const potsDrawn = () => {
  const { staticDraw, drawFixture, OWN } = loadWeb('office-draw-static')
  const of = S.currentScene(), none = { items: of.items, desks: [], pots: [], shelves: [], houses: [] }
  const out = []
  for (const list of staticDraw(SceneLayout.drawOf(of), SceneLayout.gridOf(of), [], [], () => false, none).own)
    for (const e of list || [])
      if (e.g === OWN.POT) {
        let z0 = null
        drawFixture({ box: (x, y, w, h, a) => (z0 ??= a), rect: () => {} }, { pot: '#c46a48' }, e)
        out.push([e.o.x, e.o.y, z0])
      }
  return out
}
test("FW1 review 1: a pot plant on a flat floor beside a raised one stands on it, under its own dressing", () => {
  adoptOwn(MIXED)
  const drawn = potsDrawn()
  assert.equal(drawn.length, 3)
  for (const [x, y, z0] of drawn) {
    // (drawOfficePot draws in P: z0 up from the office's floor, FLOOR_Z over the lawn)
    assert.equal(z0 + S.FLOOR_Z, S.GROUND(x, y), `${x},${y}`)
    const pot = OI.POTS.find(p => p.x === x && p.y === y)
    assert.equal(z0, pot.dz || 0, `${x},${y}: its dressing's dz`)
  }
})

test('FW1 review 1: the default island: its pots drawn as before (0 on the floor, -FLOOR_Z on the lawn)', () => {
  adoptDefault()
  const drawn = potsDrawn()
  assert.ok(drawn.length > 0)
  for (const [x, y, z0] of drawn) assert.equal(z0, S.onFloorAt(x, y) ? 0 : -S.FLOOR_Z, `${x},${y}`)
})

// FW1 review 2: whoever sleeps at a desk on a lower floor sleeps on it, the Z's over the head there
test('FW1 review 2: the sleeper at a desk on a flat floor is drawn on that floor', () => {
  adoptOwn(MIXED)
  const { ClaudeOffice } = loadWeb('office')
  loadWeb('office-draw-people')
  const moves = []
  const ctx = { save: () => moves.push('save'), translate: (x, y) => moves.push(['t', x, y]), restore: () => moves.push('restore') }
  const G = { ctx, poly: () => {}, box: () => {}, rect: () => {}, th: { stroke: false }, t: 0, look: null }
  const a = { id: 1, sleeping: true, skin: '#f0c8a0', hair: '#3b2a1a', x: 0, y: 0 }
  for (const i of [0, 1]) {
    const d = S.DESKS[i], host = { deskOf: () => d }
    moves.length = 0
    ClaudeOffice.prototype.drawSleeper.call(host, G, a)
    assert.deepEqual(moves, i === 0 ? [] : ['save', ['t', 0, 8], 'restore'], `desk ${i}`)
    // the head the Z's rise from, at the sleeper's point
    const at = { ...a, x: d.gx + 0.75, y: d.gy + 0.62 }
    const [, hy] = ClaudeOffice.prototype.headPos.call(host, at)
    assert.equal(hy, S.PG(at.x - 0.45, at.y, 4 + S.GROUND(d.gx, d.gy))[1], `desk ${i} head`)
  }
})
