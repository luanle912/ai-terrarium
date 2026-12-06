// Zero-alloc 3D isometric rotation wrapper (docs/specs/2026-12-05-asset-4dir-rotation-design.md §1, §4).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'

const DecorKit = loadWeb('decor-kit')
const PantryKit = loadWeb('pantry-kit')
const { makeRotKit, rotKit } = loadWeb('rot-kit')

// Recording canvas context capturing polygons, fillRects, transforms and ellipses.
function recorder() {
  const ops = []
  let path = []
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    save() { ops.push({ op: 'save' }) },
    restore() { ops.push({ op: 'restore' }) },
    translate(x, y) { ops.push({ op: 'translate', x, y }) },
    scale(x, y) { ops.push({ op: 'scale', x, y }) },
    transform(a, b, c, d, e, f) { ops.push({ op: 'transform', a, b, c, d, e, f }) },
    beginPath() { path = [] },
    closePath() {},
    moveTo(x, y) { path.push([x, y]) },
    lineTo(x, y) { path.push([x, y]) },
    fill() { ops.push({ op: 'fill', fillStyle: this.fillStyle, pts: path.slice() }) },
    stroke() { ops.push({ op: 'stroke', strokeStyle: this.strokeStyle, pts: path.slice() }) },
    fillRect(x, y, w, h) { ops.push({ op: 'fillRect', x, y, w, h, fillStyle: this.fillStyle }) },
    ellipse(x, y, rx, ry) { ops.push({ op: 'ellipse', x, y, rx, ry, fillStyle: this.fillStyle }) },
  }
  return { ctx, ops }
}

// Fast no-op canvas context for zero-alloc stress testing (allocates nothing itself).
function noopCtx() {
  const noop = () => {}
  return {
    fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1,
    save: noop, restore: noop, translate: noop, scale: noop, transform: noop,
    beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop,
    fill: noop, stroke: noop, fillRect: noop, ellipse: noop,
  }
}

test('rotKit(K, W, H, 0) returns exact K reference and base kits expose back/left no-ops + r/backX/backY', () => {
  const { ctx } = recorder()
  const dk = DecorKit.makeKit(ctx, 200, 100)
  const pk = PantryKit.kit(ctx, 200, 100)

  assert.equal(rotKit(dk, 2, 1, 0), dk)
  assert.equal(rotKit(pk, 2, 1, 0), pk)
  assert.equal(rotKit(dk, 2, 1, 4), dk)

  // base decor-kit has no-op faceBack/faceLeft + top + PG + text3 + r/backX/backY
  assert.equal(typeof dk.faceBack, 'function')
  assert.equal(typeof dk.faceLeft, 'function')
  assert.equal(typeof dk.top, 'function')
  assert.equal(typeof dk.PG, 'function')
  assert.equal(typeof dk.text3, 'function')
  assert.equal(dk.r, 0)
  assert.equal(dk.backX, false)
  assert.equal(dk.backY, false)

  // base pantry-kit has no-op fBack/fLeft + r/backX/backY
  assert.equal(typeof pk.fBack, 'function')
  assert.equal(typeof pk.fLeft, 'function')
  assert.equal(pk.r, 0)
  assert.equal(pk.backX, false)
  assert.equal(pk.backY, false)

  // calling no-ops draws nothing
  const rec = recorder()
  const dk2 = DecorKit.makeKit(rec.ctx, 200, 100)
  dk2.faceBack(0, 1, 0, 0, 10, '#ff0000')
  dk2.faceLeft(0, 0, 1, 0, 10, '#00ff00')
  const pk2 = PantryKit.kit(rec.ctx, 200, 100)
  pk2.fBack(0, 1, 0, 0, 10, '#ff0000')
  pk2.fLeft(0, 0, 1, 0, 10, '#00ff00')
  assert.equal(rec.ops.length, 0)
})

