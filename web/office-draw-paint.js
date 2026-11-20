// The items no loop of the office draws (web/office-draw-static.js: no frame loop, no bake sprite, no wall), drawn
// in the live frame by their catalogue painters (web/item-paint.js), with the painters' own contract
// fn(K, inst, t, st): the furniture kit's pieces the game never stood anywhere, the new tables, a rug, and any later
// definition. Each is made once per scene (`painted`): its K (the art's origin on the ground it stands on, its kits
// made when first asked for and kept while the canvas is the same), its inst; a frame only sets the frame's G, host
// and st on it and calls the painter, so nothing is allocated per frame for it.
import { ItemPaint } from './item-paint.js';
import { OfficeDecor } from './office-decor.js';
import { PantryItems } from './pantry-items.js';
import { P, PG, currentScene } from './office-scene.js';
import { bakeTools } from './sky-island.js';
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
    this.PG = (x, y, z = 0) => [this.ox + (x - y) * TW, this.oy + (x + y) * TH - z];
  }
  get kit() {
    return this._kit || (this._kit = OfficeDecor.kit(this.ctx, this.ox, this.oy));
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
    const [sx, sy] = (lawn ? PG : P)(x, y, z || 0),
      ctx = this.ctx;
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
    this.fn(this, this.inst, G.t, ST);
  }
}

// Whether (x, y) is a floor cell of the current scene (its document's floor runs; the office's box for a scene from
// elsewhere).
function onFloor(x, y) {
  const L = currentScene(),
    floors = L.shell && L.shell.floors;
  if (!floors) return x >= 0 && y >= 0 && x < L.W && y < L.H;
  return floors.some(f => f.y === y && x >= f.x && x < f.x + f.n);
}
// The item p ({ it, def }) as its painter draws it, or null when it has none. Its art's origin is its anchor plus its
// nudge, on the floor (P) when it stands on a floor cell, else on the lawn (PG); a piece on others (it.on) stands its
// hosts' top up (inst.z: the highest surface.z, else height).
export function painted(p, byId) {
  const { it, def } = p,
    fn = ItemPaint.get(def.id);
  if (!fn) return null;
  const [nx, ny] = it.nudge || [0, 0],
    ax = it.x + nx,
    ay = it.y + ny,
    floor = def.ground === 'floor' || (def.ground === 'both' && onFloor(it.x, it.y)),
    [ox, oy] = (floor ? P : PG)(ax, ay, 0),
    hosts = (it.on || []).map(id => byId.get(id)).filter(Boolean),
    inst = { id: def.id, x: it.x, y: it.y, flip: !!it.f, nudge: [nx, ny], use: 0, lit: 0 };
  if (it.s) inst.s = it.s;
  if (it.c) inst.c = it.c;
  if (hosts.length) inst.z = Math.max(...hosts.map(h => (h.def.surface ? h.def.surface.z : h.def.height)));
  return new Painted(fn, inst, ox, oy);
}
