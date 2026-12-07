// The places on a host's top (docs/specs/2026-11-20-island-builder-design.md §2: def.surface { z, slots }): where a
// counter-top piece (layer 'top') standing in a slot is drawn, and which slots of a host are held. Pure: no
// office-scene, no React, no DOM; shared by LayoutBuild (where a piece placed by on + slot stands), LayoutRules (the
// slot a piece holds) and LayoutOps (a free slot for a new piece or a copy).
//   at(host, def, slot)   [ax, ay] the art origin (anchor + nudge, as the painters read it) of a piece in `slot` of
//                         host (an item: x, y, nudge, f) of definition def: the host's own origin plus the slot's
//                         offset (from the host's art origin; a flipped host swaps x and y, as its footprint does);
//                         null when def has no such slot
//   place(host, def, slot)  { x, y, nudge } the piece's whole cell and the rest (each 0 <= n < 1), or null
//   slotOf(it, host, def)   the slot a piece holds on host: its own (it.slot), else the one nearest where it stands
//                         (x, y + nudge: the default's pieces), -1 when the host has no slot or the piece no place
//   held(items, hostId, byId)  Set of the slots of hostId the items standing on it (on[0]) hold; byId(id) -> item
//   free(items, hostId, byId)  the first slot of hostId no piece holds, or -1
import { Catalog } from './catalog.js';
import { Rot } from './rot.js';

const R = v => Math.round(v * 1e6) / 1e6 + 0;

function at(host, def, slot) {
  const sl = def && def.surface && def.surface.slots[slot];
  if (!sl || !Number.isInteger(host.x) || !Number.isInteger(host.y)) return null;
  const [nx, ny] = host.nudge || [0, 0],
    r = Rot.of(host, def),
    [sx, sy] = r ? Rot.pt(def.size[0], def.size[1], r, sl[0], sl[1]) : sl;
  return [R(host.x + nx + sx), R(host.y + ny + sy)];
}
function place(host, def, slot) {
  const a = at(host, def, slot);
  if (!a) return null;
  const x = Math.floor(a[0]),
    y = Math.floor(a[1]);
  return { x, y, nudge: [R(a[0] - x), R(a[1] - y)] };
}
function slotOf(it, host, def) {
  if (Number.isInteger(it.slot)) return it.slot;
  const sl = (def && def.surface && def.surface.slots) || [];
  if (!sl.length || !Number.isInteger(it.x)) return -1;
  const [nx, ny] = it.nudge || [0, 0],
    px = it.x + nx,
    py = it.y + ny;
  let best = -1,
    bd = Infinity;
  for (let i = 0; i < sl.length; i++) {
    const a = at(host, def, i);
    if (!a) continue;
    const d = Math.hypot(a[0] - px, a[1] - py);
    if (d < bd) (bd = d), (best = i);
  }
  return best;
}
function held(items, hostId, byId) {
  const out = new Set(),
    host = byId(hostId),
    def = host && Catalog.get(host.d);
  if (!def) return out;
  for (const t of items) if (Array.isArray(t.on) && t.on[0] === hostId) out.add(slotOf(t, host, def));
  return out;
}
function free(items, hostId, byId) {
  const host = byId(hostId),
    def = host && Catalog.get(host.d),
    n = (def && def.surface && def.surface.slots.length) || 0,
    h = held(items, hostId, byId);
  for (let i = 0; i < n; i++) if (!h.has(i)) return i;
  return -1;
}

export const LayoutSlots = { at, place, slotOf, held, free };
