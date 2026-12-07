// The art of the build parts (web/build-art.js): floors, walls, doors, windows and stairs on any tile or edge. The
// defaults are GĐ2's: `wood-light` draws its office floor and a `white` wall its outer walls, call for call, against
// the very lines of its painters that drew them (web/office-draw-floor.js and web/office-draw-walls.js, kept since GĐ3
// Task 7 deleted them in tests/fixtures/gd2-shell/, read out of the source and run); a flight of stairs is its
// drawOfficeStairs (kept below); tile and wood-dark with no colour are its pantry floor. The other styles, kinds and colours draw, and the build parts are on the live page (GĐ3 Task 6: ShellPaint).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadWeb, moduleGraph } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'

loadI18n('vi')
globalThis.React ??= { createElement: () => null, Component: class {} }
globalThis.document ??= { documentElement: {}, addEventListener() {}, createElement: () => ({ getContext: () => ({}) }) }

const { BuildArt } = loadWeb('build-art')
const { Catalog } = loadWeb('catalog')
const { THEMES, lerpTheme, P, PG, W, H, WALL, STAIRS, FLOOR_Z } = loadWeb('office-scene')
const { officeG, shade } = loadWeb('office-util')
const { Light } = loadWeb('light')
const { SkyRender } = loadWeb('sky-render')
const { SkyLogic } = loadWeb('sky-logic')
// GĐ2's flight of stairs (web/office-draw-fixtures.js drawOfficeStairs, deleted in GĐ3 Task 7 for BuildArt.stairs),
// over today's office W x H.
function drawOfficeStairs(poly, stone, s) {
  const run = SkyLogic.STAIR_RUN / 3
  const step = (x0, x1, y0, y1, zt, top) => {
    poly([PG(x0, y1, 0), PG(x1, y1, 0), PG(x1, y1, zt), PG(x0, y1, zt)], shade(top, -20), null)
    poly([PG(x1, y0, 0), PG(x1, y1, 0), PG(x1, y1, zt), PG(x1, y0, zt)], shade(top, -38), null)
    poly([PG(x0, y0, zt), PG(x1, y0, zt), PG(x1, y1, zt), PG(x0, y1, zt)], top, null)
  }
  for (let i = 0; i < 2; i++) {
    const zt = FLOOR_Z * (1 - (i + 1) / 3),
      top = shade(stone, 8 - i * 4),
      a = i * run,
      b = a + run
    if (s.side === 'east') step(W + a, W + b, s.y, s.y + s.len, zt, top)
    else step(s.x, s.x + s.len, H + a, H + b, zt, top)
  }
}

// A canvas that writes down every call, with the state each painting call is drawn with.
function logCtx() {
  const log = []
  const st = { fillStyle: '#000000', strokeStyle: '#000000', lineWidth: 1, globalAlpha: 1 }
  const n = v => (typeof v === 'number' ? String(Math.round(v * 100) / 100) : String(v))
  const ctx = new Proxy(st, {
    get(t, k) {
      if (k in t) return t[k]
      if (k === 'log') return log
      return (...a) => {
        let s = String(k) + '(' + a.map(n).join(',') + ')'
        if (k === 'fill' || k === 'fillRect') s += ' ' + t.fillStyle + ' a' + n(t.globalAlpha)
        if (k === 'stroke') s += ' ' + t.strokeStyle + ' w' + n(t.lineWidth) + ' a' + n(t.globalAlpha)
        log.push(s)
      }
    },
    set(t, k, v) {
      t[k] = v
      return true
    },
  })
  return ctx
}
// The theme of the office through the day: noon, dusk (both the grain and the specks show), night, the blueprint.
const day = { _day: 1, ...THEMES.day }
const THS = { day, dusk: lerpTheme(0.5), night: { _day: 0, ...THEMES.night }, blueprint: { _day: 1, ...THEMES.blueprint } }

// The lines of a web/ file between the line holding `from` and the line holding `to` (both kept).
const srcOf = f => readFileSync(new URL('./fixtures/gd2-shell/' + f, import.meta.url), 'utf8').split('\n')
const SRC = srcOf('office-draw-floor.js'),
  WALL_SRC = srcOf('office-draw-walls.js')
