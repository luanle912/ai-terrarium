// Pure 4-direction isometric rotation math (docs/specs/2026-12-05-asset-4dir-rotation-design.md §1-§2).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'

const { Rot } = loadWeb('rot')

const D4 = { rot: 4, face0: 'sw', layer: 'stand' }
const D2 = { rot: 2, face0: null, layer: 'stand' }
const D1 = { rot: 1, face0: null, layer: 'stand' }
const MOUNT = { rot: 1, face0: null, layer: 'mount', onCells: false }
const MOUNT_CELLS = { rot: 2, face0: null, layer: 'mount', onCells: true }

test('Rot.clamp normalizes r to valid values for rot 4, 2, 1, mount, and unknown defs', () => {
  for (const r of [0, 1, 2, 3]) assert.equal(Rot.clamp(r, D4), r)
  assert.equal(Rot.clamp(-1, D4), 3)
  assert.equal(Rot.clamp(5, D4), 1)
  assert.equal(Rot.clamp(1.5, D4), 0)
  assert.equal(Rot.clamp(undefined, D4), 0)

  assert.equal(Rot.clamp(0, D2), 0)
  assert.equal(Rot.clamp(1, D2), 1)
  assert.equal(Rot.clamp(2, D2), 0)
  assert.equal(Rot.clamp(3, D2), 1)

  for (const r of [0, 1, 2, 3]) assert.equal(Rot.clamp(r, D1), 0)
  for (const r of [0, 1, 2, 3]) assert.equal(Rot.clamp(r, MOUNT), 0)
  assert.equal(Rot.clamp(1, MOUNT_CELLS), 1)
  assert.equal(Rot.clamp(2, MOUNT_CELLS), 0)

  // unknown def keeps 0..3
  for (const r of [0, 1, 2, 3]) assert.equal(Rot.clamp(r, null), r)
})

test('Rot.of prefers valid it.r and falls back to legacy it.f === 1', () => {
  // prefers valid r even when f is also present
  assert.equal(Rot.of({ r: 2, f: 1 }, D4), 2)
  assert.equal(Rot.of({ r: 0, f: 1 }, D4), 0)
  assert.equal(Rot.of({ r: 1 }, D2), 1)
  assert.equal(Rot.of({ r: 3 }, D2), 1)
  assert.equal(Rot.of({ r: 2 }, D1), 0)
  assert.equal(Rot.of({ r: 1 }, MOUNT), 0)

  // legacy f: 1 mapping: rot=4 -> 3 (SW -> SE), rot=2 -> 1, rot=1 or mount -> 0
  assert.equal(Rot.of({ f: 1 }, D4), 3)
  assert.equal(Rot.of({ f: 1 }, D2), 1)
  assert.equal(Rot.of({ f: 1 }, D1), 0)
  assert.equal(Rot.of({ f: 1 }, MOUNT), 0)
  assert.equal(Rot.of({ f: 1 }, MOUNT_CELLS), 1)
  assert.equal(Rot.of({ f: 0 }, D4), 0)
  assert.equal(Rot.of({}, D4), 0)
  assert.equal(Rot.of(null, D4), 0)
})

// Controller ruling C4 (spec §2 "matching old mirror facing"): a legacy f: 1 of a rot 4 piece is the turn whose
// facing is the mirror of its face0, the old mirror swapping x and y (sw <-> se, nw <-> ne).
test('Rot.of: a legacy f: 1 of a rot 4 piece faces the mirror of its face0, one test per face0', () => {
  const MIRROR = { sw: 'se', se: 'sw', nw: 'ne', ne: 'nw' }
  for (const [face0, want] of [['sw', 3], ['nw', 1], ['se', 1], ['ne', 3]]) {
    const def = { ...D4, face0 }, r = Rot.of({ f: 1 }, def)
    assert.equal(r, want, face0)
    assert.equal(Rot.facing(r, face0), MIRROR[face0], face0 + ': faces its mirror')
    // (an r written wins; rot 2 and rot 1 as before, whatever their face0)
    assert.equal(Rot.of({ r: 2, f: 1 }, def), 2, face0)
    assert.equal(Rot.of({ f: 1 }, { ...D2, face0 }), 1, face0)
    assert.equal(Rot.of({ f: 1 }, { ...D1, face0 }), 0, face0)
  }
  // a rot 4 piece with no face0 reads as 'sw'
  assert.equal(Rot.of({ f: 1 }, { ...D4, face0: null }), 3)
})

