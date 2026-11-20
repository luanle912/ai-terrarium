// A heavy layout at every limit, for the performance gates of the island builder (docs/plans/2026-11-20-island-builder
// -gd2-plan.md, Task 1): the default island plus items up to Catalog.LIMITS and to each definition's own max
// (Catalog.maxOf) where the island has room, on the medium island ('m'; 'l' comes in phase 4a): the honest worst case
// a frame must draw (GĐ2 Task 10, the product owner's per-item caps).
//   total 400 as the limits count it (LayoutRules.counts: every item but the two blockers and the hidden fishing
//   chair, so the document holds 403), desk 32, plant 120, lamp 20, kennel 3 and the restroom, the smoking corner, the
//   lake, the mountain and the falls (the default's: scenery and blocks are the land's in phase 2), church 1, the
//   default's pantry whole, critters { dogs: 3, bears: 2, birds: true }. It passes LayoutRules.check with nothing
//   to reject or mend, and every desk's seat is reached (tests/heavy-layout.test.mjs).
// What is added to the default's 169 items (234 more), in a fixed order, so heavy() gives the same document every
// time:
//   - the Christmas event's two pieces on their fixed cells (the big tree indoors and the cathedral: the document
//     holds them, so they stand while the event is on and December's frames draw them);
//   - 16 desks: a lattice of 2 x 2 desks at a 3-cell pitch on the lawn south of the office (the first 16 anchors, row
//     by row, whose four cells are free): the office on the grass, a cell of lawn between desks and between rows;
//   - indoors (INDOOR, TOPS below): the office's floor filled, each definition to its max;
//   - on the lawn: benches and zone signs to their max, lamps to their limit, the plant group to its limit (trees and
//     bushes), then rocks up to the total, on the lawn's free cells (LAWN_WALK of a build with and without the
//     Christmas event, so the fixture holds under both, off the garden paths and the footprints of what the default
//     places) with even x and y, and those with x and y both 1 mod 4 (never two side by side, so people can always
//     walk round), off the desks and a ring of one cell round each, in row order; the kinds are spread over them evenly.
// Node only (it builds the default to read the lawn). The page cannot import tools/, so heavy-eval.js carries this
// document as JSON: `node tools/fixtures/heavy-layout.js` writes it again (tests/heavy-layout.test.mjs fails when it
// is stale).
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { LayoutBuild } from '../../web/layout-build.js';
import { LayoutDefault } from '../../web/layout-default.js';
import { Catalog } from '../../web/catalog.js';
import { LayoutRules } from '../../web/layout-rules.js';
import { LayoutReach } from '../../web/layout-reach.js';

const key = (x, y) => x + ',' + y;
const DESKS = 16,
  PITCH = 3;

// The lawn cells that are free whatever the events: in both builds' LAWN_WALK, not paved, under no footprint.
function freeLawn(doc) {
  const a = LayoutBuild.build(doc),
    b = LayoutBuild.build(doc, { events: ['christmas'] });
  const taken = new Set();
  for (const { it, def } of a.items)
    if (it.x !== undefined)
      for (const [dx, dy] of Catalog.footprint(def, it.f).cells) taken.add(key(it.x + dx, it.y + dy));
  const free = [...a.legacy.LAWN_WALK].filter(
    k => b.legacy.LAWN_WALK.has(k) && !a.legacy.PAVED.has(k) && !b.legacy.PAVED.has(k) && !taken.has(k),
  );
  const [x0, y0] = [a.grid.x0, a.grid.y0];
  return { set: new Set(free), cells: free.map(k => k.split(',').map(Number)), x0, y0, bounds: a.island.bounds };
}

// The outdoor office: desks on a lattice of PITCH cells (a cell of lawn between every two desks and rows), from y 14
// (below the office floor), the first DESKS anchors whose four cells are free, row by row. The lattice's offset is the
// first of the PITCH x PITCH that has room for them all (the decor on the lawn leaves a few anchors out).
function deskBlock(free) {
  const { minX, maxX, maxY } = free.bounds;
  const cell = (x, y) => free.set.has(key(x, y));
  const fits = (x, y) => [0, 1].every(dx => [0, 1].every(dy => cell(x + dx, y + dy)));
  for (let oy = 0; oy < PITCH; oy++)
    for (let ox = 0; ox < PITCH; ox++) {
      const out = [];
      for (let y = 14 + oy; y + 2 <= maxY; y += PITCH)
        for (let x = minX + ox; x + 2 <= maxX; x += PITCH) if (fits(x, y)) out.push([x, y]);
      if (out.length >= DESKS) return out.slice(0, DESKS);
    }
  throw new Error('no room for the outdoor office on the lawn');
}

