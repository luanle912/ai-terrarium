// Nothing keeps a copy of the scene taken at module load (docs/specs/2026-11-20-island-builder-design.md §5.3): a
// value worked out from web/office-scene.js when a module loads stays the old scene's after adopt(). Two tests:
//   the ratchet   counts, per file of web/, the top-level declarations worked out from the scene at load, and holds
//                 them to KNOWN: a new one fails, and one that is gone fails until KNOWN is lowered (ceilings only
//                 go down)
//   the hub       two islands of the world view (IslandScene) draw the same after adopt(buildLegacy()), and nothing
//                 they had pre-rendered is rendered again but the island's bake, which is keyed by the scene
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'

import { loadWeb, readWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'
import { recordHubInWorker } from './scene-hub.mjs'

// ---- the ratchet ----
// The captures left, by file: the /assets page's catalogue entries (assets-cat-*.js), which show the scene as it was
// at load on a page that never adopts another. Every other file of web/ has none.
const KNOWN = {
  'assets-cat-animals.js': ['GAME_SKY', 'KENNEL_STRING', 'KENNEL_WREATH'],
  'assets-cat-event.js': ['DROP', 'PLACES'],
  'assets-cat-office.js': ['DESK', 'SEG'],
  'assets-cat-outdoor.js': ['BENCH_AT', 'LAMP0', 'PILLAR', 'SNOWMEN'],
  'assets-cat-people.js': ['DESK', 'FISH'],
  'assets-cat-rooms.js': ['INSIDE', 'PERGOLA', 'SMOKERS', 'SMOKE_MID', 'WASH_SPOT', 'WC_MID'],
  'assets-stage.js': ['DOG_WORLD'],
}

// What counts, read off the source with regular expressions on identifiers (no parser):
// - a top-level `const`/`let`/`var` (at column 0, as prettier writes it), each of its declarators;
// - whose right-hand side names a scene name as an identifier (not a property `.X`, not a key `X:`), unless it is a
//   function (`function`, `(…) =>`, `x =>`) or a memoScene(…) getter, which read the scene when called (a getter
//   called at once, `memoScene(…)()`, is a value and counts);
// - and a top-level statement that fills something at load, a `for`, an `if`, a block `{ … }` or a call
//   `X.forEach(…)` / `X.push(…)` (at column 0), whose text names a scene name: counted by the first name it writes to
//   (`L.push(`, `L[i] =`, `L = `, `L.add(`, `L.set(`), or by X;
// - scene names: the data exports of office-scene.js (buildLegacy()'s keys) and its functions that read them, as each
//   file imports them (`as` too); and, file by file to a fixed point, what another file exports that is worked out
//   from them: a declaration counted here, or an `export let` of a module that rebuilds it in SceneHooks.onBuilt.
// What it cannot see: a declaration that calls a local function reading the scene, and a cache filled lazily; the
// differential and poison tests (tests/adopt-diff.test.mjs, tests/adopt-poison.test.mjs) see those.
loadI18n('vi')
globalThis.React ??= { createElement: () => null }
const SCENE = [
  ...Object.keys(loadWeb('layout-build').buildLegacy()),
  ...['PG', 'P', 'PA', 'outdoors', 'zoneAt', 'colOf', 'currentScene'],
]
const SKIP = new Set(['office-scene.js', 'scene-legacy.js', 'scene-hooks.js'])

// The source with comments and the insides of strings and template literals blanked (newlines kept).
function blank(src) {
  let out = ''
  for (let i = 0; i < src.length; ) {
    const c = src[i], d = src[i + 1]
    if (c === '/' && d === '/') {
      while (i < src.length && src[i] !== '\n') i++
    } else if (c === '/' && d === '*') {
      const j = src.indexOf('*/', i + 2) + 2
      out += src.slice(i, j).replace(/[^\n]/g, ' ')
      i = j
    } else if (c === "'" || c === '"' || c === '`') {
      let j = i + 1
      while (j < src.length && src[j] !== c) j += src[j] === '\\' ? 2 : 1
      out += c + src.slice(i + 1, j).replace(/[^\n]/g, ' ') + c
      i = j + 1
    } else out += src[i++]
  }
  return out
}
// The declarators of every top-level declaration: { line, names, rhs, exported, kind }.
function declarations(src) {
  const s = blank(src), out = []
  for (const m of s.matchAll(/^(export )?(const|let|var) /gm)) {
    let depth = 0, i = m.index + m[0].length, start = i
    const parts = []
    for (; i < s.length; i++) {
      const c = s[i]
      if ('([{'.includes(c)) depth++
      else if (')]}'.includes(c)) depth--
      else if (depth === 0 && (c === ',' || c === ';')) {
        parts.push(s.slice(start, i))
        start = i + 1
        if (c === ';') break
      }
    }
    const line = s.slice(0, m.index).split('\n').length
    for (const p of parts) {
      const eq = p.search(/=(?![=>])/)
      const lhs = eq < 0 ? p : p.slice(0, eq)
      // the bindings a pattern declares (`{ walls: WW }` declares WW)
      const bound = lhs.replace(/[\w$]+\s*:/g, '').match(/[\w$]+/g) || []
      out.push({ line, names: bound, rhs: eq < 0 ? null : held(p.slice(eq + 1)), exported: !!m[1], kind: m[2] })
    }
  }
  return out
}
// The right-hand side without the bodies of the functions an object literal holds (`key: () => …`, `key: function …`,
// a method `name(…) { … }`): they read the scene when called, not at load. A callback passed to a call is kept: it
// runs at load (`DESKS.map(d => …)`).
const HELD = /:\s*(?:async\s+)?(?:\([^()]*\)|[\w$]+)\s*=>\s*|:\s*function\b[^{]*|(?<=[{,]\s*)(?!(?:if|for|while|switch|catch)\b)(?:get |set )?[\w$]+\s*\([^()]*\)\s*(?=\{)/g
function held(rhs) {
  let out = '', from = 0
  for (const m of rhs.matchAll(HELD)) {
    if (m.index < from) continue
    let j = m.index + m[0].length, d = 0
    const block = rhs[j] === '{'
    for (; j < rhs.length; j++) {
      const c = rhs[j]
      if ('([{'.includes(c)) d++
      else if (')]}'.includes(c) && d-- === 0) break
      else if (d === 0 && (block ? rhs[j - 1] === '}' : c === ',')) break
    }
    out += rhs.slice(from, m.index) + ': '
    from = j
  }
  return out + rhs.slice(from)
}
// A memoScene(…) getter only when nothing follows its closing parenthesis (memoScene(…)() is its value).
function isMemo(rhs) {
  const m = /^\s*memoScene\(/.exec(rhs)
  if (!m) return false
  let d = 1, i = m[0].length
  for (; i < rhs.length && d; i++) d += rhs[i] === '(' ? 1 : rhs[i] === ')' ? -1 : 0
  return !d && !rhs.slice(i).trim()
}
const isGetter = rhs => /^\s*(async\s+)?(function\b|\([^()]*\)\s*=>|[\w$]+\s*=>)/.test(rhs) || isMemo(rhs)
// The top-level statements that fill something at load: { line, names, text }. A statement runs on to the next line
// that starts at column 0 with anything but a closing bracket or `else`.
function statements(src) {
  const s = blank(src), out = []
  for (const m of s.matchAll(/^(?:for\b|if\b|\{|([\w$]+)\.(?:forEach|push)\()/gm)) {
    const next = /\n(?![\s)\]}]|else\b)/g
    next.lastIndex = m.index
    const end = next.exec(s), text = s.slice(m.index, end ? end.index : s.length)
    // what it writes to, past a `for (…)` / `if (…)` head and not a declaration of its own
    let body = text
    if (/^(for|if)\b/.test(text)) {
      let d = 0, i = text.indexOf('(')
      do d += text[i] === '(' ? 1 : text[i] === ')' ? -1 : 0
      while (++i < text.length && d)
      body = text.slice(i)
    }
    const w = /(?<![\w$.]|(?:const|let|var)\s+)([\w$]+)(?:\.[\w$]+|\[[^\]]*\])*?\s*(?:=(?![=>])|\.(?:push|add|set)\()/
      .exec(body)
    out.push({ line: s.slice(0, m.index).split('\n').length, names: [(w && w[1]) || m[1] || '(statement)'], text })
  }
  return out
}
const names = (rhs, scene) =>
  [...scene].filter(n => new RegExp(`(?<![\\w$])(?<![^.]\\.)${n.replace(/\$/g, '\\$')}(?![\\w$:])`).test(rhs))

function captures() {
  const files = readdirSync(new URL('../web/', import.meta.url)).filter(f => f.endsWith('.js') && !SKIP.has(f))
  const src = Object.fromEntries(files.map(f => [f, readWeb(f.slice(0, -3))]))
  const decls = Object.fromEntries(files.map(f => [f, declarations(src[f])]))
  // what each file exports that is worked out from the scene
  const derived = new Map([['office-scene.js', new Set(SCENE)]])
  for (const f of files)
    if (/SceneHooks\.onBuilt\(/.test(src[f]))
      derived.set(f, new Set(decls[f].filter(d => d.exported && d.kind === 'let').flatMap(d => d.names)))
  let found, grew = true
  while (grew) {
    grew = false
    found = {}
    for (const f of files) {
      const scene = new Set()
      for (const m of src[f].matchAll(/import \{([^}]*)\} from '\.\/([\w-]+\.js)';/g)) {
        const theirs = derived.get(m[2])
        if (theirs)
          for (const part of m[1].split(',').map(x => x.trim()).filter(Boolean)) {
            const [name, as] = part.split(/\s+as\s+/)
            if (theirs.has(name)) scene.add(as || name)
          }
      }
      if (!scene.size) continue
      for (const t of statements(src[f])) if (names(t.text, scene).length) (found[f] ??= []).push(...t.names)
      for (const d of decls[f]) {
        if (d.rhs === null || isGetter(d.rhs) || !names(d.rhs, scene).length) continue
        ;(found[f] ??= []).push(...d.names)
        if (!d.exported) continue
        if (!derived.has(f)) derived.set(f, new Set())
        for (const n of d.names) if (!derived.get(f).has(n)) derived.get(f).add(n), (grew = true)
      }
    }
  }
  for (const f in found) found[f] = [...new Set(found[f])].sort()
  return found
}

test('no file of web/ keeps more values worked out from the scene at load than KNOWN allows', () => {
  const found = captures(), extra = {}
  for (const f in found) {
    const more = found[f].filter(n => !(KNOWN[f] || []).includes(n))
    if (more.length) extra[f] = more
  }
  assert.deepEqual(extra, {}, 'new load-time copies of the scene: use memoScene or SceneHooks.onBuilt')
})

test('KNOWN lists no capture that is gone (its ceilings only come down)', () => {
  const found = captures(), gone = {}
  for (const f in KNOWN) {
    const left = KNOWN[f].filter(n => !(found[f] || []).includes(n))
    if (left.length) gone[f] = left
  }
  assert.deepEqual(gone, {}, 'take these out of KNOWN')
})

// GĐ4b Task 1 (docs/plans/2026-11-24-island-builder-gd4b-plan.md, Q2): the island's pavilion and falls are read from
// its lists (ISLAND.pavilions, ISLAND.falls, web/island-scenery.js); the old single fields are the lists' merged view,
// read only where the view is made or by the legacy paths. A second ratchet: no new reader of an island's .pavilion or
// .waterfall (ISLAND, island, I or m, the medium land) outside these files, each at most this many times.
const VIEW_READERS = {
  'island-scenery.js': 4, // the lists made from the old fields
  'island-land-size.js': 4, // the medium lake moved whole (lakeMoved): the land's own fields
  'layout-placements.js': 4, // the anchor rule of today's items (legacy)
  'item-paint-scene.js': 1, // the falls' anchor for the catalogue's painter (the view, until the falls are items)
}
function viewReaders() {
  const out = {}
  for (const f of readdirSync(new URL('../web/', import.meta.url))) {
    if (!f.endsWith('.js')) continue
    const n = [...blank(readWeb(f.slice(0, -3))).matchAll(/\b(?:ISLAND|island|I|m)\.(?:pavilion|waterfall)\b/g)].length
    if (n) out[f] = n
  }
  return out
}

test('no new reader of ISLAND.pavilion or ISLAND.waterfall: the lists are read (VIEW_READERS only come down)', () => {
  const found = viewReaders(), over = {}, gone = {}
  for (const f in found) if (found[f] > (VIEW_READERS[f] || 0)) over[f] = found[f]
  for (const f in VIEW_READERS) if ((found[f] || 0) < VIEW_READERS[f]) gone[f] = found[f] || 0
  assert.deepEqual(over, {}, 'read ISLAND.pavilions / ISLAND.falls (IslandScenery.of) instead')
  assert.deepEqual(gone, {}, 'fewer readers: lower VIEW_READERS')
})

test('the ratchet sees a capture, and not a getter, a memoScene or a key', () => {
  const d = declarations(`import { DESKS, P } from './office-scene.js';
export const A = DESKS.map(d => d.gx),
  B = () => DESKS.length,
  C = { DESKS: 1 },
  D = memoScene(() => P(0, 0)),
  E = { a: () => DESKS, b: x => [P(x, 0), DESKS], c() { return DESKS }, d: 1 },
  { w: H } = { w: DESKS.length };
let F = x.DESKS, [G, I] = P(1, 2);`)
  const scene = new Set(['DESKS', 'P'])
  assert.deepEqual(d.filter(x => !isGetter(x.rhs) && names(x.rhs, scene).length).flatMap(x => x.names),
    ['A', 'H', 'G', 'I'])
})

test('the ratchet sees a memoScene getter called at once, and a list filled at load by a top-level statement', () => {
  const scene = new Set(['DESKS', 'P'])
  const d = declarations(`export const Q = memoScene(() => DESKS.length)(),
  M = memoScene(() => DESKS.length),
  N = memoScene(() => DESKS.length)  ;`)
  assert.deepEqual(d.filter(x => !isGetter(x.rhs) && names(x.rhs, scene).length).flatMap(x => x.names), ['Q'])
  const t = statements(`const R = [], S = [], T = {}, U = [];
for (const d of DESKS) R.push(d.gx);
for (let i = 0; i < 4; i++) {
  S[i] = P(i, 0);
}
if (DESKS.length > 16) T.many = true;
else T.many = false;
{
  const at = P(1, 2);
  U.push(at);
}
DESKS.forEach(d => U.push(d));
U.push(P(0, 0));
for (const k in ACT_TXT) ACT_KEY[k] = 'office.act.' + k;
mixin(ClaudeOffice, class { a() { return DESKS } });
function f() {
  for (const d of DESKS) R.push(d);
}`)
  assert.deepEqual(t.filter(x => names(x.text, scene).length).flatMap(x => x.names), ['R', 'S', 'T', 'U', 'U', 'U'])
})

// ---- the hub ----
// A summer noon and a Christmas night (the event's strings, wreaths and cathedral on every island).
for (const at of ['2026-07-20T12:00:00', '2026-12-20T21:00:00']) {
  test(`two islands of the hub draw the same after adopt(buildLegacy()) at ${at}`, async () => {
    const r = await recordHubInWorker(at)
    assert.ok(r.adopted)
    assert.deepEqual(r.again, r.first, 'drawn twice without an adopt, the islands are the same')
    assert.deepEqual(r.made.again, { other: 0, bake: 0 }, 'and nothing is pre-rendered again')
    assert.deepEqual(r.after, r.first, 'after the adopt they are the same too')
    assert.equal(r.made.after.other, 0, 'no canvas is made after the adopt but in the island bake')
    assert.equal(r.made.after.bake, r.made.first.bake, 'the island is baked again once, for both (keyed by the scene)')
    assert.deepEqual(r.follows, [true, true], "each island's dogs and critters roam the adopted scene's places")
  })
}
