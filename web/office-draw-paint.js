// The items no loop of the office draws (web/office-draw-static.js: no frame loop, no bake sprite, no wall), drawn
// in the live frame by their catalogue painters (web/item-paint.js), with the painters' own contract
// fn(K, inst, t, st): the furniture kit's pieces the game never stood anywhere, the new tables, a rug, and any later
// definition. Each is made once per scene (`painted`): its K (the art's origin on the ground it stands on, its kits
// made when first asked for and kept while the canvas is the same), its inst; a frame only sets the frame's G, host
// and st on it and calls the painter, so nothing is allocated per frame for it.
import { artU, mountSide } from './mount-side.js';
import { ItemPaint } from './item-paint.js';
import { Rot } from './rot.js';
import { OfficeDecor } from './office-decor.js';
import { PantryItems } from './pantry-items.js';
import { FLOOR_Z, OX, OY, P, PG, currentScene, floorLift } from './office-scene.js';
import { bakeTools } from './sky-island.js';
import { SceneLayout } from './scene-layout.js';
import { nameOf } from './shell-paint-floor.js';
// the painters of the pieces drawn only here (the new tables, the desk lamp, the zone sign, the fishing chair)
import './build-furniture.js';

const TW = 16,
  TH = 8,
  NO_FRAME = { OX: 0, OY: 0 };
// The frame's scene for the painters (the office's env, shaped as item-paint.js says): one, filled each draw.
const ST = { df: 1, season: undefined, fx: null, reduced: false, snow: 0, look: null };

class Painted {
  constructor(fn, inst, ox, oy) {
    this.fn = fn;
    this.inst = inst;
    this.ox = ox;
    this.oy = oy;
    this.ctx = null;
    this.G = null;
    this.host = null;
    this._kit = this._pantryKit = this._tools = null;
    this.tk = [NaN, NaN, null];
    // a hung piece (hung below) is drawn in its wall's own pass: scene() at its own point runs fn as it stands
    this.bare = false;
    // a mirror-flipped piece (GĐ5 Q15): drawn in scale(-1, 1) round its art origin's column (ItemPaint.mirror)
    this.mir = false;
    this.PG = (x, y, z = 0) => [this.ox + (x - y) * TW, this.oy + (x + y) * TH - z];
    // the lift of the floor it stands on (painted: its own floor's level, floorLift), null for the office's FLOOR_Z
    this.lift = null;
  }
  get kit() {
    return this._kit || (this._kit = OfficeDecor.makeKit(this.ctx, this.ox, this.oy));
  }
  get pantryKit() {
    return this._pantryKit || (this._pantryKit = PantryItems.kit(this.ctx, this.ox, this.oy));
  }
  // the island's colours under the frame's light, snow and season (sky-island.js bakeTools), made again on a change
  get tools() {
    const k = this.tk;
    if (!this._tools || k[0] !== ST.df || k[1] !== ST.snow || k[2] !== ST.season) {
      this._tools = bakeTools(NO_FRAME, ST);
      (k[0] = ST.df), (k[1] = ST.snow), (k[2] = ST.season);
    }
    return this._tools;
  }
  get C() {
    return this.tools.C;
  }
  get S() {
    return this.tools.S;
  }
  get depth() {
    return this.tools.depth;
  }
  // runs fn with the canvas moved so the scene's point (x, y, z) lands on the origin (web/item-paint.js, family M)
  scene(x, y, z, fn, lawn) {
    // (P / PG worked out in place: a frame makes no array)
    const sx = OX + (x - y) * TW,
      sy = OY + (x + y) * TH - (z || 0) - (lawn ? 0 : (this.lift ?? FLOOR_Z)),
      ctx = this.ctx;
    if (this.bare && sx === this.ox && sy === this.oy) return fn();
    ctx.save();
    ctx.translate(this.ox - sx, this.oy - sy);
    try {
      fn();
    } finally {
      ctx.restore();
    }
  }
  // one frame: G the office's G of the frame, host the office
  draw(G, host) {
    const env = host.env;
    ST.df = G.df;
    ST.look = G.look;
    ST.season = env ? env.season : undefined;
    ST.snow = env ? env.snow || 0 : 0;
    ST.fx = env ? env.fx : null;
    ST.reduced = !!(env && env.reduced);
    if (this.ctx !== G.ctx) (this.ctx = G.ctx), (this._kit = this._pantryKit = null);
    this.G = G;
    this.host = host;
    if (!this.mir) return this.fn(this, this.inst, G.t, ST);
    ItemPaint.mirrorOn(this.ctx, this.ox);
    try {
      this.fn(this, this.inst, G.t, ST);
    } finally {
      this.ctx.restore();
    }
  }
}

