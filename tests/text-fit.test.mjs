import { test } from 'node:test'
import assert from 'node:assert/strict'

import { loadWeb } from './web.mjs'

// Every text that can appear in a bubble (26 columns, 2 of them the emoji prefix of an act label) or in the
// Settings panel (22 columns for the labels in a select or a button) has to fit its box in every language.
const { I18N_STRINGS: STRINGS } = loadWeb('i18n')
const WIDE = /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹯＀-｠￠-￦]|\p{Extended_Pictographic}/u
const ZERO = /[\p{M}‍️]/u
export const cols = s => {
  let n = 0
  for (const ch of s) n += ZERO.test(ch) ? 0 : WIDE.test(ch) ? 2 : 1
  return n
}
// {name}/{msg} are filled at run time with a person's name or a tool's words; the fixed words must fit on their own.
const bare = s => s.replace(/\{\w+\}/g, '')

test('cols counts CJK and emoji as two, combining marks as none', () => {
  assert.equal(cols('abc'), 3)
  assert.equal(cols('日本語'), 6)
  assert.equal(cols('🎁 x'), 4)
  assert.equal(cols('ก็'), 1)
})

const LANGS = Object.keys(STRINGS)
const over = (test_, limit, fill = bare) => {
  const bad = []
  for (const lang of LANGS)
    for (const [k, v] of Object.entries(STRINGS[lang]))
      if (test_(k)) {
        const n = cols(fill(String(v))) + (k.startsWith('office.act.') ? 2 : 0)
        if (n > limit) bad.push(`${lang} ${k} ${n}: ${v}`)
      }
  return bad
}

test('bubble texts fit 26 columns in all seven languages', () => {
  assert.equal(LANGS.length, 7)
  const bad = over(k => /^(office\.act\.|bubble\.)/.test(k), 26)
  assert.deepEqual(bad, [])
})

test('Settings event and season labels fit 22 columns in all seven languages', () => {
  const bad = over(k => /^settings\.(event|season)\./.test(k) && !/previewTitle$/.test(k), 22)
  assert.deepEqual(bad, [])
})

test('the preview labels fit 22 columns, the time filled in', () => {
  const bad = over(k => /^settings\.(preview\.|forcedByEvent)/.test(k), 22, s => s.replace('{time}', '0:42'))
  assert.deepEqual(bad, [])
})

// The inventory of the island builder (GD2) gives each item a 72 px cell with its name under it at 10 px: about 12
// columns by this file's own count (a Latin letter is ~6 px at that size, a CJK glyph 10 px = two columns).
const { Catalog } = loadWeb('catalog')
for (const f of ['office', 'pantry', 'outdoor', 'blocks', 'scenery', 'event', 'build']) loadWeb('catalog-' + f)
const { CatalogNames } = loadWeb('catalog-names')

// Names given verbatim by the PO that take the cell's two lines (web/edit-inventory.js: two lines at most), broken at
// a space into lines of 12 columns or fewer, each with why.
const TWO_LINES = { 'es catalog.event.snowman': 'R6 (PO 2026-11-25), verbatim: "Muñeco de" / "nieve"' }
const twoLines = v => {
  const lines = []
  for (const w of v.split(' '))
    if (lines.length && cols(lines[lines.length - 1] + ' ' + w) <= 12) lines[lines.length - 1] += ' ' + w
    else lines.push(w)
  return lines.length <= 2 && lines.every(l => cols(l) <= 12)
}

test('every placeable item has a name in all seven languages that fits a 72 px inventory cell', () => {
  const placeable = Catalog.all().filter(Catalog.placeable)
  assert.ok(placeable.length > 60)
  const bad = []
  for (const d of placeable) {
    assert.equal(d.name, 'catalog.' + d.id)
    for (const lang of LANGS) {
      const v = STRINGS[lang][d.name]
      if (!v) bad.push(`${lang} ${d.name} missing`)
      else if (cols(v) > 12 && !(TWO_LINES[lang + ' ' + d.name] && twoLines(v)))
        bad.push(`${lang} ${d.name} ${cols(v)}: ${v}`)
    }
  }
  assert.deepEqual(bad, [])
})

test('the catalogue names cover every ground, flip rule, limit group and spot act', () => {
  const acts = new Set(Catalog.all().flatMap(d => d.spots.map(s => s.act)))
  for (const [table, keys] of [['ground', Catalog.GROUNDS], ['flip', Catalog.FLIPS], ['limit', Object.keys(Catalog.LIMITS)], ['act', [...acts]]])
    for (const k of keys) assert.ok(CatalogNames[table.toUpperCase()][k], `${table} ${k} has a name`)
  for (const d of Catalog.all().filter(Catalog.placeable)) assert.ok(CatalogNames.NAME[d.id], d.id + ' has a name')
})
