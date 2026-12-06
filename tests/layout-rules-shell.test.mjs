// The rules of the shell (web/layout-rules-shell.js, through LayoutRules; docs/plans/2026-11-20-island-builder-gd3-
// plan.md, Task 9): each caught on the case it is for (floors off free land, walls off the island, what hangs, the
// stairs, the buildings, the rooms with no door, the doors' warnings), the fixtures holding none to reject or mend, the
// strokes of the shell tools checked under the mouse without a build, and both fast enough on the town.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Session } from 'node:inspector/promises';
import { loadWeb } from './web.mjs';
import { oldBlank } from './gd4a-docs.mjs';
import { heavy } from '../tools/fixtures/heavy-layout.js';
import { town } from '../tools/fixtures/town-layout.js';
import { SHAPES, doc as shape } from './fixtures/shell-shapes.mjs';
import { steady, timed } from './timing.mjs';

const { LayoutRules } = loadWeb('layout-rules');
const { LayoutReach } = loadWeb('layout-reach');
const { LayoutBuild } = loadWeb('layout-build');
const { LayoutDefault } = loadWeb('layout-default');
const { LayoutOps } = loadWeb('layout-ops');
const { LayoutRulesShell } = loadWeb('layout-rules-shell');
const SHELL_CODES = LayoutRulesShell.RULES;

const OWN = { own: true };
const build = doc => LayoutBuild.build(doc, OWN);
const check = (doc, before = null) => LayoutRules.check(doc, build(doc), { before });
const codes = list => list.map(i => i.code);
const of = (list, code) => list.filter(i => i.code === code);
const bad = list => list.filter(i => i.cls !== 'warn');
// (GĐ4a's blank island: its lake, mountain and falls are the cells these rules tell apart; LayoutDefault.blank is
// bare since GĐ4b Task 3, tests/gd4a-docs.mjs)
const blank = () => oldBlank('m');
const floor = (doc, rect, lv = 0) => LayoutOps.paintFloor(doc, rect, { st: 'wood-light', lv });
const wall = (doc, e, n, k = 'wall') => LayoutOps.drawWall(doc, e, n, { k, st: k === 'planter' ? undefined : 'white' });
const glass = (doc, e, n) => LayoutOps.drawWall(doc, e, n, { k: 'low', st: 'glass' });
const hang = (doc, d, at, u = 0) => LayoutOps.addMount(doc, { d, at, u }).doc;
const door = (doc, at, d = 'door.plain') => LayoutOps.addDoor(doc, { d, at }).doc;
// an item put straight into the document (where the ops refuse to hang it: the rules must catch it too)
const put = (doc, it) => ({ ...doc, items: [...doc.items, it] });
// the shell's own codes (a shape on the blank island lacks the land's pieces: build.failed, pending, not looked at)
const shellCodes = list => codes(list).filter(c => c in SHELL_CODES);

test('every shell code has its class', () => {
  const want = {
    reject: ['floor.margin', 'surface.land', 'wall.island', 'fit.mount', 'stairs.side', 'stairs.edge', 'block.attach'],
    pending: ['building.stairs', 'door.need', 'building.levels'],
    warn: ['zone.seed', 'door.step', 'door.out'],
  };
  for (const [cls, list] of Object.entries(want)) for (const c of list) assert.equal(LayoutRules.RULES[c], cls, c);
});

test('the default, blank, heavy() and town() hold nothing to reject or mend, and every seat is reached', () => {
  const cases = [
    ['default', LayoutDefault.make(), {}],
    ['default own', LayoutDefault.make(), OWN],
    ['blank', blank(), OWN],
    ['bare', LayoutDefault.blank('m'), OWN],
    ['heavy', heavy(), OWN],
    ['town', town(), OWN],
    ['town xmas', town(), { own: true, events: ['christmas'] }],
  ];
  for (const [name, doc, opts] of cases) {
    const built = LayoutBuild.build(doc, opts),
      reach = LayoutReach.of(built);
    assert.deepEqual(bad(LayoutRules.check(doc, built, { before: reach })), [], name);
    assert.deepEqual(reach.targets.filter(t => !t.ok).map(t => t.key), [], name);
  }
  // the default: not even a warning (its EXIT door is the way people appear by)
  assert.deepEqual(LayoutRules.check(LayoutDefault.make(), LayoutBuild.build(LayoutDefault.make())), []);
});

