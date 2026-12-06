// The island sheets' actions on the hub (web/world-sheet-actions.js, QA 06/12): Copy link (P-03, US-07), "Reported
// today" once a report went this UTC day (P-15, US-17 AC2), and the Mine sheet's foot: no dead localhost link (H-12),
// account deletion only behind a link named for it, and how a machine goes back to Local (H-11, US-14).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWeb } from './web.mjs'
import { loadPage } from './scene-oplog.mjs'

// h() is React.createElement as the modules load: a fake that keeps the element tree
let R
Object.defineProperty(globalThis, 'React', {
  configurable: true,
  get: () => R,
  set: v => {
    R = { ...v, createElement: (type, props, ...kids) => ({ type, props: props || {}, kids: kids.flat(Infinity) }) }
  },
})
loadPage()
const { ClaudeOffice } = loadWeb('office')
const { SheetMarks } = loadWeb('world-sheet-actions')
const { tr } = loadWeb('i18n')

const ME = 'abcdefghijklmnop', OTHER = 'zzzzzzzzzzzzzzzz'
const DAY = 86400000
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
    if (n == null || n === false) return
    if (typeof n === 'string' || typeof n === 'number') return void out.push(String(n))
    if (Array.isArray(n)) return n.forEach(walk)
    ;(n.kids || []).forEach(walk)
  }
  walk(el)
  return out.join('')
}
const memStore = () => {
  const m = new Map()
  return { m, getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }
}
function host({ storage = memStore(), sendJson } = {}) {
  const P = ClaudeOffice.prototype
  const o = Object.create(P)
  o.world = { me: { islandId: ME, role: 'member' }, report: null, reportSent: null, copied: null }
  o.storage = storage
  o.renders = 0
  o.forceUpdate = () => o.renders++
  o.myIslandId = () => ME
  o.sendJson = sendJson || (async () => ({ status: 204 }))
  return o
}
const settle = async (n = 4) => { for (let i = 0; i < n; i++) await new Promise(r => setTimeout(r, 0)) }

test('reportedToday: one UTC day per island and account; other days dropped; a throwing storage remembers nothing', () => {
  const st = memStore(), t = 20000 * DAY + 5000
  assert.equal(SheetMarks.reportedToday(st, ME, OTHER, t), false)
  SheetMarks.markReported(st, ME, OTHER, t)
  assert.equal(SheetMarks.reportedToday(st, ME, OTHER, t + 1000), true)
  assert.equal(SheetMarks.reportedToday(st, 'another-account', OTHER, t), false)
  assert.equal(SheetMarks.reportedToday(st, ME, OTHER, t + DAY), false, 'the next UTC day: may report again')
  SheetMarks.markReported(st, ME, 'yyyyyyyyyyyyyyyy', t + DAY)
  assert.deepEqual(Object.keys(JSON.parse(st.m.get(SheetMarks.REPORTS_KEY))), [ME + '|yyyyyyyyyyyyyyyy'])
  const bad = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } }
  assert.doesNotThrow(() => SheetMarks.markReported(bad, ME, OTHER, t))
  assert.equal(SheetMarks.reportedToday(bad, ME, OTHER, t), false)
  assert.equal(SheetMarks.reportedToday(null, ME, OTHER, t), false)
})

test('after a report is sent the button reads "Reported today" and is disabled, also after a reload', async () => {
  const st = memStore()
  const o = host({ storage: st })
  const meta = { id: OTHER, name: 'Far Isle' }
  const btn = () => nodes(o.reportControls(meta), n => n.props['data-action'] === 'report')[0]
  assert.equal(btn().props.disabled, false)
  assert.equal(texts(btn()), tr('world.report.button'))
  btn().props.onClick()
  assert.equal(o.world.report.id, OTHER)
  o.sendReport(OTHER)
  await settle()
  assert.equal(o.world.reportSent, OTHER)
  assert.equal(btn().props.disabled, true)
  assert.equal(texts(btn()), tr('world.report.done'))
  assert.ok(texts(o.reportControls(meta)).includes(tr('world.report.sent')))
  // a reload: a new page, the same browser storage
  const again = host({ storage: st })
  const b2 = nodes(again.reportControls(meta), n => n.props['data-action'] === 'report')[0]
  assert.equal(b2.props.disabled, true)
  assert.equal(texts(b2), tr('world.report.done'))
  assert.ok(!texts(again.reportControls(meta)).includes(tr('world.report.sent')), 'no "sent" line after a reload')
})

