import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs, { readFileSync } from 'node:fs'

import { loadI18n } from './load-i18n.mjs'
import { PAGE, ASSETS_PAGE, HUB_PAGE, readWeb, loadWeb, allModuleGraphs } from './web.mjs'

// The page's own code: the shell plus every web/ script except the translation tables and the lookup itself.
const SOURCES = [['claude-office.html', readFileSync(PAGE, 'utf8')], ['claude-assets.html', readFileSync(ASSETS_PAGE, 'utf8')],
  ['claude-hub.html', readFileSync(HUB_PAGE, 'utf8')],
  ...allModuleGraphs().filter(n => n !== 'i18n' && !n.startsWith('i18n/')).map(n => [`web/${n}.js`, readWeb(n)])]
const I18n = loadI18n('vi')
const { I18N_STRINGS: STRINGS, tr } = loadWeb('i18n')
const LANGS = I18n.CODES
const params = v => (Array.isArray(v) ? v.join('\n') : String(v)).match(/\{\w+\}/g)?.sort() ?? []
// Case-insensitive so all-caps labels such as 'MỨC CHIA SẺ' are caught too.
const VI_CHARS = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/iu

// ---- lookup ----

test('tr fills params, falls back to English, then Vietnamese, then shows the key', () => {
  const saved = JSON.parse(JSON.stringify(STRINGS))
  try {
    STRINGS.vi['t.both'] = 'Xin chào {name}'; STRINGS.en['t.both'] = 'Hello {name}'
    STRINGS.vi['t.viOnly'] = 'Chỉ tiếng Việt'
    I18n.setLang('ja', { persist: false })
    assert.equal(tr('t.both', { name: 'An' }), 'Hello An')
    assert.equal(tr('t.viOnly'), 'Chỉ tiếng Việt')
    assert.equal(tr('t.nowhere'), 't.nowhere')
    assert.equal(tr('t.both', {}), 'Hello {name}', 'an unknown param stays visible')
  } finally {
    for (const l of LANGS) STRINGS[l] = saved[l]
    I18n.setLang('vi', { persist: false })
  }
})

test('detect prefers ?lang=, then the saved choice, then the browser languages by prefix, else English', () => {
  const store = v => ({ getItem: () => v })
  assert.equal(I18n.detect(store('ko'), ['vi'], '?lang=ja'), 'ja')
  assert.equal(I18n.detect(store('ko'), ['vi'], '?lang=xx'), 'ko')
  assert.equal(I18n.detect(store('ko'), ['vi']), 'ko')
  assert.equal(I18n.detect(store('xx'), ['es-MX']), 'es')
  assert.equal(I18n.detect(null, ['zh-TW', 'en']), 'zh')
  assert.equal(I18n.detect(null, ['th-TH', 'en']), 'th')
  assert.equal(I18n.detect(null, ['de-DE', 'fr']), 'en')
  assert.equal(I18n.detect({ getItem: () => { throw new Error('blocked') } }, ['ja']), 'ja')
})

test('setLang rejects unknown codes and keeps the current language', () => {
  assert.equal(I18n.setLang('xx', { persist: false }), false)
  assert.equal(I18n.lang, 'vi')
  assert.equal(I18n.setLang('en', { persist: false }), 'applied', 'not saved when persist is off')
  assert.equal(I18n.lang, 'en')
  I18n.setLang('vi', { persist: false })
})

// QA H-09: the hub's server pages read the tr_lang cookie (hub/strings.js langOf, set by hub/server.js withLang with
// Path=/; Max-Age=31536000; SameSite=Lax and Secure on https). On the hub the world page writes the same cookie, so
// both follow one choice; the local page never writes it (useCookie is called only by the hub's boot branches).
test('hub mode: setLang writes the tr_lang cookie the server pages read; local mode never does', () => {
  const fake = (start = '') => {
    const d = { jar: start, writes: [], documentElement: {} }
    Object.defineProperty(d, 'cookie', { get: () => d.jar, set: v => d.writes.push(v) })
    return d
  }
  const hadDoc = 'document' in globalThis
  const saved = globalThis.document
  const page = fake('tr_lang=ja')
  globalThis.document = page
  try {
    I18n.setLang('ko', { persist: false })
    assert.deepEqual(page.writes, [], 'no cookie before the hub turns it on (local mode)')
    // no cookie yet: the language in use is written, with the hub's own attributes
    const https = fake('other=1')
    assert.equal(I18n.useCookie(https, { secure: true, search: '' }), null)
    assert.deepEqual(https.writes, ['tr_lang=ko; Path=/; Max-Age=31536000; SameSite=Lax; Secure'])
    I18n.setLang('th', { persist: false })
    assert.equal(https.writes.at(-1), 'tr_lang=th; Path=/; Max-Age=31536000; SameSite=Lax; Secure')
    assert.equal(I18n.setLang('xx', { persist: false }), false)
    assert.equal(https.writes.length, 2, 'an unknown code writes nothing')
    // http (a dev hub): no Secure
    const http = fake('')
    I18n.useCookie(http, { secure: false, search: '' })
    assert.deepEqual(http.writes, ['tr_lang=th; Path=/; Max-Age=31536000; SameSite=Lax'])
    // a newer choice made on a server page: the cookie differs from the page's language, so it is the one to take
    const chosen = fake('a=1; tr_lang=es; b=2')
    assert.equal(I18n.useCookie(chosen, { secure: true, search: '' }), 'es')
    assert.deepEqual(chosen.writes, [], 'the cookie is left as it is')
    assert.equal(I18n.useCookie(fake('tr_lang=th'), { secure: true, search: '' }), null, 'same language: nothing to do')
    // ?lang= in the URL wins (the hub set the cookie from it already); never a reload loop
    const asked = fake('tr_lang=es')
    assert.equal(I18n.useCookie(asked, { secure: true, search: '?lang=th' }), null)
    assert.equal(asked.writes.at(-1), 'tr_lang=th; Path=/; Max-Age=31536000; SameSite=Lax; Secure')
    // anything but one of the 7 codes is no choice at all: overwritten with the language in use
    for (const bad of ['tr_lang=<script>', 'tr_lang=EN', 'tr_lang=', 'tr_lang=vi;Path=/x'.replace(';', '%3B')]) {
      const d = fake(bad)
      assert.equal(I18n.useCookie(d, { secure: true, search: '' }), null, bad)
      assert.equal(d.writes.length, 1, bad)
    }
    // turned off again: no more writes
    I18n.useCookie(null)
    const off = fake('')
    globalThis.document = off
    I18n.setLang('vi', { persist: false })
    assert.deepEqual(off.writes, [])
  } finally {
    I18n.useCookie(null)
    if (hadDoc) globalThis.document = saved
    else delete globalThis.document
    I18n.setLang('vi', { persist: false })
  }
  // only the hub's branches of boot() turn it on: world and own (the view relay and the local page are local)
  const boot = readWeb('world-local')
  const local = /const local = \(\) => \{[\s\S]*?\n {4}\};/.exec(boot)[0]
  assert.doesNotMatch(local, /useCookie|hubLang/)
  assert.equal((boot.match(/this\.hubLang\(\)/g) || []).length, 2, 'world and own branches')
  assert.match(boot, /I18n\.useCookie\(document, \{ secure: location\.protocol === 'https:', search: location\.search \}\)/)
})

