// EditOverlay (web/edit-overlay.js, GĐ2 Task 13): the builder's overlay canvas, drawn only when the builder's state or
// the view changes, once per animation frame however many draws ask, never from the scene's frame; hidden: no call at
// all. Each check runs in a page of its own (a worker: tests/scene-oplog.mjs recordScene), the office real, the
// overlay's canvases recording every call (and any filter, shadow or read-back), on the default and on heavy().
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { loadWeb } from './web.mjs'
import { recordScene, recordingCanvas } from './scene-oplog.mjs'

// ---- in the worker: one page, one layout ----
function run({ heavy: isHeavy, blank = false }) {
  const out = {}
  let doc = null
  const afterLoad = () => {
    const { LayoutBuild } = loadWeb('layout-build')
    loadWeb('office-scene').adopt(LayoutBuild.build(doc, { own: true }).legacy)
  }
  // the overlay's canvases: each call counted by name, a filter, a shadow or a read-back caught
  const calls = new Map(),
    bad = []
  let n = 0, said = null
  const tap = { put: s => {
    n++
    const op = s.slice(0, s.indexOf('('))
    calls.set(op, (calls.get(op) || 0) + 1)
    if (said) said.push(s)
  }, wipe() {} }
  const canvas = () => {
    const cv = recordingCanvas(null, tap), ctx = cv.getContext('2d')
    for (const [k, ok] of [['shadowBlur', v => !v], ['filter', v => v === 'none']]) {
      let val = ctx[k]
      Object.defineProperty(ctx, k, { get: () => val, set: v => { if (!ok(v)) bad.push(k + '=' + v); val = v } })
    }
    ctx.getImageData = () => { bad.push('getImageData'); return null }
    return cv
  }
  const children = []
  const wrap = { ownerDocument: { createElement: canvas }, appendChild: c => children.push(c),
    removeChild: c => children.splice(children.indexOf(c), 1) }
  // the frames asked for, run when flush() says
  let queue = [], asked = 0
  const raf = f => { asked++; queue.push(f); return queue.length }
  const caf = id => { queue[id - 1] = null }
  const flush = () => { const q = queue; queue = []; for (const f of q) if (f) f(0) }

  const each = (i, o) => {
    if (i < 2) return
    const { EditOverlay } = loadWeb('edit-overlay')
    const { EditState } = loadWeb('edit-state')
    const { LayoutBuild } = loadWeb('layout-build')
    const { LayoutRules } = loadWeb('layout-rules')
    const { ClaudeOffice } = loadWeb('office')
    if (i === 2) {
      const rebuild = d => {
        const built = LayoutBuild.build(d, { own: true })
        return { built, issues: LayoutRules.check(d, built, { before: null }) }
      }
      const ov = EditOverlay.create(wrap, { raf, caf })
      out.attached = children.length === 1 && children[0] === ov.canvas
      out.idle = n // made, never drawn
      let s = EditState.init({ base: doc, baseRev: 1, rebuild })
      const view = { rk: o.k || 2, host: o, t: 10 }
      // ten draws of the same state: one frame asked, one picture
      n = 0
      for (let j = 0; j < 10; j++) ov.draw(s, view)
      out.asked = asked
      flush()
      out.first = { n, clears: calls.get('clearRect') || 0 }
      // the same state again: nothing; a pointer move within a cell: a new state, no picture
      calls.clear(); n = 0
      ov.draw(s, view); flush()
      out.same = n
      const tile = { x: 3, y: 3, z: 8 }
      s = EditState.reduce(s, { type: 'move', tile, id: null })
      ov.draw(s, view); flush()
      calls.clear(); n = 0
      s = EditState.reduce(s, { type: 'move', tile: { ...tile }, id: null })
      ov.draw(s, view); flush()
      out.sameCell = n
      // a selection: a new picture (blank: no desk, the land's pieces)
      const ids = s.draft.items.filter(it => (blank ? true : /^desk\./.test(it.id))).slice(0, 5).map(it => it.id)
      s = { ...s, sel: ids }
      ov.draw(s, view); flush()
      out.selected = { n, clears: calls.get('clearRect') || 0, strokes: calls.get('stroke') || 0 }
      // an event's pieces kept while their event is off (built.hidden, cells as 'x,y' keys): their cells dashed, in
      // the hidden colour, one diamond a cell; the same state with none hidden draws neither
      const picture = hidden => {
        said = []
        ov.draw({ ...s, built: { ...s.built, hidden } }, view)
        flush()
        const got = said
        said = null
        return got
      }
      const none = picture([]),
        two = picture([{ id: 'h.tree', d: 'event.big-tree', cells: ['3,4', '-2,6'] }])
      const dashed = list => list.filter(c => c.startsWith('stroke(') && c.includes('#f5a524'))
      const moves = list => list.filter(c => c.startsWith('moveTo(')).length
      const at = two.findIndex(c => dashed([c]).length)
      out.hidden = { none: dashed(none).length, two: dashed(two), moves: moves(two) - moves(none),
        dash: two.slice(0, at).findLast(c => c.startsWith('setLineDash(')) }
      // build mode in full: the grid, five selected, a pot's ghost, the issues; timed over pictures that each move
      // the ghost a cell (the page's mouse at its fastest: one picture a frame)
      s = EditState.reduce(s, { type: 'pick', d: 'pot' })
      const states = []
      for (let j = 0; j < 40; j++) {
        s = EditState.reduce(s, { type: 'move', tile: { x: 2 + (j % 8), y: 2 + ((j * 3) % 9), z: 8 }, id: null })
        states.push({ ...s, sel: ids })
      }
      ov.draw(states[0], view); flush() // the grid baked once
      calls.clear(); n = 0
      const t0 = process.hrtime.bigint() // the page's clock stands still here (clockShim)
      for (const st of states.slice(1)) { ov.draw(st, view); flush() }
      out.build = { calls: n / 39, ms: Number(process.hrtime.bigint() - t0) / 1e6 / 39, ops: Object.fromEntries(calls) }
      // a group drag of two desks one cell on: a ghost per desk over its cells
      let g = EditState.reduce({ ...s, tool: 'select', placing: null, sel: ids.slice(0, 2) },
        { type: 'down', tile: { x: 0, y: 0, z: 8 }, id: ids[0] })
      g = EditState.reduce(g, { type: 'move', tile: { x: 0, y: 1, z: 8 }, id: null })
      calls.clear(); n = 0
      ov.draw(g, view); flush()
      out.group = { fills: calls.get('fill') || 0, saves: calls.get('save') || 0 }
      out.ghostRed = states.some(st => st.placing.ok === false)
      out.ghostGreen = states.some(st => st.placing.ok === true)
      // hidden: no call while the scene runs 60 frames (drawn, simulated), even with a draw left pending
      ov.draw({ ...s }, view)
      ov.hide()
      out.hiddenSize = [ov.canvas.width, ov.canvas.height, ov.canvas.style.display]
      calls.clear(); n = 0
      out.ov = ov
      out.view = view
      out.state = s
      return
    }
    // frames 3..62: the scene drawn, any frame asked for run
    ClaudeOffice.prototype.draw.call(o, i * 0.05)
    flush()
    if (i === 62) {
      out.hiddenCalls = n
      // shown again: it draws; destroyed: gone from the wrapper
      out.ov.draw(out.state, out.view); flush()
      out.again = n
      out.ov.destroy()
      out.removed = children.length === 0
      delete out.ov; delete out.view; delete out.state
    }
  }
  return import('../tools/fixtures/heavy-layout.js').then(({ heavy }) => {
    const { LayoutDefault } = loadWeb('layout-default')
    doc = isHeavy ? heavy() : blank ? LayoutDefault.blank('m') : LayoutDefault.make()
    recordScene({ at: '2026-07-20T12:00:00', agents: 0, seed: 1, sleigh: false }, { afterLoad, each, steps: 63 })
    out.bad = bad
    return out
  })
}
if (!isMainThread && workerData?.overlay) run(workerData.overlay).then(r => parentPort.postMessage(r))

