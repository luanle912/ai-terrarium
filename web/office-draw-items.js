// The office's items in the drawing (web/office-draw.js): the desks with their workstations (deskItems), the pot
// plants and the shelf (sceneItems(); the draw graph's nodes draw them, web/office-draw-static.js), each from the
// scene's items (a build's items, web/layout-build.js: the adopted legacy view carries them), and the pantry's pieces
// (web/office-draw-furniture.js) from the same list. What each item draws and the depth (z) it is pushed with are the
// numbers today's loops pushed; only where they come from changed (the depth is now a priority among the nodes the
// draw graph leaves free, web/build-order.js). Each entry names its node (its item's id).
// sceneItems() is worked out once per scene (memoScene): nothing here allocates per frame beyond what the loops did.
import { OfficeDecor } from './office-decor.js';
import { PantryItems } from './pantry-items.js';
import { PropUse } from './prop-use.js';
import { FLOOR_Z, P, PG, currentScene, floorLift } from './office-scene.js';
import { memoScene } from './scene-hooks.js';
import { ClaudeOffice, mixin } from './office.js';
import { DrawSprite } from './draw-sprite.js';
import { ItemPaint } from './item-paint.js';
import { Rot } from './rot.js';

const near = v => Math.round(v * 1e9) / 1e9;
// The pantry's pieces as PantryItems.LAYOUT has them: [name, rx, ry, rz] from the pantry's origin (x 20), rz the top
// of the base units a counter piece stands on (its hosts, `on`).
function pantryOf(list) {
  const byId = new Map(list.map(p => [p.it.id, p]));
  const pieces = list
    .filter(p => p.def.id.startsWith('pantry.') && !p.it.hide)
    .map(({ it, def, light }) => {
      const [nx, ny] = it.nudge || [0, 0],
        on = (it.on || []).map(id => byId.get(id)).filter(Boolean),
        name = def.id.slice(7);
      return {
        id: it.id,
        name,
        it: PantryItems.I[name],
        ox: it.x + nx,
        oy: it.y + ny,
        rx: near(it.x + nx - 20),
        rz: on.length ? Math.max(...on.map(h => h.def.height)) : 0,
        light: light ?? -1,
        c: (it.c && it.c[0]) || 0,
        r: Rot.of(it, def),
        // (flipped: drawn as its mirror image round its art origin's column, GĐ5 Q15)
        mir: ItemPaint.mirrored(def, it.f),
      };
    });
  const Z = PantryItems.depths(pieces.map(p => [p.name, p.rx, p.oy, p.rz]));
  pieces.forEach((p, i) => (p.z = Z[i]));
  return pieces;
}
// A desk drawn on a floor below the highest level (floorLift, GĐ5 FW1 M5) gets its own projection, PF: the office's P
// moved down to its floor (a flat floor beside a raised one); one on the highest level draws in P as ever.
function withLift(d) {
  const lift = floorLift(d.gx, d.gy);
  if (lift !== FLOOR_Z) d.PF = (x, y, z = 0) => PG(x, y, z + lift);
  return d;
}
// The scene's items by what draws them: the desks ({ gx, gy } as DESKS has them, by desk number), the pots (the middle
// of their cell) and the pantry's pieces (the shelves are office-instances.js SHELF).
export const sceneItems = memoScene(() => {
  const list = currentScene().items || [],
    shown = list.filter(p => !p.it.hide && !p.it.at);
  const at = id => shown.filter(p => p.def.id === id);
  return {
    desks: list
      .filter(p => p.def.limit === 'desk')
      .map(({ it, def, light }) => {
        const r = Rot.of(it, def);
        return withLift(
          r
            ? { id: it.id, gx: it.x, gy: it.y, light, c: it.c, r, ...(r === 3 ? { f: 1 } : {}) }
            : { id: it.id, gx: it.x, gy: it.y, light, c: it.c },
        );
      }),
    pots: at('pot').map(({ it }) => ({ x: it.x + 0.5, y: it.y + 0.5 })),
    pantry: pantryOf(list),
  };
});

mixin(
  ClaudeOffice,
  class {
    // Each desk's workstation, lit as far as its owner's use of it (PropUse); the owner is the agent whose desk (by its
    // id, deskIx: web/office-zones.js) is that one.
    deskItems(G, items) {
      const { ctx, t } = G,
        lit = this.propLit || PropUse.DARK,
        still = DrawSprite.state.now;
      sceneItems().desks.forEach((d, i) => {
        const owner = this.agents.find(a => this.deskIx(a) === i && !a.leaving && (!a.parent || a.subDesk)),
          on = lit[d.light] ?? 0; // d.light: built.props.index(desk, 'monitor')
        // (its node: the desk item's, web/office-draw-walk.js)
        OfficeDecor.deskWorkstation(ctx, d.PF || P, d, owner, t, () => this.drawPerson(G, owner), on, still).forEach(
          it => items.push(((it.node = d.id), it)),
        );
      });
    }
  },
);
