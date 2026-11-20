// A heavy layout at every limit, for the performance gates of the island builder (docs/plans/2026-11-20-island-builder
// -gd2-plan.md, Task 1): the default island plus items up to Catalog.LIMITS, on the medium island ('m'; 'l' comes in
// phase 4a), heavy per frame: what is added draws in every frame (a stand item), not in the lawn's bake (a rock).
//   total 400 as the limits count it (LayoutRules.counts: every item but the two blockers and the hidden fishing
//   chair, so the document holds 403), desk 32, plant 120, lamp 20, kennel 3 and the restroom, the smoking corner, the
//   lake, the mountain and the falls (the default's: scenery and blocks are the land's in phase 2), church 1, the
//   default's pantry whole, critters { dogs: 3, bears: 2, birds: true }. It passes LayoutRules.check with nothing
//   to reject or mend, and every desk's seat is reached (tests/heavy-layout.test.mjs).
// What is added to the default's 169 items (234 more): the Christmas event's two pieces on their fixed cells (the big
// tree indoors and the cathedral: the document holds them, so they stand while the event is on and December's
// frames draw them), 16 desks (an outdoor office), 152 benches, 35 plants (18 trees, 17 bushes), 17 lamps and 12
// rocks, every one on a free cell of the lawn the default's own build reports (LAWN_WALK of a build with and without
// the Christmas event, so the fixture holds under both), off the garden paths and the footprints of what the default
// places, in a fixed order, so heavy() gives the same document every time:
//   - the desks: a lattice of 2 x 2 desks at a 3-cell pitch on the lawn south of the office (the first 16 anchors, row
//     by row, whose four cells are free): the office on the grass, a cell of lawn between desks and between rows;
//   - the rest: the lawn's cells with even x and y, and those with x and y both 1 mod 4 (never two side by side, so
//     people can always walk round), off the desks and a ring of one cell round each, in row order; the kinds are
//     spread over them evenly in a fixed order.
// Node only (it builds the default to read the lawn). The page cannot import tools/, so heavy-eval.js carries this
// document as JSON: `node tools/fixtures/heavy-layout.js` writes it again (tests/heavy-layout.test.mjs fails when it
// is stale).
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { LayoutBuild } from '../../web/layout-build.js';
import { LayoutDefault } from '../../web/layout-default.js';
import { Catalog } from '../../web/catalog.js';

const key = (x, y) => x + ',' + y;
// How many of each kind to add on the lawn's slots (216; with the 16 desks and the event's 2 pieces the limits count
// 400: the default's 166 and 234). Benches before rocks: a bench draws in every frame (its painter: the rest corner's
// bake has one), a rock lies in the lawn's bake.
const ADD = [
  ['bench', 152],
  ['rock', 12],
  ['lamp', 17],
  ['tree', 18],
  ['bush', 17],
];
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

export function heavy() {
  const doc = LayoutDefault.make();
  const free = freeLawn(doc);
  const desks = deskBlock(free);
  const near = new Set();
  for (const [x, y] of desks)
    for (let dx = -1; dx <= 2; dx++) for (let dy = -1; dy <= 2; dy++) near.add(key(x + dx, y + dy));
  const slots = free.cells
    .filter(([x, y]) => ((x % 2 === 0 && y % 2 === 0) || (x % 4 === 1 && y % 4 === 1)) && !near.has(key(x, y)))
    .sort((p, q) => p[1] - q[1] || p[0] - q[0]);
  const total = ADD.reduce((n, [, q]) => n + q, 0);
  if (slots.length < total) throw new Error(`only ${slots.length} free lawn cells for ${total} items`);
  const kinds = spread(ADD, total);
  const at = Array.from({ length: total }, (_, i) => slots[Math.floor((i * slots.length) / total)]);
  const nDesks = doc.items.filter(it => it.d === 'desk').length;
  for (const it of LayoutDefault.eventItems('christmas')) doc.items.push({ ...it });
  desks.forEach(([x, y], i) => doc.items.push({ id: 'desk.' + (nDesks + i), d: 'desk', x, y }));
  kinds.forEach((d, i) => doc.items.push({ id: `${d}.${at[i][0]}.${at[i][1]}`, d, x: at[i][0], y: at[i][1] }));
  return doc;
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
