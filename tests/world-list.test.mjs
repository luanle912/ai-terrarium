// The island list (web/world-list.js, GĐ6a Task 17) with a fake h() that keeps the element tree: a 1000-row list
// builds only the rows in view (44 px each) plus a few; typing filters at once; a name with HTML tags shows as text;
// the newcomer guide and the waitlist banner; the sky of eight is gone from web/world-*.js; /i/<id> opens that island.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { loadWeb, readWeb } from './web.mjs'
import { startDevHub, devLogin } from './hub-helpers.mjs'

globalThis.React ??= { createElement: () => null, Component: class {} }
const realCreate = globalThis.React.createElement
globalThis.React.createElement = (type, props, ...kids) => ({ type, props: props || {}, kids: kids.flat(Infinity) })

const { WorldList, CONNECT_PKG } = loadWeb('world-list')
const { I18n, tr } = loadWeb('i18n')
I18n.setLang('en', { persist: false })
globalThis.React.createElement = realCreate

const nodes = (el, pred, out = []) => {
  if (!el || typeof el !== 'object') return out
  if (Array.isArray(el)) return (el.forEach(n => nodes(n, pred, out)), out)
  if (el.props && pred(el)) out.push(el)
  ;(el.kids || []).forEach(n => nodes(n, pred, out))
  return out
}
const texts = el => {
  const out = []
  const walk = n => {
    if (n == null || n === false || n === true) return
    if (typeof n === 'string' || typeof n === 'number') return void out.push(String(n))
    if (Array.isArray(n)) return n.forEach(walk)
    ;(n.kids || []).forEach(walk)
  }
  walk(el)
  return out.join(' ')
}
const ID = i => { let s = ''; for (let k = 0; k < 4; k++, i >>= 5) s = 'abcdefghijklmnopqrstuvwxyz234567'[i & 31] + s; return 'a'.repeat(12) + s }
const rowsOf = n => {
  const m = new Map()
  for (let i = 0; i < n; i++) {
    const id = ID(i)
    m.set(id, { id, name: 'Island ' + i, online: i % 3 !== 0, busy: i % 5 })
  }
  return m
}
// A host the way world-render.js drives the list: st is kept, every callback changes it and the test renders again.
const harness = (rows, extra = {}) => {
  const st = { q: '', onlineOnly: false, scrollTop: 0, viewH: 440, ...extra }
  const opened = []
  const cb = {
    set: p => Object.assign(st, p),
    open: id => opened.push(id),
    openMine: () => opened.push('mine'),
    closeGuide: () => (st.guideClosed = true),
    copyCmd: text => opened.push('copy:' + text),
  }
  const render = (o = {}) =>
    WorldList.render({ rows, st, cb, mine: null, waitlist: null, guide: null, origin: 'https://hub.example.com', ...o })
  return { st, cb, opened, render }
}
const listRows = el => nodes(el, n => n.props.role === 'listitem')

test('a 1000-row list builds only the rows in view plus a small buffer, 44 px each', () => {
  assert.equal(WorldList.ROW_H, 44)
  const { render, st, cb } = harness(rowsOf(1000))
  const el = render()
  const shown = listRows(el)
  const most = Math.ceil(440 / 44) + 2 * WorldList.BUFFER + 1
  assert.ok(shown.length > 0 && shown.length <= most, `${shown.length} rows built, at most ${most}`)
  const body = nodes(el, n => n.props['data-list-body'])[0]
  assert.equal(body.props.style.height, 1000 * 44, 'the body is as tall as every row')
  // scrolled to the middle: rows from there, still only a window of them
  cb.set({ scrollTop: 500 * 44 })
  const mid = listRows(render())
  assert.ok(mid.length <= most)
  const tops = mid.map(r => r.props.style.top)
  assert.ok(Math.min(...tops) <= 500 * 44 && Math.max(...tops) >= 500 * 44 + 400, 'the rows cover the view')
  assert.equal(st.scrollTop, 500 * 44)
  assert.deepEqual(WorldList.listWindow(0, 440, 3), { from: 0, to: 3 })
  assert.deepEqual(WorldList.listWindow(0, 0, 0), { from: 0, to: 0 })
})

