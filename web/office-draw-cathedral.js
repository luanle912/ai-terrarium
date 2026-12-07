// The church (block.church, Notre-Dame of Saigon) on what is drawn every frame: while the look has the cathedral (the
// Christmas label) its strings of bulbs and, after dark, its lit windows, the star over its gable and the glow on the
// statue and the manger; outside it nothing (its bake is bare: web/sky-island.js). The still pieces are baked
// (web/island-art-cathedral.js, web/island-art-cathedral-yard.js); nothing here builds a colour, an array or a
// gradient in the frame. Its catalogue painter (web/item-paint-church.js, the one the /assets page and the builder's
// inventory both draw it with: C8) is loaded with it.
import { EventLandmark } from './event-landmark.js';
import { stamp } from './island-art.js';
import { CATHEDRAL_EXT, cathedralLights } from './island-art-cathedral.js';
import { LADY_EXT, yardLights } from './island-art-cathedral-yard.js';
import { drawString, glowSprite, litStar } from './office-draw-xmas.js';
import { H, ISLAND, PG, W, currentScene } from './office-scene.js';
import { ClaudeOffice, mixin } from './office.js';
import { Light } from './light.js';
import './item-paint-church.js';
import { SceneHooks } from './scene-hooks.js';
import { SceneLayout } from './scene-layout.js';

// Where the bake put the two sprites (web/sky-island.js): the church's site in the current scene (SceneLayout.churchOf:
// where its item stands), or none (HERE null): a scene with no church, or one not the user's own on an island without
// room for it (EventLandmark.site). A place is a site with its sprites' corners in scene px and its strings laid there
// (lights), made once per scene (place, below): HERE's, and SITE's for the catalogue's painter.
const SITE = EventLandmark.SITE,
  corner = (tile, ext) => {
    const [x, y] = PG(tile[0] + 0.5, tile[1] + 0.5, 0);
    return [Math.round(x) - ext[0], Math.round(y) - ext[1]];
  },
  CW = CATHEDRAL_EXT[0] + CATHEDRAL_EXT[2],
  CH = CATHEDRAL_EXT[1] + CATHEDRAL_EXT[3],
  // a table of sprite px as scene px
  moved = (at, Q) => at.map((v, i) => v + (i % 2 ? Q.CY : Q.CX)),
  YARD = yardLights(),
  [MX, MY, MW, MH] = YARD.manger;
// Its three entries for the frame's list (the halo, the building's lights, the yard's) are made here once, with the
// place: a frame only sets the place's G, eve and still and pushes them, so nothing is allocated per frame. Each is
// run in the frame that pushed it (the walk, or /assets and the painter at once), before the next push sets them again.
function placeOf(site) {
  const [CX, CY] = corner(site.at, CATHEDRAL_EXT),
    [LX, LY] = corner(site.lady, LADY_EXT),
    Q = { site, CX, CY, LX, LY, lit: null, G: null, eve: false, still: false };
  Q.halo = { z: site.z - 0.01, f: () => eveHalo(Q.G.ctx, Q.G.df, Q), host: site };
  Q.glow = { z: site.z + 0.01, f: () => cathedralGlow(Q.G.ctx, Q.G.t, Q.G.df, Q.eve, Q.still, Q), host: site };
  Q.yard = { z: site.ladyZ + 0.01, f: () => yardGlow(Q.G.ctx, Q.G.df, Q), host: site.lady };
  return Q;
}
let HERE, AT_HERE, AT_SITE;
function place() {
  const of = currentScene(),
    site = SceneLayout.churchOf(of);
  HERE = site && (SceneLayout.ownOf(of) || EventLandmark.site(ISLAND, { W, H })) ? site : null;
  AT_HERE = HERE && placeOf(HERE);
  AT_SITE = placeOf(SITE);
}
place();
SceneHooks.onBuilt(place);
// A place's tables, its strings in scene px: laid out at the first frame that lights it, not at page load, as
// cathedralLights() paints the building (and again after a new scene).
function lights(Q) {
  if (!Q.lit) {
    const L = cathedralLights();
    Q.lit = { ...L, facade: moved(L.facade, Q), eave: moved(L.eave, Q), rose: moved(L.rose, Q) };
  }
  return Q.lit;
}

