// People standing to work in groups (tests/stand-groups.test.mjs; web/office-rebuilt.js standGoal, web/build-stand.js,
// web/office-draw-stand.js), in a process of its own (tests/scene-oplog.mjs: one scene per process).
// `node tests/fixtures/stand-run.mjs '<{ kase, plant }>'`: blank('m') (no desk) is adopted before the office is made
// (the 'desk' case the default less its desks, through LayoutSync); at step AT the case adds people of the first
// snapshot (seated: true, so with no desk each stands at their place at once, GĐ5 Q3), does what it tests and writes
// what it saw. The allocation trap (kase 'alloc') runs its frames under the heap's sampling profiler, as
// tests/fixtures/arrive-run.mjs does.
import { Session } from 'node:inspector/promises'
import v8 from 'node:v8'
import { recordScene } from '../scene-oplog.mjs'
import { loadWeb } from '../web.mjs'
import { b3doc, tinyDoc, roomDoc } from './fw3-docs.mjs'

const opts = JSON.parse(process.argv[2])
const out = {}
const AT = 20
const S = () => loadWeb('office-scene')
const SL = () => loadWeb('scene-layout').SceneLayout
const D = () => loadWeb('layout-default').LayoutDefault
const BS = () => loadWeb('build-stand').BuildStand
const groupsNow = () => {
  const stand = S().currentScene().stand || SL().standOf(S().currentScene()),
    groups = BS().groups(stand)
  return { stand, groups, spots: BS().spots(stand, groups) }
}
const busy = a => Object.assign(a, { until: Infinity, target: null })
const add = (o, dept, status = 'working') => busy(Object.assign(o.addAgent({ seated: true, deptKey: dept }), { status }))
const who = (o, a) => {
  const { spots } = groupsNow()
  return { id: a.id, dept: a.dept, ix: a.standIx ?? -1, group: a.standIx >= 0 ? spots.group[a.standIx] : -1,
    goal: a.goalKey, x: a.x, y: a.y, dirFront: a.dirFront, front: a.standIx >= 0 ? !!spots.front[a.standIx] : null,
    standAt: a.standAt ?? null, desk: a.desk, pt: a.standGoal ? a.standGoal.pt : null }
}
const frames = (o, n) => {
  for (let i = 0; i < n; i++) for (const a of o.agents) o.updateAgent(a, 0.05)
}
// a canvas context that keeps each call with the fill it was made with
function logCtx() {
  const calls = []
  const ctx = { globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, calls }
  for (const k of ['save', 'restore', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'ellipse', 'arc', 'fill', 'stroke',
    'strokeRect', 'translate', 'scale', 'setLineDash'])
    ctx[k] = (...args) => calls.push({ name: k, fill: ctx.fillStyle, args })
  ctx.fillRect = (x, y, w, h) => calls.push({ name: 'fillRect', fill: ctx.fillStyle, x, y, w, h })
  return ctx
}
// the frame's G for a context, as web/office-draw.js makes it
function gOf(o, ctx, t = 0) {
  const { officeG } = loadWeb('office-util'), G = officeG(ctx, S().P, o.theme)
  Object.assign(G, { t, df: 1, look: o.look, cold: false })
  return G
}
const screenOf = a => {
  const [sx, sy] = S().PA(a.x, a.y)
  return [Math.round(sx), Math.round(sy)]
}

