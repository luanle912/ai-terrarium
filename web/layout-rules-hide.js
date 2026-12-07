// A post hidden behind a kennel (PO 01/12/2026): a lamp on the cell straight behind a kennel on screen, (x - 1,
// y - 1), stood with its post behind the kennel's roof and only its head showing over it, as if floating. The draw
// order is right there (the lamp's cell is wholly behind the kennel's, web/build-order.js behind, and the lamp is
// drawn first); the kennel's picture is what reaches it: 26 px to its ridge (more under snow) over a cell, while the
// lamp's foot on that cell is only 16 px further up the screen (two rows of 8), so the roof covers the post's lower
// half and the glass sits on the ridge. On the cells beside that one (x - 1, y) and (x, y - 1) the post stands at
// the roof's edge and shows whole; further back the roof is below the foot. web/layout-rules.js runs it on every
// item in check() and on the ghost in fits(); its RULES hold the code.
// Only a tall thin piece reads wrong so: the lamp (25 px) and the zone sign (28 px, its board over the roof, its post
// behind it). A tree (40 px) shows its crown over the roof as any tree behind a house: let through, as a bush (14 px:
// wholly behind it) is. Pure: no office-scene, no React, no document; the server loads it.
//   LayoutRulesHide.RULES  { 'fit.behind': 'reject', 'warn.behind': 'warn' }
//   LayoutRulesHide.check(built, out)  every post on a cell a kennel hides: warn.behind at the post, cells [its cell],
//                   args { with: [the kennel's id] }; a warning only, as warn.hiddenBare and warn.mountSide: a
//                   document saved so (the PO's own island) is still taken by Done and the server's draft and put
//   LayoutRulesHide.fits(built, it, def, out)  the ghost: a post on such a cell, or a kennel whose hidden cell holds
//                   a post (cells [the post's cell], args { with: [the other's id] }): fit.behind, refused (red); the
//                   item itself (it.id) left out
const RULES = Object.freeze({ 'fit.behind': 'reject', 'warn.behind': 'warn' });
// The low wide pieces and the cells (from their anchor) their picture hides a post on; the pieces with a post.
const HIDES = Object.freeze({ 'block.kennel': Object.freeze([[-1, -1]]) });
const POSTS = new Set(['lamp', 'sign.zone']);

const issue = (id, cell, other, code = 'fit.behind') => ({
  code,
  cls: RULES[code],
  id,
  key: 'rules.' + code,
  cells: [[cell[0], cell[1]]],
  args: { with: [other] },
});
const K = (x, y) => x + ',' + y;
// standing on a cell of its own (not hung on a wall, on a counter or hidden)
const stands = it => !it.at && !it.on && !it.hide && Number.isInteger(it.x) && Number.isInteger(it.y);

// Per build, once: the posts by cell, and the cells hidden by each kennel (cell -> its id).
const CTX = new WeakMap();
function ctxOf(built) {
  let c = CTX.get(built);
  if (c) return c;
  const posts = new Map(),
    hidden = new Map();
  for (const { it, def } of built.items) {
    if (!stands(it)) continue;
    if (POSTS.has(def.id)) posts.set(K(it.x, it.y), it.id);
    for (const [dx, dy] of HIDES[def.id] || []) {
      const k = K(it.x + dx, it.y + dy);
      if (!hidden.has(k)) hidden.set(k, it.id);
    }
  }
  CTX.set(built, (c = { posts, hidden }));
  return c;
}

function check(built, out) {
  const { posts, hidden } = ctxOf(built);
  for (const [k, id] of posts) {
    const by = hidden.get(k);
    if (by !== undefined) out.push(issue(id, k.split(',').map(Number), by, 'warn.behind'));
  }
}

function fits(built, it, def, out) {
  if (!stands(it) || (!POSTS.has(def.id) && !HIDES[def.id])) return;
  const { posts, hidden } = ctxOf(built),
    id = it.id ?? null;
  if (POSTS.has(def.id)) {
    const by = hidden.get(K(it.x, it.y));
    if (by !== undefined) out.push(issue(id, [it.x, it.y], by));
    return;
  }
  for (const [dx, dy] of HIDES[def.id] || []) {
    const x = it.x + dx,
      y = it.y + dy,
      p = posts.get(K(x, y));
    if (p !== undefined && p !== id) return void out.push(issue(id, [x, y], p));
  }
}

export const LayoutRulesHide = { RULES, HIDES, POSTS, check, fits };
