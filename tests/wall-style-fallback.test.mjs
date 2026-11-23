// GĐ3 final fix I1: a full-height wall with no style, or one this page does not know, is drawn white (the look the kind
// has with no colour) where the shell is built, so the draw path never sees it: the frame is the same op for op as
// with 'white' written out, and people are drawn after the walls. And kept() (web/shell-paint.js) gives the wall
// band back when what it records throws.
import './page-env.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { loadWeb } from './web.mjs'
import { recordScene } from './scene-oplog.mjs'

const AT = '2026-07-20T12:00:00'
// the default with a brick run beside it (so a strip is recorded by kept()), and one full-height wall changed by `st`
const docWith = st => {
  const doc = loadWeb('layout-default').LayoutDefault.make({ events: [] })
  doc.walls.push({ e: '-20,-20,n', n: 4, k: 'wall', st: 'brick' })
  const w = doc.walls.find(e => e.k === 'wall' && e.st === 'white') || doc.walls.find(e => e.k === 'wall' && !e.st)
  if (st === undefined) delete w.st
  else w.st = st
  return doc
}

if (!isMainThread && workerData && workerData.wallFrame) {
  const { doc, thenThrow } = workerData.wallFrame
  const { SceneLayout } = loadWeb('scene-layout'),
    { ShellPaint } = loadWeb('shell-paint'),
    { BuildArt } = loadWeb('build-art'),
    { WALL_BAND } = loadWeb('decor-kit')
  let threw = null
  const afterLoad = () => loadWeb('office-scene').adopt(SceneLayout.use(doc, true).legacy)
  const steps = 6
  const each = (i, o) => {
    if (!thenThrow || i !== steps - 1) return
    const all = ShellPaint.plan(SceneLayout.built()).all
    for (const list of [all.lines, all.other, all.hung, all.doors]) for (const p of list) if (p.kept) p.kept = null
    BuildArt.wallRun = () => {
      throw new Error('boom')
    }
  }
  let r = null
  try {
    r = recordScene({ at: AT, agents: 3, seed: 1, sleigh: false }, { afterLoad, each, steps })
  } catch (e) {
    threw = String(e.message)
  }
  parentPort.postMessage({ hash: r && r.hash, count: r && r.count, threw, band: [WALL_BAND.xa, WALL_BAND.xb] })
}
const frameOf = (doc, thenThrow = false) =>
  new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { wallFrame: { doc, thenThrow } } })
    w.once('message', resolve)
    w.once('error', reject)
  })

if (isMainThread) {
  test('a wall with no style, or an unknown one, builds as white and paints the same frame', async () => {
    const { LayoutBuild } = loadWeb('layout-build')
    for (const st of [undefined, 'lava']) {
      const B = LayoutBuild.build(docWith(st), { own: true })
      assert.ok(
        B.shell.strips.every(s => s.k !== 'wall' || ['white', 'brick'].includes(s.st)),
        `${st}: every wall strip has a known style`,
      )
    }
    const white = await frameOf(docWith('white'))
    assert.equal(white.threw, null)
    assert.ok(white.count > 1000, 'a frame with people was drawn')
    for (const st of [undefined, 'lava']) {
      const got = await frameOf(docWith(st))
      assert.equal(got.threw, null, `${st}: no throw`)
      assert.equal(got.count, white.count, `${st}: the same ops after the walls as with white`)
      assert.equal(got.hash, white.hash, `${st}: the same frame`)
    }
  })

  test('a throw while kept() records gives back the strip\'s own wall band, not the open one', async () => {
    const got = await frameOf(docWith('brick'), true)
    assert.equal(got.threw, 'boom', 'the recording did throw')
    // (the frame was cut short inside a strip: the band is that strip's, as kept() found it; open it would be ±Infinity)
    assert.ok(got.band.every(Number.isFinite), `the band ${got.band}`)
  })
}
