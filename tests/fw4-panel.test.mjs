// GĐ5 FW4, the Build panel and UI (po-fixwave.md FW4, fw4-brief.md): R3b the panel scales with the screen (one CSS
// custom property, --build-ui, stepped by the viewport's width, capped at 30% of it, A−/A+ per viewer), the camera,
// the culling and the edge slide on its measured width; hit targets; the tools' names where they fit; the "?" text of
// the arrows; B13 focus; B14 the keyboard cursor; B17 the header on one row; the cloud wisps hidden while building.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadWeb } from './web.mjs'

globalThis.React ??= { createElement: () => null, Component: class {} }
globalThis.React.createElement = (type, props, ...kids) => ({ type, props: props || {}, kids: kids.flat(Infinity) })

const { EditPanel } = loadWeb('edit-panel')
const { EditShellUi } = loadWeb('edit-shell-ui')
const { EditState } = loadWeb('edit-state')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutRules } = loadWeb('layout-rules')
const { I18n } = loadWeb('i18n')
I18n.setLang('en', { persist: false })

const nodes = (el, pred, out = []) => {
  if (!el || typeof el !== 'object') return out
  if (Array.isArray(el)) return (el.forEach(n => nodes(n, pred, out)), out)
  if (el.props && pred(el.props)) out.push(el)
  ;(el.kids || []).forEach(n => nodes(n, pred, out))
  return out
}
const one = (el, k, v) => {
  const got = nodes(el, p => p[k] === v)
  assert.equal(got.length, 1, `${k}=${v}: ${got.length}`)
  return got[0]
}
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const rebuild = doc => {
  const built = LayoutBuild.build(doc, { events: [], own: true, prev: null })
  return { built, issues: LayoutRules.check(doc, built, {}) }
}
const BASE = EditState.init({ base: LayoutDefault.make(), baseRev: 0, rebuild })
function hostOf() {
  const host = {
    building: true, renders: 0, edit: BASE,
    buildDo(a) { host.edit = EditState.reduce(host.edit, a) },
    buildUi() { host.renders++ }, leaveBuild() {}, buildKeysShow() {},
  }
  return host
}
const storage = (fail = false) => {
  const m = new Map()
  const f = fn => (...a) => { if (fail) throw new Error('storage off'); return fn(...a) }
  return { m, getItem: f(k => (m.has(k) ? m.get(k) : null)), setItem: f((k, v) => m.set(k, String(v))),
    removeItem: f(k => m.delete(k)) }
}
const withStorage = (s, fn) => {
  const was = globalThis.localStorage
  try { globalThis.localStorage = s; return fn() } finally { globalThis.localStorage = was }
}

// ---- R3b: the scale ----
test('R3b: the scale steps by the viewport width: 1, 1.15 at 1600, 1.3 at 1920, 1.5 at 2400', () => {
  const at = vw => EditPanel.scaleOf(vw, 0)
  assert.equal(at(1024), 1)
  assert.equal(at(1180), 1)
  assert.equal(at(1440), 1)
  assert.equal(at(1599), 1)
  assert.equal(at(1600), 1.15)
  assert.equal(at(1919), 1.15)
  assert.equal(at(1920), 1.3)
  assert.equal(at(2399), 1.3)
  assert.equal(at(2400), 1.5)
  assert.equal(at(2560), 1.5)
  assert.equal(at(3024), 1.5)
})

test('R3b: A−/A+ one step either side of auto; above 1 never more than 30% of the viewport, never below 1 by it', () => {
  assert.ok(EditPanel.scaleOf(1440, -1) < 1, 'A− below auto 1')
  assert.equal(EditPanel.scaleOf(1920, -1), 1.15)
  assert.equal(EditPanel.scaleOf(1920, 1), 1.5)
  assert.equal(EditPanel.scaleOf(2560, 1) > 1.5, true)
  for (const vw of [1024, 1180, 1280, 1440, 1600, 1920, 2400, 2560, 3024, 3840])
    for (const pick of [-1, 0, 1]) {
      const s = EditPanel.scaleOf(vw, pick)
      if (s > 1) assert.ok(EditPanel.WIDTH * s <= 0.3 * vw + 1e-9, `${vw} ${pick}: ${s}`)
      assert.ok(s >= 0.85, `${vw} ${pick}: ${s}`)
    }
  // A+ at 1180: 1.15 would be 33%: capped, but not under 1
  const s = EditPanel.scaleOf(1180, 1)
  assert.ok(s >= 1 && EditPanel.WIDTH * s <= 0.3 * 1180 + 1e-9, String(s))
})

test('R3b: the panel carries --build-ui and is zoomed by it, the folded strip too; the cache follows the scale', () => {
  const host = hostOf()
  EditPanel.rescale(host, 1920)
  assert.equal(host.buildScale, 1.3)
  const p = EditPanel.panel(host)
  assert.equal(p.props.style['--build-ui'], 1.3)
  assert.equal(p.props.style.zoom, 'var(--build-ui)')
  assert.equal(EditPanel.rescale(host, 1920), false, 'no change, no new scale')
  assert.equal(EditPanel.rescale(host, 2560), true)
  const q = EditPanel.panel(host)
  assert.notEqual(q, p, 'a new scale is a new panel')
  assert.equal(q.props.style['--build-ui'], 1.5)
  host.buildPanelMin = true
  host.buildUiKey = null
  const strip = EditPanel.panel(host)
  assert.equal(strip.props.style.zoom, 'var(--build-ui)')
})

