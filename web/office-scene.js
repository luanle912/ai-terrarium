import { I18n, tr } from './i18n.js';
import { SceneLayout } from './scene-layout.js';
import { RestroomLogic } from './restroom-logic.js';
import { SceneHooks, memoScene } from './scene-hooks.js';
import { SceneWire } from './scene-wire.js';
import { ACT_TXT, actLabel } from './office-acts.js';
import { THEMES, dayFactor, lerpHex, lerpTheme } from './office-themes.js';
// What someone is doing in words, and the office's colour themes, kept in modules of their own.
export { ACT_TXT, actLabel, THEMES, dayFactor, lerpHex, lerpTheme };
export const h = React.createElement;
// Shared by both settings panels. A change reloads the page so tables built at load time pick up the new language;
// when the choice could not be saved (storage blocked) it travels in ?lang= instead.
export function switchLanguage(code) {
  const r = I18n.setLang(code);
  if (r === 'saved') {
    location.reload();
    return;
  }
  if (r) {
    const u = new URL(location.href);
    u.searchParams.set('lang', code);
    location.href = u.href;
  }
}
export function languagePicker() {
  return h(
    'label',
    null,
    tr('settings.language'),
    h(
      'select',
      {
        name: 'lang',
        'aria-label': tr('settings.language'),
        value: I18n.lang,
        onChange: e => switchLanguage(e.target.value),
      },
      I18n.LANGS.map(([code, name]) => h('option', { key: code, value: code, lang: code }, name)),
    ),
  );
}

// The link from the settings panel to the assets page.
export function assetsLink() {
  return h('a', { href: '/assets', style: { color: '#9cf' } }, tr('settings.assets'));
}