function lines(from, to, src = WALL_SRC) {
  const a = src.findIndex(l => l.includes(from))
  const b = src.findIndex((l, i) => i > a && l.includes(to))
  assert.ok(a >= 0 && b > a, `the source still has ${from} .. ${to}`)
  return src.slice(a, b + 1).join('\n')
}
// Today's floor: the first pass of draw() over every cell (the zones' colours are laid over it later), here over a
// W x H block of cells.
// (it ends before the zone pass, which opens with `const own = this.colOwners()`)
const FLOOR = (() => {
  const a = SRC.findIndex(l => l.includes('const grain = Light.grain(df),'))
  const own = SRC.findIndex(l => l.includes('const own = this.colOwners()'))
  assert.ok(a >= 0 && own > a, 'office-draw-floor.js still has the floor pass and the zone block after it')
  return SRC.slice(a, own).join('\n')
})()
// (over cells xa..xb × ya..yb, none of them left to a rim)
const floorPass = new Function('ctx', 'poly', 'rect', 'P', 'th', 'df', 'Light', 'shade', 'xa', 'ya', 'xb', 'yb', 'rim', FLOOR)
const todayFloor = (ctx, poly, rect, P, th, df, Light, shade, W, H) =>
  floorPass(ctx, poly, rect, P, th, df, Light, shade, 0, 0, W, H, () => false)
// Today's outer walls: the back wall along x and the left wall along y, W and H tiles long, each call in turn.
const WALLS = lines('// Walls are WT tiles thick', 'P(-WT, H, ZT)], shade(th.wl, -20), null);')
// (every piece drawn: a strip over all the columns)
const wallPass = new Function('ctx', 'poly', 'P', 'th', 'W', 'H', 'WALL', 'shade', 'on', WALLS)
const todayWalls = (ctx, poly, P, th, W, H, WALL, shade) => wallPass(ctx, poly, P, th, W, H, WALL, shade, () => true)

// The calls of each polygon (from its beginPath on), so the back wall's can be told from the left wall's.
const polys = log =>
  log.reduce((out, s) => (s.startsWith('beginPath') ? out.push([s]) : out[out.length - 1].push(s), out), [])
// P moved so the cell (dx, dy) lands where (0, 0) was drawn.
const moved = (Pj, dx, dy) => (x, y, z) => Pj(x - dx, y - dy, z)

test('wood-light is today\'s office floor, call for call, by day, at dusk, by night and on the blueprint', () => {
  for (const [name, th] of Object.entries(THS)) {
    const df = th._day
    const a = logCtx(), G = officeG(a, P, th)
    todayFloor(a, G.poly, G.rect, P, th, df, Light, shade, 3, 2)
    const b = logCtx()
    for (let y = 0; y < 2; y++) for (let x = 0; x < 3; x++) BuildArt.floorTile(b, P, x, y, 'wood-light', th)
    assert.ok(a.log.length > 6, name)
    assert.deepEqual(b.log, a.log, name)
  }
})

// Today's pantry floor: drawFloor's branch for a cell of PANTRY_ZONE (warm planks from row 9 on, the look's tiles
// before), from `if (y >= 9) {` to the tile's colour, then the zone pass's closing polygon, run on one cell. (Its
// `continue` leaves a do-while that runs once.)
const PANTRY = (() => {
  const a = SRC.findIndex(l => l.includes('if (y >= 9) {'))
  const b = SRC.findIndex((l, i) => i > a && l.includes('col = tile(x, y, df);'))
  const c = SRC.findIndex((l, i) => i > b && l.trim().startsWith('poly([P(x, y), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)], col'))
  assert.ok(a >= 0 && b > a && c > b, 'office-draw-floor.js still has the pantry branch and the zone pass\'s polygon')
  return 'let col;\ndo {\n' + SRC.slice(a, b + 1).join('\n') + '\n' + SRC[c] + '\n} while (false)'
})()
const pantryPass = new Function('poly', 'P', 'th', 'df', 'tile', 'lerpHex', 'shade', 'x', 'y', PANTRY)
const { lerpHex } = loadWeb('office-scene')
const { Paint } = loadWeb('paint')
loadWeb('office-draw-festive')