// `kinds` spread evenly over n slots, in a fixed order: kind j's q cells at ceil((i + .5) * n / q), the next free slot
// when taken.
function spread(counts, n) {
  const out = new Array(n).fill(null);
  for (const [kind, q] of counts)
    for (let i = 0; i < q; i++) {
      let s = Math.floor(((i + 0.5) * n) / q);
      while (out[s % n]) s++;
      out[s % n] = kind;
    }
  return out;
}

// What goes indoors, on the office floor, in this order (the larger first), each up to its definition's max less what
// the default has (Catalog.maxOf): the pantry's and the office's furniture. A piece that blocks the way (block 'mask')
// is placed only where every seat, the door and the restroom stay reached (with the big tree standing). Not the
// partition: its L leaves walkable cells inside its drawing (an order.inside issue of the build wherever it stands
// in the open), and the build must take heavy() with no issue.
const INDOOR = [
  'pantry.island',
  'table.pantry',
  'plants',
  'pantry.sofa',
  'pantry.cabinet',
  'bookshelf',
  'table.dining',
  'coffee-bar',
  'pantry.booth',
  'pantry.cafetable',
  'pantry.coffeetable',
  'pantry.foosball',
  'pantry.planter',
  'pantry.fridge',
  'pantry.drinkfridge',
  'fridge',
  'cooler',
  'vending',
  'shelf',
  'pantry.armchair',
  'pantry.floorlamp',
  'pantry.arcade',
  'pantry.stool',
  'pantry.potplant',
  'rug',
  'pantry.rug',
  'pantry.pendant',
];
// The counter-top pieces, onto the new cabinets' slots (x, y the slot's cell, on + slot), up to their max.
const TOPS = ['pantry.espresso', 'pantry.grinder', 'pantry.microwave', 'pantry.sink'];
const TOTAL = Catalog.LIMITS.total;

const countOf = (doc, d) => doc.items.filter(it => it.d === d).length;
const room = (doc, d) => Catalog.maxOf(d) - countOf(doc, d);
// The plant group's room left (its limit, every plant definition counted).
const plantRoom = doc => Catalog.LIMITS.plant - (LayoutRules.counts(doc).plant || 0);

// The way people walk the base build (the Christmas event on, the big tree standing), less the cells `blocked`:
// whether every seat, the door, the restroom's way in and the cells `extra` (the spots) stay reached (LayoutReach's
// flood, over base.grid.canStep).
function reachedAll(base, blocked, extra = []) {
  const g = base.grid,
    seen = new Uint8Array(g.w * g.h),
    queue = [];
  for (const [x, y] of LayoutReach.seeds(base)) {
    const i = g.idx(x, y);
    if (i >= 0 && !blocked[i] && !seen[i]) (seen[i] = 1), queue.push([x, y]);
  }
  const SIDES = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  while (queue.length) {
    const a = queue.pop();
    for (const [dx, dy] of SIDES) {
      const b = [a[0] + dx, a[1] + dy],
        j = g.idx(b[0], b[1]);
      if (j >= 0 && !seen[j] && !blocked[j] && g.canStep(a, b)) (seen[j] = 1), queue.push(b);
    }
  }
  return [...LayoutReach.of(base).targets.map(t => t.cell), ...extra].every(cell => {
    if (seen[g.idx(cell[0], cell[1])]) return true;
    return SIDES.some(([dx, dy]) => {
      const n = [cell[0] - dx, cell[1] - dy],
        j = g.idx(n[0], n[1]);
      return j >= 0 && seen[j] && g.canStep(n, cell, cell);
    });
  });
}

