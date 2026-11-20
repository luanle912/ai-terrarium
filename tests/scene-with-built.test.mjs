// The hub and the scene's caches per Built (GĐ2 Task 8; docs/plans/2026-11-20-island-builder-gd2-plan.md B1):
//   rev          a build's numbers by part: land kept while the size and the scenery are, the rest new each build
//   memoScene    worked out once per scene, kept by scene: two Builts taken in turn (SceneLayout.withBuilt) work each
//                getter out once each, however many times they alternate
//   withBuilt    fn() with a Built's scene current, the scene before put back; at once (no adopt) when it is current
//   defaultBuilt the hub's default, once per set of events, never the user's built(); the events coming or going build
//                the default again for it, not the user's layout
//   the hub      (tests/scene-hub.mjs recordHubPinned and recordHubAgents, in workers) a user's own layout with a
//                moved desk: in the hub two islands draw exactly as with the default; out of it, the moved desk
//                again; a layout arriving meanwhile is taken, not shown (LayoutSync.use's own guard); the default's
//                build adopted again is not baked again; the page's people keep their desks across it, and the
//                user's scene has the events now after the next eventNow
import './page-env.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { recordHubInWorker } from './scene-hub.mjs'

const S = loadWeb('office-scene')
const { SceneHooks, memoScene } = loadWeb('scene-hooks')
const { SceneLayout } = loadWeb('scene-layout')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')

const moved = () => {
  const d = LayoutDefault.make()
  d.items.find(it => it.id === 'desk.0').x += 1
  return d
}

test('rev: land kept while the size and the scenery are; items, nav and all new on every build', () => {
  const a = LayoutBuild.build(LayoutDefault.make()),
    b = LayoutBuild.build(LayoutDefault.make()),
    desk = LayoutBuild.build(moved(), { own: true })
  assert.equal(b.rev.land, a.rev.land, 'the same document: the same land')
  assert.equal(desk.rev.land, a.rev.land, 'a desk moved: the same land')
  for (const k of ['all', 'items', 'nav']) {
    assert.ok(b.rev[k] > a.rev[k], 'rev.' + k + ' new on every build')
    assert.ok(desk.rev[k] > b.rev[k], 'rev.' + k + ' new on every build')
  }
  const d = LayoutDefault.make()
  d.items.find(it => it.d === 'scenery.falls').x += 1
  const falls = LayoutBuild.build(d)
  assert.notEqual(falls.rev.land, a.rev.land, 'a scenery item moved: another land')
  assert.equal(LayoutBuild.build(d).rev.land, falls.rev.land, 'and the same again for the same scenery')
  assert.equal(LayoutBuild.revOf(a.legacy), a.rev.all, "revOf: the legacy view's build")
  assert.equal(LayoutBuild.revOf(a), a.rev.all, 'or the Built itself')
  const other = {}
  assert.ok(LayoutBuild.revOf(other) < 0, 'a scene built elsewhere: a number of its own, below zero')
  assert.equal(LayoutBuild.revOf(other), LayoutBuild.revOf(other), 'kept')
  assert.notEqual(LayoutBuild.revOf({}), LayoutBuild.revOf(other), 'no two share one')
})

test('withBuilt: 100 times A then B, each memoScene getter worked out exactly twice; the scene put back', () => {
  const A = LayoutBuild.build(LayoutDefault.make()),
    B = LayoutBuild.build(moved(), { own: true }),
    before = S.currentScene()
  let n = 0
  const desk0 = memoScene(() => (n++, S.DESKS[0].gx))
  const seen = []
  for (let i = 0; i < 100; i++) {
    seen.push(SceneLayout.withBuilt(A, () => desk0()))
    assert.equal(S.currentScene(), before, 'put back after A')
    seen.push(SceneLayout.withBuilt(B, () => desk0()))
    assert.equal(S.currentScene(), before, 'put back after B')
  }
  assert.equal(n, 2, 'once for A, once for B')
  assert.deepEqual([...new Set(seen)], [1, 2], "each sees its own scene's desk")
})

