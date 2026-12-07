// A layout unlike today's in every way phase 2 will allow, for the tests that adopt one at runtime
// (tests/adopt-diff.test.mjs, tests/adopt-poison.test.mjs). It changes the layout's inputs and lets
// buildLegacy (web/layout-build.js: the default document, edited, then built) work out the rest, so the scene stays
// whole: the blocked cells follow the desks, the lawn and the dogs' places follow the decor.
//   - four desks move one tile east: the back right desk of each zone (x 5 -> 6, still inside its zone);
//   - 16 desks more, 32 in all: in each zone one between the left and right desk of both rows (x 3), counted in the
//     zone; four in the corridor between the left and right zones (x 8), four in the one between the back and front
//     zones (y 6), counted in no zone (zone -1);
//   - the way in (DOOR) one tile down, row 8 of the left wall;
//   - a tree at the island's back edge: on the free lawn cell furthest back (least x + y). The scene's frame no longer
//     follows it (it depends on the island size only, web/layout-frame.js), so it only changes the lawn and the decor.
const key = (x, y) => x + ',' + y

export const EDIT = {
  island(I) {
    const taken = new Set([...I.pond.cells, ...I.mountain.cells, ...I.mountain.pool.cells, ...I.paths.cells,
      ...I.decor.map(d => key(d.x, d.y)), ...I.lamps.map(l => key(l.x, l.y)),
      key(I.rest.bench.x, I.rest.bench.y), key(I.rest.fish.x, I.rest.fish.y)])
    const free = I.list.filter(c => !taken.has(key(c.x, c.y)) && (c.x < -1 || c.y < -1))
      .sort((a, b) => a.x + a.y - (b.x + b.y) || a.x - b.x)
    const at = free[0]
    I.decor = [...I.decor, { x: at.x, y: at.y, kind: 'tree' }]
      .sort((a, b) => a.x + a.y - (b.x + b.y) || a.x - b.x)
    return I
  },
  desks(D) {
    const out = D.map((d, i) => (i % 4 === 1 ? { ...d, gx: d.gx + 1 } : d))
    for (let zi = 0; zi < 4; zi++) {
      const z0 = D[zi * 4]
      for (const dy of [0, 3]) out.push({ gx: z0.gx + 2, gy: z0.gy + dy, zone: zi })
    }
    for (const gy of [1, 3, 9, 11]) out.push({ gx: 8, gy, zone: -1 })
    for (const gx of [1, 5, 12, 16]) out.push({ gx, gy: 6, zone: -1 })
    return out
  },
  door: d => ({ tile: [d.tile[0], d.tile[1] + 1], pt: [d.pt[0], d.pt[1] + 1] }),
}

// The perturbed layout: buildLegacy (web/layout-build.js) with EDIT. A new build on every call.
export const perturb = buildLegacy => buildLegacy(EDIT)