const CASES = {
  // five of p1, then five of p2
  ten(o) {
    for (let i = 0; i < 10; i++) add(o, i < 5 ? 'p1' : 'p2')
    frames(o, 4)
    out.people = o.agents.map(a => who(o, a))
    out.spots = { pt: groupsNow().spots.pt, front: [...groupsNow().spots.front] }
    out.held = [...o.standHeld]
  },
  // three stand; the second has a sub-agent
  sub(o) {
    const p = [add(o, 'p1'), add(o, 'p1'), add(o, 'p2')]
    const s = busy(o.addAgent({ parent: p[1] }))
    frames(o, 400)
    out.parent = who(o, p[1])
    out.sub = who(o, s)
  },
  // seven stand (a group of four full, three in the next); the second leaves; one more comes
  leave(o) {
    const p = []
    for (let i = 0; i < 7; i++) p.push(add(o, 'p' + (i % 3)))
    frames(o, 2)
    out.before = o.agents.map(a => who(o, a))
    out.left = who(o, p[1])
    o.leave(p[1])
    out.freed = o.standHeld[out.left.ix]
    const n = add(o, 'p9')
    frames(o, 2)
    out.next = who(o, n)
    out.after = o.agents.filter(a => !a.leaving).map(a => who(o, a))
  },
  // the hub's islands: no groups
  hub(o) {
    o.hubIsland = true
    for (let i = 0; i < 5; i++) add(o, 'p' + (i % 2))
    frames(o, 2)
    const drawn = new Map(), ds = o.drawStander
    o.drawStander = function (G, a, ...r) {
      drawn.set(a.id, 'stander')
      return ds.call(this, G, a, ...r)
    }
    const G = gOf(o, logCtx())
    out.people = o.agents.map(a => (o.drawPerson(G, a), { ...who(o, a), drawn: drawn.get(a.id) || 'person' }))
    out.stand = groupsNow().stand
  },
  // the hub (Q7, as before GĐ5): a sub-agent beside its standing parent, by the nearest free place to the parent's
  hubSub(o) {
    o.hubIsland = true
    const p = []
    for (let i = 0; i < 6; i++) p.push(add(o, 'p' + (i % 2)))
    frames(o, 2)
    const s = busy(o.addAgent({ parent: p[2] }))
    frames(o, 400)
    out.parent = who(o, p[2])
    out.sub = who(o, s)
    out.others = o.agents.filter(a => a !== s).map(a => a.standAt)
    out.stand = groupsNow().stand
  },
  // the hub: someone whose cell another before them holds now takes the free place nearest the cell they had
  hubLost(o) {
    o.hubIsland = true
    const p = []
    for (let i = 0; i < 6; i++) p.push(add(o, 'p' + (i % 2)))
    frames(o, 2)
    const a = p[3], b = p[5], had = a.standIx
    // b holds a's place now (as one before a in the list would keep it); b's own is let go of
    out.firstFree = b.standIx
    o.standHeld[b.standIx] = 0
    o.standHeld[had] = b.id
    b.standIx = had
    o.standGoal(a)
    out.had = groupsNow().stand[had].tile
    out.now = who(o, a)
    out.held = [...o.standHeld].slice(0, groupsNow().stand.length)
    out.ids = o.agents.map(x => x.id)
    out.stand = groupsNow().stand
  },
  // a live sub-agent listed before its parent stands; the parent comes with a desk: the sub-agent takes it and lets go
  // of its place to stand (web/office-agents.js syncLive)
  liveSub(o) {
    o.firstSnap = true
    const S1 = [{ id: 'x', status: 'working', cwd: '/tmp/a' }, { id: 'kid', parentId: 'dad', status: 'working',
      cwd: '/tmp/a' }]
    o.syncLive({ sessions: S1 })
    const kid = o.agents.find(a => a.sid === 'kid'), x = o.agents.find(a => a.sid === 'x')
    frames(o, 2)
    out.before = who(o, kid)
    out.heldBefore = o.standHeld.indexOf(kid.id)
    x.gone = true
    o.syncLive({ sessions: [{ id: 'dad', status: 'working', cwd: '/tmp/a' }, S1[1]] })
    const dad = o.agents.find(a => a.sid === 'dad')
    out.dad = { desk: dad.desk }
    out.after = who(o, kid)
    out.heldAfter = o.standHeld.indexOf(kid.id)
  },
  // FW3 B4: n stand (opts.n) on opts.doc's island; where each stands (their cell), and the scene's doors and places
  many(o) {
    for (let i = 0; i < opts.n; i++) add(o, 'p' + (i % 4))
    frames(o, 400)
    const B = SL().built()
    out.people = o.agents.map(a => ({ ...who(o, a), moving: a.moving, path: a.path.length,
      bubbleGroup: o.standGroupOf ? o.standGroupOf(a) : null }))
    out.doors = B.shell.doors.map(d => [d.inner, d.outer])
    out.places = groupsNow().stand.map(p => p.tile)
    // a few frames more: the same goal object each frame (nothing made per frame)
    const g0 = o.agents.map(a => o.goalFor(a))
    frames(o, 3)
    out.same = o.agents.map((a, k) => o.goalFor(a) === g0[k])
  },
  // FW3 review 10: the bubbles the render draws (bubblesNow, office-render.js): four of one project stand in one group
  // and work ('speech': all would speak); then one asks for approval and another fails
  bubbles(o) {
    const p = [0, 1, 2, 3].map(() => add(o, 'p1'))
    frames(o, 400)
    const ids = () => o.bubblesNow(null, 'speech').map(b => b.a.id)
    out.groups = p.map(a => o.standGroupOf(a))
    out.first = ids()
    Object.assign(p[1], { status: 'permission' })
    Object.assign(p[2], { status: 'error' })
    out.urgent = ids()
    out.ids = p.map(a => a.id)
  },
  // FW3 fix round: placeBubbles (run by the frame) over four bubbles hung at one group (fake elements, 60 x 14 in the scene's units):
  // where each is put, and whether a second run (no new bubble) allocates its buffers again
  place(o) {
    const p = [0, 1, 2, 3].map(() => add(o, 'p1'))
    frames(o, 400)
    p[3].status = 'permission'
    const { LW, LH } = S()
    const parent = { getBoundingClientRect: () => ({ width: LW, height: LH }) }
    for (const a of p)
      o.bubbleEls[a.id] = { style: {}, offsetParent: parent, getBoundingClientRect: () => ({ width: 60, height: 14 }) }
    // (by the page's frame, which places them after it draws: FW3 review 12)
    o.frame(o.last + 50)
    const buf = o.bubbleBuf
    out.at = p.map(a => ({ id: a.id, head: o.headPos(a), left: o.bubbleEls[a.id].style.left,
      top: o.bubbleEls[a.id].style.top }))
    o.placeBubbles(10)
    out.sameBuf = o.bubbleBuf === buf
    out.LW = LW
    out.LH = LH
    for (const a of p) delete o.bubbleEls[a.id]
  },
  // FW3 review 11: bubblesNow hands BubbleLogic.quiet only the bubbles it draws. Two of one group at work; b turns
  // idle (it spoke last) and its line fades: a's is the group's bubble (handed every one shown, b would be the speaker
  // and a quiet: none drawn)
  hush(o) {
    let T = 0
    Object.defineProperty(globalThis, 'performance', { value: { now: () => T }, configurable: true })
    const ag = (id, status) => ({ id, status, tool: ['Edit', 'a.ts'], actNow: null, target: null, gone: false })
    const a = ag(1, 'working'), b = ag(2, 'working')
    const host = Object.assign(Object.create(Object.getPrototypeOf(o)), { agents: [a, b], bubbleMem: new Map(),
      hoverId: null, look: o.look, standGroupOf: () => 0, bubbleText: p => 'line ' + p.id })
    const now = () => host.bubblesNow(null, 'speech').map(x => [x.a.id, x.v])
    out.first = now()
    T = 1000
    b.status = 'idle'
    out.spoke = now()
    T = 600000
    out.later = now()
  },
  // the pose's calls, facing front and in, at work and in error (t = 0: the error's screen lit)
  pose(o) {
    const a = add(o, 'p1')
    frames(o, 2)
    const [sx, sy] = screenOf(a), pose = {}
    for (const front of [true, false]) {
      a.dirFront = front
      const p = (pose[front ? 'front' : 'back'] = {})
      for (const st of ['error', 'working']) {
        a.status = st
        const ctx = logCtx()
        o.drawStander(gOf(o, ctx), a, sx, sy)
        p[st] = ctx.calls.map(c => ({ name: c.name, fill: c.fill, w: c.w, h: c.h }))
      }
    }
    out.pose = pose
    // drawPerson hands them to drawStander at their place, not on the way there
    const ds = o.drawStander
    let seen = 'person'
    o.drawStander = function (...r) {
      seen = 'stander'
      return ds.apply(this, r)
    }
    a.status = 'working'
    o.drawPerson(gOf(o, logCtx()), a)
    out.standing = seen
    seen = 'person'
    Object.assign(a, { moving: true })
    o.drawPerson(gOf(o, logCtx()), a)
    out.walking = seen
    a.moving = false
  },
  // 32 stand, every status but idle; canvas calls per stander and frame
  calls(o) {
    const list = crowd(o)
    frames(o, 2)
    const ctx = logCtx(), G = gOf(o, ctx)
    let most = 0
    for (let f = 0; f < 40; f++) {
      G.t = f * 0.05
      for (const a of list) {
        ctx.calls.length = 0
        const [sx, sy] = screenOf(a)
        o.drawStander(G, a, sx, sy)
        most = Math.max(most, ctx.calls.length)
      }
    }
    out.standing = list.filter(a => o.standsAtWork(a)).length
    out.per = most
  },
}
const STATUSES = ['working', 'thinking', 'error', 'permission', 'done', 'waiting', 'talking']
function crowd(o) {
  const list = []
  for (let i = 0; i < 32; i++) list.push(add(o, 'p' + (i % 4), STATUSES[i % STATUSES.length]))
  return list
}

