// tools/golden-keys.mjs: props named by place, a scene's images lined up with what was recorded, scenes missing.
import test from 'node:test'
import assert from 'node:assert/strict'
import { propKeys, imagesOf, lineUp, sceneGaps, propPlaces, movedProps } from '../tools/golden-keys.mjs'

test('props are named by their tile, a second at one tile gets #2 in draw order', () => {
  const keys = propKeys([{ x: 3, y: 4 }, { x: 10, y: -2 }, { x: 3, y: 4 }, { x: 3, y: 4 }])
  assert.deepEqual(keys, ['props/3,4', 'props/10,-2', 'props/3,4#2', 'props/3,4#3'])
})

test('a bake that draws its props in another order keeps their names', () => {
  const a = [{ x: 1, y: 1, png: 'a' }, { x: 2, y: 5, png: 'b' }], b = [a[1], a[0]]
  const named = props => Object.fromEntries(imagesOf({ props }).filter(([k]) => k.startsWith('props/')))
  assert.deepEqual(named(a), named(b))
})

test('the booted page adds boot, boot-back and boot-front after the props', () => {
  const shot = { scene: 's', back: 'b', front: 'f', island: 'i', props: [{ x: 0, y: 0, png: 'p' }],
    boot: { scene: 'S', back: 'B', front: 'F' } }
  assert.deepEqual(imagesOf(shot).map(([k]) => k),
    ['scene', 'back', 'front', 'island', 'props/0,0', 'boot', 'boot-back', 'boot-front'])
  assert.deepEqual(imagesOf({ ...shot, boot: undefined }).map(([k]) => k).slice(-1), ['props/0,0'])
})

test('images line up as both, gone or new', () => {
  const r = lineUp({ scene: 'h', 'props/1,1': 'h', 'props/2,2': 'h' }, ['scene', 'props/2,2', 'props/3,3'])
  assert.deepEqual([...r], [['scene', 'both'], ['props/1,1', 'gone'], ['props/2,2', 'both'], ['props/3,3', 'new']])
})

test('scenes recorded but not drawn, and drawn but not recorded', () => {
  assert.deepEqual(sceneGaps(['a', 'b', 'c'], ['b', 'c', 'd']), { missing: ['a'], extra: ['d'] })
  assert.deepEqual(sceneGaps(['a'], ['a']), { missing: [], extra: [] })
})

test('a prop that only moved in the bake is caught by its place; a base without places says nothing', () => {
  const was = propPlaces([{ x: 3, y: 4, dx: 10, dy: 20 }, { x: 3, y: 4, dx: 12, dy: 20 }, { x: 5, y: 1, dx: 0, dy: 0 }])
  assert.deepEqual(was, { 'props/3,4': [10, 20], 'props/3,4#2': [12, 20], 'props/5,1': [0, 0] })
  const now = propPlaces([{ x: 3, y: 4, dx: 10, dy: 20 }, { x: 3, y: 4, dx: 12, dy: 21 }, { x: 6, y: 1, dx: 0, dy: 0 }])
  assert.deepEqual(movedProps(was, now), ['props/3,4#2: placed at 12,21, was 12,20'])
  assert.deepEqual(movedProps(undefined, now), [])
})
