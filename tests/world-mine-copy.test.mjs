// The "Của tôi" (Mine) sheet's words against the hub's own pages (ux4): relative times as /me says them (H-13, P-09),
// colour swatches by name (H-17), the heading and the tab title after a rename (N-03), machines and the pinned
// connect command (N-04).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

import { loadWorldLogic } from './load-world-logic.mjs'
import { loadI18n } from './load-i18n.mjs'
import { loadWeb } from './web.mjs'

globalThis.React ??= { createElement: () => null, Component: class {} }
const require = createRequire(import.meta.url)
const HubStrings = require('../hub/strings.js')
const W = loadWorldLogic()
const I18n = loadI18n('vi')
const src = f => readFileSync(new URL(`../web/${f}.js`, import.meta.url), 'utf8')
const { I18N_STRINGS } = loadWeb('i18n')
const LANGS = Object.keys(I18N_STRINGS)

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR
const NOW = Date.UTC(2026, 11, 6, 12, 0, 0)

test('H-13: the Mine sheet says how long ago, in the words of the hub\'s pages, in all 7 languages', () => {
  const deltas = [-10_000, 3000, -3 * MIN, -59 * MIN, -2 * HOUR, -26 * HOUR, -3 * DAY, -29 * DAY,
    17 * HOUR, 4 * HOUR + MIN, 3 * DAY, 90_000]
  for (const lang of LANGS) {
    I18n.setLang(lang, { persist: false })
    const justNow = I18N_STRINGS[lang]['world.time.justNow']
    assert.equal(justNow, HubStrings.t(lang, 'page.justNow'), lang + ': "just now" as the hub says it')
    for (const d of deltas)
      assert.equal(W.relTime(NOW + d, NOW, I18n.locale, justNow), HubStrings.relTime(lang, NOW + d, NOW), `${lang} ${d}`)
    // 30 days and more: the date, with its year (never "06-12", whose order is ambiguous)
    assert.match(W.relTime(NOW - 40 * DAY, NOW, I18n.locale, justNow), /2026|2569/, lang) // (Thai counts Buddhist years)
    assert.match(W.dayText(NOW + 5 * DAY, I18n.locale), /2026|2569/, lang) // (Thai counts Buddhist years)
  }
  I18n.setLang('vi', { persist: false })
  assert.equal(W.relTime(NaN, NOW, 'vi-VN', 'vừa xong'), '—')
})

