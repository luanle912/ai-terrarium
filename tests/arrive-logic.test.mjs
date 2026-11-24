// How someone arrives on the island (web/arrive-logic.js): which of the six ways the weather allows, and where it plays.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb, readWeb } from './web.mjs'

const A = loadWeb('arrive-logic').ArriveLogic
const Fate = loadWeb('fate-logic').FateLogic
const { look } = loadWeb('season-logic').SeasonLogic
const FX = loadWeb('sky-logic').SkyLogic.FX
const cond = (weather, season = 'spring', day = 1, calm = false) =>
  Fate.conditions({ fx: FX[weather], look: look(season), day, summer: season === 'summer', calm })
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647

test('the six styles, their places and the choices', () => {
  assert.deepEqual(A.KINDS, ['walk', 'boat', 'parachute', 'balloon', 'beam', 'bird'])
  assert.deepEqual(A.CHOICES, ['random', ...A.KINDS])
  assert.deepEqual(A.KINDS.map(k => A.STYLES[k].at), ['dock', 'dock', 'lawn', 'lawn', 'lawn', 'lawn'])
  assert.deepEqual(A.KINDS.map(k => A.STYLES[k].dur), [2.4, 4, 3.6, 4.4, 2, 3.4])
})

test('weights follow the weather and the hour (Q1)', () => {
  const w = c => A.weights(c)
  assert.deepEqual(w(cond('clear')), { walk: 3, boat: 2, parachute: 1.5, balloon: 1.5, beam: 1.5, bird: 1.5 })
  assert.deepEqual(w(cond('rain')), { walk: 3, boat: 2, parachute: 0, balloon: 0, beam: 1.5, bird: 0 })
  assert.deepEqual(w(cond('storm')), { walk: 3, boat: 0, parachute: 0, balloon: 0, beam: 1.5, bird: 0 })
  assert.deepEqual(w(cond('clear', 'autumn')), { walk: 3, boat: 2, parachute: 0, balloon: 0, beam: 1.5, bird: 1.5 },
    'autumn wind')
  assert.deepEqual(w(cond('clear', 'spring', 0)), { walk: 3, boat: 2, parachute: 0, balloon: 0, beam: 3, bird: 0 })
  assert.deepEqual(w(cond('clear', 'spring', 1, true)), { walk: 1, boat: 0, parachute: 0, balloon: 0, beam: 0, bird: 0 })
})

test('weights leaves out the last style while another is possible, and writes into a given table', () => {
  const c = cond('clear')
  assert.equal(A.weights(c, 'boat').boat, 0)
  assert.equal(A.weights(c, 'boat').walk, 3)
  const calm = cond('clear', 'spring', 1, true)
  assert.equal(A.weights(calm, 'walk').walk, 1, 'nothing else is possible, so it stays')
  const out = {}
  assert.equal(A.weights(c, null, out), out)
})

test('a fixed choice always wins; reduced motion is walk', () => {
  const rand = seeded(3)
  assert.equal(A.pick('balloon', cond('storm'), rand), 'balloon')
  assert.equal(A.pick('boat', cond('storm'), rand, 'boat'), 'boat')
  for (const ch of A.CHOICES) assert.equal(A.pick(ch, cond('clear', 'spring', 1, true), rand), 'walk', ch)
})

test('random does not repeat the last style while another is possible', () => {
  const rand = seeded(11), c = cond('clear')
  for (let i = 0; i < 500; i++) assert.notEqual(A.pick('random', c, rand, 'boat'), 'boat')
})

test('10,000 random picks land within 2% of each weight', () => {
  for (const c of [cond('clear'), cond('rain'), cond('storm'), cond('clear', 'spring', 0)]) {
    const rand = seeded(42), w = A.weights(c), total = Object.values(w).reduce((s, x) => s + x, 0), n = {}
    for (let i = 0; i < 10000; i++) { const k = A.pick('random', c, rand); n[k] = (n[k] || 0) + 1 }
    for (const k of A.KINDS) assert.ok(Math.abs((n[k] || 0) / 10000 - w[k] / total) < 0.02, k)
  }
})

const lawn = [[1, 1], [2, 2], [3, 3]]
test('place: walk and boat are at the dock, in the middle of its tile', () => {
  for (const k of ['walk', 'boat']) {
    const p = A.place(k, { dock: [-4, 7], lawn }, seeded(1), () => true)
    assert.deepEqual(p, { kind: k, tile: [-4, 7], pt: [-3.5, 7.5] })
  }
})

test('place: a lawn style takes a lawn cell that ok accepts, and only one', () => {
  const ok = t => t[0] !== 2
  for (let s = 1; s < 40; s++) {
    const p = A.place('parachute', { dock: [-4, 7], lawn }, seeded(s), ok)
    assert.equal(p.kind, 'parachute')
    assert.ok(ok(p.tile) && lawn.some(l => l[0] === p.tile[0] && l[1] === p.tile[1]))
    assert.deepEqual(p.pt, [p.tile[0] + 0.5, p.tile[1] + 0.5])
  }
  const hit = new Set()
  for (let s = 1; s < 60; s++) hit.add(A.place('bird', { dock: [0, 0], lawn }, seeded(s * 7919), ok).tile.join())
  assert.deepEqual([...hit].sort(), ['1,1', '3,3'])
})

test('place: no usable lawn falls back to walk; no usable dock is null', () => {
  const a = { dock: [-4, 7], lawn }, dockOnly = t => t[0] === -4
  assert.equal(A.place('beam', a, seeded(1), dockOnly).kind, 'walk')
  assert.equal(A.place('beam', { dock: [-4, 7], lawn: [] }, seeded(1), () => true).kind, 'walk')
  assert.equal(A.place('beam', a, seeded(1), () => false), null)
  assert.equal(A.place('walk', a, seeded(1), () => false), null)
  assert.equal(A.place('boat', a, seeded(1), () => false), null)
})

test('the module is pure and loaded by the page', () => {
  assert.doesNotMatch(readWeb('arrive-logic'), /\b(document|window|import\s+[^;]*from)\b/)
  assert.match(readWeb('main'), /arrive-logic\.js/)
})