test('floor.margin: a floor at (-4, 20) off the shore, on the shore, on the mountain, on the lake', () => {
  for (const rect of [
    [-4, 20, -3, 21],
    [0, 20, 1, 21],
    [-3, -10, -2, -9],
    [35, 20, 36, 21],
  ]) {
    const out = check(floor(blank(), rect));
    assert.deepEqual(of(out, 'floor.margin')[0]?.cells, [[rect[0], rect[1]]], JSON.stringify(rect));
    assert.equal(of(out, 'floor.margin')[0].cls, 'reject');
    // the stroke under the mouse finds the same, with no build
    assert.deepEqual(codes(LayoutRules.fitsShell(build(blank()), { kind: 'floor', rect })), ['floor.margin']);
  }
  // one cell in from the shore is free land
  assert.deepEqual(of(check(floor(blank(), [1, 20, 2, 21])), 'floor.margin'), []);
  assert.deepEqual(LayoutRules.fitsShell(build(blank()), { kind: 'floor', rect: [1, 20, 4, 21] }), []);
  // erasing is the check's at the commit
  assert.deepEqual(LayoutRules.fitsShell(build(blank()), { kind: 'floor', rect: [-4, 20, -3, 21], erase: true }), []);
});

// The cells of a size's blank island the rules tell apart: off it (west of its westmost cell), on the lake, on the
// mountain, at the shore (land, a side's neighbour not land) and free land a cell in.
function placesOf(size) {
  const B = build(oldBlank(size)),
    I = B.island,
    g = B.grid,
    has = (x, y) => I.cells.has(x + ',' + y),
    water = (x, y) => g.idx(x, y) >= 0 && (g.flags[g.idx(x, y)] & 64) !== 0,
    mount = (x, y) => I.mountain.cells.has(x + ',' + y),
    // (off the mountains' shadows too: GĐ4b Task 3, a shadow is no land for a tile or a flower)
    plain = (x, y) => has(x, y) && !water(x, y) && !mount(x, y) && !I.occluded.has(x + ',' + y),
    pick = f => I.list.find(c => f(c.x, c.y)),
    mid = Math.floor((I.bounds.minY + I.bounds.maxY) / 2);
  const shore = pick((x, y) => plain(x, y) && !has(x - 1, y)),
    free = pick((x, y) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]
      .every(([dx, dy]) => plain(x + dx, y + dy)) && !B.items.some(p => p.def.layer === 'scenery' && p.it.x === x && p.it.y === y));
  return {
    B,
    off: [I.bounds.minX - 3, mid],
    lake: [pick(water).x, pick(water).y],
    mountain: [pick((x, y) => mount(x, y) && !water(x, y)).x, pick((x, y) => mount(x, y) && !water(x, y)).y],
    shore: [shore.x, shore.y],
    free: [free.x, free.y],
  };
}
const path = (doc, rect, st = 'wood') => LayoutOps.paintPath(doc, rect, { st });
const flowers = (doc, rect) => LayoutOps.paintCover(doc, rect, 'flower');

