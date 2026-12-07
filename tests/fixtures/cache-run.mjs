// FW3 fix round (tests/fw3-layout-cache.test.mjs): the page (ClaudeOffice in node, as tests/office-build.test.mjs
// makes it, never mounted) with its layout cache, in a process of its own. `node tests/fixtures/cache-run.mjs
// '<{ kase }>'`:
//   build    review 4: Build's own GETs (enterBuild, buildTheirs) adopt a newer document and cache it
//   held     review 10: snapshots of the live feed while the page holds seat nobody; on release the newest seats once
//   unmount  review 8: the hold's timer is cleared as the page unmounts (no layoutReleased after)
import { loadWeb } from '../web.mjs'
import { loadPage, recordingCanvas } from '../scene-oplog.mjs'

const opts = JSON.parse(process.argv[2])
const out = {}
globalThis.requestAnimationFrame = f => setTimeout(() => f(0), 0)
globalThis.cancelAnimationFrame = id => clearTimeout(id)
loadPage()
const { ClaudeOffice } = loadWeb('office')
const { LayoutSync } = loadWeb('layout-sync')
const { LayoutDefault } = loadWeb('layout-default')
const scene = loadWeb('office-scene')
const tick = (ms = 0) => new Promise(r => setTimeout(r, ms))
const KEY = 'terrarium.layout.last'
const cache = new Map()
const store = { getItem: k => cache.get(k) ?? null, setItem: (k, v) => cache.set(k, String(v)), removeItem: k => cache.delete(k) }
const small = n => {
  const d = LayoutDefault.blank('s')
  d.floors.push({ x: 4, y: 4, n, st: 'wood-light', lv: 0 })
  return d
}
// a fake server: GET answers { rev, layout } (after `wait` ms when set), PUT/DELETE of the draft ok
const srv = { rev: 1, layout: small(3), wait: 0, gets: 0 }
const res = b => ({ ok: true, status: 200, json: async () => b })
const fetch = async (url, o = {}) => {
  const m = o.method || 'GET'
  if (m === 'GET' && url.endsWith('/prev')) return res(null)
  if (m === 'GET') {
    srv.gets++
    if (srv.wait) await tick(srv.wait)
    return res({ rev: srv.rev, layout: srv.layout })
  }
  if (url.endsWith('/draft')) return res({ ok: true, at: Date.now() })
  return res({ ok: true, rev: ++srv.rev })
}
let es = null
globalThis.EventSource = class {
  constructor(url) { this.url = url; es = this }
  close() { this.closed = true }
}
function office(dataSource = 'sim') {
  const o = new ClaudeOffice({})
  o.setState = (p, cb) => {
    Object.assign(o.state, typeof p === 'function' ? p(o.state, o.props) : p)
    if (cb) cb()
  }
  o.canvas = recordingCanvas()
  o.canvas.clientWidth = scene.LW
  o.backCanvas = recordingCanvas()
  o.frontCanvas = recordingCanvas()
  o.stageEl = { clientWidth: 1600, clientHeight: 1400, addEventListener() {}, removeEventListener() {} }
  o.wrapEl = { offsetLeft: 0, offsetTop: 60, offsetWidth: scene.LW, offsetHeight: scene.LH, style: {},
    appendChild() {}, removeChild() {} }
  Object.assign(o.state, { dataSource, agentCount: 0 })
  o.localBoot = true
  return o
}
const S = id => ({ id, status: 'working', cwd: '/w/' + id, name: id })
const cached = () => (cache.has(KEY) ? JSON.parse(cache.get(KEY)) : null)

const CASES = {
  async build() {
    const o = office()
    o.startSource()
    LayoutSync.start(o, { adopt: scene.adopt, fetch, storage: store, cache: store })
    o.canBuild = () => true
    out.before = cached()
    out.entered = await o.enterBuild()
    await tick()
    out.afterEnter = cached()
    // another tab's Done: rev 2, another island; this tab takes the server's (buildTheirs)
    srv.rev = 2
    srv.layout = small(2)
    await o.buildTheirs()
    await tick()
    out.afterTheirs = cached()
    out.want = [small(3), small(2)]
  },
  async held() {
    const o = office('live')
    LayoutSync.start(o, { adopt: scene.adopt, fetch, storage: store, cache: store })
    out.held = LayoutSync.boot(o)
    o.startSource()
    srv.wait = 60
    const send = snap => es.onmessage({ data: JSON.stringify(snap) })
    send({ layoutRev: 1, sessions: [S('A')] })
    send({ layoutRev: 1, sessions: [S('A'), S('B')] })
    out.during = o.agents.length
    out.heldDuring = o.layoutSync.held
    let seats = 0
    const sync = o.syncLive
    o.syncLive = function (snap) { seats++; return sync.call(this, snap) }
    await tick(120)
    out.heldAfter = o.layoutSync.held
    out.seats = seats
    out.after = o.agents.map(a => a.sid).sort()
    out.gets = srv.gets
  },
  async unmount() {
    const o = office()
    LayoutSync.start(o, { adopt: scene.adopt, fetch, storage: store, cache: store, holdMs: 30 })
    out.held = LayoutSync.boot(o)
    let released = 0
    o.layoutReleased = () => released++
    o.componentWillUnmount()
    await tick(80)
    out.released = released
  },
}
await CASES[opts.kase]()
process.stdout.write(JSON.stringify(out))
process.exit(0)