test('tile and wood-dark with no colour are today\'s pantry floor, call for call, in either look', () => {
  for (const [name, th] of Object.entries(THS))
    for (const look of ['checker', 'checker-red']) {
      const tile = Paint.painter('floor.pantry', look)
      for (const [x, y] of [[20, 0], [21, 4], [22, 8], [20, 9], [23, 10], [26, 13]]) {
        const a = logCtx(), G = officeG(a, P, th)
        pantryPass(G.poly, P, th, th._day, tile, lerpHex, shade, x, y)
        const b = logCtx()
        BuildArt.floorTile(b, P, x, y, y >= 9 ? 'wood-dark' : 'tile', th, { tile })
        assert.ok(a.log.length >= 4, `${name} ${look} ${x},${y}`)
        assert.deepEqual(b.log, a.log, `${name} ${look} ${x},${y}`)
      }
      // with no tile painter: the everyday look's checker
      if (look === 'checker') {
        const a = logCtx(), b = logCtx()
        pantryPass(officeG(a, P, th).poly, P, th, th._day, tile, lerpHex, shade, 21, 3)
        BuildArt.floorTile(b, P, 21, 3, 'tile', th)
        assert.deepEqual(b.log, a.log, name + ' default tile')
      }
    }
  // a colour of the style's own is the catalogue's, not the pantry's
  const a = logCtx(), b = logCtx()
  BuildArt.floorTile(a, P, 21, 3, 'tile', day)
  BuildArt.floorTile(b, P, 21, 3, 'tile', day, { c: 1 })
  assert.notDeepEqual(a.log, b.log)
})

test('a white wall is today\'s outer wall: three edges along x, three along y, anywhere', () => {
  for (const [name, th] of Object.entries(THS)) {
    const a = logCtx(), G = officeG(a, P, th)
    todayWalls(a, G.poly, P, th, 3, 3, WALL, shade)
    const today = polys(a.log)
    assert.equal(today.length, 10, name + ': five polygons a wall')
    const back = today.filter((_, i) => i % 2 === 0).flat(),
      left = today.filter((_, i) => i % 2 === 1).flat()
    const n = logCtx(), w = logCtx()
    BuildArt.wallRun(n, P, '0,0,n', 3, 'wall', 'white', th)
    BuildArt.wallRun(w, P, '0,0,w', 3, 'wall', 'white', th)
    assert.deepEqual(n.log, back, name + ' along x')
    assert.deepEqual(w.log, left, name + ' along y')
    // the same run on another edge is the same picture moved
    const m = logCtx()
    BuildArt.wallRun(m, moved(P, 5, 2), '5,2,n', 3, 'wall', 'white', th)
    assert.deepEqual(m.log, back, name + ' moved')
  }
  assert.equal(BuildArt.WALL_Z, WALL, 'a wall stands as high as today\'s')
})

test('a flight of stairs is today\'s drawOfficeStairs, on the east and the south edge', () => {
  for (const [name, th] of Object.entries(THS)) {
    for (const s of STAIRS) {
      const a = logCtx()
      drawOfficeStairs(officeG(a, PG, th).poly, SkyRender.night('#b9b2a3', th._day), s)
      const edge = s.side === 'east' ? `${W},${s.y},w` : `${s.x},${H},n`
      const b = logCtx()
      BuildArt.stairs(b, PG, edge, th, { n: s.len })
      assert.deepEqual(b.log, a.log, `${name} ${s.side}`)
    }
  }
})

