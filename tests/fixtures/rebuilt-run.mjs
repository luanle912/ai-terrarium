// People across a new layout (tests/agents-rebuilt.test.mjs), in a process of its own (tests/scene-oplog.mjs
// recordScene: one scene per process). `node tests/fixtures/rebuilt-run.mjs '<{ scene, kase }>'`: at step AT the case
// sets people where it wants them (everyone kept at what they do: until = Infinity) and adopts its layout through
// LayoutSync; `now` is what each holds right after, `after` once the scene has run AFTER more steps and been drawn.
import { recordScene } from '../scene-oplog.mjs'
import { loadWeb } from '../web.mjs'

export const AT = 100, AFTER = 400
const { scene, kase } = JSON.parse(process.argv[2])
let office = null, now = null, out = {}
// what a case does at later steps: step -> fn(office)
const later = new Map()
const warned = []
const S = () => loadWeb('office-scene')
const held = a => ({
  id: a.id, parent: a.parent, desk: a.desk, deskId: a.deskId, spotKey: a.spotKey, idleSpot: a.idleSpot,
  standAt: a.standAt ?? null, hold: a.hold ?? 0, goalKey: a.goalKey, seated: !!a.seated, sleeping: !!a.sleeping,
  moving: !!a.moving, leaving: !!a.leaving, why: a.leftWhy || null, x: a.x, y: a.y, status: a.status,
})
const busy = a => Object.assign(a, { until: Infinity, target: null })
function seat(a, i) {
  const d = S().DESKS[i]
  Object.assign(busy(a), { desk: i, deskId: 'desk.' + i, seated: true, sleeping: false, moving: false, path: [],
    goalKey: 'seat', x: d.gx + 1, y: d.gy + 1.45, status: 'working', idleSpot: null, spotKey: null, actNow: null,
    standAt: null })
}
function standing(a) {
  Object.assign(busy(a), { desk: -1, deskId: null, seated: false, sleeping: false, path: [], goalKey: null,
    status: 'working', idleSpot: null, spotKey: null, actNow: null, standAt: null })
}
function atSpot(a, key) {
  const { IDLE_SPOTS, currentScene } = S(), i = currentScene().spotKeys.indexOf(key), sp = IDLE_SPOTS[i]
  Object.assign(busy(a), { status: 'idle', idleSpot: i, spotKey: key, seated: false, sleeping: false, moving: false,
    path: [], goalKey: 'idle' + i, x: sp.pt[0], y: sp.pt[1], actNow: sp.act, idleT: 0, idleFor: 1e9 })
  return { key, tile: sp.tile, index: i }
}
const owners = o => o.agents.filter(a => !a.parent && !a.leaving)
const adopt = (o, edit) => {
  const { LayoutSync } = loadWeb('layout-sync'), { LayoutDefault } = loadWeb('layout-default')
  const doc = LayoutDefault.make()
  edit(doc)
  LayoutSync.start(o, { adopt: S().adopt, fetch: async () => null, warn: m => warned.push(m) })
  if (!LayoutSync.use(o, doc, 1)) throw new Error('the layout was not adopted: ' + warned.join('; '))
}
const noDesks = doc => (doc.items = doc.items.filter(it => it.d !== 'desk'))

