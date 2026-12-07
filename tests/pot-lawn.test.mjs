// US-22 (GĐ4a fix wave): a pot plant stands on the floor or the lawn (ground 'both'). On the lawn of an island whose
// office floor is raised it is drawn on the lawn's level (the frame's own loop, web/office-draw-static.js), not up at
// the floor's lift; one on the floor is drawn as today.
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'

loadI18n('vi')
globalThis.React ??= { createElement: () => null, Component: class {} }
const nop = new Proxy(function () {}, {
  get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'data' ? new Uint8ClampedArray(4) : nop),
  apply: () => nop,
  set: () => true,
})
globalThis.document ??= {
  documentElement: {},
  addEventListener() {},
  createElement: () => ({ width: 0, height: 0, getContext: () => nop }),
}

const S = loadWeb('office-scene')
loadWeb('office')
const { staticDraw, drawFixture, OWN } = loadWeb('office-draw-static')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutRules } = loadWeb('layout-rules')

test('a pot on the lawn is drawn on the lawn\'s level; one on the floor as today', () => {
  const D = LayoutDefault.make()
  const pots = [{ id: 'p.lawn', d: 'pot', x: -3, y: 3 }, { id: 'p.floor', d: 'pot', x: 10, y: 3 }]
  const doc = { ...D, items: [...D.items, ...pots] }
  const B = LayoutBuild.build(doc, { own: true })
  assert.deepEqual(LayoutRules.check(doc, B).filter(q => q.cls === 'reject'), [])
  S.adopt(B.legacy)
  assert.ok(S.FLOOR_Z > 0, 'the default\'s office floor is raised')
  const none = { items: B.items, desks: [], pots: [], shelves: [], houses: [] }
  const drawn = staticDraw(B.draw, B.grid, [], [], () => false, none).own.flatMap(l => l || [])
    .filter(e => e.g === OWN.POT)
  const of = (x, y) => drawn.find(e => e.o.x === x + 0.5 && e.o.y === y + 0.5)
  // (its node carries how far below the office's floor it stands: dz, GĐ5 FW1 review 1)
  assert.equal(of(-3, 3).o.dz, -S.FLOOR_Z)
  assert.ok(!of(10, 3).o.dz)
  const z0 = e => {
    const seen = []
    drawFixture({ box: (...a) => seen.push(a[4]), rect: () => {} }, S.THEMES.day, e)
    return seen[0]
  }
  assert.equal(z0(of(-3, 3)), -S.FLOOR_Z, 'down to the lawn')
  assert.equal(z0(of(10, 3)), 0, 'on the floor')
  // its Christmas dressing goes down with it (office-instances POTS: dz)
  const { POTS } = loadWeb('office-instances')
  assert.equal(POTS.find(p => p.x === -2.5 && p.y === 3.5).dz, -S.FLOOR_Z)
  assert.equal(POTS.find(p => p.x === 10.5 && p.y === 3.5).dz, undefined)
})
