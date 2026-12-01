// EditOverlay (web/edit-overlay.js, GĐ2 Task 13): the builder's overlay canvas, drawn only when the builder's state or
// the view changes, once per animation frame however many draws ask, never from the scene's frame; hidden: no call at
// all. Each check runs in a page of its own (a worker: tests/scene-oplog.mjs recordScene), the office real, the
// overlay's canvases recording every call (and any filter, shadow or read-back), on the default and on heavy().
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { loadWeb } from './web.mjs'
import { recordScene, recordingCanvas } from './scene-oplog.mjs'

// ---- in the worker: one page, one layout ----
function run({ heavy: isHeavy, blank = false, shell = false, town: isTown = false }) {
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
      if (shell) return shellChecks(o, rebuild)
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
      // the hidden colour (violet since GĐ3 Task 14: amber is an issue's, pending), one diamond a cell; the same
      // state with none hidden draws neither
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
      const dashed = list => list.filter(c => c.startsWith('stroke(') && c.includes('#b07cf0'))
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
      // GĐ5 Task 10 fix round 1: the keyboard's cell cursor, a light diamond in its own colour, only while the Select
      // tool has nothing selected (a selection or a piece being placed: none)
      {
        const { EditOverlayShell } = loadWeb('edit-overlay-shell')
        const ink = EditOverlayShell.PALETTE.cursor
        const strokes = st => {
          said = []
          ov.draw(st, view)
          flush()
          const got = said.filter(c => c.startsWith('stroke(') && c.includes(ink)).length
          said = null
          return got
        }
        const idle = { ...s, tool: 'select', placing: null, sel: [], drag: null }
        const cur = { ...idle, kcur: { x: 3, y: 3, z: 8 } }
        out.kcur = { none: strokes(idle), shown: strokes(cur), sel: strokes({ ...cur, sel: ids.slice(0, 1) }),
          placing: strokes({ ...s, kcur: cur.kcur }), moved: strokes({ ...cur, kcur: { x: 4, y: 3, z: 8 } }),
          // (GĐ5 Task 11) the mouse over the island hid it; the next arrow shows it again
          off: strokes({ ...cur, kcurOff: true }), back: strokes({ ...cur, kcurOff: false }) }
      }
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
  // GĐ3 Task 14: the shell's tools (web/edit-overlay-shell.js) on this page's layout
  function shellChecks(o, rebuild) {
    const { EditOverlay } = loadWeb('edit-overlay')
    const { EditOverlayShell } = loadWeb('edit-overlay-shell')
    const { EditState } = loadWeb('edit-state')
    const { EditPick } = loadWeb('edit-pick')
    const ov = EditOverlay.create(wrap, { raf, caf }),
      view = { rk: 2, host: o, t: 10 },
      red = EditOverlayShell.PALETTE.refused,
      green = EditOverlayShell.PALETTE.fits,
      lit = EditOverlayShell.PALETTE.edge
    out.palette = { ...EditOverlayShell.PALETTE }
    out.mark = { ...EditOverlayShell.MARK }
    out.tints = [...EditOverlayShell.ZONE_TINTS]
    // a state drawn: its calls (none when nothing changed)
    const pic = st => {
      said = []
      ov.draw(st, view)
      flush()
      const got = said
      said = null
      return got
    }
    const pictures = list => list.filter(c => c.startsWith('clearRect(')).length
    // the moveTo's of the path each paint call fills or strokes, by the call
    const paths = list => {
      const r = []
      let m = 0
      for (const c of list) {
        if (c.startsWith('beginPath(')) m = 0
        else if (c.startsWith('moveTo(')) m++
        else if (c.startsWith('fill(') || c.startsWith('stroke(')) r.push({ c, m })
      }
      return r
    }
    const strokes = (list, colour) => paths(list).filter(p => p.c.startsWith('stroke(') && p.c.includes(colour))
    const fills = (list, colour) => paths(list).filter(p => p.c.startsWith('fill(') && p.c.includes(colour))
    const widthOf = c => +c.split('|')[9] // stroke(): ALL (7), then strokeStyle, lineWidth
    let s = EditState.init({ base: doc, baseRev: 1, rebuild })
    const B = s.built,
      { minX, maxX, minY, maxY } = B.island.bounds,
      T = (x, y) => ({ x, y, z: 0 }),
      edge = (x, y, side) => ({ x, y, side, e: x + ',' + y + ',' + side })
    pic(s)
    // the wall tool: a line along a row with land and sea under it, from the island's west edge to its east one
    const wall = EditState.reduce(s, { type: 'tool', tool: 'wall' })
    let line = null
    for (let y = minY; y <= maxY && !line; y++) {
      let g = EditState.reduce(wall, { type: 'down', tile: T(minX, y), edge: edge(minX, y, 'n') })
      g = EditState.reduce(g, { type: 'move', tile: T(maxX, y), edge: null })
      if (g.drag.why && g.drag.why.cells.length < g.drag.n - 4) line = { y, g }
    }
    const lineDraw = pic(line.g)
    out.line = {
      n: line.g.drag.n,
      refused: line.g.drag.why.cells.length,
      red: strokes(lineDraw, red).map(p => ({ m: p.m, w: widthOf(p.c) })),
      green: strokes(lineDraw, green).map(p => ({ m: p.m, w: widthOf(p.c) })),
    }
    // ten moves on one edge: the first changes the line's extent (a picture), nine more on that edge (the pointer on
    // other rows: the line keeps its own) draw nothing; another edge: a picture
    let g = EditState.reduce(wall, { type: 'down', tile: T(20, 6), edge: edge(20, 6, 'n') })
    pic(g)
    let n10 = 0
    for (let j = 0; j < 10; j++) {
      g = EditState.reduce(g, { type: 'move', tile: T(24, 6 + (j % 5)), edge: null })
      n10 += pictures(pic(g))
    }
    g = EditState.reduce(g, { type: 'move', tile: T(25, 6), edge: null })
    out.wallDrag = { ten: n10, other: pictures(pic(g)), n: g.drag.n }
    // the edge under the pointer, no drag: lit; the same edge again, nothing; another, a picture
    let h = EditState.reduce(wall, { type: 'move', tile: T(20, 6), edge: edge(20, 6, 'n') })
    const e1 = pic(h)
    h = EditState.reduce(h, { type: 'move', tile: T(20, 6), edge: edge(20, 6, 'n') })
    const e2 = pic(h)
    h = EditState.reduce(h, { type: 'move', tile: T(20, 6), edge: edge(20, 6, 'w') })
    out.lit = { first: strokes(e1, lit).length, same: e2.length, other: strokes(pic(h), lit).length, key: h.edge }
    // a floor stroke: its cells filled green or red, outlined; Alt: a red dashed outline only
    const floor = EditState.reduce(s, { type: 'tool', tool: 'floor' })
    let f = EditState.reduce(floor, { type: 'down', tile: T(20, 6) })
    f = EditState.reduce(f, { type: 'move', tile: T(22, 7) })
    const fd = pic(f)
    let fe = EditState.reduce(floor, { type: 'down', tile: T(20, 6), erase: true })
    fe = EditState.reduce(fe, { type: 'move', tile: T(22, 7) })
    const ed = pic(fe)
    const dashBefore = (list, colour) => {
      const k = list.findIndex(c => c.startsWith('stroke(') && c.includes(colour))
      return k < 0 ? null : list.slice(0, k).findLast(c => c.startsWith('setLineDash('))
    }
    out.rect = {
      ok: f.drag.ok,
      fill: fills(fd, f.drag.ok ? '#46a75880' : '#e5484d80').map(p => p.m),
      erase: { dash: dashBefore(ed, red), fills: fills(ed, '#46a75880').length + fills(ed, '#e5484d80').length },
    }
    // a clock being hung: its shadow on the wall over the edge, the edge lit
    let m = EditState.reduce(s, { type: 'pick', d: 'clock' })
    m = EditState.reduce(m, { type: 'move', tile: T(20, 6), edge: edge(20, 6, 'n') })
    const md = pic(m)
    out.mount = { ok: m.placing.ok, shadow: fills(md, m.placing.ok ? '#46a75880' : '#e5484d80').length,
      lit: strokes(md, lit).length }
    // a fixed item under the pointer: slate, dashed (C26: not an issue mark's grey)
    const fixed = B.items.find(q => !q.def.movable && EditPick.box(B, q.it.id, new Float64Array(7)))
    if (fixed) {
      const fl = pic({ ...s, hover: { tile: T(0, 0), id: null, lock: fixed.it.id } })
      out.fixed = { dash: dashBefore(fl, '#5d6578'), grey: fl.filter(c => c.includes('#8e9ab0')).length }
    }
    // the zone tool: a polygon a row run of each zone, the work zones' projects named; the plan laid out once a Built
    const runs = B.zones.reduce((a, z) => a + z.runs.length / 3, 0)
    const zone = EditState.reduce(s, { type: 'tool', tool: 'zone' })
    const plans = EditOverlayShell.STATS.zones,
      zd = pic(zone)
    const tinted = paths(zd).filter(p => p.c.startsWith('fill(') && out.tints.some(t => p.c.includes(t)))
    // (GĐ5 Task 1: the boat dock's name, written in every picture of the builder, is no zone's)
    const dockName = 'fillText(' + loadWeb('i18n').I18n.tr('build.dock') + ','
    const texts = list =>
      list.filter(c => c.startsWith('fillText(') && !c.startsWith('fillText(!,') && !c.startsWith(dockName))
    const named = B.zones.filter(z => z.project).map(z => z.project)
    pic({ ...zone, zonePick: { zone: 0, cell: [0, 0] } })
    out.zones = {
      runs,
      polys: tinted.reduce((a, p) => a + p.m, 0),
      fills: tinted.length,
      zones: B.zones.length,
      names: texts(zd).map(c => c.slice(9, c.indexOf(','))),
      dock: zd.filter(c => c.startsWith(dockName)).length,
      named,
      plans: EditOverlayShell.STATS.zones - plans,
    }
    // carry 2: a sliver (no seat, under 3 cells) is never named, even given a project
    const slivers = B.zones.filter(z => !z.work && z.cells.length < 3)
    const zones = B.zones.map(z => (slivers.includes(z) ? { ...z, project: 'p-sl' } : z)),
      given = { ...zone, built: { ...B, zones } }
    out.sliver = { n: slivers.length, x0: slivers.map(z => z.x0) }
    out.sliver.named = texts(pic(given)).filter(c => /P-SL/.test(c)).length
    out.dock = dockChecks(s, dockName)
    // PO 01/12: the dock's marker only when it helps; each picture: [made, the dock named]
    function dockChecks(s0, name) {
      const ov2 = EditOverlay.create(wrap, { raf, caf }),
        dk = s0.built.landing,
        shot = (st, places = false) => {
          said = []
          ov2.draw(st, view, places)
          flush()
          const got = said
          said = null
          return [pictures(got), got.filter(c => c.startsWith(name)).length]
        },
        r = {}
      const sel = EditState.reduce(s0, { type: 'tool', tool: 'select' })
      r.select = shot(sel)
      r.places = shot(sel, true)
      r.office = shot(sel, false)
      r.again = shot(sel, false)
      // a tree placed: its ghost 3 cells from the dock, then 4
      let pl = EditState.reduce(sel, { type: 'pick', d: 'tree' })
      pl = EditState.reduce(pl, { type: 'move', tile: T(dk[0] + 3, dk[1] - 3), id: null })
      r.near = shot(pl)
      pl = EditState.reduce(pl, { type: 'move', tile: T(dk[0] + 4, dk[1]), id: null })
      r.far = shot(pl)
      // a tree of the island's dragged next to the dock, then on it (refused there: fit.dock, the marker shows)
      const tree = s0.built.items.find(q => q.def.id === 'tree' && !q.it.hide)
      let dr = EditState.reduce(sel, { type: 'down', tile: T(tree.it.x, tree.it.y), id: tree.it.id })
      dr = EditState.reduce(dr, { type: 'move', tile: T(dk[0] + 2, dk[1] + 1), id: tree.it.id })
      r.drag = shot(dr)
      r.dragFar = shot(EditState.reduce(dr, { type: 'move', tile: T(dk[0] + 9, dk[1]), id: tree.it.id }))
      // a fit.dock listed
      const q = { code: 'fit.dock', cls: 'reject', id: tree.it.id, key: 'rules.fit.dock', cells: [dk] }
      r.listed = shot({ ...sel, issues: [...sel.issues, q] })
      ov2.destroy()
      return r
    }
    // then hidden with the zone tool's picture up: 60 frames of the scene, no call
    ov.draw({ ...zone }, view)
    ov.hide()
    out.hiddenSize = [ov.canvas.width, ov.canvas.height, ov.canvas.style.display]
    calls.clear()
    n = 0
    out.ov = ov
    out.view = view
    out.state = zone
  }
  return Promise.all([import('../tools/fixtures/heavy-layout.js'), import('../tools/fixtures/town-layout.js')])
    .then(([{ heavy }, { town }]) => {
    const { LayoutDefault } = loadWeb('layout-default')
    doc = isTown ? town() : isHeavy ? heavy() : blank ? LayoutDefault.blank('m') : LayoutDefault.make()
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
      // (no event piece hidden: the one dashed stroke is the hidden fishing chair's cell, the default's and heavy()'s,
      // shown in the builder since GĐ4b Task 6, Q8)
      assert.equal(r.hidden.none, 1, 'no event piece hidden: the hidden chair\'s stroke alone')
      assert.equal(r.hidden.two.length, 1, 'the hidden cells: one stroke')
      assert.match(r.hidden.dash, /^setLineDash\(\[?3,2\]?\)/, 'dashed (DASH [3, 2])')
      assert.equal(r.hidden.moves, 2, 'one diamond a hidden cell')
      // heavy() is full to its edges: no free cell for a pot among the office's
      assert.ok(heavy ? r.ghostRed : r.ghostGreen && r.ghostRed, 'the ghost went green and red')
      assert.deepEqual(r.kcur, { none: 0, shown: 1, sel: 0, placing: 0, moved: 1, off: 0, back: 1 },
        'the keyboard cursor')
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

// GĐ3 Task 14: the overlay of the shell's tools (web/edit-overlay-shell.js), on town() and on the default
const hex = c => {
  const m = /^#([0-9a-f]{6})/i.exec(c)
  if (m) return m[1].toLowerCase()
  const r = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(c)
  return r.slice(1, 4).map(v => (+v).toString(16).padStart(2, '0')).join('')
}
if (isMainThread) {
  test('town(): the shell tools\' overlay: wall edges, the lit edge, a frame, a hung shadow, the zones', async () => {
    const r = await inWorker({ town: true, shell: true })
    // a wall line over land and sea: a 3 px segment an edge, red where the rule refused it, green elsewhere
    const L = r.line
    assert.ok(L.refused > 0 && L.refused < L.n, `a line half refused (${L.refused} of ${L.n})`)
    assert.deepEqual(L.red.map(p => [p.m, p.w]), [[L.refused, 3]], 'the refused edges: one red 3 px stroke')
    assert.deepEqual(L.green.map(p => [p.m, p.w]), [[L.n - L.refused, 3]], 'the others: one green 3 px stroke')
    // ten moves on one edge: one picture; another edge: one more
    assert.equal(r.wallDrag.ten, 1, 'ten moves on one edge: one picture')
    assert.equal(r.wallDrag.other, 1, 'another edge: a picture')
    assert.equal(r.wallDrag.n, 6)
    assert.deepEqual(r.lit, { first: 1, same: 0, other: 1, key: '20,6,w' }, 'the edge under the pointer lit')
    // a floor stroke: its cells (3 x 2, one level: one run a row) filled; Alt: dashed red, no fill
    assert.deepEqual(r.rect.fill, [2], 'the frame: one fill, a quad a row')
    assert.match(r.rect.erase.dash, /^setLineDash\(\[?3,2\]?\)/, 'an erase: dashed')
    assert.equal(r.rect.erase.fills, 0, 'an erase: no fill')
    assert.deepEqual([r.mount.shadow, r.mount.lit], [1, 1], 'a hung piece: its shadow on the wall, the edge lit')
    // the zone tool: a polygon a run (Σ zone.runs), a fill a zone, the projects named; laid out once a Built
    assert.equal(r.zones.polys, r.zones.runs, `${r.zones.polys} polygons, Σ runs ${r.zones.runs}`)
    assert.equal(r.zones.fills, r.zones.zones)
    assert.deepEqual(r.zones.names, r.zones.named.map(p => p.toUpperCase()))
    assert.equal(r.zones.named.length, 3, 'town(): three projects')
    // (PO 01/12: the zone tool alone shows no dock's marker; tests below, 'the dock's marker')
    assert.equal(r.zones.dock, 0, 'no dock with the zone tool')
    assert.equal(r.zones.plans, 1, 'the zones laid out once for two pictures of one Built')
    // hidden: no call over 60 frames of the scene
    assert.deepEqual(r.hiddenSize, [0, 0, 'none'])
    assert.equal(r.hiddenCalls, 0, 'hidden: no call over 60 frames of the scene')
    assert.ok(r.again > 0, 'drawn again once shown')
    assert.deepEqual(r.bad, [], 'no filter, shadow or getImageData')
  })
  // PO 01/12: the boat dock's marker (dashed, named) only when it helps: the inventory on the places (draw's places),
  // a ghost placed or dragged within 3 cells of it, a fit.dock listed; hidden with the Select tool on the Office tab
  // (places false). Its showing is in the overlay's key: the same state with places switched is drawn again, the same
  // places is not
  test('the dock\'s marker: the places, a ghost near it, a fit.dock listed; none with Select on Office', async () => {
    for (const opts of [{ shell: true }, { town: true, shell: true }]) {
      const d = (await inWorker(opts)).dock,
        on = [1, 1],
        off = [1, 0]
      assert.deepEqual(d.select, off, 'Select, the Office tab: no dock')
      assert.deepEqual(d.places, on, '(1) the Places tab or a place found: the dock')
      assert.deepEqual(d.office, off, 'back on Office: drawn again, no dock')
      assert.deepEqual(d.again, [0, 0], 'the same again: no picture')
      assert.deepEqual(d.near, on, '(2) a ghost placed 3 cells from it')
      assert.deepEqual(d.far, off, 'and 4 cells: none')
      assert.deepEqual(d.drag, on, '(2) a piece dragged next to it')
      assert.deepEqual(d.dragFar, off, 'dragged away: none')
      assert.deepEqual(d.listed, on, '(3) a fit.dock listed')
    }
  })
  test('the default: a sliver never named (carry 2); a fixed item slate, dashed; one colour, one meaning', async () => {
    const r = await inWorker({ shell: true })
    assert.ok(r.sliver.n >= 1 && r.sliver.x0.includes(19), 'the default\'s x = 19 sliver')
    assert.equal(r.sliver.named, 0, 'a sliver given a project: no name')
    assert.match(r.fixed.dash, /^setLineDash\(\[?3,2\]?\)/, 'a fixed item: dashed')
    assert.equal(r.fixed.grey, 0, 'not in the old grey')
    // C26: the issue marks' colours, the fixed outline's, and no colour (its rgb) for two meanings
    assert.deepEqual(r.mark, { reject: '#e5484d', pending: '#f5a524', warn: '#8b93a7' })
    assert.equal(r.palette.fixed, '#5d6578')
    const seen = new Map()
    for (const [k, c] of [...Object.entries(r.palette), ...r.tints.map((c, i) => ['zone' + i, c])]) {
      const h = hex(c)
      assert.ok(!seen.has(h), `${k} and ${seen.get(h)} share ${c}`)
      seen.set(h, k)
    }
    for (const k of ['reject', 'pending', 'warn']) assert.ok(Object.values(r.palette).includes(r.mark[k]), k)
    // GĐ3 Task 14 M3: the colours web/edit-overlay.js writes out itself (its code, not its comments) are each a
    // palette colour with an alpha, the meaning named: TINT_OK fits, TINT_BAD refused, BOX_FILL selected; the ghost's
    // mask (destination-in, black) shows no colour of its own
    const src = readFileSync(new URL('../web/edit-overlay.js', import.meta.url), 'utf8')
      .split('\n').map(l => l.replace(/\/\/.*$/, '')).join('\n')
    const lits = [...src.matchAll(/'(#[0-9a-f]{6}[0-9a-f]{0,2}|rgba?\([^)]*\))'/gi)].map(m => m[1])
    assert.ok(lits.length >= 3, `${lits.length} colours written out`)
    const meaning = c => Object.keys(r.palette).filter(k => hex(r.palette[k]) === hex(c))
    for (const c of lits) {
      if (hex(c) === '000000') continue
      assert.equal(meaning(c).length, 1, `${c}: one meaning (${meaning(c)})`)
    }
    for (const [name, k] of [['TINT_OK', 'fits'], ['TINT_BAD', 'refused'], ['BOX_FILL', 'selected']]) {
      const m = new RegExp(name + " = '([^']+)'").exec(src)
      assert.ok(m, name)
      assert.deepEqual(meaning(m[1]), [k], `${name} ${m[1]} means ${k}`)
    }
  })
}