const inWorker = opts =>
  new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { overlay: opts } })
    w.once('message', resolve)
    w.once('error', reject)
  })

if (isMainThread) {
  for (const heavy of [false, true])
    test(`${heavy ? 'heavy()' : 'the default'}: one picture a frame asked, none hidden, no filter or read-back`,
      async () => {
      const r = await inWorker({ heavy })
      assert.ok(r.attached, 'the canvas is in the wrapper')
      assert.equal(r.idle, 0, 'made and never drawn: no call')
      assert.equal(r.asked, 1, 'ten draws of one state ask one frame')
      assert.equal(r.first.clears, 1, 'one picture')
      assert.equal(r.same, 0, 'the same state again: nothing')
      assert.equal(r.sameCell, 0, 'a move within the cell: no picture')
      assert.equal(r.selected.clears, 1, 'a new selection: a new picture')
      assert.ok(r.selected.strokes >= 5, 'each selected item outlined')
      // built.hidden (cells as 'x,y' keys): one dashed stroke in the hidden colour, a diamond for each cell
      assert.equal(r.hidden.none, 0, 'nothing hidden: no hidden stroke')
      assert.equal(r.hidden.two.length, 1, 'the hidden cells: one stroke')
      assert.match(r.hidden.dash, /^setLineDash\(\[?3,2\]?\)/, 'dashed (DASH [3, 2])')
      assert.equal(r.hidden.moves, 2, 'one diamond a hidden cell')
      // heavy() is full to its edges: no free cell for a pot among the office's
      assert.ok(heavy ? r.ghostRed : r.ghostGreen && r.ghostRed, 'the ghost went green and red')
      assert.deepEqual(r.hiddenSize, [0, 0, 'none'], 'hidden: emptied and out of sight')
      assert.equal(r.hiddenCalls, 0, 'hidden: no call over 60 frames of the scene')
      assert.ok(r.again > 0, 'drawn again once shown')
      assert.ok(r.removed, 'destroyed: out of the wrapper')
      assert.deepEqual(r.bad, [], 'no filter, shadow or getImageData')
      assert.equal(r.build.ops.drawImage, 39, 'the grid stamped once a picture, baked once')
      assert.ok((r.build.ops.moveTo || 0) / 39 < 100, 'no grid baked again (a bake is a diamond per island cell)')
      // a picture is a few dozen calls and the ghost's own, whatever the layout's size (heavy() has 400 items)
      assert.ok(r.build.calls < 400, `${r.build.calls} calls a picture`)
      assert.ok(r.build.ms < 10, `${r.build.ms.toFixed(2)} ms a picture (recording canvases)`)
      assert.ok(r.group.fills >= 1 && r.group.saves >= 2, 'a group drag: its cells and a ghost per item')
      const name = heavy ? 'heavy' : 'default'
      console.log(`# ${name}: ${r.build.calls.toFixed(1)} calls, ${r.build.ms.toFixed(3)} ms a picture`,
        JSON.stringify(r.build.ops))
    })
  // GĐ3 Task 11 (review I1): an island with no restroom (blank: RestroomLogic.NONE) keeps its grid's cache key too, so
  // the grid is baked once, not again at every picture (a NaN corner in the key never compared equal)
  test('blank(\'m\'), no restroom: the grid baked once across the ghost\'s pictures', async () => {
    const r = await inWorker({ heavy: false, blank: true })
    console.log('# blank:', JSON.stringify(r.build.ops))
    assert.equal(r.build.ops.drawImage, 39, 'the grid stamped once a picture')
    assert.ok((r.build.ops.moveTo || 0) / 39 < 100, 'no grid baked again (a bake is a diamond per island cell)')
    assert.deepEqual(r.bad, [])
  })
}