// Each case: set up, adopt; whatever it returns goes out as `setup`.
const CASES = {
  // desk.3 removed while its owner sits there; `free` the desks nobody sits at (the rest seated in order)
  desk3(o, free) {
    const own = owners(o), desks = [...Array(16).keys()].filter(i => !free.includes(i))
    own.forEach((a, k) => (k < desks.length ? seat(a, desks[k]) : standing(a)))
    for (const a of o.agents) if (a.parent) Object.assign(busy(a), { desk: o.byId(a.parent).desk })
    const owner = own[desks.indexOf(3)].id
    adopt(o, doc => (doc.items = doc.items.filter(it => it.id !== 'desk.3')))
    return { owner }
  },
  'desk3-zone': o => CASES.desk3(o, [2, 15]),
  'desk3-any': o => CASES.desk3(o, [15]),
  'desk3-none': o => CASES.desk3(o, []),
  // every desk removed while all sit (20 people: four stood from the start)
  all(o) {
    out.standersBefore = owners(o).filter(a => a.desk < 0).length
    owners(o).forEach((a, k) => (k < 16 ? seat(a, k) : standing(a)))
    for (const a of o.agents) if (a.parent) busy(a)
    out.count = o.agents.length
    adopt(o, noDesks)
  },
  // desk.5 moved to (30, 20)
  move5(o) {
    owners(o).forEach((a, k) => seat(a, k))
    const owner = owners(o)[5].id
    adopt(o, doc => Object.assign(doc.items.find(it => it.id === 'desk.5'), { x: 30, y: 20 }))
    return { owner }
  },
  // the fridge and the kitchen island removed while three use them; one more at the bench
  spots(o) {
    const own = owners(o)
    own.forEach((a, k) => seat(a, k))
    const at = { [own[0].id]: atSpot(own[0], 'pantry.fridge#0'), [own[1].id]: atSpot(own[1], 'pantry.island#0'),
      [own[2].id]: atSpot(own[2], 'pantry.island#1'), [own[3].id]: atSpot(own[3], 'bench#0') }
    adopt(o, doc => (doc.items = doc.items.filter(it => it.id !== 'pantry.fridge' && it.id !== 'pantry.island')))
    return { at, gone: [own[0].id, own[1].id, own[2].id], kept: own[3].id }
  },
  // GĐ4b Task 6: the lake deleted (with what rides it: the pavilion, the falls, the fishing chair) while two bathe and
  // one fishes; one more at the bench
  nolake(o) {
    const { LayoutOps } = loadWeb('layout-ops'), own = owners(o)
    own.forEach((a, k) => seat(a, k))
    const at = { [own[0].id]: atSpot(own[0], 'lake#0'), [own[1].id]: atSpot(own[1], 'lake#1'),
      [own[2].id]: atSpot(own[2], 'fish#0'), [own[3].id]: atSpot(own[3], 'bench#0') }
    adopt(o, doc => (doc.items = LayoutOps.removeItems(doc, ['lake']).items))
    return { at, gone: [own[0].id, own[1].id, own[2].id], kept: own[3].id }
  },
  // a parent standing (every desk removed): its sub-agent stands beside it
  sub(o) {
    owners(o).forEach((a, k) => seat(a, k))
    const p = owners(o)[4]
    o.spawnSub(p)
    for (const a of o.agents) busy(a)
    const sub = o.byId(p.waitSub)
    adopt(o, noDesks)
    return { parent: p.id, sub: sub.id }
  },
  // someone standing on a cell a pot is put on
  pot(o) {
    owners(o).forEach((a, k) => seat(a, k))
    const a = owners(o)[6], c = S().currentScene().stand[100].tile
    Object.assign(busy(a), { status: 'idle', seated: false, path: [], x: c[0] + 0.5, y: c[1] + 0.5, goalKey: 'hold',
      hold: 1e9, idleSpot: null, spotKey: null })
    adopt(o, doc => doc.items.push({ id: 'pot.t', d: 'pot', x: c[0], y: c[1] }))
    return { who: a.id, cell: c }
  },
  // standers while the event comes and goes (its build, nobody's place on the big tree's trunk, adopted without
  // layoutAdopted); one put on a cell of its trunk. The document is the user's own (GĐ2 Task 7: the game places no
  // event piece in it), so it holds the big tree itself, hidden while the event is off.
  xmas(o) {
    const { LayoutDefault } = loadWeb('layout-default')
    adopt(o, doc => {
      noDesks(doc)
      doc.items.push(...LayoutDefault.eventItems('christmas').filter(it => it.d === 'event.big-tree'))
    })
    for (const a of o.agents) busy(a)
    const { EventLogic } = loadWeb('event-logic'), stand = S().currentScene().stand
    const TRUNK = EventLogic.treeTrunk({ x: EventLogic.TREE_ANCHOR[0], y: EventLogic.TREE_ANCHOR[1] })
    const T = stand.map(p => p.tile.join(',')).find(k => TRUNK.includes(k)), a = owners(o)[0]
    const [x, y] = T.split(',').map(Number)
    Object.assign(a, { standAt: T, x: x + 0.5, y: y + 0.5, path: [], moving: false, goalKey: 'stand:' + T,
      status: 'working' })
    const snap = name => {
      const L = S(), tree = new Set(TRUNK)
      out[name] = { event: !!o.eventNow(), places: L.currentScene().stand.length,
        who: o.agents.filter(b => !b.leaving).map(b => {
          const cell = Math.floor(b.x) + ',' + Math.floor(b.y)
          return { ...held(b), cell, blocked: L.BLOCK.has(cell), tree: tree.has(cell) }
        }) }
    }
    const choose = c => { o.eventChoice = c; o.computeMoment() }
    later.set(AT + 20, () => choose('on'))
    later.set(AT + 160, () => snap('on'))
    later.set(AT + 180, () => choose('off'))
    later.set(AT + 320, () => snap('off'))
    return { who: a.id, tree: T }
  },
  // B14: the wake branch of updateAgent with no desk
  wake(o) {
    const a = owners(o)[0]
    Object.assign(a, { desk: -1, deskId: null, sleeping: true, seated: false, status: 'working' })
    try {
      o.updateAgent(a, 0.05)
      return { threw: null, a: held(a) }
    } catch (e) {
      return { threw: String(e) }
    }
  },
}

const each = (i, o) => {
  office = o
  if (later.has(i)) later.get(i)(o)
  if (i !== AT) return
  out.setup = CASES[kase](o) || null
  now = o.agents.map(held)
  out.stand = S().currentScene().stand
  out.spotKeys = S().currentScene().spotKeys
  out.desks = S().DESKS
}
recordScene(scene, { each, steps: AT + 1 + AFTER })
process.stdout.write(JSON.stringify({ ...out, now, after: office.agents.map(held), warned }))