// The layout: built from the layout document (web/scene-layout.js) and adopted below. Each is a live binding, so a
// module that imports one sees whichever scene adopt() was last given. W, H (the office's box, legacy since GĐ3: the
// shell's walls, floors and stairs are read from built.shell) keep two readers, the default's only users:
// SeasonIsland.holidayTrees(ISLAND, W, H, …) (web/office-instances.js holidayKeys) and EventLandmark.site(ISLAND,
// { W, H }) (web/office-draw-cathedral.js).
export let W, H, TW, TH, WALL, ISLAND, FLOOR_Z, LW, LH, OX, OY, FH, STAIRS, LAWN_WALK, WALL_REACH, DRAW_REACH;
export let SMOKE, WC, WC_WALK, BACK_X1, DOG_HOUSES, LAWN_WALK_ALL, PAVED, DOG_ROAM, DOG_CLEAR, DOG_PLACES, BEARS;
export let DOG_ROAM_WINTER, DOG_PLACES_WINTER, CRITTER_PLACES, EVENT_IDLE, FATE_PLACES, EVENT_LAND;
export let ZONES, DESKS, BLOCK, IDLE_SPOTS, SEGS, EDGE, DOOR;
// The ground's height (px) under a point (web/build-shell.js ground: SceneLayout.shellOf the scene); allocates nothing.
export let GROUND;
// Whether the point (x, y) is on a floor cell of the scene's shell, wherever its floors stand (GĐ5 FW1 L1: not the box
// W x H from the origin; the default's one office is that box); allocates nothing. OWN: the scene is the user's own
// (SceneLayout.ownOf).
export let onFloorAt, OWN;
const floorTest = (level, { minX, maxX, minY, maxY }) => {
  const w = maxX - minX,
    h = maxY - minY;
  return (x, y) => {
    const fx = Math.floor(x) - minX,
      fy = Math.floor(y) - minY;
    return fx >= 0 && fy >= 0 && fx < w && fy < h && level[fy * w + fx] >= 0;
  };
};
let scene;
// Takes a scene as the current one: a build's legacy view (web/layout-build.js), or a Built, whose `legacy` it is.
// What other modules worked out from the scene follows it through SceneHooks (web/scene-hooks.js).
export function adopt(next) {
  const L = next.legacy || next,
    prev = scene;
  ({ W, H, TW, TH, WALL, ISLAND, FLOOR_Z, LW, LH, OX, OY, FH, STAIRS, LAWN_WALK, WALL_REACH, DRAW_REACH } = L);
  ({ SMOKE, WC, WC_WALK, BACK_X1, DOG_HOUSES, LAWN_WALK_ALL, PAVED, DOG_ROAM, DOG_CLEAR, DOG_PLACES, BEARS } = L);
  ({ DOG_ROAM_WINTER, DOG_PLACES_WINTER, CRITTER_PLACES, EVENT_IDLE, FATE_PLACES, EVENT_LAND } = L);
  ({ ZONES, DESKS, BLOCK, IDLE_SPOTS, SEGS, EDGE, DOOR } = L);
  GROUND = SceneLayout.shellOf(L).ground;
  onFloorAt = floorTest(SceneLayout.shellOf(L).level, ISLAND.bounds);
  OWN = SceneLayout.ownOf(L);
  scene = next;
  SceneHooks.fire(prev, next);
}
SceneHooks.adopter(adopt);
// The object adopt() was last given; a new one (new identity) after each adopt.
export const currentScene = () => scene;
// The office stands on a plinth FLOOR_Z above the lawn, so P (everything in the office: floor, walls, people, bubbles,
// clicks) is lifted by it, while PG is the bare lawn level used for trees, the waterfall and the plinth itself.
export const PG = (x, y, z = 0) => [OX + (x - y) * TW, OY + (x + y) * TH - z];
export const P = (x, y, z = 0) => PG(x, y, z + FLOOR_Z);
// PA: on the ground wherever it is (the shell's: a floor's level, a flight's slope, the restroom block's floor).
export const PA = (x, y, z = 0) => PG(x, y, z + GROUND(x, y));
// (PA's screen y alone, and its x is PG's: OX + (x - y) * TW; a person's foot worked out with no pair made)
export const PAY = (x, y, z = 0) => OY + (x + y) * TH - (z + GROUND(x, y));
// The lift (px over the lawn) of what stands on a floor at (x, y): that floor's own level (GĐ5 FW1 M5: on an island
// with raised and flat floors, not FLOOR_Z, the highest level's, for all of them), FLOOR_Z off every floor (the
// restroom's floor, and as P everywhere for a scene of one raised floor, the default's); allocates nothing.
export const floorLift = (x, y) => (onFloorAt(x, y) ? GROUND(x, y) : FLOOR_Z);
// Out in the open: not on a floor (onFloorAt), not in the restroom block.
export const outdoors = (x, y) => !onFloorAt(x, y) && !RestroomLogic.onFloor(WC, x, y);
export const REAL_WEATHER_EVERY_MS = 15 * 60_000;
export const WEATHER_LABEL = {
  clear: tr('weather.label.clear'),
  cloudy: tr('weather.label.cloudy'),
  rain: tr('weather.label.rain'),
  storm: tr('weather.label.storm'),
  snow: tr('weather.label.snow'),
  fog: tr('weather.label.fog'),
};
export const WEATHER_PREVIEW = [
  ['clear', tr('weather.preview.clear')],
  ['cloudy', tr('weather.preview.cloudy')],
  ['rain', tr('weather.preview.rain')],
  ['storm', tr('weather.preview.storm')],
  ['snow', tr('weather.preview.snow')],
  ['fog', tr('weather.preview.fog')],
];
// The zone a cell is in (a desk zone's index, the pantry's one past them, -1 in none), as the build worked it out
// (legacy.zoning:
// each cell's over the grid's box, web/build-zones.js legacy), once per scene. A scene that carries no zoning (one
// copied by hand) gets today's rule: 8 x 6 tiles from each zone's corner, the pantry from the planter's line.
const zoneOfScene = memoScene(() => {
  const L = scene.legacy || scene;
  if (L.zoning) {
    const { x0, y0, w, h, cellZone } = L.zoning;
    return (x, y) => {
      const u = Math.floor(x) - x0,
        v = Math.floor(y) - y0;
      return u < 0 || v < 0 || u >= w || v >= h ? -1 : cellZone[v * w + u];
    };
  }
  const planter = SEGS.filter(sg => sg.zi === ZONES.length).map(sg => sg.X),
    pantryX = planter.length ? Math.min(...planter) : W,
    n = ZONES.length;
  return (x, y) => {
    for (let i = 0; i < n; i++) {
      const z = ZONES[i];
      if (x >= z.zx && x < z.zx + 8 && y >= z.zy && y < z.zy + 6) return i;
    }
    return x >= pantryX && x < W && y >= 0 && y < H ? n : -1;
  };
});
export const zoneAt = (x, y) => zoneOfScene()(x, y);
export const mix = (a, b, p) => {
  if (!a || a[0] !== '#') return b;
  const A = parseInt(a.slice(1), 16),
    B = parseInt(b.slice(1), 16),
    f = s => Math.round(((A >> s) & 255) * (1 - p) + ((B >> s) & 255) * p);
  return '#' + ((1 << 24) + (f(16) << 16) + (f(8) << 8) + f(0)).toString(16).slice(1);
};
export const DEPT_PAL = ['#3e8ed0', '#e5484d', '#46a758', '#8e4ec6', '#f5a524', '#12a594', '#e93d82', '#5b5bd6'];
export const SIM_DEPTS = [
  ['acme-web', 'WEB'],
  ['api-gateway', 'API'],
  ['mobile-app', 'MOB'],
  ['infra-tf', 'INF'],
];
export const colOf = i => DESKS[i]?.zone ?? -1;

// A scene a node test hands in to load with instead of today's (tests/adopt-diff.test.mjs): the file named by
// TERRARIUM_SCENE_INJECT, written by SceneWire.encode. Inert in the page, which has no `process`. Reading the file
// needs process.getBuiltinModule (Node >= 20.16): an older Node says so instead of failing on an undefined call.
function injected() {
  const file = typeof process !== 'undefined' && process.env && process.env.TERRARIUM_SCENE_INJECT;
  if (!file) return null;
  if (typeof process.getBuiltinModule !== 'function')
    throw new Error(
      `TERRARIUM_SCENE_INJECT needs Node >= 20.16 (process.getBuiltinModule); this is ${process.version}`,
    );
  return SceneWire.decode(JSON.parse(process.getBuiltinModule('node:fs').readFileSync(file, 'utf8')));
}
// The scene at load, adopted last of all so that whatever a SceneHooks handler calls here is defined. The page adopts
// a build's legacy view (phase 1: currentScene() keeps the legacy shape; SceneLayout.built() is the Built).
adopt(injected() || SceneLayout.build().legacy);
