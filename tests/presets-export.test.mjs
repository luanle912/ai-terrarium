// tools/presets-export.mjs --from (web/presets/README.md): templates exported from Build, one per size, joined into a
// shipped template file under a shipped id and an i18n name; nothing written when a file is not a template, two files
// share a size, or the id is a saved one's.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { loadWeb } from './web.mjs'

const TOOL = new URL('../tools/presets-export.mjs', import.meta.url).pathname
const { LayoutDefault } = loadWeb('layout-default')
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'terr-export-'))
const saved = (dir, size, id = 'u-mine-' + size) => {
  const f = path.join(dir, id + '.json')
  fs.writeFileSync(f, JSON.stringify({ v: 1, kind: 'island', id, name: 'Mine', sizes: { [size]: LayoutDefault.make({ size }) } }))
  return f
}
const run = (args, out) => {
  try {
    return { code: 0, out: execFileSync('node', [TOOL, '--from', ...args], { env: { ...process.env, PRESETS_OUT: out }, encoding: 'utf8', stdio: 'pipe' }) }
  } catch (e) {
    return { code: e.status, out: String(e.stderr) }
  }
}

test('files exported from Build, one per size, join into one shipped template', () => {
  const d = tmp(), out = tmp()
  const r = run(['mytheme', 'build.preset.mytheme', saved(d, 'xs'), saved(d, 'l')], out)
  assert.equal(r.code, 0, r.out)
  const p = JSON.parse(fs.readFileSync(path.join(out, 'mytheme.json'), 'utf8'))
  assert.deepEqual([p.id, p.name, p.kind, Object.keys(p.sizes).sort()], ['mytheme', 'build.preset.mytheme', 'island', ['l', 'xs']])
  assert.deepEqual(p.sizes.xs, LayoutDefault.make({ size: 'xs' }))
})

test('nothing written for a file that is not a template, two of one size, or a u- id', () => {
  const d = tmp(), out = tmp()
  const bad = path.join(d, 'bad.json')
  fs.writeFileSync(bad, '{"v":1,')
  assert.notEqual(run(['t', 'build.preset.t', bad], out).code, 0)
  assert.notEqual(run(['t', 'build.preset.t', saved(d, 's'), saved(d, 's', 'u-other')], out).code, 0)
  assert.notEqual(run(['u-t', 'build.preset.t', saved(d, 'm')], out).code, 0)
  assert.deepEqual(fs.readdirSync(out), [])
})
