// The worker thread of lib/layout-check.js: the page's own build and rules (web/layout-build.js, web/layout-rules.js)
// on one document per message, { id, doc } -> { id, issues } | { id, error }. Messages sent before the modules are
// loaded wait on the port until the listener is set.
import { parentPort } from 'node:worker_threads'
import { LayoutBuild } from '../web/layout-build.js'
import { LayoutRules } from '../web/layout-rules.js'

parentPort.on('message', ({ id, doc }) => {
  try {
    const built = LayoutBuild.build(doc, { events: [], own: true })
    parentPort.postMessage({ id, issues: LayoutRules.check(doc, built, { before: null }) })
  } catch (e) {
    parentPort.postMessage({ id, error: (e && e.message) || String(e) })
  }
})
