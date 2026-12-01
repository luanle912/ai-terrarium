// GĐ3 Task 12: the church stands all year as an item, and the event's pieces move. A user's document holding a church
// builds it in July as in December, bare outside Christmas (no light drawn, no wreath baked) and lit in it; its dogs
// keep off its roamOff wherever it stands (C9); the spot beside the big tree goes where the tree's item goes (C10);
// the untouched default keeps today's (no church in July, the op-log of GĐ2 on 24/12); /assets and the inventory draw
// the church with one painter (C8). Carried from Task 5: an event's piece the build places itself in a default where
// its spot is taken is left out with a warning, and no ring of the draw order reaches the frame (town() on 24/12).
import './page-env.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { loadWeb } from './web.mjs'
import { recordScene, recordInWorker, sceneName } from './scene-oplog.mjs'
import { town } from '../tools/fixtures/town-layout.js'

const AT = [30, -8]
// the default as a user's own document, with the church at AT (the three trees there cleared first; and the event's
// pieces when asked)
const withChurch = (events = []) => {
  const doc = loadWeb('layout-default').LayoutDefault.make({ events }),
    there = it => it.x >= AT[0] && it.x < AT[0] + 4 && it.y >= AT[1] && it.y < AT[1] + 6
  doc.items = doc.items.filter(it => it.d !== 'block.church' && !there(it))
  doc.items.push({ id: 'mine', d: 'block.church', x: AT[0], y: AT[1] })
  return doc
}

// ---- in a worker: one frame of the page (tests/scene-oplog.mjs recordScene) with a document adopted ----
// what the frame did with the church: the lights cathedralItems pushed in the last draw, the bake's sprites on its site
if (!isMainThread && workerData && workerData.churchFrame) {
  const { at, doc, own } = workerData.churchFrame
  let office = null,
    pushed = 0
  const afterLoad = () => {
    const { ClaudeOffice } = loadWeb('office'),
      was = ClaudeOffice.prototype.cathedralItems
    ClaudeOffice.prototype.cathedralItems = function (G, items, ...rest) {
      const n = items.length
      was.call(this, G, items, ...rest)
      pushed += items.length - n
    }
    loadWeb('office-scene').adopt(loadWeb('scene-layout').SceneLayout.use(doc, own).legacy)
  }
  const each = (i, o) => {
    office = o
    pushed = 0
  }
  const r = recordScene({ at, agents: 0, seed: 1, sleigh: false }, { afterLoad, each, steps: 20 })
  const { SceneLayout } = loadWeb('scene-layout'),
    { currentScene } = loadWeb('office-scene'),
    built = SceneLayout.built(),
    site = SceneLayout.churchOf(currentScene())
  parentPort.postMessage({
    count: r.count,
    pushed,
    site: site && { at: [...site.at], lady: [...site.lady], z: site.z },
    props: office.islandCache.props.map(p => ({ x: p.x, y: p.y, z: p.z })),
    issues: built.issues.map(i => ({ code: i.code, id: i.id })),
    draw: built.draw.issues.map(i => i.code),
    church: built.items.some(p => p.def.id === 'block.church'),
  })
}
const frameOf = (at, doc, own = true) =>
  new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { churchFrame: { at, doc, own } } })
    w.once('message', resolve)
    w.once('error', reject)
  })