test('the build tables: styles, kinds and the colour axes (first the default\'s own colour)', () => {
  assert.deepEqual(Catalog.FLOOR_STYLES, ['wood-light', 'wood-dark', 'tile', 'carpet-grey', 'carpet-blue', 'concrete'])
  assert.deepEqual(Catalog.WALL_STYLES, ['white', 'brick', 'wood', 'glass'])
  assert.deepEqual(Catalog.WALL_KINDS, ['wall', 'low', 'planter'])
  for (const [table, styles] of [[Catalog.FLOOR_COLORS, Catalog.FLOOR_STYLES], [Catalog.WALL_COLORS, Catalog.WALL_STYLES]]) {
    assert.deepEqual(Object.keys(table), styles)
    for (const s of styles) {
      const cs = table[s]
      assert.ok(cs.length >= 2 && cs.length <= 4, s + ': 2-4 colours')
      assert.ok(cs.every(c => /^#[0-9a-f]{6}$/.test(c)), s)
    }
  }
  assert.equal(Catalog.FLOOR_COLORS['wood-light'][0], THEMES.day.fa, 'wood-light: today\'s floor colour first')
  assert.equal(Catalog.WALL_COLORS.white[0], THEMES.day.wr, 'white: today\'s wall colour first')
})

test('every floor style and colour, every wall kind, style and colour, doors, windows and stairs draw', () => {
  for (const th of Object.values(THS)) {
    for (const st of Catalog.FLOOR_STYLES)
      Catalog.FLOOR_COLORS[st].forEach((_, c) => {
        const k = logCtx()
        BuildArt.floorTile(k, P, 2, 3, st, th, { c })
        assert.ok(k.log.some(s => s.startsWith('fill')), `${st} ${c}`)
      })
    const seen = new Set()
    for (const kind of Catalog.WALL_KINDS)
      for (const st of Catalog.WALL_STYLES)
        for (const side of ['n', 'w'])
          Catalog.WALL_COLORS[st].forEach((_, c) => {
            const k = logCtx()
            BuildArt.wallRun(k, P, `1,1,${side}`, 2, kind, st, th, { c, snow: 1 })
            assert.ok(k.log.length > 5, `${kind} ${st} ${side} ${c}`)
            seen.add(k.log.join('\n'))
          })
    assert.equal(seen.size, 3 * 2 * Object.values(Catalog.WALL_COLORS).flat().length, 'each wall looks its own')
    for (const side of ['n', 'w']) {
      for (const st of ['plain', 'glass']) {
        const k = logCtx()
        BuildArt.door(k, P, `2,2,${side}`, st, th)
        assert.ok(k.log.length > 5, `door ${st} ${side}`)
      }
      const k = logCtx()
      BuildArt.window(k, P, `2,2,${side}`, 2, th)
      assert.ok(k.log.length > 5, `window ${side}`)
    }
  }
})

test('snow lies on a wall and on the steps only when there is snow', () => {
  const sig = (f) => { const k = logCtx(); f(k); return k.log.join('\n') }
  for (const snow of [0, 1]) {
    const wall = o => sig(k => BuildArt.wallRun(k, P, '0,0,n', 2, 'wall', 'brick', day, o))
    const steps = o => sig(k => BuildArt.stairs(k, PG, '4,4,w', day, o))
    if (snow) {
      assert.notEqual(wall({ snow }), wall({}))
      assert.notEqual(steps({ snow }), steps({}))
    } else {
      assert.equal(wall({ snow }), wall({}))
      assert.equal(steps({ snow }), steps({}))
    }
  }
})

test('the build parts are on the live page (the shell painter and the catalogue\'s doors), their /assets cards not', () => {
  const live = moduleGraph(), assets = moduleGraph('claude-assets.html')
  // (build-furniture is on the live page since GĐ2 Task 6: the frame draws a placed dining table, desk lamp or zone sign
  // by its painter, web/office-draw-paint.js; catalog-build and build-art since GĐ3 Task 6: the page knows the doors and
  // ShellPaint draws walls of any style and doors with BuildArt)
  for (const m of ['build-furniture', 'catalog-build', 'build-art', 'shell-paint', 'shell-paint-floor'])
    assert.ok(live.includes(m) && assets.includes(m), m + ' on both')
  assert.ok(!live.includes('assets-cat-build'), 'assets-cat-build stays out of the live page')
  assert.ok(assets.includes('assets-cat-build'), 'assets-cat-build is on /assets')
})