test('surface.land: a path of tiles or a flower off the island, on the lake, on the mountain, on every size', () => {
  for (const size of ['s', 'm', 'l']) {
    const P = placesOf(size),
      blankOf = () => oldBlank(size);
    for (const where of ['off', 'lake', 'mountain']) {
      const [x, y] = P[where],
        rect = [x, y, x + 1, y + 1];
      for (const [kind, lay] of [['path', path], ['cover', flowers]]) {
        const name = `${size} ${kind} ${where} ${x},${y}`,
          out = check(lay(blankOf(), rect));
        assert.deepEqual(of(out, 'surface.land')[0]?.cells, [[x, y]], name);
        assert.equal(of(out, 'surface.land')[0].cls, 'reject', name);
        // the stroke under the mouse finds the same, with no build
        assert.deepEqual(codes(LayoutRules.fitsShell(P.B, { kind, rect })), ['surface.land'], name);
        // erasing is the check's at the commit
        assert.deepEqual(LayoutRules.fitsShell(P.B, { kind, rect, erase: true }), [], name);
      }
    }
    // at the shore and a cell in: free to lay a path or flowers on (a path may reach the water's edge)
    for (const where of ['shore', 'free']) {
      const [x, y] = P[where],
        rect = [x, y, x + 1, y + 1];
      for (const [kind, lay] of [['path', path], ['cover', flowers]]) {
        assert.deepEqual(of(check(lay(blankOf(), rect)), 'surface.land'), [], `${size} ${kind} ${where}`);
        assert.deepEqual(LayoutRules.fitsShell(P.B, { kind, rect }), [], `${size} ${kind} ${where}`);
      }
    }
  }
});

// The product owner's small-island draft (tests/fixtures/offisland-s.json): its floors all on free land, but wood and
// stone paths laid from the land out over the sky, the lake and the mountain, which the island's image then drew
// there. Each tile not on the land is caught, and only those. It was drawn on the small island before GĐ4a Task 12
// made it a fifth smaller: LayoutShrink.fix first fits its scenery and floors to today's land (its paths it leaves).
test('surface.land: the small-island draft whose paths ran off the land', () => {
  const saved = JSON.parse(readFileSync(new URL('./fixtures/offisland-s.json', import.meta.url), 'utf8')),
    doc = loadWeb('layout-shrink').LayoutShrink.fix(saved),
    B = build(doc),
    I = B.island,
    g = B.grid,
    onLand = (x, y) =>
      I.cells.has(x + ',' + y) && !I.mountain.cells.has(x + ',' + y) && !(g.flags[g.idx(x, y)] & 64),
    want = [];
  for (const p of doc.paths) for (let x = p.x; x < p.x + p.n; x++) if (!onLand(x, p.y)) want.push([x, p.y]);
  assert.ok(want.length > 100, `${want.length} tiles off the land`);
  const out = LayoutRules.check(doc, B),
    got = of(out, 'surface.land');
  assert.equal(got.length, 1);
  const key = ([x, y]) => x + ',' + y;
  // (a big scenery piece's own cells are caught as well: they are no free land either)
  assert.deepEqual(new Set(want.map(key)).difference(new Set(got[0].cells.map(key))), new Set());
  for (const [x, y] of got[0].cells) assert.ok(!onLand(x, y) || B.items.some(p => p.def.layer === 'scenery'), `${x},${y}`);
  assert.deepEqual(of(out, 'floor.margin'), [], 'the floors are fine');
});

test("wall.island: a wall '60,0,n' with land on neither side", () => {
  const out = check(wall(blank(), '60,0,n', 2));
  assert.deepEqual(of(out, 'wall.island')[0].cells, [
    [60, 0],
    [61, 0],
  ]);
  const B = build(blank());
  assert.deepEqual(codes(LayoutRules.fitsShell(B, { kind: 'wall', e: '60,0,n', n: 2 })), ['wall.island']);
  assert.deepEqual(LayoutRules.fitsShell(B, { kind: 'wall', e: '5,5,n', n: 3 }), []);
  assert.deepEqual(of(check(wall(blank(), '5,5,n', 3)), 'wall.island'), []);
});

