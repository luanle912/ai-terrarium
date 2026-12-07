// The office's colour themes and the daylight they are lerped by (web/office-scene.js re-exports these). Pure: no
// imports.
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
// The office's theme at a tenth of a day (dfB 0..10), kept: what the island's image is baked in (web/office-draw.js)
const THEME_AT = [];
export const themeAt = dfB =>
  THEME_AT[dfB] ||
  (THEME_AT[dfB] =
    dfB <= 0
      ? Object.assign({ _day: 0 }, THEMES.night)
      : dfB >= 10
        ? Object.assign({ _day: 1 }, THEMES.day)
        : lerpTheme(dfB / 10));
// ... and at a twentieth (k 0..20), kept: the walls' at dusk (web/shell-paint.js, Light.step)
const THEME_20 = [];
export const themeAt20 = k =>
  THEME_20[k] ||
  (THEME_20[k] =
    k <= 0
      ? Object.assign({ _day: 0 }, THEMES.night)
      : k >= 20
        ? Object.assign({ _day: 1 }, THEMES.day)
        : lerpTheme(k / 20));