test('typing in the search filters at once; the online switch keeps only online islands', () => {
  const { render, st } = harness(rowsOf(1000))
  const input = nodes(render(), n => n.type === 'input' && n.props.type === 'search')[0]
  assert.ok(input, 'an <input type="search">')
  input.props.onChange({ target: { value: 'island 99' } })
  assert.equal(st.q, 'island 99')
  assert.equal(st.scrollTop, 0, 'a new search starts at the top')
  const got = listRows(render()).map(r => texts(r))
  assert.ok(got.length >= 1 && got.length <= 11, got.join('|'))
  assert.ok(got.every(t => /Island 99/.test(t)), got.join('|'))
  const sw = nodes(render(), n => n.type === 'input' && n.props.type === 'checkbox')[0]
  assert.ok(sw, 'the "online" switch')
  sw.props.onChange({ target: { checked: true } })
  assert.equal(st.onlineOnly, true)
  st.q = ''
  const el = render()
  const body = nodes(el, n => n.props['data-list-body'])[0]
  assert.equal(body.props.style.height, [...rowsOf(1000).values()].filter(r => r.online).length * 44)
  assert.ok(listRows(el).length > 0)
  assert.ok(listRows(el).every(r => nodes(r, n => n.props.className === 'wl-dot is-on').length === 1), 'only online rows')
  st.q = 'no such island'
  assert.match(texts(render()), /No island matches/)
})

// QA H-22: an online island's dot is its owner's colour (the hub's row); offline stays grey, no colour stays green.
test('the list dot shows the island colour while online', () => {
  const rows = new Map([
    [ID(0), { id: ID(0), name: 'Coloured', online: true, busy: 1, color: '#7b6cd9' }],
    [ID(1), { id: ID(1), name: 'Asleep', online: false, busy: 0, color: '#7b6cd9' }],
    [ID(2), { id: ID(2), name: 'Plain', online: true, busy: 0, color: null }],
  ])
  const el = harness(rows).render()
  const dot = name => nodes(listRows(el).find(r => texts(r).includes(name)), n => /^wl-dot/.test(n.props.className))[0]
  assert.equal(dot('Coloured').props.style.background, '#7b6cd9')
  assert.equal(dot('Coloured').props.className, 'wl-dot is-on')
  assert.equal(dot('Asleep').props.style, undefined, 'offline: the grey of .wl-dot')
  assert.equal(dot('Asleep').props.className, 'wl-dot')
  assert.equal(dot('Plain').props.style, undefined, 'no colour: the green of .wl-dot.is-on')
})

test('a name with HTML tags is shown as text, never as markup', () => {
  const id = 'abcdefghijklmnop'
  const rows = new Map([[id, { id, name: '<img src=x onerror=alert(1)>', online: true, busy: 2 }]])
  const { render, opened } = harness(rows)
  const el = render()
  assert.equal(nodes(el, n => 'dangerouslySetInnerHTML' in n.props).length, 0)
  const row = listRows(el)[0]
  assert.ok(texts(row).includes('<img src=x onerror=alert(1)>'), 'the tags are plain text')
  assert.ok(texts(row).includes('2'), 'the busy count')
  nodes(row, n => typeof n.props.onClick === 'function')[0].props.onClick()
  assert.deepEqual(opened, [id])
  const src = readWeb('world-list')
  assert.doesNotMatch(src, /innerHTML|dangerouslySetInnerHTML|insertAdjacentHTML/)
})

test('my island leads the list and is marked; the waitlist banner says the position', () => {
  const rows = rowsOf(20), mine = ID(19)
  const { render } = harness(rows)
  const el = render({ mine })
  const first = listRows(el)[0]
  assert.match(texts(first), /Island 19/)
  assert.match(texts(first), /Your island/)
  assert.match(texts(render({ waitlist: { position: 7 } })), /waitlist.*7|7.*waitlist/i)
  assert.doesNotMatch(texts(render()), /waitlist/i)
})

test('the newcomer guide: three steps, open my island, the connect command with a copy button, and a close button', () => {
  const { render, opened, st } = harness(rowsOf(3))
  const el = render({ guide: true })
  const t = texts(el)
  assert.match(t, /1\..*2\..*3\./s)
  // (QA P-10: the command the published connector installs, pinned, never `node server.js join` of a checkout)
  const cmd = 'npx ' + CONNECT_PKG + ' connect --hub https://hub.example.com'
  assert.ok(t.includes(cmd), t)
  assert.doesNotMatch(t, /server\.js|Claude Code/)
  const btns = nodes(el, n => n.type === 'button' && n.props['data-guide'])
  assert.deepEqual(btns.map(b => b.props['data-guide']).sort(), ['close', 'copy', 'mine'])
  btns.find(b => b.props['data-guide'] === 'copy').props.onClick()
  assert.deepEqual(opened.splice(0), ['copy:' + cmd])
  assert.ok(texts(render({ guide: true, copied: true })).includes(tr('world.guide.copied')))
  btns.find(b => b.props['data-guide'] === 'mine').props.onClick()
  assert.deepEqual(opened, ['mine'])
  btns.find(b => b.props['data-guide'] === 'close').props.onClick()
  assert.equal(st.guideClosed, true)
  assert.doesNotMatch(texts(render({ guide: false })), /connect --hub/)
})