test('fit.mount: a window on a low wall, two windows over each other, the outer face, a door under a window', () => {
  const ring = shape(SHAPES.ring);
  // on a low glass wall inside the room: the window needs a wall, the glass ledges (19 px up) hang on it
  const low = glass(ring, '1,2,n', 3);
  const w = of(check(put(low, { id: 'w', d: 'wall.window', at: '1,2,n' })), 'fit.mount');
  assert.deepEqual(
    w.map(i => i.args.why),
    ['wall'],
  );
  assert.deepEqual(of(check(put(low, { id: 'l', d: 'wall.ledges', at: '1,2,n' })), 'fit.mount'), []);
  // two windows' bands over each other: the second at fault
  const two = hang(hang(ring, 'wall.window', '0,0,n'), 'wall.window', '1,0,n');
  const o = of(check(two), 'fit.mount');
  assert.equal(o.length, 1);
  assert.deepEqual([o[0].args.why, o[0].args.with], ['overlap', two.items[0].id]);
  assert.equal(o[0].id, two.items[1].id);
  // the south wall's outer face (seen from the lawn) has no floor
  assert.deepEqual(
    of(check(hang(ring, 'wall.window', '0,4,n')), 'fit.mount').map(i => i.args.why),
    ['face'],
  );
  // a door put under a window: on the door's edge (carry 4a); moving a door under it the same
  const win = hang(ring, 'wall.window', '0,0,w');
  const under = of(check(door(win, '0,1,w')), 'fit.mount');
  assert.deepEqual(
    under.map(i => [i.args.why, i.cells]),
    [['door', [[0, 1]]]],
  );
  const elsewhere = door(win, '4,1,w'),
    id = elsewhere.items.find(it => it.d === 'door.plain').id;
  assert.deepEqual(of(check(elsewhere), 'fit.mount'), []);
  assert.deepEqual(
    of(check(LayoutOps.moveMount(elsewhere, id, '0,2,w')), 'fit.mount').map(i => [i.args.why, i.cells]),
    [['door', [[0, 2]]]],
  );
});

test('fitsShell: a hung piece or a door dragged along the walls, with no build', () => {
  const ring = hang(shape(SHAPES.ring), 'wall.window', '0,0,w');
  const B = build(ring),
    win = ring.items[0].id;
  const why = cand => LayoutRules.fitsShell(B, { kind: 'mount', ...cand }).map(i => i.args.why);
  assert.deepEqual(why({ d: 'wall.window', at: '0,0,n' }), []);
  assert.deepEqual(why({ d: 'wall.window', at: '0,1,w' }), ['overlap']);
  // the window itself moved along its own edge: no overlap with itself
  assert.deepEqual(why({ d: 'wall.window', at: '0,0,w', u: 0.5, id: win }), []);
  assert.deepEqual(why({ d: 'wall.window', at: '0,4,n' }), ['face']);
  assert.deepEqual(why({ d: 'wall.window', at: '1,2,n' }), ['wall']);
  assert.deepEqual(why({ d: 'door.plain', at: '0,2,w' }), ['door']);
  assert.deepEqual(why({ d: 'door.plain', at: '4,2,w' }), []);
  assert.deepEqual(why({ d: 'door.plain', at: '2,2,n' }), ['wall']);
  // a path, cover off the island: surface.land (once nothing local, so laid in the sky); an erase: nothing local
  for (const kind of ['path', 'cover']) {
    assert.deepEqual(codes(LayoutRules.fitsShell(B, { kind, rect: [-9, 0, -8, 1] })), ['surface.land']);
    assert.deepEqual(LayoutRules.fitsShell(B, { kind, rect: [-9, 0, -8, 1], erase: true }), []);
  }
  assert.deepEqual(LayoutRules.fitsShell(B, { kind: 'wall', e: '60,0,n', n: 1, erase: true }), []);
});