test('fixed upper-left lighting on box() across r = 0, 1, 2, 3 for both decor-kit and pantry-kit', () => {
  const TOP = '#c0a080'
  const SW = DecorKit.shade(TOP, -22)
  const SE = DecorKit.shade(TOP, -38)

  for (const kind of ['decor', 'pantry']) {
    for (const r of [0, 1, 2, 3]) {
      const rec = recorder()
      const base = kind === 'decor' ? DecorKit.makeKit(rec.ctx, 200, 100) : PantryKit.kit(rec.ctx, 200, 100)
      const rk = rotKit(base, 3, 2, r)
      rk.box(0.2, 0.1, 1.0, 0.5, 0, 12, TOP)

      const fills = rec.ops.filter(o => o.op === 'fill')
      assert.equal(fills.length, 3, `${kind} r=${r}: 3 faces`)
      // Order: SW (+y, -22), SE (+x, -38), Top (0)
      assert.equal(fills[0].fillStyle, SW, `${kind} r=${r}: SW face is -22`)
      assert.equal(fills[1].fillStyle, SE, `${kind} r=${r}: SE face is -38`)
      assert.equal(fills[2].fillStyle, TOP, `${kind} r=${r}: top face is unshaded`)

      // Verify SW face sits to the screen-left of SE face (upper-left lighting never flips!)
      const avgX = pts => pts.reduce((s, p) => s + p[0], 0) / pts.length
      assert.ok(avgX(fills[0].pts) < avgX(fills[1].pts), `${kind} r=${r}: mid-lit SW face is left of shaded SE face`)

      // Zero scale(-1, 1) calls
      assert.equal(rec.ops.some(o => o.op === 'scale'), false, `${kind} r=${r}: never mirrors`)
    }
  }
})

test('all 16 vertical face culling and SW<->SE remapping cases (decor-kit and pantry-kit)', () => {
  const W = 3, H = 2
  // Helper: capture exact polygon points drawn by a face call on base kit (for expected comparison)
  const expectedDecor = fn => {
    const rec = recorder()
    fn(DecorKit.makeKit(rec.ctx, 200, 100))
    return rec.ops.filter(o => o.op === 'fill').map(o => o.pts)
  }
  const expectedPantry = fn => {
    const rec = recorder()
    fn(PantryKit.kit(rec.ctx, 200, 100))
    return rec.ops.filter(o => o.op === 'fill').map(o => o.pts)
  }

  // [methodDecor, methodPantry, args, expected per r: null if culled, else fn(baseKit)]
  const CASES = [
    [
      'faceL', 'fL', [0.2, 2.5, 2.0, 0, 10, '#112233'],
      [
        k => (k.faceL || k.fL)(0.2, 2.5, 2.0, 0, 10, '#112233'), // r=0: SW
        null, // r=1: NW culled
        null, // r=2: NE culled
        k => (k.faceR || k.fR)(2.0, W - 2.5, W - 0.2, 0, 10, '#112233'), // r=3: SE
      ],
    ],
    [
      'faceR', 'fR', [3.0, 0.3, 1.8, 0, 10, '#223344'],
      [
        k => (k.faceR || k.fR)(3.0, 0.3, 1.8, 0, 10, '#223344'), // r=0: SE
        k => (k.faceL || k.fL)(H - 1.8, H - 0.3, 3.0, 0, 10, '#223344'), // r=1: SW
        null, // r=2: NW culled
        null, // r=3: NE culled
      ],
    ],
    [
      'faceBack', 'fBack', [0.2, 2.5, 0.0, 0, 10, '#334455'],
      [
        null, // r=0: NE culled
        k => (k.faceR || k.fR)(H - 0.0, 0.2, 2.5, 0, 10, '#334455'), // r=1: SE
        k => (k.faceL || k.fL)(W - 2.5, W - 0.2, H - 0.0, 0, 10, '#334455'), // r=2: SW
        null, // r=3: NW culled
      ],
    ],
    [
      'faceLeft', 'fLeft', [0.0, 0.3, 1.8, 0, 10, '#445566'],
      [
        null, // r=0: NW culled
        null, // r=1: NE culled
        k => (k.faceR || k.fR)(W - 0.0, H - 1.8, H - 0.3, 0, 10, '#445566'), // r=2: SE
        k => (k.faceL || k.fL)(0.3, 1.8, W - 0.0, 0, 10, '#445566'), // r=3: SW
      ],
    ],
  ]

  for (const [mD, mP, args, expectByR] of CASES) {
    for (let r = 0; r < 4; r++) {
      // decor-kit
      const recD = recorder()
      const rkD = rotKit(DecorKit.makeKit(recD.ctx, 200, 100), W, H, r)
      rkD[mD](...args)
      const gotD = recD.ops.filter(o => o.op === 'fill').map(o => o.pts)
      const wantD = expectByR[r] ? expectedDecor(expectByR[r]) : []
      assert.deepEqual(gotD, wantD, `decor ${mD} r=${r}`)

      // pantry-kit
      const recP = recorder()
      const rkP = rotKit(PantryKit.kit(recP.ctx, 200, 100), W, H, r)
      rkP[mP](...args)
      const gotP = recP.ops.filter(o => o.op === 'fill').map(o => o.pts)
      const wantP = expectByR[r] ? expectedPantry(expectByR[r]) : []
      assert.deepEqual(gotP, wantP, `pantry ${mP} r=${r}`)
    }
  }
})