test('a refused report is not remembered', async () => {
  const st = memStore()
  const o = host({ storage: st, sendJson: async () => ({ status: 429 }) })
  o.world.report = { id: OTHER, reason: 'name', note: '', busy: false, err: null }
  o.sendReport(OTHER)
  await settle()
  assert.equal(o.world.report.err, tr('world.report.tooMany'))
  assert.equal(SheetMarks.reportedToday(st, ME, OTHER), false)
})

test('Copy link copies /i/<id> and says so; a refused clipboard shows the address to copy by hand', async () => {
  const o = host()
  const copied = []
  const nav = globalThis.navigator
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { clipboard: { writeText: async t => void copied.push(t) } },
  })
  try {
    const url = o.islandUrl(OTHER)
    assert.ok(url.endsWith('/i/' + OTHER), url)
    const button = () => nodes(o.copyLinkButton(OTHER), n => n.props['data-action'] === 'copy-link')[0]
    assert.equal(texts(button()), tr('world.share.copy'))
    button().props.onClick()
    await settle()
    assert.deepEqual(copied, [url])
    assert.ok(texts(o.copyLinkButton(OTHER)).includes(tr('world.share.copied')))
    assert.ok(!texts(o.copyLinkButton(ME)).includes(tr('world.share.copied')), 'only on the island copied')
    clearTimeout(o.world.copiedTimer)
    globalThis.navigator.clipboard.writeText = async () => { throw new Error('denied') }
    button().props.onClick()
    await settle()
    assert.ok(texts(o.copyLinkButton(OTHER)).includes(url), 'the address, to copy by hand')
  } finally {
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: nav })
  }
})

test('the Mine sheet\'s foot: Copy link, Manage, the way back to Local, and Delete named as such; no localhost', () => {
  const o = host()
  const el = o.mineLinks()
  const links = nodes(el, n => n.type === 'a').map(a => a.props.href)
  assert.deepEqual(links, ['/me', '/me/delete'])
  assert.ok(!JSON.stringify(el).includes('localhost'))
  const del = nodes(el, n => n.props['data-action'] === 'delete-account')[0]
  assert.equal(texts(del), tr('world.mine.link.delete'))
  assert.ok(texts(el).includes('terrarium disconnect'))
  assert.equal(nodes(el, n => n.props['data-action'] === 'copy-link').length, 1)
  // every language names deletion as what it is and explains the way back
  const { I18N_STRINGS } = loadWeb('i18n')
  for (const [lang, t] of Object.entries(I18N_STRINGS)) {
    assert.ok(t['world.mine.link.delete'], lang)
    assert.ok(t['world.mine.backLocal.before'] && t['world.mine.backLocal.after'], lang)
    assert.equal(t['world.mine.link.leave'], undefined, lang)
  }
})

test('the hub\'s 409 already_reported (another browser, the same day): "Already reported today" and the button off', async () => {
  const st = memStore()
  const o = host({ storage: st, sendJson: async () => ({ status: 409, data: { error: { code: 'already_reported' } } }) })
  const meta = { id: OTHER, name: 'Far Isle' }
  o.world.report = { id: OTHER, reason: 'sign', note: 'new info', busy: false, err: null }
  o.sendReport(OTHER)
  await settle()
  assert.equal(o.world.report, null)
  const el = o.reportControls(meta)
  assert.ok(texts(el).includes(tr('world.report.already')))
  assert.ok(!texts(el).includes(tr('world.report.sent')))
  const b = nodes(el, n => n.props['data-action'] === 'report')[0]
  assert.equal(b.props.disabled, true)
  assert.equal(texts(b), tr('world.report.done'))
  assert.equal(SheetMarks.reportedToday(st, ME, OTHER), true)
  // any other 409 stays an error
  const other = host({ sendJson: async () => ({ status: 409, data: { error: { code: 'something_else' } } }) })
  other.world.report = { id: OTHER, reason: 'name', note: '', busy: false, err: null }
  other.sendReport(OTHER)
  await settle()
  assert.equal(other.world.report.err, tr('world.report.failed'))
})