async function allocJob(o) {
  if (opts.hub) o.hubIsland = true
  const list = crowd(o)
  frames(o, 2)
  const { quietCanvas } = await import('../draw-cull.mjs')
  const ctx = quietCanvas().getContext('2d'), G = gOf(o, ctx)
  const at = list.map(screenOf)
  let t = 1
  const frame = () => {
    G.t = t += 0.05
    for (let i = 0; i < list.length; i++) {
      const a = list[i]
      o.goalFor(a)
      o.standGoal(a)
      // (the hub's search for a place: the nearest free one to a cell, what a sub-agent or one who lost theirs runs)
      if (opts.hub) o.standPick(o.standFor, a, list[(i + 1) % list.length])
      // (planted: the person's pixels made again each frame, which allocates in drawStander: the trap must see it)
      if (opts.plant && i === 0) a.standArt = null
      // (drawPerson, which works out the feet's point and hands a stander to drawStander: GĐ5 Task 14, its point
      // once PA's pair a frame; on the hub nobody stands at work, drawn as before GĐ5: the pose alone, as ever)
      if (opts.hub) o.drawStander(G, a, at[i][0], at[i][1])
      else o.drawPerson(G, a)
    }
  }
  for (let i = 0; i < 3000; i++) frame()
  const s = new Session()
  s.connect()
  await s.post('HeapProfiler.enable')
  await s.post('HeapProfiler.startSampling', { samplingInterval: 1, includeObjectsCollectedByMajorGC: true,
    includeObjectsCollectedByMinorGC: true })
  for (let i = 0; i < 600; i++) frame()
  const { profile } = await s.post('HeapProfiler.stopSampling')
  s.disconnect()
  const OWN = /\/web\/office-(rebuilt|goals|draw-stand|draw-people)\.js$/
  const where = new Map()
  const walk = (n, parent) => {
    const f = n.callFrame, own = OWN.test(f.url), mine = own || (!f.url && parent && OWN.test(parent.url))
    if (mine)
      where.set(n.id, f.url ? `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber + 1}`
        : `${f.functionName || '(anon)'} < ${parent.functionName} ${parent.url.split('/').pop()}:${parent.lineNumber + 1}`)
    for (const c of n.children) walk(c, f)
  }
  walk(profile.head, null)
  const sites = new Map()
  for (const { size, nodeId } of profile.samples) {
    const k = where.get(nodeId)
    // (a number the engine boxes, 16 bytes, is no array, object, closure or string)
    if (k && size > 16) sites.set(k, (sites.get(k) || 0) + 1)
  }
  out.standing = list.filter(a => o.standsAtWork(a)).length
  out.sites = [...sites]
}

