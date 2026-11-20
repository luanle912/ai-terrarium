// The draw order's nodes (web/build-order.js): the Node record, and the walls' strips and doors and the raised floor's
// rims made from a layout's walls and floors. Pure.
// The partitions' runs (SEGS gives their edges), and an actor's half width in screen columns (12 px wide).
const SEG_KINDS = new Set(['low', 'planter']);
const ACTOR = 0.375;

export function node(id, kind, r, z, ins, o = {}) {
  const [x0, y0, x1, y1] = r,
    tall = o.tall || false,
    over = o.over || 0,
    w = tall ? ACTOR : 0;
  const nd = { id, kind, x0, y0, x1, y1, z, tall, over, host: null, ref: o.ref || null, ins, kids: [], slot: 0 };
  return Object.assign(nd, { c0: x0 - y1 - over - w, c1: x1 - y0 + over + w, doc: 0, solid: o.solid || [r] });
}
export const edgeKey = (x, y, side) => x + ',' + y + ',' + side;
export const lineRect = (x, y, side, n) => (side === 'n' ? [x, y, x + n, y] : [x, y, x, y + n]);
// The wall runs that are not partitions, as strips: cut where another such run meets them, at a change of style and
// at each door edge (a door node of its own). edges: Map(edge key -> its strip or door node).
export function wallNodes(walls, ins) {
  const out = [],
    edges = new Map(),
    runs = walls.filter(w => !SEG_KINDS.has(w.k));
  const ends = new Set();
  for (const w of runs) {
    const [x, y, side] = w.e.split(','),
      r = lineRect(+x, +y, side, w.n);
    ends.add(side + r[0] + ',' + r[1]).add(side + r[2] + ',' + r[3]);
  }
  // a point where a run of the other side starts or ends
  const corner = (side, x, y) => ends.has((side === 'n' ? 'w' : 'n') + x + ',' + y);
  for (const w of runs) {
    const [sx, sy, side] = w.e.split(','),
      door = w.open === 'door';
    let from = 0;
    const flush = to => {
      if (to <= from) return;
      const x = side === 'n' ? +sx + from : +sx,
        y = side === 'n' ? +sy : +sy + from;
      const kind = door ? 'door' : 'wall',
        rect = lineRect(x, y, side, to - from),
        nd = node(kind + ':' + edgeKey(x, y, side), kind, rect, -Infinity, ins(), { tall: true, ref: w });
      out.push(nd);
      for (let k = 0; k < to - from; k++)
        edges.set(side === 'n' ? edgeKey(x + k, y, side) : edgeKey(x, y + k, side), nd);
      from = to;
    };
    for (let k = 1; k < w.n; k++)
      if (door || corner(side, side === 'n' ? +sx + k : +sx, side === 'n' ? +sy : +sy + k)) flush(k);
    flush(w.n);
  }
  return { out, edges };
}

// The raised floor's back edges: an n or w edge of a lv 1 cell whose neighbour behind is lower. On a wall it rides it.
export function rimNodes(floors, edges, ins) {
  const up = new Set(),
    out = [];
  for (const f of floors) if (f.lv === 1) for (let k = 0; k < f.n; k++) up.add(f.x + k + ',' + f.y);
  for (const f of floors) {
    if (f.lv !== 1) continue;
    for (let k = 0; k < f.n; k++) {
      const x = f.x + k,
        y = f.y;
      for (const side of ['n', 'w'])
        if (!up.has(side === 'n' ? x + ',' + (y - 1) : x - 1 + ',' + y)) {
          const key = edgeKey(x, y, side),
            nd = node('rim:' + key, 'rim', lineRect(x, y, side, 1), -Infinity, ins(), { ref: f });
          nd.host = edges.get(key) || null;
          out.push(nd);
        }
    }
  }
  return out;
}
