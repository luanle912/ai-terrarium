// Two small guards of the page's runtime (whole-branch review of the island builder, phase 1):
// - a frame that throws is told when its message is new and again at most once a minute while it repeats, never every
//   frame and never only once for good (web/office.js frameWarn);
// - TERRARIUM_SCENE_INJECT on a Node without process.getBuiltinModule (before 20.16) says what it needs
//   (web/office-scene.js).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { loadWeb } from './web.mjs'

globalThis.React ??= { createElement: () => null, Component: class {} }
globalThis.document ??= {
  documentElement: {},
  addEventListener() {},
  createElement: () => ({ width: 0, height: 0, getContext: () => null }),
}
const { frameWarn, FRAME_WARN_MS } = loadWeb('office')
const run = promisify(execFile)

test('a failing frame warns on a new message, then at most once a minute for the same one', () => {
  const told = []
  const warn = (...a) => told.push(a[1].message)
  let was = null
  const boom = new Error('boom'), bang = new Error('bang')
  for (let t = 0; t < 1000; t += 16) was = frameWarn(was, boom, t, warn)
  assert.deepEqual(told, ['boom'], 'once for a second of frames')
  was = frameWarn(was, bang, 1000, warn)
  assert.deepEqual(told, ['boom', 'bang'], 'a new message is told at once')
  was = frameWarn(was, bang, 1000 + FRAME_WARN_MS - 1, warn)
  assert.equal(told.length, 2)
  was = frameWarn(was, bang, 1000 + FRAME_WARN_MS, warn)
  assert.deepEqual(told, ['boom', 'bang', 'bang'], 'and again a minute later')
  assert.equal(FRAME_WARN_MS, 60000)
})

test('TERRARIUM_SCENE_INJECT without process.getBuiltinModule: a clear error naming Node 20.16', async () => {
  const scene = new URL('../web/office-scene.js', import.meta.url).href
  const src = `delete process.getBuiltinModule; globalThis.React = { createElement() {}, Component: class {} };
    try { await import(${JSON.stringify(scene)}); console.log('loaded') } catch (e) { console.log(e.message) }`
  const env = { ...process.env, TERRARIUM_SCENE_INJECT: '/nonexistent-scene.json' }
  const { stdout } = await run(process.execPath, ['--input-type=module', '-e', src], { env })
  assert.match(stdout, /TERRARIUM_SCENE_INJECT needs Node >= 20\.16/)
})
