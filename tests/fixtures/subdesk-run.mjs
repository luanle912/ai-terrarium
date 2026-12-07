// A sub-agent at the free desk nearest its parent's in the same zone (tests/subagent-desk.test.mjs; GĐ5 Q6, Q7;
// web/office-zones.js nearDeskFor), in a process of its own (tests/scene-oplog.mjs recordScene: one scene per process).
// `node tests/fixtures/subdesk-run.mjs '<{ kase }>'`: on the default (zone 0's desks 0..3: desk.0 (1, 1), desk.1
// (5, 1), desk.2 (1, 4), desk.3 (5, 4)), at step AT the case seats a parent at desk.3 and adds its sub-agents.
import { recordScene } from '../scene-oplog.mjs'
import { loadWeb } from '../web.mjs'

const AT = 20
const { kase } = JSON.parse(process.argv[2])
const out = {}
const warned = []
const S = () => loadWeb('office-scene')
const busy = a => Object.assign(a, { until: Infinity, target: null })
const held = (o, a) => ({ id: a.id, desk: a.desk, deskId: a.deskId, sub: !!a.subDesk, goal: a.goalKey,
  key: o.goalFor(a).key, seated: !!a.seated, x: a.x, y: a.y, standAt: a.standAt ?? null, gone: !!a.gone })
const frames = (o, n) => {
  for (let i = 0; i < n; i++) for (const a of o.agents) o.updateAgent(a, 0.05)
}
// someone of project dk seated at desk i of the current scene
function seatAt(o, dk, i) {
  const a = busy(o.addAgent({ seated: true, deptKey: dk })), d = S().DESKS[i]
  Object.assign(a, { desk: i, deskId: loadWeb('office-rebuilt').SceneKeys.deskId(i), seated: true, moving: false,
    path: [], goalKey: 'seat', x: d.gx + 1, y: d.gy + 1.45, status: 'working' })
  return a
}
const sub = (o, p) => Object.assign(busy(o.addAgent({ parent: p })), { status: 'working' })
// the document through LayoutSync (layoutAdopted), the default less the desks of `drop`
const sync = (o, rev, drop = []) => {
  const { LayoutSync } = loadWeb('layout-sync'), doc = loadWeb('layout-default').LayoutDefault.make()
  doc.items = doc.items.filter(it => !drop.includes(it.id))
  if (rev === 1) LayoutSync.start(o, { adopt: S().adopt, fetch: async () => null, warn: m => warned.push(m) })
  if (!LayoutSync.use(o, doc, rev)) throw new Error('not adopted: ' + warned.join('; '))
}

const CASES = {
  // desk.3's sub-agents: the nearest free desk of zone 0 each (desk.1, Manhattan 3; desk.2, 4; desk.0, 7), then none
  // left in the zone: beside its parent, though zone 1's desks are free; one leaves, its desk is free again
  near(o) {
    const p = seatAt(o, 'p1', 3)
    out.free = o.nearDeskFor(p)
    const s = []
    for (let i = 0; i < 4; i++) s.push(sub(o, p))
    out.subs = s.map(a => held(o, a))
    out.zone1 = o.freeDeskFor('p9')
    frames(o, 600)
    out.after = s.map(a => held(o, a))
    o.leave(s[1])
    for (let i = 0; i < 4000 && !s[1].gone && o.agents.includes(s[1]); i++) frames(o, 1)
    out.left = held(o, s[1])
    out.again = o.nearDeskFor(p)
  },
  // a parent with no desk (every desk taken): its sub-agent stands in its group
  standing(o) {
    for (let i = 0; i < 16; i++) seatAt(o, 'p' + (i % 3), i)
    const p = busy(o.addAgent({ seated: true, deptKey: 'p1' }))
    frames(o, 2)
    out.parentDesk = p.desk
    out.free = o.nearDeskFor(p)
    const s = sub(o, p)
    frames(o, 400)
    const { spots } = loadWeb('scene-layout').SceneLayout.groupsOf(S().currentScene())
    out.parent = { ix: p.standIx, group: spots.group[p.standIx] }
    out.sub = { ...held(o, s), ix: s.standIx, group: s.standIx >= 0 ? spots.group[s.standIx] : -1 }
  },
  // layoutAdopted: the sub-agent keeps its desk by its id; its desk taken away, it takes the next nearest; the zone's
  // other desks gone too, it stands beside its parent
  adopt(o) {
    sync(o, 1)
    const p = seatAt(o, 'p1', 3), s = sub(o, p)
    frames(o, 600)
    out.first = held(o, s)
    sync(o, 2, ['desk.0'])
    frames(o, 600)
    out.kept = held(o, s)
    out.parent = held(o, p)
    sync(o, 3, ['desk.0', 'desk.1'])
    frames(o, 600)
    out.next = held(o, s)
    sync(o, 4, ['desk.0', 'desk.1', 'desk.2'])
    frames(o, 600)
    out.beside = held(o, s)
    out.parentLast = held(o, p)
  },
  // an island of the world view (GĐ5 Q7): no desk of its own; beside its parent as today
  hub(o) {
    const { IslandScene } = loadWeb('island-scene')
    const isl = new IslandScene({ state: {} }, 'hub-1')
    const p = isl.addAgent({ live: { id: 's1', name: 'x', project: 'p1', status: 'working' } })
    const s = isl.addAgent({ parent: p, live: { id: 's2', name: 'y', parentId: 's1', status: 'working' } })
    out.parent = { desk: p.desk, deskId: p.deskId }
    out.free = isl.nearDeskFor(p)
    out.sub = { desk: s.desk, deskId: s.deskId, sub: !!s.subDesk, key: isl.goalFor(s).key }
    // and through the snapshot, as the hub sends it
    const isl2 = new IslandScene({ state: {} }, 'hub-2')
    isl2.syncLive({ sessions: [
      { id: 's1', name: 'x', project: 'p1', status: 'working' },
      { id: 's2', name: 'y', parentId: 's1', status: 'working' },
    ] })
    const [p2, s2] = ['s1', 's2'].map(id => isl2.agents.find(a => a.sid === id))
    out.snap = { parent: p2.deskId, sub: s2.deskId, subDesk: !!s2.subDesk, key: isl2.goalFor(s2).key }
  },
  // the page's live feed: a sub-agent of the first snapshot sits at its own desk at once; one that comes later walks
  live(o) {
    o.firstSnap = true
    o.syncLive({ sessions: [
      { id: 'L1', name: 'x', project: 'p1', status: 'working' },
      { id: 'L2', name: 'y', parentId: 'L1', status: 'working' },
    ] })
    const [p, s] = ['L1', 'L2'].map(id => o.agents.find(a => a.sid === id))
    out.parent = held(o, p)
    out.first = held(o, s)
    o.syncLive({ sessions: [
      { id: 'L1', name: 'x', project: 'p1', status: 'working' },
      { id: 'L2', name: 'y', parentId: 'L1', status: 'working' },
      { id: 'L3', name: 'z', parentId: 'L1', status: 'working' },
    ] })
    const s3 = o.agents.find(a => a.sid === 'L3')
    out.later = held(o, s3)
    out.firstAgain = held(o, s)
  },
}

const each = (i, o) => {
  if (i === AT) CASES[kase](o)
}
recordScene({ at: '2026-07-20T12:00:00', agents: 0, seed: 1, sleigh: false }, { each, steps: AT + 2 })
process.stdout.write(JSON.stringify(out))
