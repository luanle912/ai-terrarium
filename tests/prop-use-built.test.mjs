// PropUse takes its table from the adopted build (Task 7 review): a layout with more desks gives each a light through
// the one table the drawing, the marking and the arrays' size all read; today's layout keeps today's indices.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'

loadI18n('vi')
globalThis.React ??= { createElement: () => null, Component: class {} }
const S = loadWeb('office-scene')
const { PropUse } = loadWeb('prop-use')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const TODAY = { names: [...PropUse.NAMES], ID: { ...PropUse.ID }, N: PropUse.N }

test('the default build keeps today\'s table', () => {
  S.adopt(LayoutBuild.build(LayoutDefault.make()).legacy)
  assert.deepEqual([...PropUse.NAMES], TODAY.names)
  assert.deepEqual({ ...PropUse.ID }, TODAY.ID)
  assert.equal(PropUse.size(16), TODAY.N)
})

test('a build with 20 desks: PropUse is its table, the new desks lit through it', () => {
  const d = LayoutDefault.make()
  for (let i = 0; i < 4; i++) d.items.push({ id: 'x' + i, d: 'desk', x: 8, y: 1 + 3 * i })
  const b = LayoutBuild.build(d)
  S.adopt(b.legacy)
  assert.deepEqual(PropUse.NAMES, b.props.names)
  assert.equal(PropUse.N, b.props.n)
  assert.equal(PropUse.size(20), b.props.n)
  for (let i = 0; i < 4; i++) assert.equal(PropUse.deskProp(16 + i), b.props.index('x' + i, 'monitor'))
  const on = PropUse.mark(new Uint8Array(PropUse.size(20)), [{ desk: 18, seated: true, status: 'working' }], [])
  assert.deepEqual([...on.keys()].filter(i => on[i]), [b.props.index('x2', 'monitor')])
  assert.equal(PropUse.ID.fridge, TODAY.ID.fridge, 'the devices keep their index')
  // and back
  S.adopt(LayoutBuild.build(LayoutDefault.make()).legacy)
  assert.deepEqual({ ...PropUse.ID }, TODAY.ID)
})