// The lit windows as one sprite the size of the cathedral's, made once: every pane warm, the rose's specks brighter.
let windows = null;
function windowSprite(Q) {
  if (!windows) {
    windows = document.createElement('canvas');
    windows.width = CW;
    windows.height = CH;
    const g = windows.getContext('2d'),
      { panes, specks } = lights(Q);
    g.fillStyle = '#ffd98a';
    for (let n = 0; n < panes.length; n += 4) g.fillRect(panes[n], panes[n + 1], panes[n + 2], panes[n + 3]);
    g.fillStyle = '#fff6d8';
    for (let n = 0; n < specks.length; n += 2) g.fillRect(specks[n], specks[n + 1], 1, 1);
  }
  return windows;
}
// Christmas Eve: one wide warm halo round the building, drawn before its sprite so it shows behind the towers.
function eveHalo(ctx, df, Q) {
  const glow = Light.glow(df);
  if (glow <= 0.01) return;
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = 0.9 * glow;
  ctx.drawImage(glowSprite('#ffd98a', 64), Q.CX - 30, Q.CY - 24, CW + 60, CH + 40);
  ctx.globalAlpha = 1;
  ctx.imageSmoothingEnabled = smooth;
}
// The cathedral's lights over its baked sprite: after dark the windows and a soft halo on the rose; the strings of the
// facade, the eave and the rose and the lit star, all from the event's first day (D1). `still` (reduced motion) stops
// the blinking and the twinkle; on Christmas Eve (`eve`) every bulb burns.
function cathedralGlow(ctx, t, df, eve, still, Q) {
  const glow = Light.glow(df),
    dark = glow > 0.01,
    steady = still || eve,
    smooth = ctx.imageSmoothingEnabled,
    { CX, CY } = Q,
    { facade, eave, rose, roseAt, star } = lights(Q);
  if (dark) {
    ctx.globalAlpha = 0.9 * glow;
    stamp(ctx, windowSprite(Q), CX, CY);
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = 0.6 * glow;
    ctx.drawImage(glowSprite('#ffd98a', 24), CX + roseAt[0] - 12, CY + roseAt[1] - 12);
    ctx.globalAlpha = 1;
  }
  ctx.imageSmoothingEnabled = true;
  drawString(ctx, facade, t, glow, steady, dark);
  drawString(ctx, eave, t, glow, steady, dark);
  drawString(ctx, rose, t, glow, steady, dark);
  litStar(ctx, CX + star[0], CY + star[1], still ? 0 : Math.floor(t * 2) % 2, glow);
  ctx.imageSmoothingEnabled = smooth;
}
// After dark, a soft halo on the statue and the manger's light in the crib.
function yardGlow(ctx, df, Q) {
  const glow = Light.glow(df);
  if (glow <= 0.01) return;
  const smooth = ctx.imageSmoothingEnabled,
    { LX, LY } = Q;
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = 0.55 * glow;
  ctx.drawImage(glowSprite('#fff3b0', 24), LX + YARD.halo[0] - 12, LY + YARD.halo[1] - 12);
  ctx.globalAlpha = glow;
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(LX + MX, LY + MY, MW, MH);
  ctx.globalAlpha = 0.8 * glow;
  ctx.drawImage(glowSprite('#ffd98a'), LX + MX - 5, LY + MY - 5);
  ctx.globalAlpha = 1;
  ctx.imageSmoothingEnabled = smooth;
}

mixin(
  ClaudeOffice,
  class {
    // The landmark's lights among the scene's sprites, each right after its baked sprite, while the look has the
    // landmark (G.look: the Christmas label; outside it the church stands bare, nothing here); eve: Christmas Eve's
    // (every bulb burning, a halo behind the building), which the page shows all the event long (D1b) and /assets
    // beside an ordinary night. at: the church's place, the current scene's (HERE's) unless given ('site': SITE's, for
    // /assets and the catalogue's painter, whatever the scene holds).
    cathedralItems(G, items, eve, at) {
      const Q = at === 'site' ? AT_SITE : AT_HERE;
      if (!Q || !G.look.extras.has('cathedral')) return;
      Q.G = G;
      Q.eve = !!eve;
      Q.still = !!(this.env && this.env.reduced);
      // each with its sprite (host: the landmark's site, the statue's cell; web/office-draw-walk.js), made once
      if (eve) items.push(Q.halo);
      items.push(Q.glow);
      items.push(Q.yard);
    }
  },
);