// Whether (x, y) is a floor cell of the current scene (its document's floor runs; the office's box for a scene from
// elsewhere).
export function onFloor(x, y) {
  const L = currentScene(),
    floors = L.shell && L.shell.floors;
  if (!floors) return x >= 0 && y >= 0 && x < L.W && y < L.H;
  return floors.some(f => f.y === y && x >= f.x && x < f.x + f.n);
}
// The item p ({ it, def }) as its painter draws it, or null when it has none. Its art's origin is its anchor plus its
// nudge, on the floor when it stands on a floor cell (its own floor's level, floorLift: a flat floor's beside a raised
// one's lies on the lawn's level, GĐ5 FW1 M5), else on the lawn (PG); a piece on others (it.on) stands its
// hosts' top up (inst.z: the highest surface.z, else height). shell: the shell a hung piece's wall is in (its level:
// web/build-shell.js edgeLv), the current scene's when left out.
export function painted(p, byId, fn = ItemPaint.get(p.def.id), shell = null) {
  const { it, def } = p;
  if (!fn) return null;
  if (it.at) return hung(p, fn, shell || SceneLayout.shellOf(currentScene()));
  const [nx, ny] = it.nudge || [0, 0],
    ax = it.x + nx,
    ay = it.y + ny,
    floor = def.ground === 'floor' || (def.ground === 'both' && onFloor(it.x, it.y)),
    lift = floor ? floorLift(it.x, it.y) : 0,
    [ox, oy] = PG(ax, ay, lift),
    hosts = (it.on || []).map(id => byId.get(id)).filter(Boolean),
    r = Rot.of(it, def),
    inst = { id: def.id, x: it.x, y: it.y, flip: !!it.f, r, nudge: [nx, ny], use: 0, lit: 0 };
  if (it.s) inst.s = it.s;
  if (it.c) inst.c = it.c;
  if (hosts.length) inst.z = Math.max(...hosts.map(h => (h.def.surface ? h.def.surface.z : h.def.height)));
  const o = new Painted(fn, inst, ox, oy);
  if (floor) o.lift = lift;
  o.mir = ItemPaint.mirrored(def, it.f);
  if (o.mir) inst.mx = ox;
  return o;
}
// A hung piece (at 'x,y,side', u along it): its art's origin the point artU(u) along its edge (web/mount-side.js),
// on its wall's floor (the edge's level in shell: P on a raised one, PG on a flat one, GĐ3 Task 14b; a painter
// drawing through K.scene in the office's P is moved down to it, unless it lays itself out on the flat floor:
// inst.flat); inst x, y its edge's cell, u, side, and flip when it hangs on the side other than its own.
function hung({ it, def }, fn, shell) {
  const [ex, ey, side] = it.at.split(','),
    x = +ex,
    y = +ey,
    u = it.u || 0,
    Q = !shell || !shell.edgeLv || shell.edgeLv(x, y, side) >= 1 ? P : PG,
    // (its art centred on its span [u, u + its length): from artU, web/mount-side.js)
    a = artU(def.id, u, side),
    [ox, oy] = side === 'n' ? Q(x + a, y, 0) : Q(x, y + a, 0),
    // (flipped when it hangs on the side other than its own: web/mount-side.js)
    flip = side !== mountSide(def.id),
    inst = { id: def.id, x, y, u, side, flip, nudge: [0, 0], use: 0, lit: 0 },
    o = new Painted(fn, inst, ox, oy);
  // (flat: its wall stands on the lawn's level; a painter drawing through K.scene lays its art there once, the lawn
  // flag then putting its point on the origin with no transform a frame: web/office-draw-fixtures.js hungClock)
  if (Q === PG) inst.flat = true;
  o.bare = true;
  return o;
}

// A zone's sign standing in the current scene (made once per scene, web/office-draw-static.js): in a work zone with a
// project, the project's name cut as the floor's word is (nameOf) and its department's colour (inst.dk, the painter
// reads host.depts); anywhere else a blank board. Names are kept by scene and project, so no frame makes one.
const SIGN_NAMES = new WeakMap();
export function zoneSignOf(o) {
  const inst = o.inst,
    s = currentScene(),
    B = SceneLayout.paintOf(s),
    i = B.grid.idx(inst.x, inst.y);
  let z = -1;
  if (B.zoneAt) z = B.zoneAt(inst.x, inst.y);
  else if (i >= 0) z = B.zones.findIndex(q => q.cells.includes(i));
  const p = z >= 0 && B.zones[z].work ? (B.zones[z].project ?? null) : null;
  if (!SIGN_NAMES.has(B)) SIGN_NAMES.set(B, new Map());
  const names = SIGN_NAMES.get(B);
  if (p != null && !names.has(p)) names.set(p, nameOf(p));
  inst.text = p != null ? names.get(p) : '';
  inst.dk = p;
  return o;
}