test('R3b: A−/A+ in the head, three steps, kept per viewer; a storage that throws is no failure', () => {
  const s = storage()
  withStorage(s, () => {
    const host = hostOf()
    host.viewW = () => 1920
    EditPanel.scaleRead(host)
    EditPanel.rescale(host, 1920)
    assert.equal(host.buildScalePick, 0)
    const head = one(EditPanel.panel(host), 'data-panel', 'head')
    const minus = one(head, 'data-action', 'ui-smaller'), plus = one(head, 'data-action', 'ui-bigger')
    assert.ok(minus.props['aria-label'] && plus.props['aria-label'])
    plus.props.onClick()
    assert.equal(host.buildScalePick, 1)
    assert.equal(host.buildScale, 1.5)
    assert.equal(s.m.get('ai-terrarium.buildScale'), '1')
    assert.ok(host.renders >= 1)
    assert.equal(host.buildMeasureDue, true, 'the new width measured after the render')
    host.buildUiKey = null
    const h2 = one(EditPanel.panel(host), 'data-panel', 'head')
    assert.equal(one(h2, 'data-action', 'ui-bigger').props['aria-disabled'], true, 'auto+1 the last (fix N1)')
    one(h2, 'data-action', 'ui-smaller').props.onClick()
    one(h2, 'data-action', 'ui-smaller').props.onClick()
    assert.equal(host.buildScalePick, -1)
    assert.equal(host.buildScale, 1.15)
    assert.equal(s.m.get('ai-terrarium.buildScale'), '-1')
    const again = hostOf()
    EditPanel.scaleRead(again)
    assert.equal(again.buildScalePick, -1, 'read back on the next Build')
  })
  withStorage(storage(true), () => {
    const host = hostOf()
    host.viewW = () => 1440
    EditPanel.scaleRead(host)
    assert.equal(host.buildScalePick, 0)
    EditPanel.rescale(host, 1440)
    one(one(EditPanel.panel(host), 'data-panel', 'head'), 'data-action', 'ui-bigger').props.onClick()
    assert.equal(host.buildScalePick, 1, 'for this visit')
  })
})

test('R3b: pad is the measured panel (its left edge to the stage’s right, and the gap) once measured at this scale', () => {
  const host = hostOf()
  EditPanel.rescale(host, 1920)
  // before any measure: the width the scale gives
  assert.equal(EditPanel.pad(host), Math.ceil(EditPanel.WIDTH * 1.3) + 20)
  const stage = { clientLeft: 2, clientWidth: 1800, getBoundingClientRect: () => ({ left: 16, right: 1820 }) }
  const panel = { getBoundingClientRect: () => ({ left: 1360, right: 1805, width: 445 }) }
  assert.equal(EditPanel.measure(host, stage, panel), true)
  // the stage's padding box ends at 16 + 2 + 1800 = 1818: 1818 − 1360 = 458, and the gap
  assert.equal(EditPanel.pad(host), 458 + 10)
  assert.equal(EditPanel.measure(host, stage, panel), false, 'the same: no change')
  // another scale, or folded: the old measure is not used
  EditPanel.rescale(host, 2560)
  assert.equal(EditPanel.pad(host), Math.ceil(EditPanel.WIDTH * 1.5) + 20)
  EditPanel.rescale(host, 1920)
  assert.equal(EditPanel.pad(host), 468)
  host.buildPanelMin = true
  assert.equal(EditPanel.pad(host), Math.ceil(EditPanel.STRIP * 1.3) + 20)
  host.building = false
  assert.equal(EditPanel.pad(host), 0)
  assert.equal(EditPanel.measure(host, stage, null), false, 'no panel, nothing measured')
})

