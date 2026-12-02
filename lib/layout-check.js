'use strict'
// The rules a layout must keep, run for the server (lib/layout-store.js) off its event loop. The check is the page's
// own (web/layout-rules.js on web/layout-build.js's build of the document), but building a document takes 15-20 ms
// (the default and the heaviest alike; tests/layout-build-time.test.mjs allows 120 ms), too long to hold the event
// loop that streams every page's snapshot. So it runs in one worker thread (lib/layout-check-worker.mjs), started on
// the first check and kept; the server never builds a layout on its own thread.
//   createChecker({ timeoutMs }) -> { check(doc) -> Promise<Issue[]>, close() }
//     doc        a document LayoutSchema.clean has passed; built as the user's own (own: true) with no event on (an
//                event's piece is then hidden and its cells kept free: what the page refuses with the event on it
//                refuses off too), checked as loaded (before: null, so a target not reached is reach.lost, pending)
//     a build that throws is one issue { code: 'build.failed', cls: 'reject', args: { why } }: never stored
//     a check that takes over timeoutMs (5 s), or a worker that dies, rejects; the next check starts a new worker
//     the worker's heap is held to HEAP_MB (64 MB; a build takes a few): a document that would blow it up stops the
//     worker (ERR_WORKER_OUT_OF_MEMORY), never the server
//     its young generation to YOUNG_MB (16 MB): left to V8 it grows past 120 MB under a run of checks (the hub's 200
//     saves at setup: +175 MB RSS, over the hub's 400 MB), for no speed (a check is ~15 ms either way)
// While no check is waiting the worker is unref'd: it never keeps a process alive by itself.
const path = require('path')
const { Worker } = require('worker_threads')

const WORKER = path.join(__dirname, 'layout-check-worker.mjs')
const HEAP_MB = 64
const YOUNG_MB = 16

function createChecker({ timeoutMs = 5000 } = {}) {
  let worker = null, seq = 0
  const waiting = new Map()
  const failAll = err => {
    for (const w of waiting.values()) {
      clearTimeout(w.timer)
      w.reject(err)
    }
    waiting.clear()
  }
  const idle = () => { if (worker && !waiting.size) worker.unref() }
  function start() {
    const w = new Worker(WORKER,
      { resourceLimits: { maxOldGenerationSizeMb: HEAP_MB, maxYoungGenerationSizeMb: YOUNG_MB } })
    w.on('message', m => {
      const job = waiting.get(m && m.id)
      if (!job) return
      waiting.delete(m.id)
      clearTimeout(job.timer)
      if (m.error) job.resolve([{ code: 'build.failed', cls: 'reject', id: null, key: 'rules.build.failed',
        args: { why: String(m.error).slice(0, 200) } }])
      else job.resolve(m.issues)
      idle()
    })
    const gone = err => {
      if (worker !== w) return
      worker = null
      failAll(err)
    }
    w.on('error', gone)
    w.on('exit', code => gone(new Error(`layout checker stopped (${code})`)))
    return w
  }
  return {
    check(doc) {
      if (!worker) worker = start()
      worker.ref()
      const id = ++seq, w = worker
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          waiting.delete(id)
          reject(new Error('layout check timed out'))
          // a worker stuck on one document is stopped; the next check starts another
          if (worker === w) {
            worker = null
            failAll(new Error('layout checker restarted'))
            w.terminate()
          }
        }, timeoutMs)
        waiting.set(id, { resolve, reject, timer })
        w.postMessage({ id, doc })
      })
    },
    close() {
      const w = worker
      worker = null
      failAll(new Error('layout checker closed'))
      return w ? w.terminate() : Promise.resolve()
    },
  }
}

module.exports = { createChecker, HEAP_MB, YOUNG_MB }