if (isMainThread) {
  const { LayoutBuild } = loadWeb('layout-build')
  const { LayoutDefault } = loadWeb('layout-default')
  const { LayoutRules } = loadWeb('layout-rules')
  const { EventLandmark } = loadWeb('event-landmark')
  const { SceneLayout } = loadWeb('scene-layout')
  const { ItemPaint } = loadWeb('item-paint')
  const { Theme } = loadWeb('theme')
  const { ClaudeOffice } = loadWeb('office')
  const S = loadWeb('office-scene')
  loadWeb('office-draw-cathedral')
  const { paintChurch } = loadWeb('item-paint-church')

  const XMAS = Theme.resolve({ season: 'winter', holiday: null, event: { key: 'christmas', since: 0 }, key: 'ch-x' })
  const JULY = Theme.resolve({ season: 'summer', holiday: null, event: null, key: 'ch-s' })
  const key = c => c[0] + ',' + c[1]
  const lights = look => {
    const items = []
    ClaudeOffice.prototype.cathedralItems.call({ env: {} }, { ctx: {}, t: 0, df: 0, look }, items, true)
    return items
  }

  test("a user's church stands all year where its item is: built in July, its site moved with it", () => {
    for (const events of [[], ['christmas']]) {
      const B = LayoutBuild.build(withChurch(), { events, own: true })
      assert.ok(B.byId.has('mine'), `${events}: the church is built`)
      assert.deepEqual(B.hidden, [], `${events}: nothing hidden`)
      assert.deepEqual(B.issues, [], `${events}: ${JSON.stringify(B.issues)}`)
    }
    const doc = withChurch(),
      B = LayoutBuild.build(doc, { own: true })
    assert.deepEqual(
      LayoutRules.check(doc, B).filter(i => i.cls !== 'warn' && (i.id === 'mine' || i.code.startsWith('order'))),
      [],
    )
    const site = EventLandmark.siteAt(...AT),
      { SITE } = EventLandmark,
      dx = AT[0] - SITE.x,
      dy = AT[1] - SITE.y
    assert.equal(EventLandmark.siteAt(...AT), site, 'one object per anchor')
    assert.equal(EventLandmark.siteAt(SITE.x, SITE.y), SITE)
    assert.deepEqual(
      [site.at, site.lady, site.z, site.ladyZ],
      [
        [SITE.at[0] + dx, SITE.at[1] + dy],
        [SITE.lady[0] + dx, SITE.lady[1] + dy],
        SITE.z + dx + dy,
        SITE.ladyZ + dx + dy,
      ],
    )
    const { built } = SceneLayout.take(withChurch())
    assert.equal(SceneLayout.churchOf(built.legacy), site)
  })

  test('20/7: no light drawn and the bake bare; 20/12: its lights, on its own site', async () => {
    const { built } = SceneLayout.take(withChurch())
    S.adopt(built.legacy)
    const site = EventLandmark.siteAt(...AT)
    assert.deepEqual(lights(JULY), [], 'no light pushed outside Christmas')
    const lit = lights(XMAS)
    assert.equal(lit.length, 3, 'halo, the building, the yard')
    assert.deepEqual(
      lit.map(i => i.host),
      [site, site, site.lady],
    )
    // the page's frame: in July nothing of the church's lights, its two sprites baked on its site; in December lit
    const july = await frameOf('2026-07-20T12:00:00', withChurch())
    assert.ok(july.count > 0, 'the frame draws')
    assert.equal(july.pushed, 0, 'no light command for the church in July')
    assert.deepEqual(july.site.at, site.at)
    for (const [tile, z] of [
      [site.at, site.z],
      [site.lady, site.ladyZ],
    ])
      assert.ok(
        july.props.some(p => p.x === tile[0] && p.y === tile[1] && p.z === z),
        `a sprite baked at ${tile}`,
      )
    assert.ok(!july.props.some(p => p.x === EventLandmark.SITE.at[0] && p.y === EventLandmark.SITE.at[1]))
    const dec = await frameOf('2026-12-20T21:00:00', withChurch(['christmas']))
    assert.ok(dec.pushed >= 3, `its lights in December (${dec.pushed})`)
    assert.ok(dec.props.some(p => p.x === site.at[0] && p.y === site.at[1] && p.z === site.z))
  })

  // (review M5) a frame at Christmas pushes the place's own entries, made once per Built: nothing allocated per frame
  test('the lights are the same three entries frame after frame, each drawing with its own frame', () => {
    const { built } = SceneLayout.take(withChurch())
    S.adopt(built.legacy)
    const host = { env: { reduced: false } },
      items = [],
      push = G => {
        items.length = 0
        ClaudeOffice.prototype.cathedralItems.call(host, G, items, true)
        return items.slice()
      },
      log = [],
      ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => log.push(k)), set: (o, k, v) => ((o[k] = v), true) })
    const first = push({ ctx: null, t: 0, df: 1, look: XMAS }),
      again = push({ ctx, t: 1, df: 1, look: XMAS })
    assert.equal(first.length, 3)
    first.forEach((e, i) => assert.equal(again[i], e, `entry ${i} made again`))
    // run, they draw with the last frame's G (its ctx; by day the strings' bulbs, nothing else)
    for (const e of again) e.f()
    assert.ok(log.includes('fillRect'), 'the strings, on the last frame\'s canvas')
    // nothing is kept for July
    assert.deepEqual(push({ ctx, t: 2, df: 0, look: JULY }), [])
  })

  test('the bare church is the dressed one without its wreath, garlands, firs and star', () => {
    const A = loadWeb('island-art-cathedral'),
      bare = A.cathedralLayer(A.BARE, 0),
      dressed = A.cathedralLayer(3, 0),
      fir = L => L.idx.filter(n => n && L.keys[n - 1][0] === A.CATHEDRAL_PAL.FIR.dark).length
    assert.equal(fir(bare), 0, 'no fir')
    assert.ok(fir(dressed) > 0)
    assert.deepEqual([bare.w, bare.h], [dressed.w, dressed.h], 'the same picture underneath')
  })

  test('the dogs keep off its roamOff wherever it stands (C9), the people off its foot and bed', () => {
    const site = EventLandmark.siteAt(...AT),
      roam = EventLandmark.roamOff(site),
      walk = EventLandmark.walkOff(site)
    assert.equal(EventLandmark.roamOff({ x: AT[0], y: AT[1] }), roam, 'made once per anchor')
    assert.equal(roam.size, EventLandmark.ROAM_OFF.size)
    assert.equal(EventLandmark.roamOff(EventLandmark.SITE), EventLandmark.ROAM_OFF)
    for (const events of [[], ['christmas']]) {
      const L = LayoutBuild.build(withChurch(events), { events, own: true }).legacy
      for (const k of roam) {
        assert.ok(!L.DOG_ROAM.has(k), `${events}: ${k} roamed`)
        assert.ok(!L.DOG_ROAM_WINTER.has(k), `${events}: ${k} roamed in winter`)
      }
      for (const list of [L.DOG_PLACES.roamList, L.DOG_PLACES_WINTER.roamList])
        assert.ok(list.every(c => !roam.has(key(c))), `${events}: a roam place on it`)
      for (const k of walk) assert.ok(!L.LAWN_WALK.has(k), `${events}: ${k} walked`)
      assert.equal(L.EVENT_LAND.off, roam, 'what the page shoos the dogs off')
      // the old site is lawn again
      assert.ok([...EventLandmark.WALK_OFF].some(k => L.LAWN_WALK.has(k)), `${events}: the default's site stays lawn`)
    }
    // a dog standing on it is sent off, one on the default's site left alone
    const L = LayoutBuild.build(withChurch(), { own: true }).legacy,
      [k] = [...roam].filter(k => !walk.has(k)),
      [x, y] = k.split(',').map(Number),
      dogs = [
        { x: x + 0.5, y: y + 0.5, path: [] },
        { x: 20.5, y: -9.5, path: [] },
      ]
    EventLandmark.shoo(L.EVENT_LAND, dogs)
    assert.ok(!roam.has(key([Math.floor(dogs[0].x), Math.floor(dogs[0].y)])), 'sent off')
    assert.deepEqual([dogs[1].x, dogs[1].y], [20.5, -9.5])
  })

  test("the big tree moved (+3, 0): the presents' spot goes with it (C10), and the frame's tree", () => {
    const gift = B => B.spots.find(s => s.act === 'gift')
    const doc = LayoutDefault.make({ events: ['christmas'] }),
      was = gift(LayoutBuild.build(doc, { events: ['christmas'], own: true }))
    // (the user's own tree's spot: out of its box, in front of its presents, since it takes 4 cells, PO 01/12/2026)
    assert.deepEqual([was.tile, was.pt], [
      [11, 7],
      [11.3, 7.4],
    ])
    doc.items = doc.items.map(it => (it.d === 'event.big-tree' ? { ...it, x: it.x + 3 } : it))
    for (const events of [['christmas'], []]) {
      const B = LayoutBuild.build(doc, { events, own: true }),
        g = gift(B)
      assert.deepEqual([g.tile, g.pt], [
        [14, 7],
        [14.3, 7.4],
      ], `${events}: hidden or standing, the spot is the tree's`)
    }
    // none without a tree in the user's own; the default's own
    doc.items = doc.items.filter(it => it.d !== 'event.big-tree')
    assert.equal(gift(LayoutBuild.build(doc, { events: ['christmas'], own: true })), undefined)
    assert.deepEqual(gift(LayoutBuild.build(LayoutDefault.make(), {})).tile, [10, 7])
    // the editor moves it now
    const { LayoutOps } = loadWeb('layout-ops'),
      d2 = LayoutDefault.make({ events: ['christmas'] }),
      id = d2.items.find(it => it.d === 'event.big-tree').id,
      moved = LayoutOps.moveItems(d2, [id], 3, 0)
    assert.equal(moved.items.find(it => it.id === id).x, 12)
    const B = LayoutBuild.build(moved, { events: ['christmas'], own: true })
    assert.deepEqual(
      LayoutRules.check(moved, B).filter(i => i.code === 'event.fixed'),
      [],
    )
    assert.equal(SceneLayout.treeOf(B.legacy).it.x, 12)
  })

  test('the default (layout null): no church on 20/7; on 24/12 the one the game places, as in GĐ2', async () => {
    const off = LayoutBuild.build(LayoutDefault.make(), {}),
      on = LayoutBuild.build(LayoutDefault.make(), { events: ['christmas'] })
    assert.ok(!off.items.some(p => p.def.id === 'block.church'))
    const church = on.items.find(p => p.def.id === 'block.church')
    assert.deepEqual([church.it.x, church.it.y], [EventLandmark.SITE.x, EventLandmark.SITE.y])
    assert.deepEqual(on.issues, [])
    // the op-log of GĐ2 (tests/fixtures/scene-oplog.json, not recorded again) on Christmas Eve
    const fixture = JSON.parse(readFileSync(new URL('./fixtures/scene-oplog.json', import.meta.url), 'utf8'))
    const s = { at: '2026-12-24T21:00:00', agents: 0, seed: 1, sleigh: true },
      r = await recordInWorker(s)
    assert.equal(r.hash, fixture.scenes[sceneName(s)].hash)
    assert.equal(r.count, fixture.scenes[sceneName(s)].count)
  })

  test("a church the document holds wins over the default's: the event adds none", () => {
    const doc = LayoutDefault.make()
    doc.items.push({ id: 'mine', d: 'block.church', x: AT[0], y: AT[1] })
    const B = LayoutBuild.build(doc, { events: ['christmas'] })
    assert.deepEqual(
      B.items.filter(p => p.def.id === 'block.church').map(p => p.it.id),
      ['mine'],
    )
    assert.ok(!B.issues.some(i => i.code === 'event.blocked'))
  })

  test('/assets and the inventory draw the church with one painter, registered once (C8)', () => {
    const web = new URL('../web/', import.meta.url),
      hits = readdirSync(web)
        .filter(f => f.endsWith('.js'))
        .flatMap(f => {
          const n = readFileSync(new URL(f, web), 'utf8').match(/ItemPaint\.register\('block\.church'/g)
          return (n || []).map(() => f)
        })
    assert.deepEqual(hits, ['item-paint-church.js'])
    loadWeb('item-paint-scene')
    assert.equal(ItemPaint.get('block.church'), paintChurch)
    const thumb = readFileSync(new URL('edit-thumb.js', web), 'utf8')
    assert.ok(!/drawCathedral|drawOurLady/.test(thumb), 'edit-thumb.js draws no copy')
    assert.ok(/import '\.\/item-paint-church\.js'/.test(thumb))
  })

  test("town() as a default's on 24/12: the event's pieces left out, warned, no ring; the frame draws", async () => {
    const doc = town(),
      B = LayoutBuild.build(doc, { events: ['christmas'] })
    assert.deepEqual(B.draw.issues, [], 'no ring in the draw order')
    assert.ok(!B.items.some(p => p.def.id === 'block.church' || p.def.id === 'event.big-tree'))
    assert.deepEqual(
      B.issues.map(i => [i.code, i.d]),
      [
        ['event.blocked', 'event.big-tree'],
        ['event.blocked', 'block.church'],
      ],
    )
    const out = LayoutRules.check(doc, B).filter(i => i.code === 'event.blocked')
    assert.deepEqual(
      out.map(i => [i.cls, i.id]),
      [
        ['warn', 'xmas-tree'],
        ['warn', 'church'],
      ],
    )
    const f = await frameOf('2026-12-24T21:00:00', doc, false)
    assert.ok(f.count > 0, 'the frame draws')
    assert.deepEqual(f.draw, [])
    assert.equal(f.church, false)
    assert.equal(f.site, null)
    assert.ok(f.issues.some(i => i.code === 'event.blocked' && i.id === 'church'))
    assert.ok(!f.issues.some(i => i.code === 'order.cycle'))
  })
}