test('the tab names the island open on the hub; the list the hub alone (QA P-16)', () => {
  const { HubBrand } = loadWeb('hub-brand')
  const doc = globalThis.document
  globalThis.document = { title: 'Claude Office' }
  try {
    HubBrand.title()
    assert.equal(document.title, 'AI Terrarium')
    HubBrand.title('Coral Orchard')
    assert.equal(document.title, 'Coral Orchard · AI Terrarium')
    assert.equal(HubBrand.logo(true), 'AI TERRARIUM')
    assert.equal(HubBrand.logo(false), 'CLAUDE CO.', 'the local page keeps its logo')
  } finally {
    globalThis.document = doc
  }
})

test('HubBrand.probe: the hub\'s /healthz {ok: true} only; the local server\'s 404 or no answer is not the hub', async () => {
  const { HubBrand } = loadWeb('hub-brand')
  const res = (status, body) => async () => ({ status, json: async () => body })
  const HOST = 'terrarium.example.com'
  assert.equal(await HubBrand.probe(res(200, { ok: true, db: 'ok' }), HOST), true)
  assert.equal(await HubBrand.probe(res(404, null), HOST), false)
  assert.equal(await HubBrand.probe(res(200, '<html>'), HOST), false)
  assert.equal(await HubBrand.probe(async () => { throw new Error('down') }, HOST), false)
  // the local server's own page (loopback only): not even asked
  let asked = 0
  const count = async () => (asked++, { status: 200, json: async () => ({ ok: true }) })
  for (const h of ['localhost', '127.0.0.1', '[::1]']) assert.equal(await HubBrand.probe(count, h), false, h)
  assert.equal(asked, 0)
})

// QA P-15 / H-26 end to end: the hub's real answers (hub/reports.js, f85fbf6) drive the sheet. The first report is a
// 204 ("Report sent", Reported today); a second one the same UTC day from a browser that kept no note (another
// device, cleared storage) is the hub's 409 already_reported ("Already reported today"), never "failed".
test('the real hub\'s 204 then 409 already_reported read as sent, then already reported today', async () => {
  const { startDevHub, devLogin } = await import('./hub-helpers.mjs')
  const h = await startDevHub()
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An')
    const bo = await devLogin(h.url, 'bo@example.com', 'Bo')
    // world-state.js sendJson, against the dev hub: {status, data} with the JSON body when there is one
    const sendJson = async (method, path, body) => {
      const r = await fetch(h.url + path, {
        method,
        headers: { 'content-type': 'application/json', 'x-csrf-token': bo.csrf, cookie: bo.cookie, origin: h.url,
          accept: 'application/json' },
        body: JSON.stringify(body || {}),
      })
      const data = /^application\/json/.test(r.headers.get('content-type') || '') ? await r.json() : null
      return { status: r.status, data }
    }
    const report = async storage => {
      const o = host({ storage, sendJson })
      o.world.me.islandId = bo.islandId
      o.world.report = { id: an.islandId, reason: 'name', note: '', busy: false, err: null }
      o.sendReport(an.islandId)
      for (let i = 0; i < 200 && o.world.report; i++) await new Promise(r => setTimeout(r, 5))
      return o
    }
    const first = await report(memStore())
    assert.equal(first.world.report, null, 'the form closed')
    assert.equal(first.world.reportDup, null)
    assert.ok(texts(first.reportControls({ id: an.islandId })).includes(tr('world.report.sent')))
    const again = await report(memStore()) // another browser: no note of the first
    assert.equal(again.world.report, null, 'not left open with an error')
    const el = again.reportControls({ id: an.islandId })
    assert.ok(texts(el).includes(tr('world.report.already')))
    const b = nodes(el, n => n.props['data-action'] === 'report')[0]
    assert.equal(b.props.disabled, true)
    assert.equal(texts(b), tr('world.report.done'))
    const boId = h.hub.db.getIsland(bo.islandId).user_id
    assert.equal(h.hub.db.reportsBy(boId, Math.floor(h.clock.t / DAY)), 1, 'the hub kept one report')
  } finally {
    await h.close()
  }
})
