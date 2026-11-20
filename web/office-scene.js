import { I18n, tr } from './i18n.js';
import { SkyLogic } from './sky-logic.js';
import { SceneLayout } from './scene-layout.js';
import { RestroomLogic } from './restroom-logic.js';
import { SceneHooks } from './scene-hooks.js';
import { SceneWire } from './scene-wire.js';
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
// module that imports one sees whichever scene adopt() was last given.
export let W, H, TW, TH, WALL, ISLAND, FLOOR_Z, LW, LH, OX, OY, FH, STAIRS, LAWN_WALK, WALL_REACH, DRAW_REACH;
export let SMOKE, WC, WC_WALK, BACK_X1, DOG_HOUSES, LAWN_WALK_ALL, PAVED, DOG_ROAM, DOG_CLEAR, DOG_PLACES, BEARS;
export let DOG_ROAM_WINTER, DOG_PLACES_WINTER, CRITTER_PLACES, EVENT_IDLE, FATE_PLACES, EVENT_LAND;
export let ZONES, DESKS, BLOCK, IDLE_SPOTS, SEGS, EDGE, DOOR;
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
  scene = next;
  SceneHooks.fire(prev, next);
}
// The object adopt() was last given; a new one (new identity) after each adopt.
export const currentScene = () => scene;
// The office stands on a plinth FLOOR_Z above the lawn, so P (everything in the office: floor, walls, people, bubbles,
// clicks) is lifted by it, while PG is the bare lawn level used for trees, the waterfall and the plinth itself.
export const PG = (x, y, z = 0) => [OX + (x - y) * TW, OY + (x + y) * TH - z];
export const P = (x, y, z = 0) => PG(x, y, z + FLOOR_Z);
// The restroom block beside the pantry is raised to the office floor too.
export const PA = (x, y, z = 0) =>
  PG(x, y, z + (RestroomLogic.onFloor(WC, x, y) ? FLOOR_Z : SkyLogic.groundZ(x, y, W, H, STAIRS, FLOOR_Z)));
export const behindWalls = (x, y, reach = WALL_REACH) =>
  (x < 0 && x >= -reach && y - x >= -1 && y - x <= H + 1) ||
  (y < 0 && y >= -reach && x - y >= -1 && x - y <= BACK_X1 + 1);
// Out in the open: not on the office floor, not in the restroom block.
export const outdoors = (x, y) => !(x >= 0 && y >= 0 && x < W && y < H) && !RestroomLogic.onFloor(WC, x, y);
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
// What someone is doing, in words. Each entry reads tr() when it is read, so a language switch shows at once.
export const ACT_TXT = {
  get table() {
    return tr('office.act.table');
  },
  get meal() {
    return tr('office.act.meal');
  },
  get arcade() {
    return tr('office.act.arcade');
  },
  get foosball() {
    return tr('office.act.foosball');
  },
  get coffee() {
    return tr('office.act.coffee');
  },
  get fridge() {
    return tr('office.act.fridge');
  },
  get water() {
    return tr('office.act.water');
  },
  get microwave() {
    return tr('office.act.microwave');
  },
  get snack() {
    return tr('office.act.snack');
  },
  get smoke() {
    return tr('office.act.smoke');
  },
  get wc() {
    return tr('office.act.wc');
  },
  get phone() {
    return tr('office.act.phone');
  },
  get stretch() {
    return tr('office.act.stretch');
  },
  get bath() {
    return tr('office.act.bath');
  },
  get bench() {
    return tr('office.act.bench');
  },
  get fish() {
    return tr('office.act.fish');
  },
  get snowball() {
    return tr('office.act.snowball');
  },
  get snowman() {
    return tr('office.act.snowman');
  },
  get skate() {
    return tr('office.act.skate');
  },
  get gift() {
    return tr('office.act.gift');
  },
  get cocoa() {
    return tr('office.act.cocoa');
  },
};
// The look (web/theme.js) may name an act's words by another key (Christmas: the coffee is hot cocoa,
// look.text('office.act.coffee') === 'office.act.cocoa').
const ACT_KEY = {};
for (const k in ACT_TXT) ACT_KEY[k] = 'office.act.' + k;
export const actLabel = (act, look) => {
  const k = look && look.text(ACT_KEY[act]);
  return (k && k !== ACT_KEY[act] && Object.hasOwn(ACT_TXT, k.slice(11)) && ACT_TXT[k.slice(11)]) || ACT_TXT[act];
};
export const zoneAt = (x, y) => {
  if (x >= 20) return 4;
  for (let i = 0; i < 4; i++) {
    const z = ZONES[i];
    if (x >= z.zx && x <= z.zx + 7 && y >= z.zy && y <= z.zy + 5) return i;
  }
  return -1;
};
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
export const colOf = i => DESKS[i].zone;

