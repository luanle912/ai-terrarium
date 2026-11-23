import { test } from 'node:test'
import assert from 'node:assert/strict'

import { loadCameraLogic } from './load-camera-logic.mjs'
import { loadWeb } from './web.mjs'

const Cam = loadCameraLogic()
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`)

// A stage 1000×600 holding the island wrapper laid out at (100, 100), 800×400 (its focus box, the island top),
// centred, so 100 px of empty sky on every side at 1×.
const box = { stageW: 1000, stageH: 600, ox: 100, oy: 100, cw: 800, ch: 400 }
// Where a point of the wrapper (local, unscaled) lands on the stage.
// Horizontal room to drag beyond the island's own limits, in stage px (10 % of the 1000 px stage).
const margin = 100
const onStage = (cam, qx, qy) => [box.ox + cam.tx + cam.z * qx, box.oy + cam.ty + cam.z * qy]

// ---- wheel → zoom factor ----

test('scrolling up zooms in and scrolling down zooms out by the same amount', () => {
  const zin = Cam.wheelFactor({ deltaY: -100, deltaMode: 0, ctrlKey: false })
  const zout = Cam.wheelFactor({ deltaY: 100, deltaMode: 0, ctrlKey: false })
  assert.ok(zin > 1 && zout < 1)
  close(zin * zout, 1)
})

test('one mouse-wheel notch (100 px) zooms about 15 %', () => {
  close(Cam.wheelFactor({ deltaY: -100, deltaMode: 0, ctrlKey: false }), Math.pow(2, 0.2))
})

test('line and page wheel modes are scaled to feel like pixel mode', () => {
  close(Cam.wheelFactor({ deltaY: -3, deltaMode: 1, ctrlKey: false }), Math.pow(2, 0.15))
  close(Cam.wheelFactor({ deltaY: -1, deltaMode: 2, ctrlKey: false }), 2)
})

test('a trackpad pinch (wheel with ctrlKey and small deltas) zooms 10× faster per pixel', () => {
  close(Cam.wheelFactor({ deltaY: -10, deltaMode: 0, ctrlKey: true }), Math.pow(2, 0.2))
})

test('no scroll means no zoom', () => {
  assert.equal(Cam.wheelFactor({ deltaY: 0, deltaMode: 0, ctrlKey: false }), 1)
})

// ---- zoom about the cursor ----

test('zooming keeps the point under the cursor still', () => {
  const cam = { z: 1, tx: 0, ty: 0 }
  const [px, py] = [500, 300]
  const q = [(px - box.ox - cam.tx) / cam.z, (py - box.oy - cam.ty) / cam.z]
  const next = Cam.zoomAt(cam, px, py, 2, box)
  assert.equal(next.z, 2)
  const [sx, sy] = onStage(next, ...q)
  close(sx, px); close(sy, py)
})

test('the cursor point stays still across several zoom steps, in and out', () => {
  let cam = { z: 1, tx: 0, ty: 0 }
  const [px, py] = [500, 300]
  const q = [(px - box.ox) / 1, (py - box.oy) / 1]
  for (const f of [1.3, 1.3, 1.3, 0.8, 1.1]) cam = Cam.zoomAt(cam, px, py, f, box)
  const [sx, sy] = onStage(cam, ...q)
  close(sx, px, 1e-6); close(sy, py, 1e-6)
})

test('zoom is clamped between the fitted view (1×) and 4×', () => {
  assert.equal(Cam.ZOOM_MIN, 1); assert.equal(Cam.ZOOM_MAX, 4)
  assert.equal(Cam.zoomAt({ z: 1, tx: 0, ty: 0 }, 500, 300, 0.5, box).z, 1)
  assert.equal(Cam.zoomAt({ z: 3.5, tx: 0, ty: 0 }, 500, 300, 2, box).z, 4)
})

test('zooming past a limit does not move the view', () => {
  const cam = { z: 4, tx: -900, ty: -500 }
  assert.deepEqual(Cam.zoomAt(cam, 200, 100, 1.5, box), cam)
})

// ---- two-finger pinch (touch screens) ----
// pinch(cam at the start, finger A and B at the start, finger A and B now, box) → the view now.

test('spreading two fingers to twice their distance zooms 2× about the point between them', () => {
  const cam = { z: 1, tx: 0, ty: 0 }
  const q = [(500 - box.ox) / 1, (300 - box.oy) / 1] // island point under the fingers' midpoint (500, 300)
  const next = Cam.pinch(cam, [450, 300], [550, 300], [400, 300], [600, 300], box)
  assert.equal(next.z, 2)
  const [sx, sy] = onStage(next, ...q)
  close(sx, 500); close(sy, 300)
})

test('moving both fingers together pans the view one to one', () => {
  const next = Cam.pinch({ z: 2, tx: -300, ty: -200 }, [400, 300], [500, 300], [430, 280], [530, 280], box)
  assert.deepEqual(next, { z: 2, tx: -270, ty: -220 })
})

test('zooming and moving at once keeps the island point under the fingers', () => {
  const cam = { z: 1, tx: 0, ty: 0 }
  const q = [(500 - box.ox) / 1, (300 - box.oy) / 1]
  const next = Cam.pinch(cam, [450, 300], [550, 300], [380, 340], [580, 340], box)
  assert.equal(next.z, 2)
  const [sx, sy] = onStage(next, ...q)
  close(sx, 480); close(sy, 340) // the new midpoint
})

test('a pinch zooms no further than 1× out and 4× in, and keeps the island in view', () => {
  const out = Cam.pinch({ z: 1.5, tx: 0, ty: 0 }, [400, 300], [600, 300], [490, 300], [510, 300], box)
  assert.equal(out.z, 1)
  const inn = Cam.pinch({ z: 2, tx: -300, ty: -200 }, [490, 300], [510, 300], [300, 300], [700, 300], box)
  assert.equal(inn.z, 4)
  assert.deepEqual(inn, Cam.clamp(inn, box))
})

// ---- drag ----

test('a press counts as a drag only after moving 4 px', () => {
  assert.equal(Cam.DRAG_THRESHOLD, 4)
  assert.equal(Cam.isDrag(2, 2), false)
  assert.equal(Cam.isDrag(3, 3), true)
  assert.equal(Cam.isDrag(0, -4), true)
})

test('panBy moves the view by exactly the offset it is given', () => {
  const next = Cam.panBy({ z: 2, tx: -300, ty: -200 }, 30, -20, box)
  assert.deepEqual(next, { z: 2, tx: -270, ty: -220 })
})

test('dragging moves the view at half the mouse speed', () => {
  assert.equal(Cam.DRAG_SPEED, 0.5)
  assert.deepEqual(Cam.dragOffset(60, -40), [30, -20])
})

test('a drag of the mouse moves the view half as far', () => {
  const [dx, dy] = Cam.dragOffset(60, -40)
  assert.deepEqual(Cam.panBy({ z: 2, tx: -300, ty: -200 }, dx, dy, box), { z: 2, tx: -270, ty: -220 })
})

// ---- keeping the island in view ----

test('the starting view is always allowed', () => {
  assert.deepEqual(Cam.clamp({ z: 1, tx: 0, ty: 0 }, box), { z: 1, tx: 0, ty: 0 })
})

test('the horizontal drag room is 10 % of the stage width', () => {
  assert.equal(Cam.PAN_MARGIN_X, 0.1)
})

test('at 1× the island slides within the sky around it, plus a little room left and right', () => {
  const far = Cam.clamp({ z: 1, tx: 5000, ty: -5000 }, box)
  const [, ty] = onStage(far, 0, 0), [rx] = onStage(far, box.cw, 0)
  close(rx, box.stageW + margin) // its right edge may run past the stage edge by the margin, no further
  close(ty, 0) // vertically no extra room: its top stops at the stage top
})

test('an island exactly as wide as the stage (the usual start) can still be dragged left and right', () => {
  const tight = { stageW: 1000, stageH: 600, ox: 0, oy: 100, cw: 1000, ch: 400 }
  assert.equal(Cam.clamp({ z: 1, tx: 500, ty: 0 }, tight).tx, margin)
  assert.equal(Cam.clamp({ z: 1, tx: -500, ty: 0 }, tight).tx, -margin)
  assert.equal(Cam.clamp({ z: 1, tx: 0, ty: 300 }, tight).ty, 100)
})

test('zoomed in past the stage, the island fills it except for the small side margin', () => {
  const far = Cam.clamp({ z: 3, tx: -1e6, ty: 1e6 }, box)
  const [lx, ty] = onStage(far, 0, 0), [rx, by] = onStage(far, box.cw, box.ch)
  close(rx, box.stageW - margin) // right edge stops one margin inside the stage's right edge
  close(ty, 0) // vertically it still fills: the top edge stops at the stage's top
  assert.ok(lx <= 0 && by >= box.stageH)
})

test('each axis is limited on its own: wider than the stage but not taller', () => {
  // z = 1.3: 1040 px wide (> 1000) but 520 px tall (< 600)
  const c = Cam.clamp({ z: 1.3, tx: 1e6, ty: 1e6 }, box)
  const [lx, ty] = onStage(c, 0, 0), [, by] = onStage(c, 0, box.ch)
  close(lx, margin) // horizontally it covers: left edge comes in by the margin at most
  close(by, box.stageH) // vertically it is contained: bottom edge stops at the stage bottom
  assert.ok(ty >= 0)
})

test('zoomAt and panBy both keep the island in view', () => {
  const z = Cam.zoomAt({ z: 1, tx: 0, ty: 0 }, 0, 0, 4, box)
  assert.deepEqual(z, Cam.clamp(z, box))
  const p = Cam.panBy({ z: 2, tx: 0, ty: 0 }, 1e5, 1e5, box)
  assert.deepEqual(p, Cam.clamp(p, box))
})

// ---- render resolution ----

test('at 1× the canvas keeps the exact screen resolution it uses today', () => {
  close(Cam.renderScale(800, 2, 1, 700), 800 * 2 / 700)
})

test('zoomed in, the resolution follows the zoom in half steps, never above 4', () => {
  assert.equal(Cam.renderScale(700, 1, 1.6, 700), 2)
  assert.equal(Cam.renderScale(700, 1, 2.1, 700), 2.5)
  assert.equal(Cam.renderScale(1400, 2, 3, 700), 4)
})

test('the resolution never drops below 1', () => {
  assert.equal(Cam.renderScale(200, 1, 1, 700), 1)
})

// ---- sky layers follow the camera ----

test('at depth 1 the sky view lands a point exactly where the island wrapper draws it', () => {
  const cam = Cam.zoomAt({ z: 1, tx: 0, ty: 0 }, 300, 250, 2.5, box)
  const v = Cam.skyView(cam, box)
  for (const [qx, qy] of [[0, 0], [400, 200], [800, 400], [123, 321]]) {
    const [sx, sy] = onStage(cam, qx, qy)
    close(v.ax + v.z * (box.ox + qx), sx)
    close(v.ay + v.z * (box.oy + qy), sy)
  }
})

test('at rest every depth is the identity, and depth 0 never moves', () => {
  const rest = Cam.skyView({ z: 1, tx: 0, ty: 0 }, box)
  const isIdentity = (l) => { close(l.z, 1); close(l.ax, 0); close(l.ay, 0) }
  for (const k of [0, 0.3, 1, 1.15]) isIdentity(Cam.parallax(rest, k))
  isIdentity(Cam.parallax(Cam.skyView({ z: 3, tx: -700, ty: -350 }, box), 0))
})

test('every depth zooms about the same fixed point, nearer layers by more', () => {
  const v = Cam.skyView(Cam.zoomAt({ z: 1, tx: 0, ty: 0 }, 640, 180, 3, box), box)
  const fixed = (l) => [l.ax / (1 - l.z), l.ay / (1 - l.z)]
  const [fx, fy] = fixed(v)
  let prev = 1
  for (const k of [0.1, 0.3, 0.7, 1, 1.15]) {
    const l = Cam.parallax(v, k)
    const [px, py] = fixed(l)
    close(px, fx, 1e-6); close(py, fy, 1e-6)
    assert.ok(l.z > prev, `depth ${k} zooms more than the layer behind it`)
    prev = l.z
  }
})

test('a pure pan at 1× moves a layer by its share of the pan', () => {
  const v = Cam.skyView({ z: 1, tx: 60, ty: 0 }, box)
  assert.deepEqual(Cam.parallax(v, 0.5), { z: 1, ax: 30, ay: 0 })
})

// ---- the camera by island size (GĐ4a Task 6: Q6 home zoom and zoomMax, Q13 edge-slide) ----

const { LayoutFrame } = loadWeb('layout-frame')
const of = size => LayoutFrame.of(size)
// The wrapper of a frame fitted to a stage W × H as office-render.js lays it out (CameraLogic.fitStyle: as wide as the
// stage or as its height allows for the island top FH, centred on that top), with the frame's largest zoom.
function fitted(frame, W, H) {
  const cw = Math.min(W, (H * frame.LW) / frame.FH), ch = (cw * frame.FH) / frame.LW
  return { stageW: W, stageH: H, ox: (W - cw) / 2, oy: (H - ch) / 2, cw, ch, zMax: Cam.zoomMax(frame) }
}
// where a frame point (frame px) lands on the stage under cam
const atStage = (cam, b, frame, x, y) => {
  const s = (cam.z * b.cw) / frame.LW
  return [b.ox + cam.tx + s * x, b.oy + cam.ty + s * y]
}

test('home: the medium and small islands at zoom 1, the whole island, as before sizes', () => {
  for (const size of ['m', 's'])
    for (const [W, H] of [[1280, 800], [800, 1000], [1000, 600]])
      assert.deepEqual(Cam.home(of(size), fitted(of(size), W, H), 300, 200), { z: 1, tx: 0, ty: 0 }, size)
  assert.deepEqual(Cam.home(of('m'), box), { z: 1, tx: 0, ty: 0 })
})

test('home on the large island: a tile as large as the medium one, the land middle in the middle of the view', () => {
  const l = of('l'), lx = l.LW / 2, ly = l.FH / 2
  for (const [W, H] of [[1280, 800], [1600, 1400], [800, 1000]]) {
    const b = fitted(l, W, H), cam = Cam.home(l, b, lx, ly)
    close(cam.z, l.LW / 1104)
    close(cam.z, 1232 / 1104)
    const [sx, sy] = atStage(cam, b, l, lx, ly)
    close(sx, W / 2, 1e-6)
    close(sy, H / 2, 1e-6)
    assert.deepEqual(Cam.clamp(cam, b), cam, 'home is inside the limits')
  }
  // a middle near a side is held inside the limits: the island still fills the view there (a 1000 x 800 view: GĐ4a
  // Task 12's large island at its home zoom, 1232 / 1104, is narrower than a 1280 x 800 one, so it would not fill it)
  const b = fitted(l, 1000, 800), cam = Cam.home(l, b, 0, 0)
  assert.deepEqual(Cam.clamp(cam, b), cam)
  assert.ok(cam.tx <= -b.ox + b.stageW * Cam.PAN_MARGIN_X + 1e-9 && cam.ty <= -b.oy + 1e-9)
})

test('zoomMax: 4 on the medium (and small) island, 4 · LW_l / 1104 on the large; zoomAt, pinch within 1..it', () => {
  assert.equal(Cam.zoomMax(of('m')), Cam.ZOOM_MAX)
  assert.equal(Cam.zoomMax(of('s')), 4)
  const l = of('l'), zl = (4 * l.LW) / 1104
  close(Cam.zoomMax(l), zl)
  const b = fitted(l, 1280, 800)
  let cam = { z: 1, tx: 0, ty: 0 }
  for (let i = 0; i < 40; i++) cam = Cam.zoomAt(cam, 640, 400, 1.3, b)
  close(cam.z, zl)
  for (let i = 0; i < 80; i++) cam = Cam.zoomAt(cam, 640, 400, 0.7, b)
  assert.equal(cam.z, 1)
  const far = Cam.pinch({ z: 1, tx: 0, ty: 0 }, [600, 400], [700, 400], [0, 400], [1280, 400], b)
  close(far.z, zl)
  // without a zMax (a box of before sizes) and on the medium island: 4, as before
  for (let i = 0; i < 40; i++) cam = Cam.zoomAt(cam, 500, 300, 1.3, box)
  assert.equal(cam.z, 4)
  assert.equal(Cam.zoomAt({ z: 1, tx: 0, ty: 0 }, 500, 300, 9, fitted(of('m'), 1000, 600)).z, 4)
  // clamp holds the zoom too
  assert.equal(Cam.clamp({ z: 9, tx: 0, ty: 0 }, b).z, b.zMax)
  assert.equal(Cam.clamp({ z: 0.2, tx: 0, ty: 0 }, b).z, 1)
})

test('from the large island\'s home, panning each way until it stops brings each shore of the land into view', () => {
  const l = of('l'), M = LayoutFrame.MARGIN
  // the land: its box's sides (MARGIN inside the frame) and, below, the lowest point of its top (FH - fit)
  const left = M.left, right = l.LW - M.right, top = M.top, bottom = l.FH - M.fit
  for (const [W, H] of [[1280, 800], [1600, 1400], [800, 1000]]) {
    const b = fitted(l, W, H), home = Cam.home(l, b, l.LW / 2, l.FH / 2)
    const until = (dx, dy) => {
      let cam = home
      for (let i = 0; i < 1000; i++) {
        const next = Cam.panBy(cam, dx, dy, b)
        if (next.tx === cam.tx && next.ty === cam.ty) return cam
        cam = next
      }
      assert.fail('the pan never stops')
    }
    const eps = 1e-6
    assert.ok(atStage(until(48, 0), b, l, left, 0)[0] >= -eps, `left shore ${W}x${H}`)
    assert.ok(atStage(until(-48, 0), b, l, right, 0)[0] <= W + eps, `right shore ${W}x${H}`)
    assert.ok(atStage(until(0, 48), b, l, 0, top)[1] >= -eps, `top shore ${W}x${H}`)
    assert.ok(atStage(until(0, -48), b, l, 0, bottom)[1] <= H + eps, `bottom shore ${W}x${H}`)
    // and the home view itself shows less than the whole island: there is somewhere to pan to
    assert.ok(until(48, 0).tx > home.tx && until(0, -48).ty < home.ty)
  }
})

test('renderScale: never above the frame\'s kMax; a 2880 px wallpaper of the large island stays under it', () => {
  const l = of('l'), kl = LayoutFrame.kMax(l)
  assert.ok(kl > 3.5 && kl < 3.6)
  for (const z of [1, 1.5, 2, 3, 4, 4.46]) assert.ok(Cam.renderScale(1280, 2, z, l.LW, 3.2) <= 3.2)
  assert.equal(Cam.renderScale(1400, 2, 3, 700, 3.2), 3.2)
  close(Cam.renderScale(2880, 1, 1, l.LW, kl), 2880 / l.LW)
  assert.ok(2880 / l.LW < kl)
  // the large island's home zoom: the canvas follows it (sharp at home, not upscaled)
  const base = (1060 * 2) / l.LW
  assert.equal(Cam.renderScale(1060, 2, l.LW / 1104, l.LW, kl), Math.ceil(base * (l.LW / 1104) * 2) / 2)
  // the medium island as before: the default kMax is 4
  assert.equal(Cam.renderScale(1400, 2, 3, 700), Cam.renderScale(1400, 2, 3, 700, LayoutFrame.kMax(of('m'))))
})

test('edgePan: a 32 px band along each side of the view, up to 12 px a frame by depth; elsewhere null', () => {
  const b = { stageW: 1000, stageH: 600 }, out = [0, 0]
  const at = (x, y) => {
    const r = Cam.edgePan(x, y, b, out)
    if (r) assert.equal(r, out, 'into out')
    return r && [r[0], r[1]]
  }
  // the left side: the view slides left (the island right)
  assert.deepEqual(at(0, 300), [12, 0])
  assert.deepEqual(at(16, 300), [6, 0])
  assert.deepEqual(at(31, 300), [12 / 32, 0])
  assert.equal(at(32, 300), null)
  // the right, the top, the bottom
  assert.deepEqual(at(1000, 300), [-12, 0])
  assert.deepEqual(at(1000 - 16, 300), [-6, 0])
  assert.deepEqual(at(1000 - 31, 300), [-12 / 32, 0])
  assert.equal(at(1000 - 32, 300), null)
  assert.deepEqual(at(500, 0), [0, 12])
  assert.deepEqual(at(500, 16), [0, 6])
  assert.deepEqual(at(500, 31), [0, 12 / 32])
  assert.equal(at(500, 32), null)
  assert.deepEqual(at(500, 600), [0, -12])
  assert.deepEqual(at(500, 600 - 16), [0, -6])
  assert.equal(at(500, 600 - 32), null)
  // a corner slides both ways; past a side (the pointer captured off the stage) at full speed
  assert.deepEqual(at(0, 600), [12, -12])
  assert.deepEqual(at(-200, 300), [12, 0])
  assert.deepEqual(at(1300, 900), [-12, -12])
  assert.equal(at(500, 300), null)
  // the builder's panel is not the view: the band is along stageW (camBox leaves the panel out)
  assert.deepEqual(Cam.edgePan(990, 300, { stageW: 1000, stageH: 600 }, out).slice(), [-12 * 22 / 32, 0])
})

test('panInto pans as panBy does, into the object given', () => {
  const b = fitted(of('l'), 1280, 800), cam = Cam.home(of('l'), b), out = { z: 0, tx: 0, ty: 0 }
  for (const [dx, dy] of [[12, 0], [-12, 5], [0, -400], [900, 900]]) {
    assert.equal(Cam.panInto(cam, dx, dy, b, out), out)
    assert.deepEqual(out, Cam.panBy(cam, dx, dy, b))
  }
})

test('fitStyle: the wrapper style office-render has always written, for every frame', () => {
  assert.deepEqual(Cam.fitStyle(1104, 931, 834), {
    width: 'min(100cqw, calc(100cqh * 1104 / 834))',
    aspectRatio: '1104 / 931',
    marginTop: 'calc((100cqh - min(100cqw * 834 / 1104, 100cqh)) / 2)',
  })
})