test("fit.mount: the pantry's wall pieces moved by cell (carry 4): off the floor, over each other", () => {
  const D = LayoutDefault.make();
  const DB = LayoutBuild.build(D);
  const at = (id, x, y) => LayoutOps.moveItems(D, [id], x - D.items.find(i => i.id === id).x, y);
  const lawn = of(check(at('pantry.wallcab', 30, 0)), 'fit.mount');
  assert.deepEqual(
    lawn.map(i => [i.id, i.args.why]),
    [['pantry.wallcab', 'face']],
  );
  const over = of(check(at('pantry.neon', 21, 0)), 'fit.mount');
  assert.deepEqual(
    over.map(i => i.args.why),
    ['overlap'],
  );
  // the ghost under the mouse (fits) finds the same
  const ghost = (id, x, y) => LayoutRules.fits(DB, { ...D.items.find(i => i.id === id), x, y, nudge: undefined });
  assert.deepEqual(
    of(ghost('pantry.wallcab', 30, 0), 'fit.mount').map(i => i.args.why),
    ['face'],
  );
  assert.deepEqual(
    of(ghost('pantry.neon', 21, 0), 'fit.mount').map(i => i.args.why),
    ['overlap'],
  );
  assert.deepEqual(of(ghost('pantry.neon', 24, 0), 'fit.mount'), []);
});

// Fix round 1 (I1): only a definition marked onCells (the pantry's wall cabinet and neon) may stand on cells with no
// wall; any other hung piece written with x, y instead of an edge (a PUT, an imported file) is on no wall.
test('fit.mount: a window or a clock given x, y instead of an edge hangs on no wall', () => {
  const { Catalog } = loadWeb('catalog');
  const onCells = Catalog.all().filter(d => d.onCells).map(d => d.id).sort();
  assert.deepEqual(onCells, ['pantry.neon', 'pantry.wallcab']);
  const D = LayoutDefault.make();
  const doc = put(put(D, { id: 'w.x', d: 'wall.window', x: 10, y: 5 }), { id: 'c.x', d: 'clock', x: 3, y: 3 });
  const out = check(doc);
  assert.deepEqual(
    of(out, 'fit.mount').map(i => [i.id, i.args.why, i.cells]),
    [
      ['w.x', 'wall', [[10, 5]]],
      ['c.x', 'wall', [[3, 3]]],
    ],
  );
  assert.ok(out.every(i => i.code !== 'fit.mount' || i.cls === 'reject'));
  // the ghost under the mouse the same
  const why = LayoutRules.fits(build(D), { d: 'wall.window', x: 10, y: 5 }).filter(i => i.code === 'fit.mount');
  assert.deepEqual(
    why.map(i => i.args.why),
    ['wall'],
  );
});

test('stairs.side and stairs.edge: on the north side, beside a flat building, onto a wall, moved off its face', () => {
  const L = shape(SHAPES.L);
  // a flight on L's north side: the floor is on the flight's side
  const north = { ...L, items: [{ id: 's', d: 'stairs', x: 1, y: 0, f: 1 }] };
  assert.deepEqual(codes(of(check(north), 'stairs.side')), ['stairs.side']);
  // on the east side of a flat building: no raised floor at its top
  const flat = {
    ...shape(SHAPES.flat2),
    items: [{ id: 's', d: 'stairs', x: 4, y: 0 }],
  };
  assert.deepEqual(codes(of(check(flat), 'stairs.edge')), ['stairs.edge']);
  assert.deepEqual(of(check(flat), 'stairs.side'), []);
  // onto a solid wall (carry 2): L walled round, a flight at its south wall
  const shut = { ...L, items: [{ id: 's', d: 'stairs', x: 1, y: 8, f: 1 }] };
  assert.deepEqual(of(check(shut), 'stairs.edge')[0].cells, [
    [1, 8],
    [2, 8],
  ]);
  // through its opening: no stairs issue, the building climbed to
  const ok = check(shape(SHAPES.Lstairs));
  assert.deepEqual(
    ok.filter(i => i.code.startsWith('stairs.') || i.code.startsWith('building.')),
    [],
  );
  // the flight moved by a cell (carry 4b): one cell east onto the wall's end, two east off the floor, up into it
  const Ls = shape(SHAPES.Lstairs);
  for (const [dx, dy, code] of [
    [1, 0, 'stairs.edge'],
    [4, 0, 'stairs.edge'],
    [0, -1, 'stairs.edge'],
  ])
  {
    const out = check(LayoutOps.moveItems(Ls, ['stairs.south'], dx, dy));
    assert.deepEqual(codes(out).filter(c => c.startsWith('stairs.')), [code], `${dx}, ${dy}`);
  }
  // the ghost while dragged (fits and fitsShell) finds the same
  const B = build(Ls);
  const ghost = LayoutRules.fits(B, { id: 'stairs.south', d: 'stairs', x: 1, y: 0, f: 1 });
  assert.deepEqual(codes(of(ghost, 'stairs.side')), ['stairs.side']);
  assert.deepEqual(
    codes(LayoutRules.fitsShell(B, { kind: 'mount', id: 'stairs.south', d: 'stairs', x: 2, y: 8, f: 1 })),
    ['stairs.edge'],
  );
  assert.deepEqual(LayoutRules.fitsShell(B, { kind: 'mount', id: 'stairs.south', d: 'stairs', x: 1, y: 8, f: 1 }), []);
});

