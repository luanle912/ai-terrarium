// Writes tests/fixtures/scene-default.json: every layout export of web/office-scene.js as it is at HEAD.
// Run `node tools/capture-scene.mjs` only when a layout change is meant (the fixture is the safety net).
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { snapshotScene } from '../tests/scene-snapshot.mjs'

const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
const out = new URL('../tests/fixtures/scene-default.json', import.meta.url)
writeFileSync(out, JSON.stringify({ commit, exports: snapshotScene() }) + '\n')
console.log('wrote', out.pathname)
