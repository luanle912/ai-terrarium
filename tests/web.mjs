// The page's code lives in web/ as ES modules; claude-office.html loads web/main.js, which imports the rest.
// Tests import a module directly (require() of an ES module, Node 22.12+), so a test sees the same exports the page
// uses and one shared instance per module, as in the browser.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
export const PAGE = new URL('../claude-office.html', import.meta.url)
export const ASSETS_PAGE = new URL('../claude-assets.html', import.meta.url)
// hub mode's page on the control port (GĐ6c): a pointer to the island on the hub
export const HUB_PAGE = new URL('../claude-hub.html', import.meta.url)
const WEB = new URL('../web/', import.meta.url)

// name is the path inside web/ without .js, e.g. 'sky-logic' or 'i18n/vi'.
export const readWeb = name => readFileSync(new URL(name + '.js', WEB), 'utf8')
export const loadWeb = name => require(new URL(name + '.js', WEB).pathname)

// Every module an entry page loads, starting at its module script and following static imports, in first-seen order.
export function moduleGraph(entryHtml = 'claude-office.html') {
  const seen = []
  const visit = name => {
    if (seen.includes(name)) return
    seen.push(name)
    const dir = name.includes('/') ? name.slice(0, name.lastIndexOf('/') + 1) : ''
    for (const m of readWeb(name).matchAll(/^import (?:[^'"]* from )?'\.\/([^']+)\.js';$/gm)) {
      const parts = (dir + m[1]).split('/'), out = []
      for (const p of parts) if (p === '..') out.pop(); else if (p !== '.') out.push(p)
      visit(out.join('/'))
    }
  }
  const entry = /<script type="module" src="\/?web\/([a-z0-9/-]+)\.js"><\/script>/.exec(
    readFileSync(new URL('../' + entryHtml, import.meta.url), 'utf8'),
  )
  if (!entry) throw new Error(entryHtml + ' has no module entry under web/')
  visit(entry[1])
  return seen
}

// The plain (non-module) scripts a page loads from web/ itself, React in web/vendor/ aside: e.g. web/boot-brand.js.
export function pageScripts(entryHtml = 'claude-office.html') {
  const html = readFileSync(new URL('../' + entryHtml, import.meta.url), 'utf8')
  return [...html.matchAll(/<script src="\/?web\/([a-z0-9-]+)\.js"><\/script>/g)].map(m => m[1])
}

// The union of the pages' module graphs (the office, /assets and hub mode's pointer) and their plain scripts, each
// once.
export const allModuleGraphs = () => [...new Set([...pageScripts(), ...moduleGraph(), ...moduleGraph('claude-assets.html'),
  ...moduleGraph('claude-hub.html'), ...pageScripts('claude-assets.html'), ...pageScripts('claude-hub.html')])]