test('Rot.next steps CW (+1) and CCW (-1) modulo def.rot', () => {
  assert.equal(Rot.next(0, D4, 1), 1)
  assert.equal(Rot.next(1, D4, 1), 2)
  assert.equal(Rot.next(2, D4, 1), 3)
  assert.equal(Rot.next(3, D4, 1), 0)
  assert.equal(Rot.next(0, D4, -1), 3)
  assert.equal(Rot.next(1, D4, -1), 0)
  assert.equal(Rot.next(0, D4), 1)

  assert.equal(Rot.next(0, D2, 1), 1)
  assert.equal(Rot.next(1, D2, 1), 0)
  assert.equal(Rot.next(0, D2, -1), 1)
  assert.equal(Rot.next(1, D2, -1), 0)

  assert.equal(Rot.next(0, D1, 1), 0)
  assert.equal(Rot.next(0, D1, -1), 0)
  assert.equal(Rot.next(0, MOUNT, 1), 0)
})

test('Rot.inv is the exact inverse rotation', () => {
  assert.deepEqual([0, 1, 2, 3].map(Rot.inv), [0, 3, 2, 1])
  for (const r of [0, 1, 2, 3]) assert.equal((r + Rot.inv(r)) % 4, 0)
})

test('Rot.size swaps dimensions on odd rotations', () => {
  assert.deepEqual(Rot.size(3, 2, 0), [3, 2])
  assert.deepEqual(Rot.size(3, 2, 1), [2, 3])
  assert.deepEqual(Rot.size(3, 2, 2), [3, 2])
  assert.deepEqual(Rot.size(3, 2, 3), [2, 3])
})

test('Rot.cell matches the 4-angle transform table and composes as CW 90° group', () => {
  const w = 3, h = 2
  assert.deepEqual(Rot.cell(w, h, 0, 0, 0), [0, 0])
  assert.deepEqual(Rot.cell(w, h, 1, 0, 0), [1, 0])
  assert.deepEqual(Rot.cell(w, h, 2, 0, 0), [2, 1])
  assert.deepEqual(Rot.cell(w, h, 3, 0, 0), [0, 2])

  // applying r=1 k times equals Rot.cell(..., k, dx, dy), and 4 times returns to identity
  for (let dy = 0; dy < h; dy++)
    for (let dx = 0; dx < w; dx++) {
      let cx = dx, cy = dy, cw = w, ch = h
      for (let r = 1; r <= 4; r++) {
        ;[cx, cy] = Rot.cell(cw, ch, 1, cx, cy)
        ;[cw, ch] = Rot.size(cw, ch, 1)
        assert.deepEqual([cx, cy], Rot.cell(w, h, r % 4, dx, dy), `(${dx},${dy}) r=${r}`)
      }
      // inverse round-trip
      for (const r of [0, 1, 2, 3]) {
        const [rx, ry] = Rot.cell(w, h, r, dx, dy)
        const [rw, rh] = Rot.size(w, h, r)
        assert.deepEqual(Rot.cell(rw, rh, Rot.inv(r), rx, ry), [dx, dy], `inv (${dx},${dy}) r=${r}`)
      }
    }
})

test('Rot.pt matches the 4-angle table and aligns with Rot.cell for cell centers and outer spots', () => {
  const w = 3, h = 2
  assert.deepEqual(Rot.pt(w, h, 0, 0.25, 0.75), [0.25, 0.75])
  assert.deepEqual(Rot.pt(w, h, 1, 0.25, 0.75), [1.25, 0.25])
  assert.deepEqual(Rot.pt(w, h, 2, 0.25, 0.75), [2.75, 1.25])
  assert.deepEqual(Rot.pt(w, h, 3, 0.25, 0.75), [0.75, 2.75])

  // cell center maps to rotated cell center
  for (let dy = 0; dy < h; dy++)
    for (let dx = 0; dx < w; dx++)
      for (const r of [0, 1, 2, 3]) {
        const [px, py] = Rot.pt(w, h, r, dx + 0.5, dy + 0.5)
        assert.deepEqual([Math.floor(px), Math.floor(py)], Rot.cell(w, h, r, dx, dy))
      }

  // outer-footprint spot in front (+y) of a 2x1 counter rotates cleanly around all 4 sides
  assert.deepEqual(Rot.pt(2, 1, 0, 0.5, 1.5).map(Math.floor), [0, 1])
  assert.deepEqual(Rot.pt(2, 1, 1, 0.5, 1.5).map(Math.floor), [-1, 0])
  assert.deepEqual(Rot.pt(2, 1, 2, 0.5, 1.5).map(Math.floor), [1, -1])
  assert.deepEqual(Rot.pt(2, 1, 3, 0.5, 1.5).map(Math.floor), [1, 1])
})

