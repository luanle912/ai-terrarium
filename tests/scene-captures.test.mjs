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
//   function (`function`, `(…) =>`, `x =>`) or a memoScene(…) getter, which read the scene when called;
// - scene names: the data exports of office-scene.js (buildLegacy()'s keys) and its functions that read them, as each
//   file imports them (`as` too); and, file by file to a fixed point, what another file exports that is worked out
//   from them: a declaration counted here, or an `export let` of a module that rebuilds it in SceneHooks.onBuilt.
// What it cannot see: a declaration that calls a local function reading the scene, a top-level statement (a loop or a
// block filling a list) and a cache filled lazily; the differential test (tests/adopt-diff.test.mjs) sees those.
loadI18n('vi')
globalThis.React ??= { createElement: () => null }
const SCENE = [
  ...Object.keys(loadWeb('scene-legacy').buildLegacy()),
  ...['PG', 'P', 'PA', 'behindWalls', 'outdoors', 'zoneAt', 'colOf', 'currentScene'],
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
const isGetter = rhs => /^\s*(async\s+)?(function\b|\([^()]*\)\s*=>|[\w$]+\s*=>|memoScene\()/.test(rhs)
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
      for (const d of decls[f]) {
        if (d.rhs === null || isGetter(d.rhs) || !names(d.rhs, scene).length) continue
        ;(found[f] ??= []).push(...d.names)
        if (!d.exported) continue
        if (!derived.has(f)) derived.set(f, new Set())
        for (const n of d.names) if (!derived.get(f).has(n)) derived.get(f).add(n), (grew = true)
      }
    }
  }
  for (const f in found) found[f].sort()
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