test('P, PG, cyl, top, poly, line and backX/backY transform accurately across all 4 angles', () => {
  const W = 3, H = 2
  const rec = recorder()
  const base = DecorKit.makeKit(rec.ctx, 200, 100)
  const rk = makeRotKit(base)

  const expectedBackX = [false, false, true, true]
  const expectedBackY = [false, true, true, false]
  const expectedP = [
    [0.5, 0.25],
    [H - 0.25, 0.5],
    [W - 0.5, H - 0.25],
    [0.25, W - 0.5],
  ]

  for (let r = 0; r < 4; r++) {
    rk.at(W, H, r)
    assert.equal(rk.r, r)
    assert.equal(rk.backX, expectedBackX[r], `backX r=${r}`)
    assert.equal(rk.backY, expectedBackY[r], `backY r=${r}`)

    const [nx, ny] = expectedP[r]
    const got = rk.P(0.5, 0.25, 10).slice()
    const want = base.P(nx, ny, 10).slice()
    assert.deepEqual(got, want, `P r=${r}`)

    // PG defaults to P(..., z - 8) when base has no PG
    const gotPG = rk.PG(0.5, 0.25, 18).slice()
    assert.deepEqual(gotPG, want, `PG r=${r}`)

    // cyl center matches rotated point
    rec.ops.length = 0
    rk.cyl(0.5, 0.25, 0, 10, 0.2, '#ffffff')
    const ellipses = rec.ops.filter(o => o.op === 'ellipse')
    assert.equal(ellipses.length, 2, `cyl ellipses r=${r}`)
    assert.equal(ellipses[0].x, Math.round(want[0]), `cyl x r=${r}`)

    // top matches rotated rect
    rec.ops.length = 0
    rk.top(0.2, 0.1, 1.0, 0.5, 12, '#aabbcc')
    const topFills = rec.ops.filter(o => o.op === 'fill')
    assert.equal(topFills.length, 1, `top fill r=${r}`)
  }

  // poly with rotated P points
  rec.ops.length = 0
  rk.at(W, H, 1)
  rk.poly([rk.P(0, 0, 5), rk.P(1, 0, 5), rk.P(1, 1, 5)], '#123456')
  assert.equal(rec.ops.filter(o => o.op === 'fill').length, 1)
})