test('Rot.rect transforms sub-rectangles and round-trips via inv', () => {
  const w = 3, h = 2
  const near = a => a.map(v => Math.round(v * 1e9) / 1e9)
  assert.deepEqual(near(Rot.rect(w, h, 0, 0.2, 0.1, 0.6, 0.4)), [0.2, 0.1, 0.6, 0.4])
  assert.deepEqual(near(Rot.rect(w, h, 1, 0.2, 0.1, 0.6, 0.4)), [1.5, 0.2, 0.4, 0.6])
  assert.deepEqual(near(Rot.rect(w, h, 2, 0.2, 0.1, 0.6, 0.4)), [2.2, 1.5, 0.6, 0.4])
  assert.deepEqual(near(Rot.rect(w, h, 3, 0.2, 0.1, 0.6, 0.4)), [0.1, 2.2, 0.4, 0.6])

  for (const r of [0, 1, 2, 3]) {
    const [rx, ry, rw, rh] = Rot.rect(w, h, r, 0.2, 0.1, 0.6, 0.4)
    const [W, H] = Rot.size(w, h, r)
    assert.deepEqual(near(Rot.rect(W, H, Rot.inv(r), rx, ry, rw, rh)), [0.2, 0.1, 0.6, 0.4], `r=${r}`)
  }
})

test('Rot.mask rotates L-shaped and asymmetric masks across all 4 angles', () => {
  const L = ['###', '..#']
  assert.deepEqual(Rot.mask(L, 0), ['###', '..#'])
  assert.deepEqual(Rot.mask(L, 1), ['.#', '.#', '##'])
  assert.deepEqual(Rot.mask(L, 2), ['#..', '###'])
  assert.deepEqual(Rot.mask(L, 3), ['##', '#.', '#.'])

  const desk = ['##', 'ss']
  assert.deepEqual(Rot.mask(desk, 0), ['##', 'ss'])
  assert.deepEqual(Rot.mask(desk, 1), ['s#', 's#'])
  assert.deepEqual(Rot.mask(desk, 2), ['ss', '##'])
  assert.deepEqual(Rot.mask(desk, 3), ['#s', '#s'])
})

test('Rot.facing, Rot.frontVec, Rot.isBack, Rot.backX, Rot.backY', () => {
  // default face0 = 'sw'
  assert.deepEqual([0, 1, 2, 3].map(r => Rot.facing(r)), ['sw', 'nw', 'ne', 'se'])
  assert.deepEqual([0, 1, 2, 3].map(r => Rot.frontVec(r)), [[0, 1], [-1, 0], [0, -1], [1, 0]])
  assert.deepEqual([0, 1, 2, 3].map(r => Rot.isBack(r)), [false, true, true, false])

  // armchair face0 = 'nw': CW r=0 NW -> r=1 NE -> r=2 SE -> r=3 SW
  assert.deepEqual([0, 1, 2, 3].map(r => Rot.facing(r, 'nw')), ['nw', 'ne', 'se', 'sw'])
  assert.deepEqual([0, 1, 2, 3].map(r => Rot.frontVec(r, 'nw')), [[-1, 0], [0, -1], [1, 0], [0, 1]])
  assert.deepEqual([0, 1, 2, 3].map(r => Rot.isBack(r, 'nw')), [true, true, false, false])

  // fishing-chair / kennel face0 = 'se': CW r=0 SE -> r=1 SW -> r=2 NW -> r=3 NE
  assert.deepEqual([0, 1, 2, 3].map(r => Rot.facing(r, 'se')), ['se', 'sw', 'nw', 'ne'])
  assert.deepEqual([0, 1, 2, 3].map(r => Rot.frontVec(r, 'se')), [[1, 0], [0, 1], [-1, 0], [0, -1]])
  assert.deepEqual([0, 1, 2, 3].map(r => Rot.isBack(r, 'se')), [false, false, true, true])

  // null face0 (symmetric items)
  assert.equal(Rot.facing(0, null), null)
  assert.equal(Rot.frontVec(0, null), null)
  assert.equal(Rot.isBack(0, null), false)

  // backX / backY
  assert.deepEqual([0, 1, 2, 3].map(Rot.backX), [false, false, true, true])
  assert.deepEqual([0, 1, 2, 3].map(Rot.backY), [false, true, true, false])
})

// Rot.crosses (final review I1): whether turn r sends a look to the other side of the screen (sw, nw left; ne, se
// right), the person-mirror rule of web/build-spots.js placed: never at r 0; always at r 2; at r 1 and 3 by the look
test('Rot.crosses: a look sent across the screen by turn r (never at r 0, always at r 2)', () => {
  assert.deepEqual([0, 1, 2, 3].map(r => Rot.crosses(r, 'ne')), [false, false, true, true])
  assert.deepEqual([0, 1, 2, 3].map(r => Rot.crosses(r, 'se')), [false, true, true, false])
  assert.deepEqual([0, 1, 2, 3].map(r => Rot.crosses(r, 'sw')), [false, false, true, true])
  assert.deepEqual([0, 1, 2, 3].map(r => Rot.crosses(r, 'nw')), [false, true, true, false])
  assert.equal(Rot.crosses(1, 'up'), false)
})