test('building.stairs and building.levels: L raised with no flight, half of it set flat', () => {
  const L = check(shape(SHAPES.L));
  assert.deepEqual(of(L, 'building.stairs').map(i => [i.cls, i.cells]), [['pending', [[0, 0]]]]);
  assert.deepEqual(of(check(shape(SHAPES.Lstairs)), 'building.stairs'), []);
  // half of L painted flat: one building of both levels (no longer only raised: no building.stairs)
  const half = floor(shape(SHAPES.Lstairs), [0, 4, 4, 8], 0);
  const out = check(half);
  assert.deepEqual(codes(out.filter(i => i.code.startsWith('building.'))), ['building.levels']);
  assert.equal(of(out, 'building.levels')[0].cls, 'pending');
  // setLevel takes it whole again
  assert.deepEqual(of(check(LayoutOps.setLevel(half, [0, 0], 1)), 'building.levels'), []);
});

test('door.need: a room walled round with no door; a door added mends it; a sliver is no room', () => {
  const ring = shape(SHAPES.ring);
  assert.deepEqual(of(check(ring), 'door.need').map(i => [i.cls, i.cells]), [['pending', [[0, 0]]]]);
  assert.deepEqual(of(check(door(ring, '0,1,w')), 'door.need'), []);
  assert.deepEqual(of(check(shape(SHAPES.ringDoor)), 'door.need'), []);
  // a raised building walled round with no door and no flight: both missing things pending
  assert.deepEqual(
    shellCodes(bad(check(shape(SHAPES.L)))),
    ['building.stairs', 'door.need'],
  );
  // a room open on one side, a gap: no door needed
  assert.deepEqual(of(check(LayoutOps.eraseWall(ring, '0,4,n', 4)), 'door.need'), []);
  // two cells walled round and no seat: a sliver, no room; three cells: a room
  const box = n => ({
    ...blank(),
    floors: [{ y: 0, x: 0, n, st: 'wood-light', lv: 0 }],
    walls: [
      { e: '0,0,n', n, k: 'wall', st: 'white' },
      { e: '0,1,n', n, k: 'wall', st: 'white' },
      { e: '0,0,w', n: 1, k: 'wall', st: 'white' },
      { e: `${n},0,w`, n: 1, k: 'wall', st: 'white' },
    ],
  });
  assert.deepEqual(of(check(box(2)), 'door.need'), []);
  assert.equal(of(check(box(3)), 'door.need').length, 1);
});

