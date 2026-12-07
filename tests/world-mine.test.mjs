// The page's island panels against what the hub really sends (final fix wave, review B I1..I5): the watched island's
// look and status from its own frame, "waiting for its machine" for `waking`, my machines from /api/v1/me's device
// shape, stored notices on `/`, and the hub's reason for a refused rename.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

import { loadWorldLogic } from './load-world-logic.mjs'
import { loadI18n } from './load-i18n.mjs'
import { loadWeb } from './web.mjs'

globalThis.React ??= { createElement: () => null, Component: class {} }
const W = loadWorldLogic()
const src = f => readFileSync(new URL(`../web/${f}.js`, import.meta.url), 'utf8')
const { I18N_STRINGS } = loadWeb('i18n')
const LANGS = Object.keys(I18N_STRINGS)
const OFF = W.OFFLINE_ALPHA

test('I1: the watched island is drawn from its own frame: row offline + frame online is not dimmed', () => {
  assert.equal(W.lookAlpha(OFF, 'online', OFF), 1, 'frozen offline row, live frame')
  assert.equal(W.lookAlpha(OFF, 'private', OFF), 1)
  assert.equal(W.lookAlpha(1, 'offline', OFF), OFF, 'live row, frame says offline')
  assert.equal(W.lookAlpha(1, 'waking', OFF), OFF)
  assert.equal(W.lookAlpha(0.8, null, OFF), 0.8, 'no frame yet: the row decides')
  assert.equal(W.islandStatus({ online: false }, 'online'), 'online')
  assert.equal(W.islandStatus({ online: true }, 'offline'), 'offline')
  assert.equal(W.islandStatus({ online: true }, null), 'online')
  assert.equal(W.islandStatus(null, 'private'), 'online')
  // the page uses them: world-draw's look and both panels
  assert.match(src('world-draw'), /WorldLogic\.lookAlpha\(/)
  assert.match(src('world-panel'), /WorldLogic\.islandStatus\(/)
  assert.match(src('world-panel'), /WorldLogic\.mineSend\(/)
})

test('I1: my island\'s panel reads my machines from the frame, a hidden island (no row) included', () => {
  assert.equal(W.mineSend({ online: false }, 'online', true), 'sending', 'frozen row, live frame')
  assert.equal(W.mineSend(null, 'online', true), 'sending', 'hidden by an admin: no row, machines sending')
  assert.equal(W.mineSend(null, 'private', true), 'sending')
  assert.equal(W.mineSend({ online: true }, 'offline', true), 'off')
  assert.equal(W.mineSend(null, 'offline', false), 'none', 'never paired')
  assert.equal(W.mineSend(null, null, undefined), 'none', 'nothing known yet')
  assert.equal(W.mineSend(null, null, true), 'off')
  assert.equal(W.mineSend({ online: true }, null, true), 'sending')
})

test('I2: waking reads "waiting for its machine", in all 7 tables', () => {
  assert.equal(W.islandStatus({ online: false }, 'waking'), 'waking')
  assert.equal(W.mineSend({ online: false }, 'waking', true), 'waking')
  for (const l of LANGS) {
    const v = I18N_STRINGS[l]['world.island.waking']
    assert.ok(typeof v === 'string' && v && v !== I18N_STRINGS[l]['world.island.offline'], l)
  }
  assert.match(I18N_STRINGS.vi['world.island.waking'], /chờ máy/)
  assert.match(src('world-panel'), /'world\.island\.waking'/)
})

test('I3: /api/v1/me devices carry isNew and send, and the panel reads exactly those', async () => {
  const { startDevHub, devLogin, pairDevice, sendAgents, getJson } = await import('./hub-helpers.mjs')
  const h = await startDevHub()
  try {
    let a = await devLogin(h.url, 'an@example.com')
    const d1 = await pairDevice(h.url, a, 'Mac 1')
    await pairDevice(h.url, a, 'Mac 2')
    await sendAgents(h.url, d1.token, { v: 1, seq: 0, agents: [] })
    let me = await getJson(h.url, '/api/v1/me', a)
    const byName = n => me.devices.find(x => x.name === n)
    assert.equal(byName('Mac 1').send, 'sending')
    assert.equal(byName('Mac 2').send, 'offline')
    assert.equal(byName('Mac 1').isNew, true)
    for (const x of me.devices) assert.ok(Number.isFinite(x.createdAt) && 'lastUsedAt' in x)
    h.clock.advance(2 * 86400000)
    a = await devLogin(h.url, 'an@example.com') // a domain hub's session lasts a day
    me = await getJson(h.url, '/api/v1/me', a)
    assert.equal(byName('Mac 1').isNew, false, 'two days later the machine is no longer new')
    assert.equal(byName('Mac 1').send, 'offline')
  } finally { await h.close() }
  const p = src('world-panel')
  assert.match(p, /x\.isNew/)
  assert.match(p, /SEND_LABEL\.get\(x\.send\)/)
  assert.match(p, /x\.lastUsedAt/)
  assert.doesNotMatch(p, /x\.lastAt\b/, 'the hub sends no lastAt')
})

test('I4: the newest unread stored notice shows on the stage, once closed it stays closed', () => {
  const ns = [
    { id: 3, kind: 'device_added', data: { name: 'Mac' }, at: 3 },
    { id: 9, kind: 'removal_soon', data: { removalAt: 99 }, at: 9 },
    { id: 7, kind: 'island_hidden', data: { reason: 'x' }, at: 7 },
    { id: 12, kind: 'from_the_future', data: null, at: 12 },
  ]
  const ok = n => n.kind !== 'from_the_future'
  assert.equal(W.storedNotice(ns, new Set(), ok).id, 9)
  assert.equal(W.storedNotice(ns, new Set([9]), ok).id, 7)
  assert.equal(W.storedNotice(ns, new Set([9, 7, 3]), ok), null)
  assert.equal(W.storedNotice(null, null, ok), null)
  const ui = src('world-link-ui') + src('world-state')
  assert.match(ui, /WorldLogic\.storedNotice\(/)
  assert.match(ui, /'\/api\/v1\/me\/notices\/read'/)
  for (const l of LANGS) {
    for (const k of ['world.notice.island_hidden.reason', 'world.notice.removal_soon.at', 'world.mine.removalAt',
      'world.mine.hidden', 'world.mine.hiddenReason'])
      assert.ok(I18N_STRINGS[l][k], l + ' ' + k)
  }
})

test('I5: a refused rename says the hub\'s reason, held and the retry time; the rule is 3–24', () => {
  const err = (status, error) => W.saveError(status, { error })
  for (const r of ['too_short', 'too_long', 'bad_chars', 'mixed_script', 'banned_word'])
    assert.equal(err(422, { code: 'name_invalid', reason: r }).code, r)
  assert.equal(err(422, { code: 'name_invalid', reason: 'weird' }).code, 'name')
  assert.equal(err(409, { code: 'name_taken' }).code, 'taken')
  assert.equal(err(409, { code: 'name_held' }).code, 'held')
  assert.deepEqual(err(429, { code: 'rate_limited', retryAt: 5 }), { code: 'tooManyAt', retryAt: 5 })
  assert.equal(err(429, { code: 'rate_limited' }).code, 'tooMany')
  assert.equal(W.saveError(0, null).code, 'failed')
  // each code says its own words (world-ui.js saveErrText), the daily limit with the hub's time
  loadI18n('vi')
  const { saveErrText } = loadWeb('world-ui')
  const texts = ['too_short', 'too_long', 'bad_chars', 'mixed_script', 'banned_word', 'name', 'taken', 'held', 'tooMany']
    .map(code => saveErrText({ code }))
  assert.equal(new Set(texts).size, texts.length, 'every reason has its own text')
  assert.match(saveErrText({ code: 'too_short' }), /3/)
  assert.doesNotMatch(saveErrText({ code: 'tooManyAt', retryAt: Date.UTC(2026, 11, 3) }), /\{time\}/)
  for (const l of LANGS) {
    const t = I18N_STRINGS[l]
    assert.match(t['world.nameErr'], /3/, l)
    assert.doesNotMatch(t['world.nameErr'], /1[–-]24/, l)
    for (const k of ['world.nameErr.too_short', 'world.nameErr.too_long', 'world.nameErr.bad_chars',
      'world.nameErr.mixed_script', 'world.nameErr.banned_word', 'world.save.held', 'world.save.tooManyAt'])
      assert.ok(t[k], l + ' ' + k)
    assert.match(t['world.save.tooManyAt'], /\{time\}/, l)
  }
  assert.match(src('world-state'), /WorldLogic\.saveError\(/)
  // QA H-08: a name that mixes alphabets has its own words, never the banned-word text, in every language
  for (const l of LANGS) {
    loadI18n(l)
    assert.notEqual(saveErrText({ code: 'mixed_script' }), saveErrText({ code: 'banned_word' }), l)
    assert.notEqual(saveErrText({ code: 'mixed_script' }), saveErrText({ code: 'name' }), l)
  }
})

// QA H-22: everyone sees the colour now (the list row), so the island sheet shows it and the Mine sheet no longer says
// only the owner does.
test('the island sheet\'s swatch is the row\'s colour; the "only you see it" note is gone', () => {
  const p = src('world-panel')
  assert.match(p, /icon: swatch\(meta\.color \|\| GOLD\)/)
  assert.doesNotMatch(p, /colorNote/)
  for (const l of LANGS) assert.equal(I18N_STRINGS[l]['world.mine.edit.colorNote'], undefined, l)
})

test('every world-ui export a world-*.js module calls is imported there (a missing one is a ReferenceError)', () => {
  const ui = Object.keys(loadWeb('world-ui'))
  const files = readdirSync(new URL('../web/', import.meta.url)).filter(f => /^world-.*\.js$/.test(f) && f !== 'world-ui.js')
  const missing = []
  for (const f of files) {
    const code = src(f.slice(0, -3))
    const m = /import \{([^}]*)\} from '\.\/world-ui\.js';/.exec(code)
    const imported = new Set(m ? m[1].split(',').map(s => s.trim()).filter(Boolean) : [])
    // code only: no imports, no comments, no string contents
    const body = code.replace(/^import [^;]*;$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1')
      .replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g, "''").replace(/\/\^[^/\n]*\$\//g, '//')
      .replace(/\.\.\./g, ' ') // a spread is a use
    for (const name of ui) {
      const used = new RegExp(`(?<![.\\w$])${name}\\b`).test(body)
      if (used && !imported.has(name)) missing.push(`${f}: ${name}`)
      if (!used && imported.has(name)) missing.push(`${f}: ${name} imported but unused`)
    }
  }
  assert.deepEqual(missing, [])
})