test('withBuilt: at once, with no adopt, when the scene is already current; put back when fn throws', () => {
  const A = LayoutBuild.build(LayoutDefault.make())
  S.adopt(A.legacy)
  let fired = 0
  SceneHooks.onBuilt(() => fired++)
  assert.equal(SceneLayout.withBuilt(A, () => 7), 7)
  assert.equal(fired, 0, 'no adopt for the current scene')
  const B = LayoutBuild.build(moved(), { own: true })
  assert.throws(() => SceneLayout.withBuilt(B, () => { throw new Error('boom') }), /boom/)
  assert.equal(S.currentScene(), A.legacy, 'the scene before, after a throw')
  assert.equal(fired, 2, 'B adopted, then A again')
})

test("defaultBuilt: once per set of events, never the user's built(); the events build the default again", () => {
  S.adopt(SceneLayout.sceneFor(S.currentScene(), []) || S.currentScene())
  const user = SceneLayout.use(moved(), true)
  const d = SceneLayout.defaultBuilt()
  assert.equal(SceneLayout.defaultBuilt(), d, 'the same build while the events stay')
  assert.equal(SceneLayout.built(), user, "built() stays the user's")
  assert.notEqual(d, user)
  assert.equal(d.legacy.own, false, 'the default, not a user document')
  assert.deepEqual(d.legacy.DESKS[0], LayoutBuild.build(LayoutDefault.make()).legacy.DESKS[0])
  // the hub's scene: an event comes and goes
  S.adopt(d.legacy)
  const xmas = SceneLayout.sceneFor(S.currentScene(), ['christmas'])
  assert.equal(xmas, SceneLayout.defaultBuilt().legacy, "the default's build with the event")
  assert.notEqual(xmas, d.legacy)
  assert.equal(SceneLayout.built(), user, "the user's build is not touched")
  S.adopt(xmas)
  assert.equal(SceneLayout.sceneFor(xmas, []), d.legacy, 'and back: the one made before, not built again')
  S.adopt(d.legacy)
  assert.equal(SceneLayout.built(), user)
})

for (const at of ['2026-07-20T12:00:00', '2026-12-20T21:00:00']) {
  test(`the hub pins its islands to the default, and a user's own layout comes back after it, at ${at}`, async () => {
    const r = await recordHubInWorker(at, 'pinned')
    assert.notDeepEqual(r.own.digests, r.plain.digests, "the user's moved desk shows on the islands outside the hub")
    assert.deepEqual(r.own.desk, [2, 1])
    assert.ok(r.hub.current && r.hub.userKept, "in the hub: the default's build current, the user's kept")
    assert.deepEqual(r.hub.digests, r.plain.digests, 'in the hub the islands draw exactly as with the default')
    assert.deepEqual(r.hub.desk, [1, 1])
    assert.ok(r.hubAfter.taken, "a layout of the server's in the hub is taken (built())")
    assert.deepEqual(r.hubAfter.digests, r.plain.digests, 'but not shown')
    assert.equal(r.hubAfter.bake, 0, 'nor anything baked for it')
    assert.ok(r.left.current, "out of the hub: the user's last build")
    assert.deepEqual(r.left.digests, r.own.digests, 'the moved desk again')
    assert.deepEqual(r.left.desk, [2, 1])
    assert.ok(r.back.same, "in the hub again: the default's same build")
    assert.equal(r.back.bake, 0, 'the same rev.all: nothing baked again')
  })
}

// Fix round 1: the hub round trip is lossless for the page's own people, and the user's scene has the events now.
for (const at of ['2026-07-20T12:00:00', '2026-12-20T21:00:00']) {
  test(`the page's people keep their desks across the hub; the user's scene follows the events (${at})`, async () => {
    const r = await recordHubInWorker(at, 'agents')
    assert.ok(r.inHub && r.back, "the default's build in the hub, the user's same build after it")
    assert.ok(r.mine, 'someone holds desk.mine, a desk only the user layout has')
    assert.ok(r.mine.seated, 'seated there')
    assert.deepEqual(r.desk, [2, 1], 'the moved desk')
    assert.deepEqual(r.after, r.before, 'everyone holds the same desk id, spot and place, where they were')
    assert.ok(r.after.every(a => !a.leaving), 'nobody stands up to leave')
    if (r.events) {
      assert.ok(r.events.hubOn, 'the event back while in the hub: the default with it')
      assert.ok(r.events.stale, "leaving adopts the user's build made before (without the event)")
      assert.ok(r.events.rebuilt && r.events.current, "after the next eventNow the user's scene has the event")
      assert.ok(r.events.own && r.events.built, "the user's own document, as built()")
      assert.deepEqual(r.events.desk, [2, 1], 'with the moved desk')
    }
  })
}
