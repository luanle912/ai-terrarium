// The part of the island's depth-sorted drawing (web/office-draw.js) that does not move: the bake's prop sprites, the
// holiday trees, the glass partitions, the pot plants and the shelf. Worked out and sorted once per bake of the
// island (a scene, its resolution, light, snow, season and look) and per holiday tree, then merged each frame with
// what does move or changes (desks with their owners, the pantry, the people, dogs and critters), so a frame sorts
// only those. The order drawn is the one a single stable sort of everything gave: by depth z, and at an equal z in
// the order the frame pushed its groups (GROUP below), which are those the frame pushed them in before.
const GROUP = Object.freeze({ PROP: 0, TREE: 1, DESK: 2, SEG: 3, MID: 4, POT: 5, SHELF: 6, LIVE: 7 });
export const DRAW_GROUP = GROUP;
const byZ = (p, q) => p.z - q.z;

// { front, back }: the entries in front of the walls and in the strip behind them, each sorted; an entry is
// { z, g, o } with o the prop, tree, partition, pot or shelf it draws. held(d): a tree standing as the holiday's
// tree; backOf(o): behind the walls. A partition of the pantry (zone 4) draws nothing and is left out.
export function staticDraw(props, decor, held, backOf, segs, S) {
  const front = [],
    back = [];
  for (const p of props) if (!(p.tree && held(p))) (backOf(p) ? back : front).push({ z: p.z, g: GROUP.PROP, o: p });
  for (const d of decor)
    if (d.kind === 'tree' && held(d)) (backOf(d) ? back : front).push({ z: d.x + d.y + 0.5, g: GROUP.TREE, o: d });
  for (const sg of segs)
    if (sg.zi !== 4) front.push({ z: sg.v ? sg.X + sg.y + 0.5 : sg.x + 0.5 + sg.Y, g: GROUP.SEG, o: sg });
  for (const o of S.pots) front.push({ z: o.x + o.y, g: GROUP.POT, o });
  for (const o of S.shelves) front.push({ z: o.z, g: GROUP.SHELF, o });
  return { front: front.sort(byZ), back: back.sort(byZ) };
}

// Draws the sorted static entries `stat` (each by draw(entry)) and the frame's own items `live` ({ z, f, g? }, g
// GROUP.LIVE when left out) sorted here, merged in the order of one stable sort of both.
export function drawMerged(stat, live, draw) {
  live.sort(byZ);
  const n = stat.length,
    m = live.length;
  let i = 0,
    j = 0;
  while (i < n || j < m) {
    if (
      j < m &&
      (i === n || live[j].z < stat[i].z || (live[j].z === stat[i].z && (live[j].g ?? GROUP.LIVE) < stat[i].g))
    )
      live[j++].f();
    else draw(stat[i++]);
  }
}