export const THEMES = {
  night: {
    label: 'Night shift',
    bg: '#0b0e14',
    fa: '#1b2233',
    fb: '#1f2740',
    wl: '#262f48',
    wr: '#2e3856',
    trim: '#3d4970',
    glass: '#16294a',
    glassHi: '#2f5d9a',
    door: '#151a27',
    board: '#d9dee8',
    dt: '#7a5a40',
    dl: '#5c4330',
    dr: '#4a3626',
    mon: '#15161c',
    on: '#5ef2ff',
    off: '#262d3d',
    chair: '#3b4058',
    kb: '#2b2f3c',
    plant: '#3fa36b',
    pot: '#a5573b',
    stroke: null,
    shadow: 'rgba(0,0,0,0.45)',
  },
  day: {
    label: 'Sunny studio',
    bg: '#f4ead8',
    fa: '#d8b689',
    fb: '#d1ad7e',
    wl: '#f3e7d3',
    wr: '#eadbc2',
    trim: '#cdb796',
    glass: '#a9dbff',
    glassHi: '#e2f4ff',
    door: '#9a6b45',
    board: '#ffffff',
    dt: '#fbf7ee',
    dl: '#ddd2bf',
    dr: '#c9bca6',
    mon: '#3a3a46',
    on: '#8be0b4',
    off: '#55596a',
    chair: '#e07a5f',
    kb: '#cfc6b4',
    plant: '#4caf6a',
    pot: '#d0743c',
    stroke: null,
    shadow: 'rgba(80,50,20,0.25)',
  },
  blueprint: {
    label: 'Blueprint',
    bg: '#eef1f6',
    fa: '#ffffff',
    fb: '#f6f8fb',
    wl: '#e3e8f0',
    wr: '#d9e0eb',
    trim: '#b9c4d6',
    glass: '#ffffff',
    glassHi: '#ffffff',
    door: '#c9d3e3',
    board: '#ffffff',
    dt: '#ffffff',
    dl: '#e9edf4',
    dr: '#dde3ec',
    mon: '#ffffff',
    on: '#2f5bff',
    off: '#e3e8f0',
    chair: '#ffffff',
    kb: '#ffffff',
    plant: '#ffffff',
    pot: '#ffffff',
    stroke: '#7d8aa3',
    shadow: 'rgba(47,91,255,0.15)',
  },
};
export function dayFactor(d = new Date()) {
  const t = d.getHours() + d.getMinutes() / 60;
  if (t < 5) return 0;
  if (t < 6.5) return (1 - Math.cos(((t - 5) / 1.5) * Math.PI)) / 2;
  if (t < 16.5) return 1;
  if (t < 18) return (1 + Math.cos(((t - 16.5) / 1.5) * Math.PI)) / 2;
  return 0;
}
export function lerpHex(a, b, t) {
  const pa = parseInt(a.slice(1), 16),
    pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t),
    g = Math.round(((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t),
    bl = Math.round((pa & 255) * (1 - t) + (pb & 255) * t);
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1);
}
export function lerpTheme(f) {
  const n = THEMES.night,
    d = THEMES.day,
    o = { _day: f };
  for (const k in n) {
    if (k === 'label') o[k] = f > 0.5 ? d[k] : n[k];
    else if (k === 'stroke') o[k] = null;
    else if (k === 'shadow') {
      const pa = n[k].match(/[\d.]+/g).map(Number),
        pb = d[k].match(/[\d.]+/g).map(Number);
      o[k] =
        'rgba(' +
        pa
          .map((v, i) => {
            const r = v * (1 - f) + pb[i] * f;
            return i < 3 ? Math.round(r) : Math.round(r * 100) / 100;
          })
          .join(',') +
        ')';
    } else if (typeof n[k] === 'string' && n[k][0] === '#') o[k] = lerpHex(n[k], d[k], f);
    else o[k] = n[k];
  }
  return o;
}
// A scene a node test hands in to load with instead of today's (tests/adopt-diff.test.mjs): the file named by
// TERRARIUM_SCENE_INJECT, written by SceneWire.encode. Inert in the page, which has no `process`.
function injected() {
  const file = typeof process !== 'undefined' && process.env && process.env.TERRARIUM_SCENE_INJECT;
  if (!file) return null;
  return SceneWire.decode(JSON.parse(process.getBuiltinModule('node:fs').readFileSync(file, 'utf8')));
}
// The scene at load, adopted last of all so that whatever a SceneHooks handler calls here is defined. The page adopts
// a build's legacy view (phase 1: currentScene() keeps the legacy shape; SceneLayout.built() is the Built).
adopt(injected() || SceneLayout.build().legacy);