test('the guide\'s package is the published one at this version (package.json)', async () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(CONNECT_PKG, pkg.name + '@' + pkg.version)
})

test('the search box\'s placeholder is short enough for a phone; its name says it in full (QA H-29)', () => {
  const { render } = harness(rowsOf(3))
  const [box] = nodes(render(), n => n.type === 'input' && n.props.type === 'search')
  assert.ok(box.props.placeholder.length <= 16, box.props.placeholder)
  assert.ok(box.props['aria-label'].length > box.props.placeholder.length)
})

test('the guide remembers being closed in localStorage, and a storage that throws is no failure', () => {
  const store = new Map()
  globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) }
  assert.equal(WorldList.guideClosed(), false)
  WorldList.closeGuide()
  assert.equal(WorldList.guideClosed(), true)
  globalThis.localStorage = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('denied') } }
  assert.equal(WorldList.guideClosed(), false)
  assert.doesNotThrow(() => WorldList.closeGuide())
  delete globalThis.localStorage
})

test('islandPath: /i/<id> names an island, anything else is the list', () => {
  assert.equal(WorldList.islandPath('/i/abcdefghijklmnop'), 'abcdefghijklmnop')
  assert.equal(WorldList.islandPath('/'), null)
  assert.equal(WorldList.islandPath('/i/ABC'), null)
  assert.equal(WorldList.islandPath('/i/abcdefghijklmnop/x'), null)
})

test('the sky of eight is gone from the world view', () => {
  const files = readdirSync(new URL('../web/', import.meta.url))
    .filter(f => /^world-.*\.js$/.test(f) || f === 'island-scene.js')
    .map(f => f.slice(0, -3))
  assert.ok(files.length >= 10)
  for (const f of files)
    for (const bad of [/WorldLogic\.SLOTS/, /drawSky8/, /skyLayout/, /validSlot/, /world\.slot\.full/, /OFF_MS/, /SHARE_LABEL/])
      assert.doesNotMatch(readWeb(f), bad, f + ' ' + bad)
  // views are 'list' and 'one'; the page reads /i/<id> and writes it with pushState
  assert.match(readWeb('world-render'), /pushState/)
  assert.match(readWeb('main'), /import '\.\/world-list\.js';/)
})

test('GET /i/<id> serves the page with every asset under /web/, so a deep link loads', async () => {
  const h = await startDevHub()
  try {
    const login = await devLogin(h.url, 'list@example.com')
    const r = await fetch(h.url + '/i/abcdefghijklmnop', { headers: { cookie: login.cookie } })
    assert.equal(r.status, 200)
    const html = await r.text()
    const urls = [...html.matchAll(/\s(?:src|href)="([^"]+)"/g)].map(m => m[1]).filter(u => !/^https:/.test(u))
    assert.ok(urls.length >= 4, urls.join(' '))
    for (const u of urls) {
      const abs = new URL(u, h.url + '/i/abcdefghijklmnop')
      // (the tab icon is the hub's own /favicon.ico, linked in the copy the hub serves: hub/csp.js withIcon)
      assert.ok(abs.pathname.startsWith('/web/') || abs.pathname === '/favicon.ico', u + ' resolves to ' + abs.pathname)
      assert.equal((await fetch(abs)).status, 200, abs.pathname)
    }
    // signed out: through the login, back to the same island
    const out = await fetch(h.url + '/i/abcdefghijklmnop', { redirect: 'manual' })
    assert.equal(out.status, 302)
    assert.match(decodeURIComponent(out.headers.get('set-cookie') || ''), /\/i\/abcdefghijklmnop/)
  } finally {
    await h.close()
  }
})

test('while a strip (notice or lost link) shows at the top, the list leaves it room', () => {
  const { render } = harness(rowsOf(3))
  assert.equal(render({ guide: true }).props.className, 'wl')
  assert.equal(render({ guide: true, band: true }).props.className, 'wl has-band')
  assert.equal(render({ band: true, hidden: true }).props.className, 'wl is-hidden has-band')
  assert.match(readWeb('world-render'), /band: this\.linkBandOn\(\)/)
})
