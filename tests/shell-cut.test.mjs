// The cutaway (GĐ3 Task 15b, carry Must 1; web/shell-paint-cut.js): outside Build mode the whole walls on a building's
// south and east outer edges are drawn as low walls (a door there as a sill and a low frame, what hangs there not at
// all); in Build mode they stand whole. The default office has none (its fronts are low glass): its picture is today's.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { loadWeb } from './web.mjs'
import { loadPage, recordingCanvas, runScene, sceneOptions, startOf, mulberry32 } from './scene-oplog.mjs'
import { clockShim } from '../tools/cdp.mjs'

// a user's room walled whole on its four sides: a door and a wide window on the south (front) wall, a glass door on
// the east (front, brick) wall, a small window on the north (back) wall
function room() {
  const { LayoutOps } = loadWeb('layout-ops')
  const { LayoutDefault } = loadWeb('layout-default')
  const W = { k: 'wall', st: 'white', c: 0 }
  let D = LayoutOps.reset(LayoutDefault.make(), 'blank')
  D = LayoutOps.paintFloor(D, [4, 2, 12, 8], { st: 'wood-light', c: 0, lv: 0 })
  D = LayoutOps.drawWall(D, '4,2,n', 8, W)
  D = LayoutOps.drawWall(D, '4,2,w', 6, W)
  D = LayoutOps.drawWall(D, '4,8,n', 8, W)
  D = LayoutOps.drawWall(D, '12,2,w', 6, { k: 'wall', st: 'brick', c: 0 })
  for (const [d, at] of [['door.plain', '7,8,n'], ['door.glass', '12,4,w'], ['wall.window-wide', '8,8,n'],
    ['wall.window-small', '5,2,n']])
    D = LayoutOps.addItem(D, { d, at }).doc
  return D
}

// 22 December, 20:00 (the Christmas look, dark): which overlays are drawn on which wall or window, outside and in Build
// mode; the floor plan's window lights
if (!isMainThread && workerData?.xmas) {
  const at = '2026-12-22T20:00:00'
  const clock = clockShim(globalThis, startOf(at, 4))
  Math.random = mulberry32(1)
  loadPage()
  const { LayoutBuild } = loadWeb('layout-build')
  const { LayoutOps } = loadWeb('layout-ops')
  const { Paint } = loadWeb('paint')
  const { ShellPaint } = loadWeb('shell-paint')
  const OI = loadWeb('office-instances') // (read after the adopt: its lists follow the scene)
  const S = loadWeb('office-scene')
  const Office = loadWeb('office').ClaudeOffice
  let doc = room()
  for (const [d, at] of [['wall.window', '4,8,n'], ['wall.window', '8,2,n']])
    doc = LayoutOps.addItem(doc, { d, at }).doc
  const built = LayoutBuild.build(doc, { own: true, events: ['christmas'] })
  S.adopt(built.legacy)
  // every overlay call, by label, with what it dresses
  const calls = [],
    of = Paint.overlaysOf
  Paint.overlaysOf = (label, look) =>
    of(label, look).map(f => (...a) => {
      calls.push(label === 'window' ? 'window:' + (a[1] ? a[1].id + (a[1].lowered ? ' front' : '') : '-')
        : label === 'wall.outer' ? 'wall:' + a[2].id + (a[2].lowered ? ' front' : '') : label)
      return f(...a)
    })
  const cv = { scene: recordingCanvas(), back: recordingCanvas(), front: recordingCanvas() }
  cv.scene.clientWidth = S.LW
  const o = runScene(Office, cv, clock, { ...sceneOptions({ agents: 0, sleigh: false }, S.LW, S.LH), steps: 4,
    flyNow: () => {} })
  const outside = [...new Set(calls.splice(0))]
  o.building = true
  o.draw(1)
  const lights = ShellPaint.plan(built).floor.lights.map(l => !!l.lowered)
  parentPort.postMessage({ outside, building: [...new Set(calls)], lights,
    look: o.look.extras.has('tree.big'), windows: OI.WINDOWS.map(w => w.id + (w.lowered ? ' front' : '')),
    walls: OI.WALLS.filter(w => w.lowered).map(w => w.id) })
}