test('door.step, door.out: a door between heights no flight meets, a door onto the mountain', () => {
  // L raised with a plain door on its west wall and no flight: people only appear at it
  const Ld = door(shape(SHAPES.L), '0,5,w');
  assert.deepEqual(of(check(Ld), 'door.step').map(i => [i.cls, i.cells]), [['warn', [[-1, 5]]]]);
  // the EXIT door is the way people appear by: no warning (SHAPES.Ldoor)
  assert.deepEqual(of(check(shape(SHAPES.Ldoor)), 'door.step'), []);
  // a flat room against the mountain's foot, its door onto the mountain
  let m = floor(blank(), [0, -5, 3, -3]);
  for (const [e, n] of [
    ['0,-5,n', 3],
    ['0,-3,n', 3],
    ['0,-5,w', 2],
    ['3,-5,w', 2],
  ])
    m = wall(m, e, n);
  const out = check(door(m, '0,-5,w'));
  assert.deepEqual(of(out, 'door.out').map(i => [i.cls, i.cells]), [['warn', [[-1, -5]]]]);
  assert.deepEqual(of(out, 'floor.margin'), []);
});

test('zone.seed: a seed in no work zone warns (built.zoneIssues merged)', () => {
  const doc = { ...shape(SHAPES.ring), zones: [{ cell: [40, 40], project: 'p' }] };
  const built = build(doc);
  assert.equal(built.zoneIssues.length, 1);
  assert.deepEqual(of(LayoutRules.check(doc, built), 'zone.seed').map(i => [i.cls, i.cells]), [['warn', [[40, 40]]]]);
});

test('the reach flood starts at the landing, the doors and the stairs; a door of a building nobody climbs to', () => {
  const B = build(town());
  const seeds = LayoutReach.seeds(B);
  assert.deepEqual(seeds[0], B.landing);
  for (const d of B.shell.doors) assert.ok(seeds.some(c => c[0] === d.inner[0] && c[1] === d.inner[1]), d.id);
  // a raised building reached only by its door: its seats are reached (people appear at the door), the door no target
  const Ld = door(shape(SHAPES.L), '0,5,w');
  const r = LayoutReach.of(build({ ...Ld, items: [...Ld.items, { id: 'dk', d: 'desk', x: 2, y: 1 }] }));
  assert.ok(r.targets.filter(t => t.kind === 'seat').every(t => t.ok));
  assert.deepEqual(r.targets.filter(t => t.kind === 'door'), []);
});

// (tests/timing.mjs steady: the median of nine after warm-ups, a batch over the limit measured again, up to three; the
// limits are as they were. Alone check() takes about 0.7 ms on town(), at 96c4d1d as before the 4-direction rotation
// work, a000d7d; a single median of 20 read 2.6 ms in full-suite runs at concurrency 3: the machine's load, ux4)
test('fast on town(): check within 2 ms, fits and fitsShell within 0.2 ms (steady medians)', () => {
  const T = town(),
    TB = build(T),
    before = LayoutReach.of(TB);
  const c = steady(timed(() => LayoutRules.check(T, { ...TB }, { before })), 2);
  const f = steady(timed(() => LayoutRules.fits(TB, { d: 'desk', x: 30, y: 10 })), 0.2);
  const cands = [
    { kind: 'floor', rect: [24, 4, 34, 14] },
    { kind: 'wall', e: '24,4,n', n: 10 },
    { kind: 'mount', d: 'wall.window', at: '15,-9,n', u: 0.5, id: 'window.A0' },
    { kind: 'mount', d: 'door.plain', at: '26,-1,n' },
    { kind: 'mount', d: 'stairs', id: 'stairs.A', x: 19, y: -1, f: 1 },
  ];
  const s = cands.map(cand => steady(timed(() => LayoutRules.fitsShell(TB, cand)), 0.2));
  assert.ok(c.ok, `check: ${c.said}`);
  assert.ok(f.ok, `fits: ${f.said}`);
  for (const [i, r] of s.entries()) assert.ok(r.ok, `fitsShell ${cands[i].kind}: ${r.said}`);
});

