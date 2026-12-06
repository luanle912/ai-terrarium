// QA H-14 (a), P-11: the office page as the hub serves it says "AI Terrarium" from its first paint, in the tab and
// in the boot line, never "Claude Office" and "restart the server (node server.js)". The local page (and the view
// relay's copy) stays exactly as it was. web/boot-brand.js is a plain script in the head, before the body is parsed.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import vm from 'node:vm'

import { loadWeb, allModuleGraphs } from './web.mjs'

const require = createRequire(import.meta.url)
const file = n => readFileSync(new URL('../' + n, import.meta.url), 'utf8')
const HTML = file('claude-office.html')
const SCRIPT = file('web/boot-brand.js')
const LOCAL_BOOT = '<p class="boot">Loading the office… If it does not appear, restart the server (<code>node server.js' +
  '</code>) — it predates this version of the page.</p>'

// runs web/boot-brand.js against a document whose head holds an icon link or not
function run(withIcon) {
  const classes = new Set()
  const document = {
    title: 'Claude Office',
    documentElement: { classList: { add: c => classes.add(c) } },
    querySelector: sel => (withIcon && sel === 'link[rel="icon"]' ? {} : null),
  }
  vm.runInNewContext(SCRIPT, { document })
  return { title: document.title, classes: [...classes] }
}

test('the local page is unchanged: its title and its boot line, word for word', () => {
  assert.ok(HTML.startsWith('<title>Claude Office</title>\n'), 'the title')
  assert.ok(HTML.includes('<div id="root">' + LOCAL_BOOT), 'the local boot line, first in #root')
  assert.doesNotMatch(HTML, /rel="icon"/, 'no icon in the file: the hub adds it')
  // the hub's line is in the file, hidden by the UA stylesheet itself (the hidden attribute), whatever the CSS
  assert.match(HTML, /<p class="boot boot-hub" hidden>AI Terrarium<\/p><\/div>/)
  // no inline script: the view relay's CSP allows none (lib/view-relay.js VIEW_CSP)
  assert.doesNotMatch(HTML, /<script(?![^>]*\ssrc=)[^>]*>/)
})

test('boot-brand.js: on the hub (its icon link) the tab says "AI Terrarium" and the hub\'s boot line shows', () => {
  assert.deepEqual(run(false), { title: 'Claude Office', classes: [] }, 'local and the view relay: nothing changes')
  const hub = run(true)
  assert.equal(hub.title, loadWeb('hub-brand').HubBrand.NAME)
  assert.deepEqual(hub.classes, ['hub-boot'])
  // a plain script with no imports, no string sinks (Trusted Types), and nothing the page later relies on
  assert.doesNotMatch(SCRIPT, /\bimport\b|\bexport\b|innerHTML|document\.write|outerHTML/)
})

test('the script runs in the head, after the icon link the hub adds, before the body is parsed', () => {
  const { withIcon } = require('../hub/csp.js')
  const served = withIcon(HTML, '/favicon.ico')
  const icon = served.indexOf('<link rel="icon"'), tag = served.indexOf('<script src="/web/boot-brand.js"></script>')
  assert.ok(icon > 0 && tag > icon, 'the icon link comes first')
  assert.ok(tag < served.indexOf('<div id="root">'), 'before the body')
  assert.ok(tag < served.indexOf('/web/vendor/react.js'), 'before React (a small file, nothing to wait for)')
  assert.ok(allModuleGraphs().includes('boot-brand'), 'served with the page\'s modules')
})

test('styles.css shows the hub\'s line and hides the local one only under .hub-boot', () => {
  const css = file('web/styles.css')
  assert.match(css, /\.hub-boot \.boot:not\(\.boot-hub\) \{\s*display: none;\s*\}/)
  assert.match(css, /\.hub-boot \.boot-hub\[hidden\] \{\s*display: block;/)
  assert.equal((css.match(/\.boot-hub|\.hub-boot/g) || []).length, 4, 'no other rule touches them')
})
