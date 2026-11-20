import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { SCENES, sceneName, recordScene } from './scene-oplog.mjs'
import { loadWeb } from './web.mjs'

// The shell's two painters side by side (GĐ3 Task 6): the scenes of tests/scene-oplog.mjs (6 moments × 0 and 16
// simulated agents) drawn once with today's painter (office.shellPaint 'old': web/office-draw-walls.js and
// web/office-draw-floor.js) and once with ShellPaint ('new': web/shell-paint.js, web/shell-paint-floor.js, reading
// built.shell and the hung items), call for call. The calls are cut into units by the walk's nodes (each wall strip,
// rim and item: 'n:<node id>'), the floor ('floor') and the actors, so a difference names the strip it is on. Every
// unit that differs must be listed in tests/fixtures/shell-ab-diff.json ({ scene: '*' | name, unit, reason, seen: what
// was looked at in the image }); the list is meant to stay empty.
const ALLOWED = JSON.parse(readFileSync(new URL('./fixtures/shell-ab-diff.json', import.meta.url), 'utf8'))

// One scene's calls, cut into units: { units: [{ label, calls }], used: how many times ShellPaint drew a strip and a
// floor (none with 'old', some with 'new': the flag reaches it).
function units(scene, which) {
  const out = [],
    used = { strip: 0, floor: 0 }
  let cur = null
  const mark = label => {
    out.push((cur = { label, calls: [] }))
    return cur
  }
  const tap = {
    put: s => (cur || mark('pre')).calls.push(s),
    wipe: () => {
      out.length = 0
      cur = null
    },
  }
  recordScene(scene, {
    tap,
    afterLoad() {
      const { ClaudeOffice } = loadWeb('office')
      const { BuildOrder } = loadWeb('build-order')
      const P = ClaudeOffice.prototype
      P.shellPaint = which
      const { ShellPaint } = loadWeb('shell-paint')
      for (const k of ['strip', 'floor']) {
        const f = ShellPaint[k]
        ShellPaint[k] = (...a) => (used[k]++, f(...a))
      }
      const floor = P.drawFloor
      P.drawFloor = function (...a) {
        if (!a[1]) mark('floor')
        return floor.apply(this, a)
      }
      const ends = P.drawWallEnds
      P.drawWallEnds = function (...a) {
        mark('n:wall:ends')
        const r = ends.apply(this, a)
        mark('flat')
        return r
      }
      const walk = BuildOrder.walk
      BuildOrder.walk = (draw, actors, n, drawNode, drawActor) =>
        walk(
          draw,
          actors,
          n,
          (nd, i) => {
            mark('n:' + nd.id)
            drawNode(nd, i)
          },
          a => {
            mark('a:' + a.kind)
            drawActor(a)
          },
        )
    },
  })
  return { units: out, used }
}

// The units of the two drawings that differ: [{ unit, at, old, new }] (at the first call that differs in it).
export function differ(a, b) {
  const out = []
  const n = Math.max(a.length, b.length)
  for (let k = 0; k < n; k++) {
    const u = a[k], v = b[k]
    if (!u || !v || u.label !== v.label) {
      out.push({ unit: (u || v).label, at: -1, old: u ? u.label : null, new: v ? v.label : null })
      break // the units no longer line up
    }
    const m = Math.max(u.calls.length, v.calls.length)
    for (let i = 0; i < m; i++)
      if (u.calls[i] !== v.calls[i]) {
        out.push({ unit: u.label, at: i, old: u.calls[i] ?? null, new: v.calls[i] ?? null, n: [u.calls.length, v.calls.length] })
        break
      }
  }
  return out
}

function inWorker(scene) {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { ab: scene } })
    let done = false
    w.once('message', r => { done = true; resolve(r) })
    w.once('error', e => { done = true; reject(e) })
    w.once('exit', code => done || reject(new Error(`the worker for ${scene.at} exited (${code}) with no result`)))
  })
}

if (!isMainThread && workerData?.ab) {
  // one drawing per process (recordScene loads the page once), so the 'old' one here and the 'new' one in a second
  // worker; each sends back its units
  const { scene, which } = workerData.ab
  parentPort.postMessage(units(scene, which))
} else if (isMainThread) {
  const got = {}
  const jobs = SCENES.flatMap(s => ['old', 'new'].map(which => ({ scene: s, which })))
  await Promise.all([1, 2, 3, 4].map(async () => {
    for (let j; (j = jobs.shift());) (got[sceneName(j.scene)] ??= {})[j.which] = await inWorker(j)
  }))
  for (const s of SCENES) {
    const name = sceneName(s)
    test(`${name}: ShellPaint draws what today's painter draws, call for call`, () => {
      const { old: a, new: b } = got[name]
      const old = a.units, now = b.units
      assert.deepEqual(a.used, { strip: 0, floor: 0 }, "'old' never reaches ShellPaint")
      assert.ok(b.used.strip > 0 && b.used.floor > 0, "'new' draws with ShellPaint")
      assert.ok(old.some(u => u.label === 'floor') && old.some(u => u.label.startsWith('n:wall:')), 'units cut')
      const left = differ(old, now).filter(
        d => !ALLOWED.some(r => (r.scene === '*' || r.scene === name) && r.unit === d.unit),
      )
      assert.deepEqual(left, [])
    })
  }
  test('every allowed difference says its strip, why and what was seen in the image', () => {
    assert.ok(Array.isArray(ALLOWED))
    for (const r of ALLOWED) for (const k of ['scene', 'unit', 'reason', 'seen']) assert.ok(r[k], `${r.unit}: ${k}`)
  })
}