if (!isMainThread && workerData?.cut) {
  const at = '2026-07-20T12:00:00'
  const clock = clockShim(globalThis, startOf(at, 4))
  Math.random = mulberry32(1)
  loadPage()
  const { LayoutBuild } = loadWeb('layout-build')
  const { BuildArt } = loadWeb('build-art')
  const S = loadWeb('office-scene')
  const Office = loadWeb('office').ClaudeOffice
  // BuildArt's calls as ShellPaint makes them (each piece's picture is recorded once, then replayed)
  const seen = []
  for (const k of ['wallRun', 'sill', 'window', 'door']) {
    const f = BuildArt[k]
    BuildArt[k] = (...a) => {
      seen.push(k === 'wallRun' ? `wallRun ${a[2]} ${a[4]}` : `${k} ${a[2]}`)
      return f(...a)
    }
  }
  S.adopt(LayoutBuild.build(room(), { own: true }).legacy)
  const cv = { scene: recordingCanvas(), back: recordingCanvas(), front: recordingCanvas() }
  cv.scene.clientWidth = S.LW
  const o = runScene(Office, cv, clock, { ...sceneOptions({ agents: 0, sleigh: false }, S.LW, S.LH), steps: 4,
    flyNow: () => {} })
  const outside = seen.splice(0)
  o.building = true
  o.draw(1)
  parentPort.postMessage({ outside, building: seen.splice(0) })
}

if (isMainThread) {
  const { LayoutBuild } = loadWeb('layout-build')
  const { LayoutDefault } = loadWeb('layout-default')
  const { ShellCut } = loadWeb('shell-paint-cut')

  test('the front walls: every strip on a south or east outer edge, no other; the default office has none', () => {
    const b = LayoutBuild.build(room(), { own: true })
    const fronts = ShellCut.fronts(b)
    assert.ok(fronts.size >= 4, 'the south wall and the east one, cut at their doors')
    for (const s of b.shell.strips)
      assert.equal(fronts.has(s), (s.side === 'n' && s.y === 8) || (s.side === 'w' && s.x === 12), s.key)
    assert.equal(ShellCut.fronts(LayoutBuild.build(LayoutDefault.make())).size, 0)
  })

  test('outside Build mode they draw low, the doors as sills, the front window not; in Build mode whole', async () => {
    const r = await new Promise((resolve, reject) => {
      const w = new Worker(new URL(import.meta.url), { workerData: { cut: true } })
      w.once('message', resolve)
      w.once('error', reject)
    })
    // outside: the brick front's low runs, the white front's low runs; both doors' sills; the back window only
    assert.ok(r.outside.some(c => c.startsWith('wallRun 12,') && c.endsWith(' low')), r.outside.join())
    assert.ok(r.outside.some(c => /^wallRun \d+,8,n low$/.test(c)), r.outside.join())
    assert.deepEqual(r.outside.filter(c => c.startsWith('sill')).sort(), ['sill 12,4,w', 'sill 7,8,n'])
    assert.deepEqual(r.outside.filter(c => c.startsWith('door ')), [])
    assert.deepEqual(r.outside.filter(c => c.startsWith('window')), ['window 5,2,n'])
    assert.deepEqual(r.outside.filter(c => / wall$/.test(c)), [], 'no whole front wall')
    // building: the brick wall whole, both doors, the front window; nothing low, no sill
    assert.ok(r.building.some(c => c.startsWith('wallRun 12,') && c.endsWith(' wall')), r.building.join())
    assert.deepEqual(r.building.filter(c => c.startsWith('door')).sort(), ['door 12,4,w', 'door 7,8,n'])
    assert.deepEqual(r.building.filter(c => c.startsWith('window')), ['window 8,8,n'])
    assert.deepEqual(r.building.filter(c => / low$/.test(c) || c.startsWith('sill')), [])
  })

  test('22 Dec: no garland or window star on a cut wall outside Build mode, nor its window\'s light; all in Build mode',
    async () => {
      const r = await new Promise((resolve, reject) => {
        const w = new Worker(new URL(import.meta.url), { workerData: { xmas: true } })
        w.once('message', resolve)
        w.once('error', reject)
      })
      assert.ok(r.look, 'the Christmas look')
      assert.deepEqual(r.windows.sort(), ['window.0 front', 'window.1'])
      assert.ok(r.walls.length >= 2, 'the south and east lines are front: ' + r.walls)
      assert.deepEqual(r.lights.sort(), [false, true, true], 'the wide and the small front windows\' lights')
      // outside: the back walls' garlands and the back window's star; nothing on a front wall or window
      assert.ok(r.outside.some(c => c.startsWith('wall:') && !c.endsWith(' front')), r.outside.join())
      assert.ok(r.outside.includes('window:window.1'), r.outside.join())
      assert.deepEqual(r.outside.filter(c => c.endsWith(' front')), [])
      // Build mode: the walls whole, dressed
      assert.ok(r.building.some(c => c.startsWith('wall:') && c.endsWith(' front')), r.building.join())
      assert.ok(r.building.includes('window:window.0 front'), r.building.join())
    })
}