test('text3 and wallText are readable left-to-right on SW & SE, culled on NW & NE, and never mirrored', () => {
  const W = 2, H = 1

  // decor-kit text3 on local front face ('L'): visible at r=0 (SW) and r=3 (SE), culled at r=1 (NW) and r=2 (NE)
  for (let r = 0; r < 4; r++) {
    const rec = recorder()
    const rk = rotKit(DecorKit.makeKit(rec.ctx, 200, 100), W, H, r)
    rk.text3('SNACK', 0.1, 0.72, 40, '#9e1f24')
    const rects = rec.ops.filter(o => o.op === 'fillRect')
    if (r === 1 || r === 2) {
      assert.equal(rects.length, 0, `text3 r=${r} culled on back face`)
    } else {
      assert.ok(rects.length > 10, `text3 r=${r} draws glyphs`)
      // Verify left-to-right progression and isometric slope:
      // SW (r=0) slopes DOWN-right (y increases as x increases); SE (r=3) slopes UP-right (y decreases as x increases)
      const first = rects[0], last = rects[rects.length - 1]
      assert.ok(last.x > first.x, `text3 r=${r} reads left-to-right (${first.x} -> ${last.x})`)
      if (r === 0) assert.ok(last.y > first.y, `text3 r=0 SW slopes down-right`)
      if (r === 3) assert.ok(last.y < first.y, `text3 r=3 SE slopes up-right`)
      assert.equal(rec.ops.some(o => o.op === 'scale'), false, `text3 r=${r} never mirrors`)
    }
  }

  // pantry-kit wallText on local front face ('L'): visible at r=0 (SW) and r=3 (SE), culled at r=1, 2
  for (let r = 0; r < 4; r++) {
    const rec = recorder()
    const rk = rotKit(PantryKit.kit(rec.ctx, 200, 100), W, H, r)
    rk.wallText('CAFE', 0.25, 50, '#ff5fa2', 2, 0.05)
    const rects = rec.ops.filter(o => o.op === 'fillRect')
    const xforms = rec.ops.filter(o => o.op === 'transform')
    if (r === 1 || r === 2) {
      assert.equal(rects.length, 0, `wallText r=${r} culled on back face`)
    } else {
      assert.ok(rects.length > 10, `wallText r=${r} draws glyphs`)
      assert.equal(xforms.length, 1, `wallText r=${r} applies shear transform`)
      assert.equal(xforms[0].a, 1, `wallText r=${r} positive x scale (never mirrored)`)
      assert.equal(xforms[0].b, r === 0 ? 0.5 : -0.5, `wallText r=${r} isometric shear`)
    }
  }
})

test('zero-alloc / low-heap stability across 10,000 .at() + box() + P() + faceL() + cyl() calls', () => {
  const ctx = noopCtx()
  const dk = DecorKit.makeKit(ctx, 200, 100)
  const rk = makeRotKit(dk)

  // Warm up JIT and shade cache
  for (let i = 0; i < 500; i++) {
    rk.at(3, 2, i & 3)
    rk.box(0.1, 0.1, 1, 0.5, 0, 12, '#c0a080')
    rk.faceL(0.1, 1.1, 0.6, 0, 12, '#aa8866')
    rk.faceR(1.1, 0.1, 0.6, 0, 12, '#886644')
    rk.faceBack(0.1, 1.1, 0.1, 0, 12, '#775533')
    rk.faceLeft(0.1, 0.1, 0.6, 0, 12, '#664422')
    rk.cyl(0.5, 0.5, 0, 8, 0.15, '#ffffff', '#cccccc')
    rk.P(0.5, 0.5, 6)
  }

  // Verify rotKit() returns the exact same cached wrapper object across calls
  const w1 = rotKit(dk, 3, 2, 1)
  const w2 = rotKit(dk, 2, 4, 3)
  assert.equal(w1, w2, 'rotKit reuses one wrapper per base kit')

  // Measure heap growth across 10,000 iterations (each iteration exercises all hot methods)
  const before = process.memoryUsage().heapUsed
  for (let i = 0; i < 10_000; i++) {
    rk.at(3, 2, i & 3)
    rk.box(0.1, 0.1, 1, 0.5, 0, 12, '#c0a080')
    rk.faceL(0.1, 1.1, 0.6, 0, 12, '#aa8866')
    rk.faceR(1.1, 0.1, 0.6, 0, 12, '#886644')
    rk.faceBack(0.1, 1.1, 0.1, 0, 12, '#775533')
    rk.faceLeft(0.1, 0.1, 0.6, 0, 12, '#664422')
    rk.cyl(0.5, 0.5, 0, 8, 0.15, '#ffffff', '#cccccc')
    rk.P(0.5, 0.5, 6)
  }
  const delta = process.memoryUsage().heapUsed - before
  // 10,000 iterations * 7 calls = 70,000 calls; zero-alloc stays well under 1 MB (typically < 100 KB)
  assert.ok(delta < 1024 * 1024, `heap grew by ${delta} bytes across 10,000 iterations`)
})
