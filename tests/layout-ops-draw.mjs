// The scene drawn with a given layout document built and adopted, in a worker of its own (recordScene runs one scene
// per process): a December noon, so the holiday trees wear the holiday's look (tests/layout-ops.test.mjs).
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { loadWeb } from './web.mjs'
import { recordScene } from './scene-oplog.mjs'

const SCENE = { at: '2026-12-20T12:00:00', agents: 0, seed: 1, sleigh: false }

export const drawn = doc =>
  new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { opsDoc: doc } })
    w.once('message', resolve)
    w.once('error', reject)
  })

if (!isMainThread && workerData?.opsDoc) {
  const afterLoad = () => {
    const { LayoutBuild } = loadWeb('layout-build')
    loadWeb('office-scene').adopt(LayoutBuild.build(workerData.opsDoc).legacy)
  }
  parentPort.postMessage(recordScene(SCENE, { afterLoad, steps: 4 }))
}