// The office's furniture up to each definition's max where the floor has room (INDOOR), then the pieces on the new
// cabinets (TOPS): every one passes LayoutRules.fits on the base build, and its whole rectangle (size, '.' cells too)
// lies on cells no other item's rectangle takes (what stands, what hangs from the ceiling): overlapping rectangles may
// make a ring in the drawing order (order.cycle), which the rules leave pending. What lies flat keeps off what lies
// flat only.
function indoor(doc, base) {
  const g = base.grid,
    { W, H } = base.legacy,
    taken = new Uint8Array(g.w * g.h), // a cell of an item's rectangle (stand, block, low, ceiling)
    flat = new Uint8Array(g.w * g.h),
    blocked = new Uint8Array(g.w * g.h),
    cabinets = [];
  const ok = issues => issues.every(i => i.code.startsWith('limit.'));
  const rect = (def, x, y) => {
    const out = [];
    for (let dy = 0; dy < def.size[1]; dy++) for (let dx = 0; dx < def.size[0]; dx++) out.push(g.idx(x + dx, y + dy));
    return out;
  };
  for (const { it, def } of base.items) {
    if (!Number.isInteger(it.x) || it.at) continue;
    const box = rect({ size: it.f ? [def.size[1], def.size[0]] : def.size }, it.x, it.y).filter(i => i >= 0);
    if (def.layer === 'flat') box.forEach(i => (flat[i] = 1));
    else if (['stand', 'block', 'low', 'ceiling'].includes(def.layer)) box.forEach(i => (taken[i] = 1));
  }
  // where people stand to use what stands (the spots) is left free, and stays reached
  const reach = LayoutReach.of(base),
    spotCells = [];
  for (const sp of base.spots) {
    const i = g.idx(sp.tile[0], sp.tile[1]);
    if (i < 0) continue;
    taken[i] = 1;
    if (LayoutReach.ok(base, reach, sp.tile)) spotCells.push(sp.tile);
  }
  for (const d of INDOOR) {
    const def = Catalog.get(d);
    let n = def.limit === 'plant' ? Math.min(room(doc, d), plantRoom(doc)) : room(doc, d);
    for (let y = 0; y < H && n > 0; y++)
      for (let x = 0; x < W && n > 0; x++) {
        if (!ok(LayoutRules.fits(base, { d, x, y }))) continue;
        const cells = Catalog.footprint(def, 0).cells.map(([dx, dy, ch]) => [g.idx(x + dx, y + dy), ch]);
        const box = rect(def, x, y),
          spots = def.spots.map(sp => g.idx(x + sp.tile[0], y + sp.tile[1])).filter(i => !box.includes(i));
        if (box.some(i => i < 0 || (def.layer === 'flat' ? flat[i] : taken[i]))) continue;
        if (spots.some(i => i < 0 || taken[i] || blocked[i])) continue;
        const solid = def.block === 'mask' ? cells.filter(([, ch]) => ch === '#').map(([i]) => i) : [];
        solid.forEach(i => (blocked[i] = 1));
        const mine = def.spots.map(sp => [x + sp.tile[0], y + sp.tile[1]]);
        if ((solid.length || mine.length) && !reachedAll(base, blocked, [...spotCells, ...mine])) {
          solid.forEach(i => (blocked[i] = 0));
          continue;
        }
        for (const i of box) def.layer === 'flat' ? (flat[i] = 1) : (taken[i] = 1);
        for (const i of spots) taken[i] = 1;
        spotCells.push(...mine);
        const id = `${d}.${x}.${y}`;
        doc.items.push({ id, d, x, y });
        if (d === 'pantry.cabinet') cabinets.push({ id, x, y });
        n--;
      }
  }
  const slots = cabinets.flatMap(c => [0, 1].map(slot => ({ ...c, slot })));
  for (const d of TOPS) {
    const def = Catalog.get(d);
    for (let n = room(doc, d); n > 0 && slots.length; n--) {
      // a two-cell piece (the sink) takes a cabinet's first slot, both cells
      const k =
        def.size[0] > 1 ? slots.findIndex(s => s.slot === 0 && slots.some(t => t.id === s.id && t.slot === 1)) : 0;
      if (k < 0) break;
      const s = slots[k];
      slots.splice(k, 1);
      if (def.size[0] > 1)
        slots.splice(
          slots.findIndex(t => t.id === s.id),
          1,
        );
      doc.items.push({ id: `${d}.${s.x + s.slot}.${s.y}`, d, x: s.x + s.slot, y: s.y, on: [s.id], slot: s.slot });
    }
  }
}