let pending = null
const each = (i, o) => {
  if (i !== AT) return
  if (opts.kase === 'alloc') {
    v8.setFlagsFromString('--no-turbo-inlining')
    v8.setFlagsFromString('--no-maglev-inlining')
    pending = o
    return
  }
  if (opts.kase === 'desk') return deskCase(o)
  CASES[opts.kase](o)
}
// the default less its desks: six stand; one desk comes back (layoutAdopted)
function deskCase(o) {
  const { LayoutSync } = loadWeb('layout-sync'), warned = []
  LayoutSync.start(o, { adopt: S().adopt, fetch: async () => null, warn: m => warned.push(m) })
  // (the desk furthest down the floor: the places people take first, at its top, stay places)
  const doc = D().make(), desk = doc.items.filter(it => it.d === 'desk').sort((p, q) => q.y - p.y || q.x - p.x)[0]
  doc.items = doc.items.filter(it => it.d !== 'desk')
  if (!LayoutSync.use(o, doc, 1)) throw new Error('not adopted: ' + warned.join('; '))
  const p = []
  for (let i = 0; i < 6; i++) p.push(add(o, 'p' + (i % 2)))
  frames(o, 2)
  out.before = p.map(a => who(o, a))
  doc.items = [...doc.items, desk]
  if (!LayoutSync.use(o, doc, 2)) throw new Error('not adopted: ' + warned.join('; '))
  frames(o, 2)
  out.first = who(o, p[0])
  out.after = p.map(a => who(o, a))
  out.held = [...o.standHeld]
}
const afterLoad = () => {
  if (opts.kase === 'desk') return
  let doc = D().blank('m')
  if (opts.doc === 'b3') doc = b3doc()
  if (opts.doc === 'tiny') doc = tinyDoc()
  if (opts.doc === 'room') doc = roomDoc()
  // (a scene from elsewhere: the build sent through SceneWire, as a file or another machine hands it over; FW3
  // review 3)
  if (opts.foreign) {
    const { SceneWire } = loadWeb('scene-wire')
    return S().adopt(SceneWire.decode(SceneWire.encode(SL().use(doc, true).legacy)))
  }
  // (liveSub: the default with one desk)
  if (opts.kase === 'liveSub') {
    doc = D().make()
    const desks = doc.items.filter(it => it.d === 'desk')
    doc.items = doc.items.filter(it => it.d !== 'desk' || it === desks[0])
  }
  S().adopt(SL().use(doc, true).legacy)
}
recordScene({ at: '2026-07-20T12:00:00', agents: 0, seed: 1, sleigh: false }, { afterLoad, each, steps: AT + 2 })
if (pending) await allocJob(pending)
process.stdout.write(JSON.stringify(out))
