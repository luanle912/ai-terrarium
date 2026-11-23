// The canvas calls of one frame of the scene with a layout document adopted (tests/heavy-layout.test.mjs: the heavy
// layout is heavy per frame), in a worker of its own (recordScene runs one scene per process). The document is built
// as the user's own (as __office.useLayout does), with the Christmas event in December.
//   node tests/heavy-calls.mjs   prints the calls per frame of the default, heavy(), town('s') and town('l') (GĐ4a
//                                Task 4), terrain('s') and terrain('l') (GĐ4b Task 8) at a July and a December noon,
//                                0 and 16 agents
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { fileURLToPath } from 'node:url'
import { loadWeb } from './web.mjs'
import { recordScene } from './scene-oplog.mjs'

export const MOMENTS = ['2026-07-20T12:00:00', '2026-12-20T12:00:00']

export const calls = (doc, at, agents) =>
  new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { callsDoc: doc, at, agents } })
    w.once('message', resolve)
    w.once('error', reject)
  })

if (!isMainThread && workerData?.callsDoc) {
  const { callsDoc: doc, at, agents } = workerData
  const afterLoad = () => {
    const { LayoutBuild } = loadWeb('layout-build')
    const events = at.slice(5, 7) === '12' ? ['christmas'] : []
    loadWeb('office-scene').adopt(LayoutBuild.build(doc, { events, own: true }).legacy)
  }
  parentPort.postMessage(recordScene({ at, agents, seed: 1, sleigh: false }, { afterLoad, steps: 40 }).count)
}

if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) {
  const { heavy } = await import('../tools/fixtures/heavy-layout.js')
  const { town } = await import('../tools/fixtures/town-layout.js')
  const { LayoutDefault } = loadWeb('layout-default')
  const docs = [['default', LayoutDefault.make()], ['heavy', heavy()]]
  docs.push(["town('s')", town('s')], ["town('l')", town('l')])
  // GĐ4b Task 8: the scenery at the size's caps (four lakes on the large island)
  const { terrain } = await import('../tools/fixtures/terrain-layout.js')
  docs.push(["terrain('s')", terrain('s')], ["terrain('l')", terrain('l')])
  for (const [name, doc] of docs)
    for (const at of MOMENTS)
      for (const agents of [0, 16]) console.log(name, at.slice(5, 13), agents, await calls(doc, at, agents))
}
