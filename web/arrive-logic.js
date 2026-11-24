// How someone arrives on the island when their session starts (GĐ5 Q1): six ways in, each with a place, a scene length
// and a weight that depends on the weather and the hour. The same shape as web/fate-logic.js (and, like it, pure: no DOM,
// no canvas; the page and tests/arrive-logic.test.mjs both run this block, randomness comes in as `rand`).
//
// c (the conditions) is FateLogic.conditions(...): { wet, storm, windy, night, calm, ... }; calm (reduced motion) means
// no scene at all, so the one way in is `walk`.
// at: 'dock' the boat dock (built.places.arrive.dock) · 'lawn' an open lawn cell (built.places.arrive.lawn)
const STYLES = {
  walk: { at: 'dock', dur: 2.4, w: () => 3 },
  boat: { at: 'dock', dur: 4, w: c => (c.storm ? 0 : 2) },
  parachute: { at: 'lawn', dur: 3.6, w: c => (c.wet || c.windy || c.night ? 0 : 1.5) },
  balloon: { at: 'lawn', dur: 4.4, w: c => (c.wet || c.windy || c.night ? 0 : 1.5) },
  beam: { at: 'lawn', dur: 2, w: c => (c.night ? 3 : 1.5) },
  bird: { at: 'lawn', dur: 3.4, w: c => (c.wet || c.night ? 0 : 1.5) },
};
const KINDS = Object.keys(STYLES);
const CHOICES = ['random', ...KINDS];
const N = KINDS.length;

// The weight of each style under conditions c, in KINDS order, written into `out` (a fresh object when none is given).
// `last` (the style of whoever came before) is left out when anything else is possible, so two people in a row never
// arrive the same way. Under calm only `walk` is possible.
function weights(c, last, out = {}) {
  let any = false;
  for (let i = 0; i < N; i++) {
    const k = KINDS[i];
    out[k] = c.calm ? (k === 'walk' ? 1 : 0) : STYLES[k].w(c);
  }
  if (last && out[last] > 0) {
    for (let i = 0; i < N && !any; i++) any = KINDS[i] !== last && out[KINDS[i]] > 0;
    if (any) out[last] = 0;
  }
  return out;
}

const scratch = {};
// One style. A fixed choice (a style's name) wins; 'random' goes by weight. Reduced motion is `walk` whatever is chosen.
function pick(choice, c, rand, last) {
  if (c.calm) return 'walk';
  if (STYLES[choice]) return choice;
  const w = weights(c, last, scratch);
  let total = 0;
  for (let i = 0; i < N; i++) total += w[KINDS[i]];
  let r = rand() * total;
  for (let i = 0; i < N; i++) {
    const k = KINDS[i];
    r -= w[k];
    if (w[k] > 0 && r < 0) return k;
  }
  return 'walk';
}

// Where the style plays: { kind, tile: [x, y], pt: [x, y] } (pt the middle of the tile), or null. arrive =
// { dock: [x, y], lawn: [[x, y], ...] }; ok(tile) says whether a person can get there. A lawn style with no lawn cell
// that ok takes falls back to `walk` at the dock; a dock ok refuses leaves nothing (null: the caller shows the person
// at the door).
function place(kind, arrive, rand, ok) {
  const st = STYLES[kind];
  let tile = null;
  if (st && st.at === 'lawn') {
    const lawn = arrive.lawn || [];
    let n = 0;
    for (let i = 0; i < lawn.length; i++) if (!ok || ok(lawn[i])) n++;
    if (n) {
      let j = Math.min(n - 1, Math.floor(rand() * n));
      for (let i = 0; i < lawn.length; i++)
        if ((!ok || ok(lawn[i])) && j-- === 0) {
          tile = lawn[i];
          break;
        }
    }
    if (!tile) kind = 'walk';
  }
  if (!tile) {
    tile = arrive.dock;
    if (!tile || (ok && !ok(tile))) return null;
    if (!st || st.at !== 'dock') kind = 'walk';
  }
  return { kind, tile: [tile[0], tile[1]], pt: [tile[0] + 0.5, tile[1] + 0.5] };
}

export const ArriveLogic = { KINDS, CHOICES, STYLES, weights, pick, place };
