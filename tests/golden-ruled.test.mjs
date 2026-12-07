// C19 (GĐ3 Task 7, Task 16): every ruled change of the picture in tools/fixtures/golden-ruled-gd3.json is bounded:
// each rule names its reason and a maxPx, so tools/golden.mjs --check fails an image whose ruled pixels pass it
// (golden.mjs, "over its maxPx"). A rule without maxPx would let any change inside its rectangle through.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const FILE = new URL('../tools/fixtures/golden-ruled-gd3.json', import.meta.url)

test('every rule of golden-ruled-gd3.json has a reason, a rectangle in the scene and a maxPx', () => {
  const { size, rules } = JSON.parse(readFileSync(FILE, 'utf8'))
  assert.ok(Array.isArray(size) && size.length === 2 && rules.length > 0)
  for (const [i, u] of rules.entries()) {
    assert.ok(Number.isInteger(u.maxPx) && u.maxPx >= 0, `rule ${i}: maxPx ${u.maxPx}`)
    assert.ok(typeof u.why === 'string' && u.why.length > 10, `rule ${i}: why`)
    const [x0, y0, x1, y1] = u.rect
    assert.ok(x0 >= 0 && y0 >= 0 && x0 < x1 && y0 < y1 && x1 <= size[0] && y1 <= size[1], `rule ${i}: rect ${u.rect}`)
  }
  const src = readFileSync(new URL('../tools/golden.mjs', import.meta.url), 'utf8')
  assert.match(src, /over its maxPx/, 'golden.mjs fails an image past a rule\'s maxPx')
})