function make() {
  const doc = LayoutDefault.make();
  const free = freeLawn(doc);
  const desks = deskBlock(free);
  const nDesks = doc.items.filter(it => it.d === 'desk').length;
  for (const it of LayoutDefault.eventItems('christmas')) doc.items.push({ ...it });
  desks.forEach(([x, y], i) => doc.items.push({ id: 'desk.' + (nDesks + i), d: 'desk', x, y }));
  indoor(doc, LayoutBuild.build(doc, { own: true, events: ['christmas'] }));
  // the lawn: benches, zone signs and lamps to their max, the plant group to its limit (trees and bushes), then rocks
  // up to the total
  const plants = plantRoom(doc),
    add = [
      ['bench', room(doc, 'bench')],
      ['sign.zone', room(doc, 'sign.zone')],
      ['lamp', Catalog.LIMITS.lamp - (LayoutRules.counts(doc).lamp || 0)],
      ['tree', Math.ceil(plants / 2)],
      ['bush', Math.floor(plants / 2)],
    ];
  const before = LayoutRules.counts(doc).total + add.reduce((n, [, q]) => n + q, 0);
  add.push(['rock', Math.min(room(doc, 'rock'), TOTAL - before)]);
  const near = new Set();
  for (const [x, y] of desks)
    for (let dx = -1; dx <= 2; dx++) for (let dy = -1; dy <= 2; dy++) near.add(key(x + dx, y + dy));
  const slots = free.cells
    .filter(([x, y]) => ((x % 2 === 0 && y % 2 === 0) || (x % 4 === 1 && y % 4 === 1)) && !near.has(key(x, y)))
    .sort((p, q) => p[1] - q[1] || p[0] - q[0]);
  const total = add.reduce((n, [, q]) => n + q, 0);
  if (slots.length < total) throw new Error(`only ${slots.length} free lawn cells for ${total} items`);
  const kinds = spread(add, total);
  const at = Array.from({ length: total }, (_, i) => slots[Math.floor((i * slots.length) / total)]);
  kinds.forEach((d, i) => doc.items.push({ id: `${d}.${at[i][0]}.${at[i][1]}`, d, x: at[i][0], y: at[i][1] }));
  return doc;
}
// made once per process (it builds the default a few times), handed out as a fresh copy each call
let MADE = null;
export function heavy() {
  if (!MADE) MADE = JSON.stringify(make());
  return JSON.parse(MADE);
}

// The document as JavaScript, one entry of each list to a line, spread over several when it passes 120 characters.
const entry = (e, pad) => {
  const one = pad + JSON.stringify(e);
  return one.length <= 120 ? one : JSON.stringify(e, null, 1).replace(/^/gm, pad);
};
const lines = doc => {
  const out = Object.entries(doc).map(([k, v]) =>
    Array.isArray(v) && v.length
      ? `${k}: [\n${v.map(e => entry(e, '      ')).join(',\n')},\n    ]`
      : `${k}: ${JSON.stringify(v)}`,
  );
  return `{\n    ${out.join(',\n    ')},\n  }`;
};

// The eval for tools/perf-frame.mjs (--eval @tools/fixtures/heavy-eval.js, the page loaded with ?debug): a plain script
// run in the page, the document inline, 32 simulated agents.
export function evalSource() {
  return `// GENERATED by node tools/fixtures/heavy-layout.js from heavy() (tests/heavy-layout.test.mjs checks it).
// perf-frame.mjs --eval @tools/fixtures/heavy-eval.js, with --url http://localhost:<port>/?debug (useLayout is only
// there with ?debug). A plain script, not a module: the await sits in an async function whose promise it returns.
(async () => {
  const doc = ${lines(heavy())};
  if (!window.__office || !__office.useLayout) throw new Error('load the page with ?debug');
  __office.useLayout(doc);
  __office.setState({ dataSource: 'sim', agentCount: 32 });
  await new Promise(r => setTimeout(r, 4000));
  return 'heavy layout shown, 32 agents';
})()
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  writeFileSync(new URL('./heavy-eval.js', import.meta.url), evalSource());