test('R3b: the page rescales and measures on a resize (the stage’s ResizeObserver) and after a render asks it, never per frame', () => {
  const office = read('web/office.js')
  const ro = office.slice(office.indexOf('new ResizeObserver'), office.indexOf('this.ro.observe'))
  assert.match(ro, /buildResize\(\)/)
  assert.match(office, /componentDidUpdate[\s\S]*?buildMeasureDue[\s\S]*?buildMeasure\(\)/)
  const frame = read('web/office-draw.js') + read('web/office-build-pan.js')
  assert.doesNotMatch(frame, /buildMeasure|EditPanel\.measure/)
  const ui = read('web/office-build-ui.js')
  assert.match(ui, /buildResize\(\)/)
  assert.match(ui, /buildMeasure\(\)/)
  assert.match(ui, /EditPanel\.rescale\(this, /)
  assert.match(ui, /EditPanel\.measure\(this, /)
})

// ---- R3b: hit targets and the tools' names ----
const css = () => read('web/styles.css')
const ruleOf = (text, sel) => {
  const at = text.indexOf(sel + ' {')
  assert.ok(at >= 0, sel)
  return text.slice(at, text.indexOf('}', at))
}
test('R3b: every button of the panel and every part’s heading is at least 32 px at scale 1; 44 px on any touch screen', () => {
  const c = css()
  const outside = c.slice(0, c.indexOf('@media (any-pointer: coarse)'))
  assert.match(ruleOf(outside, "[data-section='panel'] button"), /min-height: 32px;[\s\S]*min-width: 32px !important;/)
  assert.match(ruleOf(outside, "[data-section='panel'] summary"), /min-height: 32px;/)
  const coarse = c.slice(c.indexOf('@media (any-pointer: coarse)'))
  for (const sel of ["[data-section='panel'] button", "[data-section='dialog'] button", "[data-section='build-hint'] button",
    "[data-section='panel'] [data-lake-row]", "[data-section='panel'] [data-action='restore']",
    "[data-section='panel'] summary"])
    assert.match(ruleOf(coarse, sel), /min-height: 44px;/, sel)
  // the folded strip on a touch screen: its 44 px buttons and the strip's padding
  const host = hostOf()
  host.anyCoarseMq = { matches: true }
  host.buildPanelMin = true
  assert.equal(EditPanel.pad(host), EditPanel.STRIP + 8 + 20)
})

// a name's width at size px in the panel's JetBrains Mono (0.6 em a Latin letter, 1 em a CJK or Hangul one, about
// 0.62 em a Thai one, the marks over and under none)
const widthAt = (text, size) => {
  let w = 0
  for (const ch of text.normalize('NFC')) {
    const c = ch.codePointAt(0)
    if ((c >= 0x300 && c <= 0x36f) || c === 0xe31 || (c >= 0xe34 && c <= 0xe3a) || (c >= 0xe47 && c <= 0xe4e)) continue
    w += c >= 0x2e80 ? size : c >= 0xe00 && c <= 0xe7f ? size * 0.62 : size * 0.6
  }
  return w
}
test('R3b: with a mouse each tool’s name shows next to its icon where it fits (4 a row), else the icon alone, named in title and aria-label', () => {
  const host = hostOf()
  const shown = {}
  for (const lang of ['vi', 'en', 'ja', 'ko', 'zh', 'es', 'th']) {
    I18n.setLang(lang, { persist: false })
    host.buildUiKey = null
    host.shellToolsEl = null
    const p = EditPanel.panel(host)
    const grid = one(p, 'data-tool-grid', 'mouse')
    assert.equal(grid.props.style.gridTemplateColumns, 'repeat(4, minmax(0, 1fr))')
    const tools = nodes(grid, q => q['data-tool'] !== undefined)
    assert.equal(tools.length, 7, lang)
    shown[lang] = []
    for (const b of tools) {
      const t = b.props['data-tool'], name = I18n.tr('build.tool.' + t)
      assert.equal(b.props['aria-label'], name)
      assert.match(b.props.title, new RegExp('^' + name.replace(/[()]/g, '\\$&')))
      assert.equal(b.props.style.flexDirection || 'row', 'row', 'the name beside the icon')
      const said = nodes(b, () => true).flatMap(n => n.kids.filter(k => typeof k === 'string'))
      if (said.length === 2) {
        assert.equal(said[1], name)
        assert.ok(widthAt(name, 10) <= EditShellUi.ROW_NAME_PX, `${lang} ${t}: "${name}" shown`)
        shown[lang].push(t)
      } else {
        assert.equal(said.length, 1)
        assert.ok(widthAt(name, 10) > EditShellUi.ROW_NAME_PX, `${lang} ${t}: "${name}" fits, yet hidden`)
      }
    }
  }
  I18n.setLang('en', { persist: false })
  assert.equal(shown.en.length, 7, 'every English name')
  assert.ok(!shown.es.includes('select'), 'es "Seleccionar" too long: the icon alone')
})
test('R3b: on a touch screen the seven tools fill one row (a grid of 7), each 44 px tall', () => {
  const host = hostOf()
  host.coarseMq = { matches: true }
  const grid = one(EditPanel.panel(host), 'data-tool-grid', 'touch')
  assert.equal(grid.props.style.gridTemplateColumns, 'repeat(7, minmax(0, 1fr))')
  for (const b of nodes(grid, q => q['data-tool'] !== undefined)) assert.ok(b.props.style.height >= 44)
})

// ---- the "?" keys text: the arrows move the cursor, never "pan" ----
test('keys: the arrows’ line says they move the cursor (not the view), in all 7 tables', () => {
  const CURSOR = { en: /cursor/, vi: /con trỏ/, es: /cursor/, ja: /カーソル/, ko: /커서/, zh: /光标/, th: /เคอร์เซอร์/ }
  const VIEW = { en: /view|pan/i, vi: /màn hình/, es: /vista/, ja: /画面/, ko: /화면/, zh: /画面/, th: /มุมมอง/ }
  assert.deepEqual(Object.keys(CURSOR).sort(), [...I18n.CODES].sort())
  for (const l of I18n.CODES) {
    I18n.setLang(l, { persist: false })
    const line = I18n.tr('build.keys.arrows')
    assert.match(line, CURSOR[l], `${l}: ${line}`)
    assert.doesNotMatch(line, VIEW[l], `${l}: ${line}`)
  }
  I18n.setLang('en', { persist: false })
})

// ---- B13: focus into the panel on entering Build; "?" hands it back to its opener ----
// a tiny DOM: elements with focus(), a document whose activeElement follows
function fakeDom() {
  const doc = { activeElement: null }
  const el = (name, kids = []) => {
    const e = { name, kids, isConnected: true, ownerDocument: doc, focused: 0,
      focus() { e.focused++; doc.activeElement = e },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null },
      querySelectorAll(sel) {
        const out = [], walk = n => n.kids.forEach(k => { if (k.matches(sel)) out.push(k); walk(k) })
        walk(this)
        return out
      },
      matches: sel => sel.split(',').some(s => s.trim().split(' ').pop() === e.name) }
    return e
  }
  doc.body = el('body')
  return { doc, el }
}
test('B13: entering Build focuses the panel’s first tool button (the strip’s first button when folded); none yet: not done', () => {
  const { el } = fakeDom()
  const pan = el('[data-tool]'), sel = el('[data-tool]'), keys = el('[data-action="keys"]')
  const panel = el('[data-section="panel"]', [keys, pan, sel])
  assert.equal(EditPanel.focusIn(panel), true)
  assert.equal(pan.focused, 1)
  assert.equal(sel.focused, 0)
  const unfold = el('button')
  const strip = el('[data-section="panel"]', [unfold])
  assert.equal(EditPanel.focusIn(strip), true)
  assert.equal(unfold.focused, 1)
  assert.equal(EditPanel.focusIn(null), false, 'no panel yet: asked again after the next render')
  const office = read('web/office-build.js'), ui = read('web/office-build-ui.js'), page = read('web/office.js')
  assert.match(office, /buildFocusDue = true/)
  assert.match(page, /componentDidUpdate[\s\S]*?buildFocusDue[\s\S]*?buildFocusIn\(\)/)
  assert.match(ui, /EditPanel\.focusIn\(/)
})
test('B13: "?" remembers the button that opened it (a click takes no focus); by the key, the focus then, else the "?" button', () => {
  const host = hostOf()
  const seen = []
  host.buildKeysShow = (on, from) => seen.push([on, from])
  const q = one(one(EditPanel.panel(host), 'data-panel', 'head'), 'data-action', 'keys')
  const btn = { tag: 'BUTTON' }
  q.props.onClick({ currentTarget: btn })
  assert.deepEqual(seen, [[true, btn]])
  const { doc, el } = fakeDom()
  const keysBtn = el('[data-action="keys"]'), panel = el('[data-section="panel"]', [keysBtn])
  const stage = { querySelector: s => panel.querySelector(s) }
  const other = el('input')
  assert.equal(EditPanel.keysFrom(doc, stage, btn), btn, 'the opener given')
  doc.activeElement = other
  assert.equal(EditPanel.keysFrom(doc, stage, null), other, 'the focus at the key')
  doc.activeElement = doc.body
  assert.equal(EditPanel.keysFrom(doc, stage, null), keysBtn, 'nothing focused: the "?" button')
  doc.activeElement = null
  assert.equal(EditPanel.keysFrom(doc, stage, null), keysBtn)
  assert.match(read('web/office-build-ui.js'), /buildKeysShow\(on, opener = null\)[\s\S]*?EditPanel\.keysFrom\(/)
})

// ---- B14: the keyboard cursor, a 2 px outline that contrasts with its cell, pulsed softly ----
// WCAG's contrast of two sRGB colours
const lin = c => (c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
const relLum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
const contrast = (a, b) => { const [x, y] = [relLum(a), relLum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
test('B14: the cursor’s ink is dark on a light cell and light on a dark one, at least 3:1 on wood, snow, lawn and water', () => {
  const { EditOverlay } = loadWeb('edit-overlay')
  const CELLS = {
    'light wood': [214, 172, 118], 'dark wood': [120, 78, 48], snow: [228, 234, 242], 'snow at night': [120, 132, 160],
    lawn: [106, 170, 72], 'lawn at night': [38, 62, 52], water: [72, 150, 210], 'deep water': [36, 92, 150],
    tile: [200, 200, 196], concrete: [150, 150, 150], 'grey carpet': [110, 112, 120],
  }
  for (const [name, rgb] of Object.entries(CELLS)) {
    const ink = EditOverlay.cursorInk(EditOverlay.luminance(...rgb))
    assert.ok(contrast(hexRgb(ink), rgb) >= 3, `${name}: ${ink} on ${rgb} ${contrast(hexRgb(ink), rgb).toFixed(2)}`)
  }
  assert.notEqual(EditOverlay.cursorInk(0.9), EditOverlay.cursorInk(0.1))
  assert.equal(EditOverlay.cursorInk(NaN), EditOverlay.cursorInk(0.1), 'unknown: the light ink, as before')
})
test('B14: the cursor is drawn on a canvas of its own (2 px, the cell’s ink), only when it moves; CSS pulses it', () => {
  const { EditOverlay } = loadWeb('edit-overlay')
  const made = []
  const canvas = () => {
    const calls = []
    const ctx = new Proxy({ calls }, {
      get: (t, k) => (k in t ? t[k] : (...a) => { calls.push([k, ...a]) }),
      set: (t, k, v) => { t[k] = v; calls.push(['=' + String(k), v]); return true },
    })
    const cv = { width: 0, height: 0, style: {}, className: '', getContext: () => ctx, ctx, remove() { cv.removed = true } }
    made.push(cv)
    return cv
  }
  const kids = []
  const wrap = { ownerDocument: { createElement: canvas }, appendChild: c => kids.push(c), removeChild() {} }
  let q = []
  const ov = EditOverlay.create(wrap, { raf: f => (q.push(f), q.length), caf: () => {} })
  const flush = () => { const f = q; q = []; f.forEach(g => g && g(0)) }
  assert.equal(kids.length, 1, 'none made until a cursor shows')
  const s = { ...BASE, tool: 'select', sel: [], drag: null, placing: null, kcur: { x: 3, y: 3, z: 0 }, kcurOff: false }
  const host = { buildLumAt: () => 0.8 }, view = { rk: 2, host, t: 0 }
  ov.draw(s, view)
  flush()
  assert.equal(kids.length, 2)
  const kc = kids[1]
  assert.equal(kc.className, 'build-kcur')
  assert.equal(kc.style.display, '')
  assert.match(kc.style.left, /%$/)
  const strokes = kc.ctx.calls.filter(c => c[0] === 'stroke').length
  assert.equal(strokes, 1)
  assert.ok(kc.ctx.calls.some(c => c[0] === '=lineWidth' && c[1] === 2))
  assert.ok(kc.ctx.calls.some(c => c[0] === '=strokeStyle' && c[1] === EditOverlay.cursorInk(0.8)))
  // the same state: nothing drawn again; hidden by the mouse: out of sight
  kc.ctx.calls.length = 0
  ov.draw(s, view); flush()
  assert.equal(kc.ctx.calls.length, 0)
  ov.draw({ ...s, kcurOff: true }, view); flush()
  assert.equal(kc.style.display, 'none')
  ov.hide()
  assert.equal(kc.style.display, 'none')
  ov.destroy()
  assert.ok(kc.removed)
  const css = read('web/styles.css')
  assert.match(css, /\.build-kcur \{[^}]*animation: build-kcur/)
  assert.match(css, /@keyframes build-kcur/)
  assert.match(css, /prefers-reduced-motion: reduce\)[^@]*\.build-kcur \{[^}]*animation: none/)
})

// ---- B17: the header on one row (1440 px at Christmas, 1180 px any day): the chips' labels give way, never the row ----
test('B17: the wide header never wraps; the season’s label shrinks, the counts collapse to square and number under 900 px', () => {
  const { ClaudeOffice } = loadWeb('office')
  loadWeb('office-render-header')
  const self = { worldChip: () => null, serverVersion: '2.6.0', openSeasonSettings() {}, setState() {} }
  const summary = [{ color: '#3e8ed0', label: 'Talking / waiting', n: 3 }, { color: '#f5a524', label: 'Awaiting approval', n: 0 }]
  const [hdr] = ClaudeOffice.prototype.renderHeader.call(self, {
    deptList: [], hdrCtl: {}, isLive: true, isSim: false, ls: 'ok', narrow: false, paused: false,
    seasonInfo: { accent: '#46a758', label: 'Winter · Christmas' }, srcColor: '#46a758', srcLabel: 'LIVE', summary,
  })
  assert.equal(hdr.props.style.flexWrap, 'nowrap', 'the header one row')
  const row = hdr.kids[1]
  assert.equal(row.props.style.flexWrap, 'nowrap')
  assert.equal(row.props.style.overflow, 'hidden')
  assert.equal(row.props.style.minWidth, 0)
  const chips = row.kids.filter(k => k && k.props && k.props.className === 'chip')
  assert.equal(chips.length, 3, 'the season and the two counts')
  assert.equal(row.props.className, 'hdr-chips')
  assert.equal(row.props['data-compact'], '0', 'nothing measured yet: in full (fix M6: by measured overflow)')
  // the season's label gives way (down to its dot); a row that still overflows: the counts' labels go
  assert.equal(chips[0].props.style.flex, '0 1 auto')
  assert.ok(chips[0].props.style.minWidth > 20, 'its dot kept')
  for (const c of chips.slice(1)) assert.equal(c.props.style.flex, '0 0 auto', 'a count never cut')
  assert.equal(chips[0].kids.find(k => k.props && k.props['data-chip-label'])?.props['data-chip-label'], 'season')
  for (const c of chips) {
    const label = c.kids.find(k => k.props && k.props['data-chip-label'] !== undefined)
    assert.ok(label, 'its label marked')
    for (const [k, v] of Object.entries({ overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0, whiteSpace: 'nowrap' }))
      assert.equal(label.props.style[k], v, k)
    assert.ok(c.props.title, 'the whole label in its title')
    for (const k of c.kids.filter(k => k !== label && k.props)) assert.equal(k.props.style.flex, 'none', 'square, count kept')
  }
  assert.match(chips[1].props.title, /Talking \/ waiting/)
})

// ---- the cloud wisps over the island: none while building (the PO may veto this), as ever outside ----
test('wisps: drawFront draws the near bank and the wisps over the island outside Build, none while building', () => {
  const was = globalThis.document
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }) }) }) }
  try {
    const { SkyRender } = loadWeb('sky-render')
    const count = build => {
      let n = 0
      const ctx = new Proxy({}, { get: (t, k) => (k === 'drawImage' ? () => n++ : k in t ? t[k] : () => {}),
        set: (t, k, v) => ((t[k] = v), true) })
      const env = { fx: { cloud: 1, rain: 0, snow: 0, fog: 0 }, col: { cloud: '#ffffff', cloudShade: '#c8d0dc', haze: '#ffffff' },
        view: null, reduced: false, df: 1, build }
      for (const t of [0, 10, 25, 40]) SkyRender.drawFront(ctx, 1400, 900, t, env)
      return n
    }
    assert.ok(count(false) > 0, 'outside Build: the wisps drawn')
    assert.equal(count(true), 0, 'building: none')
  } finally {
    globalThis.document = was
  }
  assert.match(read('web/office-draw.js'), /build: !!this\.building/)
})