// GĐ4a Task 10: fits runs on every mouse move; the default's overlapping pairs it asks pairOk about allocate nothing.
test('pairOk: the same answers as before, and 200 fits of a dragged default piece allocate nothing in pairOk', async () => {
  const D = LayoutDefault.make(),
    B = build(D),
    ps = B.items.map(p => ({ it: p.it, def: p.def }));
  let bits = '',
    yes = 0;
  for (const a of ps)
    for (const b of ps)
      if (a !== b && Math.abs(a.it.x - b.it.x) < 4 && Math.abs(a.it.y - b.it.y) < 4) {
        const r = LayoutRulesShell.pairOk(B, a, b);
        bits += +r;
        yes += +r;
      }
  // (the answers of the version that built an array and an object per call, over every near pair of the default)
  assert.deepEqual([ps.length, bits.length, yes], [175, 1194, 508]);
  assert.equal(createHash('sha1').update(bits).digest('hex').slice(0, 12), 'bd7ae4d66e83');
  // a stool dragged (its own place, over the island: the exempt pair), fits many times
  const stool = D.items.find(i => i.id === 'pantry.stool.1');
  const fitsOnce = () => LayoutRules.fits(B, { ...stool });
  // the trap: the record fits hands pairOk is one object for every ask; and while pairOk runs, no iterator is made
  // (a for-of or a destructured pair) and no Math.min/max is called (the arrays and objects the old one built)
  const records = new Set();
  let calls = 0,
    iterators = 0,
    mins = 0;
  {
    const f = LayoutRulesShell.pairOk,
      it = Array.prototype[Symbol.iterator],
      mn = Math.min,
      mx = Math.max;
    LayoutRulesShell.pairOk = (bt, a, b) => {
      calls++;
      records.add(a);
      Array.prototype[Symbol.iterator] = function () {
        iterators++;
        return it.call(this);
      };
      Math.min = Math.max = (...v) => (mins++, mn(...v));
      try {
        return f(bt, a, b);
      } finally {
        Array.prototype[Symbol.iterator] = it;
        Math.min = mn;
        Math.max = mx;
      }
    };
    try {
      for (let i = 0; i < 200; i++) assert.deepEqual(fitsOnce(), []);
    } finally {
      LayoutRulesShell.pairOk = f;
    }
  }
  assert.ok(calls >= 200, 'the dragged piece meets the exempt pair: ' + calls);
  assert.deepEqual([records.size, iterators, mins], [1, 0, 0], 'one record, no iterator, no Math.min/max');
  for (let i = 0; i < 30000; i++) fitsOnce(); // warm: optimized before the sampling starts
  const s = new Session();
  s.connect();
  await s.post('HeapProfiler.enable');
  await s.post('HeapProfiler.startSampling', {
    samplingInterval: 1,
    includeObjectsCollectedByMajorGC: true,
    includeObjectsCollectedByMinorGC: true,
  });
  for (let i = 0; i < 200; i++) fitsOnce();
  const { profile } = await s.post('HeapProfiler.stopSampling');
  s.disconnect();
  // the samples under a pairOk frame (it and what it calls: bldOf, feet, bits, idx); a boxed number (16 bytes) aside
  const under = new Map();
  const mark = (n, inside) => {
    const f = n.callFrame,
      here = inside || (f.functionName === 'pairOk' && /layout-rules-shell/.test(f.url));
    if (here) under.set(n.id, (inside ? inside + ' > ' : '') + (f.functionName || '(anon)') + ':' + f.lineNumber);
    for (const c of n.children) mark(c, here && under.get(n.id));
  };
  mark(profile.head, '');
  const hits = profile.samples.filter(x => under.has(x.nodeId) && x.size > 16);
  assert.deepEqual(
    hits.map(h => [h.size, under.get(h.nodeId)]),
    [],
    'nothing allocated under pairOk',
  );
});
