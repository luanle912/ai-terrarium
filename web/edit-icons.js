// The Build panel's icons (docs/specs/2026-12-07-build-panel-ux-design.md §3): Lucide's line icons (lucide.dev, ISC
// licence: Copyright (c) Lucide Contributors 2025; portions Copyright (c) Cole Bemis 2013-2023 as part of Feather,
// MIT), drawn inline as SVG from their path data (lucide-react 0.561.0, each rect, circle and line written as a path),
// so the page loads no font and no extra file. Each icon is 24 x 24, a 2 px round stroke in the text's colour.
//   EditIcons.icon(name, size = 16, o)  an <svg> element (aria-hidden; o.title gives it a <title> and a role="img"
//                                      instead), or null for a name not here
//   EditIcons.PATHS                     name -> [path data, one per element]
import { h } from './office-scene.js';

// prettier-ignore
const PATHS = Object.freeze({
  'armchair': [
    'M19 9V6a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v3',
    'M3 16a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-9a.5.5 0 0 1-.5' +
      '-.5V11a2 2 0 0 0-4 0z',
    'M5 18v2',
    'M19 18v2',
  ],
  'mouse-pointer-2': [
    'M4.037 4.688a.495.495 0 0 1 .651-.651l16 6.5a.5.5 0 0 1-.063.947l-6.124 1.58a2 2 0 0 0-1.4' +
      '38 1.435l-1.579 6.126a.5.5 0 0 1-.947.063z',
  ],
  'hand': [
    'M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2',
    'M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2',
    'M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8',
    'M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.' +
      '82L7 15',
  ],
  'grid-2x2': [
    'M12 3v18',
    'M3 12h18',
    'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2z',
  ],
  'brick-wall': [
    'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2z',
    'M12 9v6',
    'M16 15v6',
    'M16 3v6',
    'M3 15h18',
    'M3 9h18',
    'M8 15v6',
    'M8 3v6',
  ],
  'footprints': [
    'M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-' +
      '2 8.68V16a2 2 0 1 1-4 0Z',
    'M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 ' +
      '5.66 2 8.68V20a2 2 0 1 0 4 0Z',
    'M16 17h4',
    'M4 13h4',
  ],
  'flower-2': [
    'M12 5a3 3 0 1 1 3 3m-3-3a3 3 0 1 0-3 3m3-3v1M9 8a3 3 0 1 0 3 3M9 8h1m5 0a3 3 0 1 1-3 3m3-3' +
      'h-1m-2 3v-1',
    'M10 8a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
    'M12 10v12',
    'M12 22c4.2 0 7-1.667 7-5-4.2 0-7 1.667-7 5Z',
    'M12 22c-4.2 0-7-1.667-7-5 4.2 0 7 1.667 7 5Z',
  ],
  'land-plot': [
    'm12 8 6-3-6-3v10',
    'm8 11.99-5.5 3.14a1 1 0 0 0 0 1.74l8.5 4.86a2 2 0 0 0 2 0l8.5-4.86a1 1 0 0 0 0-1.74L16 12',
    'm6.49 12.85 11.02 6.3',
    'M17.51 12.85 6.5 19.15',
  ],
  'eye': [
    'M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0' +
      ' 1-19.876 0',
    'M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
  ],
  'tree-palm': [
    'M13 8c0-2.76-2.46-5-5.5-5S2 5.24 2 8h2l1-1 1 1h4',
    'M13 7.14A5.82 5.82 0 0 1 16.5 6c3.04 0 5.5 2.24 5.5 5h-3l-1-1-1 1h-3',
    'M5.89 9.71c-2.15 2.15-2.3 5.47-.35 7.43l4.24-4.25.7-.7.71-.71 2.12-2.12c-1.95-1.96-5.27-1.' +
      '8-7.42.35',
    'M11 15.5c.5 2.5-.17 4.5-1 6.5h4c2-5.5-.5-12-1-14',
  ],
  'circle-question-mark': [
    'M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0',
    'M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3',
    'M12 17h.01',
  ],
  'monitor': [
    'M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-16a2 2 0 0 1 -2 -2v-10a2 2 0 0 1 2 -2z',
    'M8 21L16 21',
    'M12 17L12 21',
  ],
  'sofa': [
    'M20 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3',
    'M2 16a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-11a.5.5 0 0 1-.' +
      '5-.5V11a2 2 0 0 0-4 0z',
    'M4 18v2',
    'M20 18v2',
    'M12 4v9',
  ],
  'coffee': [
    'M10 2v2',
    'M14 2v2',
    'M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1',
    'M6 2v2',
  ],
  'bed-double': [
    'M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8',
    'M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4',
    'M12 4v6',
    'M2 18h20',
  ],
  'sprout': [
    'M14 9.536V7a4 4 0 0 1 4-4h1.5a.5.5 0 0 1 .5.5V5a4 4 0 0 1-4 4 4 4 0 0 0-4 4c0 2 1 3 1 5a5 ' +
      '5 0 0 1-1 3',
    'M4 9a5 5 0 0 1 8 4 5 5 0 0 1-8-4',
    'M5 21h14',
  ],
  'lamp-floor': [
    'M12 10v12',
    'M17.929 7.629A1 1 0 0 1 17 9H7a1 1 0 0 1-.928-1.371l2-5A1 1 0 0 1 9 2h6a1 1 0 0 1 .928.629' +
      'z',
    'M9 22h6',
  ],
  'door-open': [
    'M11 20H2',
    'M11 4.562v16.157a1 1 0 0 0 1.242.97L19 20V5.562a2 2 0 0 0-1.515-1.94l-4-1A2 2 0 0 0 11 4.5' +
      '61z',
    'M11 4H8a2 2 0 0 0-2 2v14',
    'M14 12h.01',
    'M22 20h-3',
  ],
  'frame': [
    'M22 6L2 6',
    'M22 18L2 18',
    'M6 2L6 22',
    'M18 2L18 22',
  ],
  'trees': [
    'M10 10v.2A3 3 0 0 1 8.9 16H5a3 3 0 0 1-1-5.8V10a3 3 0 0 1 6 0Z',
    'M7 16v6',
    'M13 19v3',
    'M12 19h8.3a1 1 0 0 0 .7-1.7L18 14h.3a1 1 0 0 0 .7-1.7L16 9h.2a1 1 0 0 0 .8-1.7L13 3l-1.4 1' +
      '.5',
  ],
  'mountain-snow': [
    'm8 3 4 8 5-5 5 15H2L8 3z',
    'M4.14 15.08c2.62-1.57 5.24-1.43 7.86.42 2.74 1.94 5.49 2 8.23.19',
  ],
  'map-pin': [
    'M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 ' +
      '0 0 1 16 0',
    'M9 10a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
  ],
  'gift': [
    'M4 8h16a1 1 0 0 1 1 1v2a1 1 0 0 1 -1 1h-16a1 1 0 0 1 -1 -1v-2a1 1 0 0 1 1 -1z',
    'M12 8v13',
    'M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7',
    'M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5',
  ],
  'house': [
    'M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8',
    'M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2' +
      ' 0 0 1-2-2z',
  ],
  'check': [
    'M20 6 9 17l-5-5',
  ],
  'x': [
    'M18 6 6 18',
    'm6 6 12 12',
  ],
  'search': [
    'm21 21-4.34-4.34',
    'M3 11a8 8 0 1 0 16 0a8 8 0 1 0 -16 0',
  ],
  'rotate-cw': [
    'M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8',
    'M21 3v5h-5',
  ],
  'rotate-ccw': [
    'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8',
    'M3 3v5h5',
  ],
  'copy': [
    'M10 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-10a2 2 0 0 1 2 -2z',
    'M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2',
  ],
  'trash-2': [
    'M10 11v6',
    'M14 11v6',
    'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6',
    'M3 6h18',
    'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
  ],
  'triangle-alert': [
    'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3',
    'M12 9v4',
    'M12 17h.01',
  ],
  'history': [
    'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8',
    'M3 3v5h5',
    'M12 7v5l4 2',
  ],
  'keyboard': [
    'M10 8h.01',
    'M12 12h.01',
    'M14 8h.01',
    'M16 12h.01',
    'M18 8h.01',
    'M6 8h.01',
    'M7 16h10',
    'M8 12h.01',
    'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-16a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2z',
  ],
});

function icon(name, size = 16, o = {}) {
  const ds = PATHS[name];
  if (!ds) return null;
  return h(
    'svg',
    {
      xmlns: 'http://www.w3.org/2000/svg',
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 2,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'data-icon': name,
      'aria-hidden': o.title ? undefined : true,
      role: o.title ? 'img' : undefined,
      focusable: 'false',
      style: { flex: 'none', display: 'block', ...(o.style || {}) },
    },
    o.title ? h('title', null, o.title) : null,
    ...ds.map((d, i) => h('path', { key: i, d })),
  );
}

export const EditIcons = { icon, PATHS };
