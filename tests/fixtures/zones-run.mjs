// People by zone, project and door (tests/agents-zones.test.mjs; web/office-zones.js), in a process of its own
// (tests/scene-oplog.mjs recordScene: one scene per process). `node tests/fixtures/zones-run.mjs '<{ scene, kase }>'`:
// the case's layout is adopted before the office is made (afterLoad); at step AT the case does what it tests and
// writes what it saw to `out`; the scene then runs on to its last step and is drawn once (a throw fails the run).
import { recordScene } from '../scene-oplog.mjs'
import { loadWeb } from '../web.mjs'
import { town } from '../../tools/fixtures/town-layout.js'

export const AT = 100
const { scene, kase } = JSON.parse(process.argv[2])
const out = {}
const later = new Map()
const S = () => loadWeb('office-scene')
const SL = () => loadWeb('scene-layout').SceneLayout
const use = doc => S().adopt(SL().use(doc, true).legacy)
// people come in by the door (entryFor), the way the hub's islands keep (GĐ5 Q7, web/office-arrive.js): what these
// cases test; the arrivals elsewhere are tests/arrive.test.mjs's
const door = o => (o.arriveStyle = () => 'door')
const busy = a => Object.assign(a, { until: Infinity, target: null, status: 'working' })
const noDesks = () => {
  const doc = loadWeb('layout-default').LayoutDefault.make()
  doc.items = doc.items.filter(it => it.d !== 'desk')
  return doc
}
// what someone holds, and the zone of their desk (built.desks)
const held = (o, a) => {
  const B = SL().built(), k = o.deskIx(a)
  return { id: a.id, dept: a.dept, desk: a.desk, deskId: a.deskId, zone: k >= 0 ? B.desks[k].zone : -1, x: a.x, y: a.y,
    parent: a.parent }
}