// ======== FW4 fix round 1 (fw4-review.md) ========
// a tiny DOM with attributes: el(tag, attrs, kids); a selector's last compound (tag and [k] / [k="v"]) is matched
function dom() {
  const doc = { activeElement: null }
  const compound = s => {
    const tag = /^[a-z]+/i.exec(s)?.[0] || null, attrs = [...s.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)].map(m => [m[1], m[2]])
    return { tag, attrs }
  }
  const el = (tag, attrs = {}, kids = []) => {
    const e = { tag, attrs, kids, isConnected: true, ownerDocument: doc, focused: 0,
      focus() { e.focused++; doc.activeElement = e },
      contains: n => n === e || e.kids.some(k => k.contains(n)),
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null },
      querySelectorAll(sel) {
        const out = [], walk = n => n.kids.forEach(k => { if (k.matches(sel)) out.push(k); walk(k) })
        walk(this)
        return out
      },
      matches: sel => sel.split(',').some(s => {
        const c = compound(s.trim().split(' ').pop())
        return (!c.tag || c.tag === e.tag) && c.attrs.every(([k, v]) => k in e.attrs && (v === undefined || e.attrs[k] === v))
      }) }
    return e
  }
  doc.body = el('body')
  return { doc, el }
}

test('fix 1 (concern 2): entering Build focuses the active tool’s button (Select by default), not Pan', () => {
  const { el } = dom()
  const pan = el('button', { 'data-tool': 'pan', 'aria-pressed': 'false' })
  const sel = el('button', { 'data-tool': 'select', 'aria-pressed': 'true' })
  const panel = el('div', { 'data-section': 'panel' }, [el('button', { 'data-action': 'keys' }), pan, sel])
  assert.equal(EditPanel.focusIn(panel), true)
  assert.equal(sel.focused, 1)
  assert.equal(pan.focused, 0)
})