test('H-13: the sheet and its notices use relative times; the exact time is kept on hover', () => {
  const panel = src('world-panel'), ui = src('world-ui'), link = src('world-link-ui')
  assert.doesNotMatch(panel + link + ui.replace(/export const when = [\s\S]*?\n};\n/, ''), /time: when\(/,
    'no absolute local time in the sheet\'s words')
  assert.match(panel, /'world\.mine\.newDevice', \{ name: [^}]*time: relText\(x\.createdAt\)/)
  assert.match(panel, /'world\.mine\.lastSent', \{ time: relText\(sent\) \}/)
  assert.match(panel, /'world\.mine\.removalAt', \{ time: dateText\(isl\.removalAt\) \}/)
  assert.match(ui, /'world\.save\.tooManyAt', \{ time: relText\(e\.retryAt\) \}/)
  assert.match(link, /'world\.notice\.removal_soon\.at', \{ time: dateText\(d\.removalAt\) \}/)
  assert.equal((panel.match(/title: when\(/g) || []).length, 3, 'the exact time on hover: removal, new machine, last sent')
  for (const lang of LANGS) {
    const T = I18N_STRINGS[lang]
    for (const k of ['world.mine.newDevice', 'world.mine.lastSent', 'world.save.tooManyAt'])
      assert.match(T[k], /\{time\}/, `${lang} ${k}`)
    // no "at {time}" left: the time is now "3 minutes ago" or "in 17 hours"
    assert.doesNotMatch(T['world.mine.lastSent'], /lúc|\bat\b|a las|に送信|에 전송|发送于/, lang)
  }
  assert.equal(I18N_STRINGS.en['world.mine.lastSent'], 'last sent {time}')
  assert.equal(I18N_STRINGS.vi['world.mine.lastSent'], 'gửi lần cuối {time}')
})

test('H-17: the colour swatches are named as on /me, in all 7 languages, never read out as a hex code', () => {
  const pages = readFileSync(new URL('../hub/pages.js', import.meta.url), 'utf8')
  const hubNames = JSON.parse(/const COLOR_NAMES = (\[[^\]]*\])/.exec(pages)[1].replace(/'/g, '"'))
  const hubColors = JSON.parse(/const ISLAND_COLORS = (\[[^\]]*\])/.exec(pages)[1].replace(/'/g, '"'))
  assert.deepEqual([...W.ISLAND_COLORS], hubColors)
  assert.deepEqual([...W.ISLAND_COLOR_NAMES], hubNames)
  const { colourName } = loadWeb('world-ui')
  for (const lang of LANGS) {
    I18n.setLang(lang, { persist: false })
    hubColors.forEach((c, i) => {
      assert.equal(I18N_STRINGS[lang]['world.colour.' + hubNames[i]], HubStrings.t(lang, 'me.colorName.' + hubNames[i]),
        `${lang} ${hubNames[i]}`)
      assert.equal(colourName(c), HubStrings.t(lang, 'me.colorName.' + hubNames[i]), `${lang} ${c}`)
      assert.equal(colourName(c.toUpperCase()), colourName(c))
    })
  }
  I18n.setLang('en', { persist: false })
  assert.equal(colourName('#123456'), 'Color #123456', 'a colour the hub never gave: its code, as before')
  I18n.setLang('vi', { persist: false })
  const panel = src('world-panel')
  assert.match(panel, /title: colourName\(c\)/)
  assert.match(panel, /'aria-label': colourName\(c\)/)
})

test('N-03: after a rename the sheet\'s heading and the tab title say the new name at once', () => {
  const row = { id: 'abcdefghijklmnop', name: 'Indigo Meadow' }
  // /api/v1/me's island (fresh after a save) wins over the list row, which is not kept current while watching
  assert.equal(W.ownName(row, { id: row.id, name: 'Đảo Mây Hồng' }), 'Đảo Mây Hồng')
  assert.equal(W.ownName(row, null), 'Indigo Meadow')
  assert.equal(W.ownName(null, { id: row.id, name: 'Đảo Mây Hồng' }), 'Đảo Mây Hồng', 'hidden: no row')
  assert.equal(W.ownName(row, { id: 'qrstuvwxyzabcdef', name: 'Other' }), 'Indigo Meadow', 'another island')
  assert.equal(W.ownName(row, { id: row.id, name: '' }), 'Indigo Meadow')
  assert.equal(W.ownName(null, null), '')
  assert.match(src('world-panel'), /title: WorldLogic\.ownName\(mine, isl\) \|\| tr\('world\.mine\.fallbackName'\)/)
  assert.match(src('world-render'), /WorldLogic\.ownName\(shownIsl, w\.mine && w\.mine\.island\)/)
  // the save's answer goes into the sheet's island right away (the /api/v1/me read after it confirms)
  assert.match(src('world-state'), /w\.mine = \{\s*\.\.\.w\.mine,\s*island: \{\s*\.\.\.w\.mine\.island,\s*name: i\.name,/)
})

test('N-04: the Mine sheet says machines, as /me does, and pairs with the guide\'s pinned connect command', () => {
  const MINE_KEYS = ['world.mine.devices.heading', 'world.mine.devices.empty', 'world.mine.devicesError',
    'world.mine.revoke.thisDevice', 'world.mine.newDevices', 'world.mine.newDevice', 'world.mine.link.manage',
    'world.mine.notSending', 'world.revoke.failed', 'world.sheet.noDevice']
  for (const k of MINE_KEYS) assert.doesNotMatch(I18N_STRINGS.en[k], /device/i, 'en ' + k)
  assert.equal(I18N_STRINGS.en['world.mine.devices.heading'], 'PAIRED MACHINES')
  assert.equal(I18N_STRINGS.en['world.mine.devices.empty'], HubStrings.t('en', 'me.noMachines'))
  // the word /me uses for a machine, in every language
  const word = { vi: 'máy', en: 'machine', ja: 'マシン', ko: '컴퓨터', zh: '电脑', es: 'equipo', th: 'เครื่อง' }
  for (const lang of LANGS) {
    const T = I18N_STRINGS[lang]
    assert.ok(HubStrings.t(lang, 'me.machines').toLowerCase().includes(word[lang].slice(0, 6)) ||
      HubStrings.t(lang, 'me.noMachines').toLowerCase().includes(word[lang]), lang + ': /me says ' + word[lang])
    for (const k of MINE_KEYS) assert.ok(T[k].toLowerCase().includes(word[lang]), `${lang} ${k}: ${T[k]}`)
    // vendor-neutral: no "plugin's server" step, which the hub does not have
    assert.doesNotMatch(T['world.mine.notSending'], /plugin|server|プラグイン|플러그인|插件|ปลั๊กอิน|サーバー|서버|服务器|เซิร์ฟเวอร์/i, lang)
  }
  const panel = src('world-panel'), list = src('world-list')
  assert.match(list, /export const connectCmd = origin => 'npx ' \+ CONNECT_PKG \+ ' connect --hub ' \+ origin;/)
  assert.match(panel, /import \{ connectCmd \} from '\.\/world-list\.js';/)
  assert.match(panel, /send === 'none' &&[\s\S]{0,400}tr\('world\.mine\.notSending'\)[\s\S]{0,400}connectCmd\(location\.origin\)/)
  assert.match(panel, /copyCmd\(connectCmd\(location\.origin\)\)/)
})