const CASES = {
  // the town: 24 people of three projects come in one by one (p1 ten, p2 and p3 seven each), in turns
  town: {
    // (and a zone sign in A's west zone, project p1, besides those on the lawn)
    before: () => use({ ...town(), items: [...town().items, { id: 'sign.A1', d: 'sign.zone', x: 15, y: -7 }] }),
    at(o) {
      door(o)
      const B = SL().built()
      out.doors = B.shell.doors.map(d => ({ id: d.id, inner: d.inner, pt: d.pt, bld: d.bld }))
      out.entries = [...B.entries]
      out.zones = B.zones.filter(z => z.work).map(z => ({ i: z.i, project: z.project, bld: z.bld }))
      const order = [...Array(7).keys()].flatMap(() => ['p1', 'p2', 'p3']).concat(['p1', 'p1', 'p1'])
      out.people = order.map(dk => {
        const a = o.addAgent({ deptKey: dk }), was = held(o, a)
        // the first route, worked out as the frame does (no time passing: nobody moves)
        o.updateAgent(a, 0)
        // (the seat's cell, its chair row's first, turned with the desk: 4-dir rotation spec §1's Rot.cell, a legacy
        // f: 1 being r = 3, §2: B's stem desks)
        const d = B.desks[o.deskIx(a)], { bfs } = loadWeb('office-util'), { Rot } = loadWeb('rot'),
          desk = loadWeb('catalog').Catalog.get('desk'),
          cell = Rot.cell(desk.size[0], desk.size[1], Rot.of(d, desk), 0, 1), seat = [d.gx + cell[0], d.gy + cell[1]]
        return { ...was, bld: B.shell.bld[B.grid.idx(seat[0], seat[1])], goal: a.goalKey, route: a.path,
          // the route from the inner cell of the door they came in by, as the frame paths (its cells' middles)
          fromInner: bfs(o.entryFor(a).tile, seat).map(p => [p[0] + 0.5, p[1] + 0.5]) }
      })
      out.owners = [...o.colOwners()]
      // one leaves: out by the door nearest to them (just in by it: the one they came in by)
      const p2 = o.agents.find(a => a.dept === 'p2')
      o.leave(p2)
      p2.fateGoal = null
      out.exit = { id: p2.id, goal: o.goalFor(p2) }
    },
  },
  // the town without A's and B's doors: A's people come up its stairs, B's (no stairs) from the island's way in
  nodoor: {
    before: () => use({ ...town(), items: town().items.filter(it => it.id !== 'door.A' && it.id !== 'door.B') }),
    at(o) {
      door(o)
      const B = SL().built()
      out.entries = [...B.entries]
      out.landing = B.landing
      out.people = ['p1', 'p2', 'p3'].map(dk => ({ ...held(o, o.addAgent({ deptKey: dk })) }))
    },
  },
  // the default: everyone, sub-agents too, comes in by the EXIT door as in GĐ2
  default: {
    at(o) {
      door(o)
      const B = SL().built()
      out.entries = [...B.entries]
      out.door = S().DOOR
      out.desks = B.desks.length
      for (let i = 0; i < 20; i++) o.addAgent({})
      const first = o.agents.find(a => !a.parent)
      out.sub = held(o, o.addAgent({ parent: first }))
      out.people = o.agents.map(a => held(o, a))
      out.entryFor = B.desks.map((d, k) => o.entryFor({ deskId: d.id, desk: k }))
    },
  },
  // building: desk.3 taken out of the draft while its owner sits there, desk.5's owner asleep at it (C15)
  build: {
    at(o) {
      const { LayoutBuild } = loadWeb('layout-build'), { OfficeDecor } = loadWeb('office-decor')
      const own = o.agents.filter(a => !a.parent)
      const at = id => own.find(a => a.deskId === id)
      const sitter = at('desk.3'), sleeper = at('desk.5'), next = at('desk.4')
      busy(sitter)
      const d5 = S().DESKS[5]
      Object.assign(busy(sleeper), { status: 'idle', sleeping: true, seated: false, x: d5.gx + 0.75, y: d5.gy + 0.62 })
      out.setup = { sitter: sitter.id, sleeper: sleeper.id, next: next.id, d5: [d5.gx, d5.gy] }
      const doc = structuredClone(SL().doc())
      doc.items = doc.items.filter(it => it.id !== 'desk.3')
      const b = SL().preview(LayoutBuild.build(doc, { own: true }), doc)
      S().adopt(b.legacy)
      o.building = true
      // what the frame draws at the desks: each workstation's owner, each sleeper's bed
      out.stations = []
      out.sleepers = []
      const ws = OfficeDecor.deskWorkstation
      OfficeDecor.deskWorkstation = (ctx, P, d, owner, ...rest) => {
        out.stations.push({ id: d.id, owner: owner ? owner.id : null })
        return ws(ctx, P, d, owner, ...rest)
      }
      const sl = o.drawSleeper
      o.drawSleeper = (G, a) => {
        const d = o.deskOf(a)
        out.sleepers.push({ id: a.id, at: d ? [d.gx, d.gy] : null })
        return sl.call(o, G, a)
      }
    },
  },
  // building on the town: a wall across A's west zone (14,-4,n x 7, a one-edge gap left: the gap rule) splits it;
  // the projects carried over the stroke are what the page paints (SceneLayout.paintOf: floor tint, zone signs),
  // colOwners and the issues read; one build
  carry: {
    before: () => use({ ...town(), items: [...town().items, { id: 'sign.A1', d: 'sign.zone', x: 15, y: -7 }] }),
    at(o) {
      const { LayoutBuild } = loadWeb('layout-build'), { LayoutRules } = loadWeb('layout-rules')
      const { zoneSignOf } = loadWeb('office-draw-paint')
      o.buildOpen(null, 1)
      const build = LayoutBuild.build
      let builds = 0
      LayoutBuild.build = (...args) => (builds++, build(...args))
      const edge = { e: '14,-4,n', side: 'n', x: 14, y: -4 }
      o.buildDo({ type: 'tool', tool: 'wall' })
      o.buildDo({ type: 'down', tile: { x: 14, y: -4, z: 8 }, edge })
      o.buildDo({ type: 'move', tile: { x: 20, y: -4, z: 8 }, edge: null })
      o.buildDo({ type: 'up' })
      LayoutBuild.build = build
      const s = o.edit, work = B => B.zones.filter(z => z.work).map(z => z.project ?? null)
      const fresh = LayoutBuild.build(s.draft, { own: true })
      const sign = { inst: { x: 15, y: -7, text: '' } }
      zoneSignOf(sign)
      out.carry = {
        ...{ builds, past: s.past.length, seeds: s.draft.zones, status: s.status },
        editor: work(s.built), painted: work(SL().paintOf(S().currentScene())), fresh: work(fresh),
        owners: [...o.colOwners()], sign: sign.inst.text,
        issues: s.issues.map(q => q.code + '|' + q.id).sort(),
        freshIssues: LayoutRules.check(s.draft, fresh).map(q => q.code + '|' + q.id).sort(),
      }
      o.buildStop()
    },
  },
  // 20 people with no desk stand and work; 600 frames on, standGoal has made nothing new (C17)
  stand: {
    before: () => use(noDesks()),
    at(o) {
      for (const a of o.agents) busy(a)
      later.set(AT + 1, () => {
        const sets = new Map(), goals = new Map(), sg = o.standGoal
        for (const a of o.agents) {
          let v = a.standKey
          sets.set(a.id, 0)
          Object.defineProperty(a, 'standKey', { get: () => v, set: x => (sets.set(a.id, sets.get(a.id) + 1), (v = x)),
            configurable: true, enumerable: true })
        }
        o.standGoal = (a, near) => {
          const g = sg.call(o, a, near)
          if (!goals.has(a.id)) goals.set(a.id, new Set())
          goals.get(a.id).add(g)
          return g
        }
        later.set(AT + 601, () => {
          out.people = o.agents.length
          out.sets = [...sets.values()]
          out.goals = [...goals.values()].map(s => s.size)
          out.calls = goals.size
          out.keys = o.agents.map(a => [a.standKey, a.standAt])
        })
      })
    },
  },
  // GĐ3 Task 15: people seated on the default, then the town adopted (a reload: the sessions came before the layout):
  // each takes a free desk in the zone the town gives their project, not the old scene's zone number
  readopt: {
    before: () => {},
    at(o) {
      const ppl = ['p3', 'p2', 'p1'].map(deptKey => o.addAgent({ deptKey, seated: true }))
      loadWeb('layout-sync').LayoutSync.start(o, { adopt: S().adopt, fetch: async () => null, warn: () => {} })
      // (the town's desks other ids than the default's: built in the editor, nobody keeps theirs)
      const t = town()
      loadWeb('layout-sync').LayoutSync.use(o, { ...t, items: t.items.map(it => ({ ...it, id: 'n.' + it.id })) }, 1)
      const B = SL().built()
      out.readopt = ppl.map(a => {
        const k = o.deskIx(a)
        return [a.dept, k >= 0 ? (B.zones[B.desks[k].zone]?.project ?? null) : null]
      })
    },
  },
  // Fix round 1 (I1): the default with p1, p2, p3 on its first three work zones, people seated in them; then the same
  // desks (ids kept) under rotated projects: each moves to a free desk of their own project's zone. With no free desk
  // there (the other desks taken out), each stays where they sit.
  rotate: {
    before: () => {},
    at(o) {
      const LS = loadWeb('layout-sync').LayoutSync, D = loadWeb('layout-default').LayoutDefault
      const seeds = [[0, 0], [11, 0], [0, 8]]
      const withZones = (doc, names) => ({ ...doc, zones: seeds.map((cell, i) => ({ cell, project: names[i] })) })
      LS.start(o, { adopt: S().adopt, fetch: async () => null, warn: () => {} })
      LS.use(o, withZones(D.make(), ['p1', 'p2', 'p3']), 1)
      const ppl = ['p1', 'p2', 'p3'].map(deptKey => o.addAgent({ deptKey, seated: true }))
      const where = () => ppl.map(a => {
        const B = SL().built(), k = o.deskIx(a)
        return [a.dept, k >= 0 ? (B.zones[B.desks[k].zone]?.project ?? null) : null, a.deskId]
      })
      out.rotateBefore = where()
      LS.use(o, withZones(D.make(), ['p2', 'p3', 'p1']), 2)
      out.rotate = where()
      // back to p1, p2, p3, then rotated again with only the three desks they hold: none free in their zones
      LS.use(o, withZones(D.make(), ['p1', 'p2', 'p3']), 3)
      out.backAgain = where()
      const held = new Set(ppl.map(a => a.deskId)), only = D.make()
      only.items = only.items.filter(it => it.d !== 'desk' || held.has(it.id))
      LS.use(o, withZones(only, ['p2', 'p3', 'p1']), 4)
      out.noFree = where()
      out.noFreeHeld = ppl.every(a => held.has(a.deskId))
    },
  },
  // US-39 (GĐ4a fix wave): a reload. The page seats the sessions of its first snapshot on the default before the
  // server's document comes (three p2 seated at the default's desks, a sub-agent beside the first); that document,
  // the default's desks (ids kept) with p2 on the south-west zone, is the first one adopted: everyone is seated again
  // by the zone rules at once (p2 in p2's zone, still seated, at their new desks; the sub-agent beside its parent),
  // not kept at desks picked on a scene that was never the user's. A later adopt keeps desks as before.
  reload: {
    before: () => {},
    at(o) {
      const LS = loadWeb('layout-sync').LayoutSync, D = loadWeb('layout-default').LayoutDefault
      const ppl = ['p2', 'p2', 'p2', 'p1'].map(deptKey => o.addAgent({ deptKey, seated: true }))
      const sub = o.addAgent({ parent: ppl[0] })
      const d0 = S().DESKS[ppl[0].desk]
      const key = 'sub' + ppl[0].id + '-0'
      Object.assign(sub, { x: d0.gx + 2.45, y: d0.gy + 0.55, moving: false, path: [], goalKey: key })
      const zoneOf = a => {
        const B = SL().built(), k = o.deskIx(a)
        return k >= 0 ? (B.zones[B.desks[k].zone]?.project ?? null) : null
      }
      out.reloadBefore = ppl.map(zoneOf)
      LS.start(o, { adopt: S().adopt, fetch: async () => null, warn: () => {} })
      // (what the page's first GET answering with a document sets: tests/layout-sync.test.mjs)
      o.layoutSync.fresh = true
      const doc = { ...D.make(), zones: [{ cell: [0, 8], project: 'p2' }] }
      LS.use(o, doc, 1)
      out.freshAfter = o.layoutSync.fresh
      out.reload = ppl.map(a => {
        const d = S().DESKS[a.desk]
        return { dept: a.dept, project: zoneOf(a), seated: a.seated, at: d ? [a.x - d.gx, a.y - d.gy] : null }
      })
      // (GĐ5 Q6: p2's zone has a fourth desk free, so the sub-agent sits at it, the one nearest its parent's)
      const sd = S().DESKS[sub.desk], g = o.goalFor(sub)
      out.reloadSub = { desk: sub.deskId === ppl[0].deskId, own: sub.subDesk, project: zoneOf(sub), seated: sub.seated,
        at: [sub.x - sd.gx, sub.y - sd.gy], goal: sub.goalKey, key: g.key }
      // G3: a later Done gives p1 the north-west zone: p1's sessions seated outside it move to a free desk there;
      // p2's stay where they sit
      const p2Desks = ppl.slice(0, 3).map(a => a.deskId)
      // (a work zone with no project that p1's session does not sit in already: since the fresh pass leaves no desk
      // held by a sub-agent's old id, p1 may have been seated in the north-west one)
      const B1 = SL().built(), mine = B1.desks[o.deskIx(ppl[3])]?.zone,
        z1 = B1.zones.find(z => z.work && z.project == null && z.i !== mine && z.desks.length)
      out.g3Zone = z1.i
      LS.use(o, { ...doc, zones: [...doc.zones, { cell: z1.seed, project: 'p1' }] }, 2)
      out.g3 = { p1: zoneOf(ppl[3]), p1Walks: !ppl[3].seated, p2Kept: ppl.slice(0, 3).map(a => a.deskId).join() ===
        p2Desks.join() }
    },
  },
  // fix-wave re-review m1: a reload with desks scarce. On the default a p2 session sits at a desk with a sub-agent
  // beside it; the first document keeps only that desk (its id). The sub-agent still carried its parent's old desk id
  // into the fresh pass, so freeDeskFor counted the one desk as taken and the parent stood; now the fresh pass clears
  // the sub-agents' desks too (they copy their parent's after), and the parent sits at it again
  reloadSub: {
    before: () => {},
    at(o) {
      const LS = loadWeb('layout-sync').LayoutSync, D = loadWeb('layout-default').LayoutDefault
      const parent = o.addAgent({ deptKey: 'p2', seated: true })
      // (GĐ5 Q6: the rest of the parent's zone taken, so the sub-agent stands beside it, holding its desk id)
      for (let i = 0; i < 3; i++) o.addAgent({ deptKey: 'p2', seated: true })
      const sub = o.addAgent({ parent })
      out.subWas = sub.deskId === parent.deskId && parent.deskId != null
      // standing beside its parent's desk (the first of its places), as the first snapshot puts it
      const d0 = S().DESKS[parent.desk]
      Object.assign(sub, { x: d0.gx + 2.45, y: d0.gy + 0.55, moving: false, path: [],
        goalKey: 'sub' + parent.id + '-0' })
      const keep = parent.deskId
      LS.start(o, { adopt: S().adopt, fetch: async () => null, warn: () => {} })
      o.layoutSync.fresh = true
      // the one desk kept, moved to where desk.9 stood (5, 9): the sub-agent must stand beside it at once, no walk
      const doc = D.make()
      doc.items = doc.items.filter(it => it.d !== 'desk' || it.id === keep)
      Object.assign(doc.items.find(it => it.id === keep), { x: 5, y: 9 })
      LS.use(o, doc, 1)
      const pd = S().DESKS[parent.desk], g = o.goalFor(sub)
      out.reloadSub = { kept: keep, parent: parent.deskId, desk: parent.desk, sub: sub.deskId, own: !!sub.subDesk,
        at: pd ? [sub.x - pd.gx, sub.y - pd.gy] : null, goal: sub.goalKey, key: g.key, path: sub.path.length }
    },
  },
  // colOwners and freeDeskFor with no work zone at all, then with five
  counts: {
    before: () => use(noDesks()),
    at(o) {
      out.none = { owners: [...o.colOwners()], free: o.freeDeskFor('acme-web') }
      const doc = loadWeb('layout-default').LayoutDefault.make()
      doc.items.push({ id: 'desk.x', d: 'desk', x: 8, y: 0 })
      loadWeb('layout-sync').LayoutSync.start(o, { adopt: S().adopt, fetch: async () => null, warn: () => {} })
      loadWeb('layout-sync').LayoutSync.use(o, doc, 1)
      out.work = SL().built().zones.filter(z => z.work).length
      for (let i = 0; i < 5; i++) o.addAgent({ seated: true })
      out.five = { owners: [...o.colOwners()], free: o.freeDeskFor('acme-web') }
    },
  },
}

const C = CASES[kase]
let office = null
const each = (i, o) => {
  office = o
  if (later.has(i)) later.get(i)(o)
  if (i === AT) C.at(o)
}
recordScene(scene, { afterLoad: C.before, each, steps: scene.steps || AT + 2 })
// the zone signs as the frame drew them (their painters' inst, made once per scene: web/office-draw-paint.js)
out.signs = office.walkState.S.own.flat().filter(e => e && e.o && e.o.inst && e.o.inst.id === 'sign.zone')
  .map(e => ({ x: e.o.inst.x, y: e.o.inst.y, text: e.o.inst.text, dk: e.o.inst.dk }))
process.stdout.write(JSON.stringify(out))