test('fix M2: the View, Animals and Island parts sit in one row while shut; one opened takes the whole width', () => {
  const host = hostOf()
  const p = EditPanel.panel(host)
  const row = one(p, 'data-parts', 'row')
  assert.equal(row.props.style.display, 'flex')
  assert.equal(row.props.style.flexWrap, 'wrap')
  const parts = nodes(row, q => ['view', 'animals', 'island'].includes(q['data-panel']))
  assert.equal(parts.length, 3)
  // (their flex is the stylesheet's since the re-review, R1: see the R1 test below)
  assert.match(read('web/styles.css'), /\[data-parts\] > details\[open\] \{\s*flex-basis: 100%;/)
})

test('fix M3: A−/A+ are named apart from fold/unfold in every table', () => {
  for (const l of I18n.CODES) {
    I18n.setLang(l, { persist: false })
    const ui = [I18n.tr('build.ui.smaller'), I18n.tr('build.ui.bigger')]
    const fold = [I18n.tr('build.panel.fold'), I18n.tr('build.panel.unfold')]
    for (const u of ui) assert.ok(!fold.includes(u), `${l}: "${u}" is also fold/unfold`)
    assert.notEqual(ui[0], ui[1], l)
  }
  I18n.setLang('en', { persist: false })
})

test('fix M4: "?" shut with its opener gone, or opened from the strip with nothing focused: focus to a panel control', () => {
  const { doc, el } = dom()
  const keys = el('button', { 'data-action': 'keys' }), sel = el('button', { 'data-tool': 'select', 'aria-pressed': 'true' })
  const panel = el('div', { 'data-section': 'panel' }, [keys, sel])
  const stage = el('div', { 'data-build-stage': '' }, [panel])
  const gone = el('button'); gone.isConnected = false
  assert.equal(EditPanel.focusBack(doc, stage, gone), keys, 'opener gone: the "?" button')
  assert.equal(EditPanel.focusBack(doc, stage, doc.body), keys, 'the body is no place')
  assert.equal(EditPanel.focusBack(doc, stage, null), keys)
  const live = el('button')
  assert.equal(EditPanel.focusBack(doc, stage, live), live, 'the opener still there')
  // folded: the strip has no "?" button: its first button (Unfold)
  const unfold = el('button', { 'data-action': 'panel-fold' })
  const strip = el('div', { 'data-section': 'panel' }, [unfold, el('button', { 'data-action': 'undo' })])
  const stage2 = el('div', { 'data-build-stage': '' }, [strip])
  assert.equal(EditPanel.focusBack(doc, stage2, null), unfold)
  // no panel at all: the stage itself
  const bare = el('div', { 'data-build-stage': '' })
  assert.equal(EditPanel.focusBack(doc, bare, null), bare)
  assert.match(read('web/office-build-ui.js'), /EditPanel\.focusBack\(/)
})

test('fix M5: folding or unfolding by keyboard puts the focus on the new fold button; by mouse it stays where it was', () => {
  const host = hostOf()
  const fold = one(one(EditPanel.panel(host), 'data-panel', 'head'), 'data-action', 'panel-fold')
  fold.props.onClick({ detail: 0 })
  assert.equal(host.buildPanelMin, true)
  assert.equal(host.buildFocusTo, '[data-action="panel-fold"]', 'a keyboard press (detail 0)')
  assert.equal(host.buildFocusDue, true)
  host.buildFocusDue = false
  host.buildFocusTo = null
  host.buildUiKey = null
  const unfold = one(EditPanel.panel(host), 'data-action', 'panel-fold')
  unfold.props.onClick({ detail: 1 })
  assert.equal(host.buildPanelMin, false)
  assert.equal(host.buildFocusDue, false, 'a mouse click: no focus moved')
  // the page focuses what it was asked
  const { el } = dom()
  const f = el('button', { 'data-action': 'panel-fold' })
  const panel = el('div', { 'data-section': 'panel' }, [el('button', { 'data-tool': 'select', 'aria-pressed': 'true' }), f])
  assert.equal(EditPanel.focusIn(panel, '[data-action="panel-fold"]'), true)
  assert.equal(f.focused, 1)
  assert.match(read('web/office-build-ui.js'), /EditPanel\.focusIn\([^)]*buildFocusTo/)
})

test('fix N1: A−/A+ at their end are aria-disabled, never disabled (the focus stays on them), and do nothing', () => {
  const host = hostOf()
  host.viewW = () => 1920
  host.buildScalePick = 1
  EditPanel.rescale(host, 1920)
  const plus = one(one(EditPanel.panel(host), 'data-panel', 'head'), 'data-action', 'ui-bigger')
  assert.ok(!plus.props.disabled)
  assert.equal(plus.props['aria-disabled'], true)
  plus.props.onClick()
  assert.equal(host.buildScalePick, 1)
  assert.equal(host.renders, 0)
})

test('fix M7: on a touch screen A− never takes the panel under scale 1 (its targets stay 44 px)', () => {
  const host = hostOf()
  host.anyCoarseMq = { matches: true }
  host.viewW = () => 1440
  host.buildScalePick = -1
  EditPanel.rescale(host, 1440)
  assert.equal(host.buildScale, 1, 'a stored A− on a tablet: 1')
  host.buildScalePick = 0
  EditPanel.rescale(host, 1440)
  const minus = one(one(EditPanel.panel(host), 'data-panel', 'head'), 'data-action', 'ui-smaller')
  assert.equal(minus.props['aria-disabled'], true, 'nothing under 1 to go to')
  minus.props.onClick()
  assert.equal(host.buildScalePick, 0)
  // a big touch screen: A− from 1.3 to 1.15 is fine
  host.viewW = () => 1920
  EditPanel.rescale(host, 1920)
  host.buildUiKey = null
  one(one(EditPanel.panel(host), 'data-panel', 'head'), 'data-action', 'ui-smaller').props.onClick()
  assert.equal(host.buildScale, 1.15)
})

test('fix M6: the header’s counts collapse by measured overflow (any language, world mode), and come back when room returns', () => {
  const { HeaderFit } = loadWeb('office-render-header')
  let f = HeaderFit.next(null, 'k1', 1000, 1000)
  assert.equal(f.level, 0)
  assert.equal(f.key, 'k1')
  assert.equal(HeaderFit.next(null, 'k0', 1040, 992).level, 1, 'the first measure of a full row that overflows')
  const g = HeaderFit.next(f, 'k1', 1040, 992)
  assert.equal(g.level, 1, 'overflowing: the counts as squares and numbers')
  assert.equal(g.need, 1040)
  assert.equal(HeaderFit.next(g, 'k1', 600, 992), g, 'still short of 1040: the same')
  assert.equal(HeaderFit.next(g, 'k1', 600, 1040), g, 'just the room it needed: kept (its digits move it a little)')
  const back = HeaderFit.next(g, 'k1', 600, 1040 + HeaderFit.SLACK)
  assert.equal(back.level, 0, 'room again')
  const other = HeaderFit.next(g, 'k2', 600, 992)
  assert.equal(other.level, 0, 'new content: measured again in full')
  assert.equal(other.again, true)
  // the row carries the level; no container query left
  const { ClaudeOffice } = loadWeb('office')
  const self = { worldChip: () => null, serverVersion: '2.6.0', openSeasonSettings() {}, setState() {}, hdrFit: g }
  const [hdr] = ClaudeOffice.prototype.renderHeader.call(self, {
    deptList: [], hdrCtl: {}, isLive: true, isSim: false, ls: 'ok', narrow: false, paused: false,
    seasonInfo: { accent: '#46a758', label: 'Winter · Christmas' }, srcColor: '#46a758', srcLabel: 'LIVE',
    summary: [{ color: '#3e8ed0', label: 'Typing', n: 3 }],
  })
  assert.equal(hdr.kids[1].props['data-compact'], '1')
  const css = read('web/styles.css')
  assert.match(css, /\.hdr-chips\[data-compact='1'\] \[data-chip-label='count'\] \{\s*display: none;/)
  assert.doesNotMatch(css, /@container/)
  const office = read('web/office.js')
  assert.match(office.slice(office.indexOf('new ResizeObserver'), office.indexOf('this.ro.observe')), /buildResize\(\)/)
  assert.match(read('web/office-build-ui.js'), /buildResize\(\) \{\s*this\.hdrMeasureDue = true;/)
  assert.match(office, /componentDidUpdate[\s\S]*?hdrMeasureDue[\s\S]*?hdrMeasure\(\)/)
})

test('fix N2: the cursor’s luminance is read once a cell per bake (holding an arrow reads no pixel twice)', () => {
  const { ClaudeOffice } = loadWeb('office')
  loadWeb('office-build-ui')
  let reads = 0
  const bake = () => ({ getContext: () => ({ getImageData: () => (reads++, { data: [200, 180, 140, 255] }) }) })
  const self = { islandCache: { img: bake(), k: 2 } }
  const lum = (x, y) => ClaudeOffice.prototype.buildLumAt.call(self, x, y)
  const a = lum(100, 50)
  assert.ok(a > 0.18)
  assert.equal(lum(100, 50), a)
  assert.equal(lum(100.4, 50.2), a, 'the same pixel')
  assert.equal(reads, 1)
  lum(140, 50)
  assert.equal(reads, 2, 'another cell: one read')
  self.islandCache = { img: bake(), k: 2 }
  lum(100, 50)
  assert.equal(reads, 3, 'a new bake: read again')
})

test('fix M6: the header is measured again once the web fonts land (their widths are not the fallback’s)', () => {
  assert.match(read('web/office.js'), /componentDidMount\(\) \{[\s\S]{0,80}this\.hdrWatch\(\)/)
  const office = read('web/office-render-header.js')
  assert.match(office, /document\.fonts[\s\S]{0,200}?loadingdone/)
  assert.match(office, /function hdrAsk\(host\) \{\s*host\.hdrMeasureDue = true;/)
})

// ======== FW4 re-review (R1–R3) ========
// The cascade for the parts' flex-basis as the browser resolves it: an inline style beats the stylesheet; between two
// stylesheet rules the more specific wins ([open] adds an attribute). styles.css's rules read as written.
function partsBasis(props, open) {
  const st = props.style || {}
  if (st.flexBasis !== undefined) return String(st.flexBasis)
  if (st.flex !== undefined) return String(st.flex).split(/\s+/)[2] || '0%'
  const css = read('web/styles.css')
  const rule = sel => {
    const at = css.indexOf(sel + ' {')
    if (at < 0) return null
    const body = css.slice(at, css.indexOf('}', at))
    const b = /flex-basis:\s*([^;]+);/.exec(body), f = /\bflex:\s*([^;]+);/.exec(body)
    return b ? b[1].trim() : f ? f[1].trim().split(/\s+/)[2] || '0%' : null
  }
  return (open && rule('[data-parts] > details[open]')) || rule('[data-parts] > details') || 'auto'
}
test('R1: an opened part takes the whole row (no inline flex overrides the [open] rule); shut ones share it', () => {
  const p = EditPanel.panel(hostOf())
  const parts = nodes(one(p, 'data-parts', 'row'), q => ['view', 'animals', 'island'].includes(q['data-panel']))
  assert.equal(parts.length, 3)
  for (const d of parts) {
    assert.equal(partsBasis(d.props, true), '100%', `${d.props['data-panel']} open`)
    assert.equal(partsBasis(d.props, false), 'auto', `${d.props['data-panel']} shut: by its content`)
  }
  assert.match(read('web/styles.css'), /\[data-parts\] > details \{\s*flex: 1 1 auto;/)
})

test('R2a: the counts shown in full again are measured once more (digits may have grown meanwhile)', () => {
  const { HeaderFit } = loadWeb('office-render-header')
  const g = HeaderFit.next(null, 'k', 1040, 992)
  assert.equal(g.level, 1)
  const back = HeaderFit.next(g, 'k', 600, 1040 + HeaderFit.SLACK)
  assert.equal(back.level, 0)
  assert.equal(back.again, true, 'checked after the render that shows them')
})

test('R2b: the chips row watched by a ResizeObserver of its own (Pause ↔ Resume, the source label): a measure, no loop', () => {
  const { ClaudeOffice } = loadWeb('office')
  loadWeb('office-render-header')
  const was = globalThis.ResizeObserver
  const made = []
  globalThis.ResizeObserver = class { constructor(cb) { this.cb = cb; this.on = []; made.push(this) }
    observe(el) { this.on.push(el) } disconnect() { this.on = []; this.off = true } }
  try {
    let ticks = 0
    const self = { worldChip: () => null, serverVersion: '2.6.0', openSeasonSettings() {}, setState() { ticks++ } }
    const args = { deptList: [], hdrCtl: {}, isLive: true, isSim: false, ls: 'ok', narrow: false, paused: false,
      seasonInfo: { accent: '#46a758', label: 'Summer' }, srcColor: '#46a758', srcLabel: 'LIVE',
      summary: [{ color: '#3e8ed0', label: 'Typing', n: 3 }] }
    const r1 = ClaudeOffice.prototype.renderHeader.call(self, args)[0].kids[1]
    const r2 = ClaudeOffice.prototype.renderHeader.call(self, { ...args, paused: true })[0].kids[1]
    assert.equal(typeof r1.props.ref, 'function')
    assert.equal(r1.props.ref, r2.props.ref, 'one ref, made once (React keeps the observer)')
    const row = { tag: 'row' }
    r1.props.ref(row)
    assert.equal(made.length, 1)
    assert.deepEqual(made[0].on, [row])
    self.hdrMeasureDue = false
    made[0].cb([])
    assert.equal(self.hdrMeasureDue, true, 'its box changed: measured after the next render')
    assert.equal(ticks, 1)
    r1.props.ref(null)
    assert.equal(made[0].off, true, 'unmounted: let go')
    r1.props.ref(row)
    assert.equal(made.length, 1, 'mounted again: the same observer')
    // R3: the fonts' listener and the observer let go on unmount
    const fonts = { on: new Set(), addEventListener(t, f) { this.on.add(f) }, removeEventListener(t, f) { this.on.delete(f) } }
    const wasDoc = globalThis.document
    globalThis.document = { fonts }
    try {
      ClaudeOffice.prototype.hdrWatch.call(self)
      assert.equal(fonts.on.size, 1)
      ClaudeOffice.prototype.hdrUnwatch.call(self)
      assert.equal(fonts.on.size, 0, 'R3: removed')
      assert.equal(made[0].off, true)
    } finally {
      globalThis.document = wasDoc
    }
  } finally {
    globalThis.ResizeObserver = was
  }
  assert.match(read('web/office.js'), /componentWillUnmount\(\) \{[\s\S]{0,900}this\.hdrUnwatch\(\)/)
})