// ---- tables ----

test('every language has exactly the Vietnamese keys, with the same params and shape', () => {
  const keys = Object.keys(STRINGS.vi).sort()
  assert.ok(keys.length > 50, 'the Vietnamese table is filled')
  for (const l of LANGS) {
    assert.deepEqual(Object.keys(STRINGS[l]).sort(), keys, `${l} has the same keys as vi`)
    for (const k of keys) {
      const v = STRINGS[l][k], src = STRINGS.vi[k]
      assert.equal(Array.isArray(v), Array.isArray(src), `${l}.${k} has the same shape as vi`)
      if (Array.isArray(src)) assert.equal(v.length, src.length, `${l}.${k} has as many items as vi`)
      assert.deepEqual(params(v), params(src), `${l}.${k} keeps the params of vi`)
      assert.ok((Array.isArray(v) ? v : [v]).every(s => typeof s === 'string' && s.trim()), `${l}.${k} is not empty`)
    }
  }
})

test('every tr() key used in the page exists in the tables, and every table key is used', () => {
  const used = new Set(SOURCES.flatMap(([, code]) => [...code.matchAll(/\btr\(\s*'([^']+)'/g)].map(m => m[1])))
  // the shipped island templates and kits name themselves by a key (web/presets/*.json name, web/edit-gallery.js)
  const presets = new URL('../web/presets/', import.meta.url)
  for (const f of fs.readdirSync(presets).filter(f => f.endsWith('.json') && f !== 'index.json'))
    used.add(JSON.parse(fs.readFileSync(new URL(f, presets), 'utf8')).name)
  const known = new Set(Object.keys(STRINGS.vi))
  assert.deepEqual([...used].filter(k => !known.has(k)), [], 'keys used but not defined')
  assert.deepEqual([...known].filter(k => !used.has(k)), [], 'keys defined but never used')
})

// ---- no hard-coded Vietnamese left ----

// Strips // and /* */ comments well enough for this check (it ignores comment markers inside strings).
const stripComments = line => line.replace(/\/\*.*?\*\//g, '').replace(/(^|[\s;,{}()])\/\/.*$/, '$1')

// The season, decor and pantry catalogues keep Vietnamese design notes that the page never shows.
const DESIGN_NOTES = /\b(tree|desc|window|name|group|note):\s*'[^']*'(\s*\+\s*'[^']*')*|S\.window\s*=\s*'[^']*'/g
const CATALOGUE = /^web\/(season-|decor-|office-decor|pantry-)/

test('no Vietnamese text is hard-coded in the page outside the translation tables', () => {
  const hits = SOURCES.flatMap(([file, code]) => (CATALOGUE.test(file) ? code.replace(DESIGN_NOTES, '') : code).split('\n')
    .map((l, i) => [`${file}:${i + 1}`, stripComments(l)]).filter(([, l]) => VI_CHARS.test(l)))
  assert.deepEqual(hits.map(([at, l]) => `${at}: ${l.trim().slice(0, 120)}`), [])
})

test('the two pages reach every web/ module between them, with one translation table per language', () => {
  const names = allModuleGraphs()
  const files = []
  // web/vendor/ holds React, loaded by plain <script> tags before the modules, not imported.
  const walk = (dir, pre) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { if (e.isDirectory()) { if (pre + e.name !== 'vendor') walk(dir + '/' + e.name, pre + e.name + '/') } else if (e.name.endsWith('.js')) files.push(pre + e.name.slice(0, -3)) } }
  walk(new URL('../web', import.meta.url).pathname, '')
  assert.deepEqual([...names].sort(), files.sort(), 'no module left unreachable, none missing')
  assert.deepEqual(names.filter(n => n.startsWith('i18n/')).map(n => n.slice(5)).sort(), [...LANGS].sort(), 'one table per language')
})
