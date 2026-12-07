// The builder's sentences (web/edit-text.js, GĐ3 Task 16): every rule code of LayoutRules.RULES and every refusal code
// of LayoutOps (OpError, CODES) has its own line in all 7 tables, never the generic "can't be done here"; a warning or
// a pending issue never reads as refused; a hung piece says why it does not fit; the status line says an op's own line.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'

const { EditText } = loadWeb('edit-text')
const { LayoutRules } = loadWeb('layout-rules')
const { LayoutOps } = loadWeb('layout-ops')
const { I18n } = loadWeb('i18n')
const { I18N_STRINGS: STRINGS, tr } = loadWeb('i18n')

const inEach = fn => {
  try {
    for (const l of I18n.CODES) {
      I18n.setLang(l, { persist: false })
      fn(l)
    }
  } finally {
    I18n.setLang('vi', { persist: false })
  }
}

test('every rule code has its own sentence in every language, never the refused one', () => {
  const codes = Object.keys(LayoutRules.RULES)
  assert.ok(codes.length > 40 && codes.includes('door.need') && codes.includes('zone.seed'))
  inEach(l => {
    const refused = tr('build.refused')
    for (const code of codes) {
      const t = EditText.issue({ code, args: { max: 3 } })
      assert.ok(t && t !== refused && !/^(rules|ops|build)\./.test(t), `${l} ${code}: ${t}`)
    }
  })
})

test('a warning or a pending issue never reads as refused', () => {
  const soft = Object.entries(LayoutRules.RULES).filter(([, c]) => c === 'warn' || c === 'pending')
  assert.ok(soft.some(([c]) => c === 'door.step') && soft.some(([c]) => c === 'building.stairs'))
  inEach(l => {
    for (const [code] of soft) assert.notEqual(EditText.issue({ code }), tr('build.refused'), `${l} ${code}`)
  })
})

test("every op's refusal code has its own sentence in every language", () => {
  const codes = Object.keys(LayoutOps.CODES)
  for (const c of ['edge.door', 'door.wall', 'mount.wall', 'rect', 'zone.cell', 'value'])
    assert.ok(codes.includes(c), c)
  inEach(l => {
    const refused = tr('build.refused')
    for (const code of codes) {
      const t = EditText.op(code)
      assert.ok(t && t !== refused && !/^(rules|ops|build)\./.test(t), `${l} ${code}: ${t}`)
      assert.notEqual(EditText.issue({ code }), refused, `${l} ${code} as an issue`)
    }
    assert.equal(EditText.op('no.such'), refused, 'an unknown code: the generic line')
  })
  for (const k of ['ops.edge.door', 'ops.door.wall', 'ops.mount.wall', 'ops.rect'])
    for (const l of I18n.CODES) assert.ok(STRINGS[l][k], `${l} ${k}`)
})

test('a hung piece says why it does not fit', () => {
  I18n.setLang('en', { persist: false })
  try {
    const say = why => EditText.issue({ code: 'fit.mount', args: why ? { why } : undefined })
    const lines = ['wall', 'face', 'door', 'overlap'].map(say)
    assert.equal(new Set(lines).size, 4, lines.join(' | '))
    assert.equal(say(), say('wall'), 'no why: the wall line')
    assert.match(say('door'), /door/)
    assert.match(say('overlap'), /another piece/)
  } finally {
    I18n.setLang('vi', { persist: false })
  }
})
