// The shell tools' words and options in the builder's panel (docs/plans/2026-11-20-island-builder-gd3-plan.md, Tasks
// 15, 15b; R9 Task 1: the tool buttons are the panel's vertical rail now, web/edit-rail.js): each tool's name, key and
// icon (Pan, Select, Floor, Path, Flowers, Wall, Zone), the caption naming the tool on, its key and what it does
// (data-tool-caption: the middle's hint line, web/edit-panel-frame.js), and the chosen tool's options (Floor: its six
// styles, Catalog.FLOOR_STYLES, and the style's colours, FLOOR_COLORS; Wall: its three kinds, WALL_KINDS, its four
// styles, WALL_STYLES, and the style's colours, WALL_COLORS; Path: its three styles, PATH_STYLES). The buttons carry
// data-floor-style, data-floor-colour, data-wall-kind, data-wall-style, data-wall-colour and data-path-style,
// data-floor-style="grass" (Erase on). React elements through h(); every string through tr(); the state is the
// office's (host.edit).
//   EditShellUi.caption(host)  [element, text]: the caption (Select on a touch screen in a finger's words; with Erase
//                              on, what a stroke erases) and its plain text (the hint line's tooltip)
//   EditShellUi.options(host)  the chosen tool's options, or null (Select, Zone, Pan: none); Floor, Path, Flowers and
//                              Wall: Erase is the Style row's first swatch (data-action="erase", "Grass ✕", Wall's
//                              "Erase ✕"; R9 Task 3); Path: "On the island: N paths · M cells"; the same element
//                              while the tool, the brush and the language stay
//   EditShellUi.pathStats(doc)  { runs, cells }: the paths' 4-connected same-style runs and cells, once per paths array
//   EditShellUi.chip(label, onClick, o)  a toggle chip (aria-pressed, the gold ring when on): the View page's too
//   EditShellUi.TOOLS, TOOL_NAME, TOOL_KEY, TOOL_ICON   the seven tools in the rail's order, their names, letter keys
//                              and icons
// Nothing here runs per frame or per pointer move: the panel renders when what it shows changed (office-build-ui.js
// buildUi), and the options answer from their cache then.
import { tr } from './i18n.js';
import { h } from './office-scene.js';
import { Catalog } from './catalog.js';

const TOOL_NAME = {
  pan: () => tr('build.tool.pan'),
  select: () => tr('build.tool.select'),
  floor: () => tr('build.tool.floor'),
  path: () => tr('build.tool.path'),
  cover: () => tr('build.tool.cover'),
  wall: () => tr('build.tool.wall'),
  zone: () => tr('build.tool.zone'),
};
const TOOL_KEY = { pan: 'H', select: 'Esc', floor: 'F', path: 'L', wall: 'T', zone: 'Z' };
const TOOL_ICON = { pan: '✋', select: '↖', floor: '▦', path: '⋯', cover: '✿', wall: '▮', zone: '◩' };
const TOOLS = ['pan', 'select', 'floor', 'path', 'cover', 'wall', 'zone'];
// what each tool does, one line (placing a piece: Select's)
const TOOL_HINT = {
  pan: () => tr('build.toolHint.pan'),
  select: () => tr('build.toolHint.select'),
  floor: () => tr('build.toolHint.floor'),
  path: () => tr('build.toolHint.path'),
  cover: () => tr('build.toolHint.cover'),
  wall: () => tr('build.toolHint.wall'),
  zone: () => tr('build.toolHint.zone'),
};
// with Erase on (the toggle, state.erase): what a stroke does then
const ERASE_HINT = {
  floor: () => tr('build.eraseHint.floor'),
  path: () => tr('build.eraseHint.path'),
  cover: () => tr('build.eraseHint.cover'),
  wall: () => tr('build.eraseHint.wall'),
};
// the caption: the tool on, its key, what it does (Select on a touch screen in a finger's words)
const coarseOf = host => !!(host.coarseMq && host.coarseMq.matches);
function caption(host) {
  const s = host.edit,
    t = s && TOOL_NAME[s.tool] ? s.tool : 'select',
    erase = !!(s && s.erase),
    hint =
      erase && ERASE_HINT[t]
        ? tr('build.erase') + ': ' + ERASE_HINT[t]()
        : coarseOf(host) && t === 'select'
          ? tr('build.toolHint.selectTouch')
          : TOOL_HINT[t](),
    name = TOOL_NAME[t]() + (TOOL_KEY[t] ? ' (' + TOOL_KEY[t] + ')' : '');
  const el = h('span', { 'data-tool-caption': t }, h('strong', { style: { color: 'var(--fg)' } }, name), ' · ' + hint);
  return [el, name + ' · ' + hint];
}
const FLOOR_NAME = {
  grass: () => tr('build.floorStyle.grass'),
  'wood-light': () => tr('build.floorStyle.woodLight'),
  'wood-dark': () => tr('build.floorStyle.woodDark'),
  tile: () => tr('build.floorStyle.tile'),
  'carpet-grey': () => tr('build.floorStyle.carpetGrey'),
  'carpet-blue': () => tr('build.floorStyle.carpetBlue'),
  concrete: () => tr('build.floorStyle.concrete'),
};
const KIND_NAME = {
  wall: () => tr('build.wallKind.wall'),
  low: () => tr('build.wallKind.low'),
  planter: () => tr('build.wallKind.planter'),
};
const WALL_NAME = {
  white: () => tr('build.wallStyle.white'),
  brick: () => tr('build.wallStyle.brick'),
  wood: () => tr('build.wallStyle.wood'),
  glass: () => tr('build.wallStyle.glass'),
};
const PATH_NAME = {
  stone: () => tr('build.pathStyle.stone'),
  gravel: () => tr('build.pathStyle.gravel'),
  wood: () => tr('build.pathStyle.wood'),
};
// the path tiles' own colours (web/build-art.js PATH_COLORS), for the swatch
const GRASS_SWATCH = '#6aa84f';
const PATH_SWATCH = { stone: '#b9b2a3', gravel: '#c9bfa6', wood: '#a8734a' };
const wallName = st => nameOf(WALL_NAME, st);
const nameOf = (table, k) => (table[k] ? table[k]() : k);

const ROW = { display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' };
const chip = (label, onClick, { on = false, title, data = {}, swatch = null, erase = false } = {}) =>
  h(
    'button',
    {
      ...data,
      className: 'btn' + (on ? ' btn-active' : ''),
      'aria-pressed': on,
      title,
      onClick,
      style: {
        padding: swatch && !label ? 0 : '3px 8px',
        fontSize: 11,
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        // (the erase swatch: a red dashed outline, R9 Task 3)
        outline: on ? (erase ? '2px dashed #ff6b6b' : '2px solid #ffd166') : 'none',
        ...(swatch && !label ? { width: 22, height: 22, background: swatch } : null),
      },
    },
    swatch && label
      ? h('span', { style: { width: 10, height: 10, background: swatch, border: '1px solid var(--border)' } })
      : null,
    label || null,
  );
const label = text => h('span', { style: { fontSize: 10, color: 'var(--muted)' } }, text);

// The colours of a style's axis (the first its own), as swatches.
function colours(list, cur, pick, attr, name) {
  return list.map((col, j) =>
    h(
      'span',
      { key: j },
      chip(null, () => pick(j), {
        on: j === cur,
        swatch: col,
        title: name + ' · ' + tr('build.props.colorN', { n: String(j + 1) }),
        data: { [attr]: j, 'aria-label': tr('build.props.colorN', { n: String(j + 1) }) },
      }),
    ),
  );
}
// The first swatch of the four strokes' tools' Style row is Erase (R9 Task 3, spec 4.3): "Grass ✕" (Wall: "Erase ✕"),
// data-action="erase"; chosen, a stroke erases as with Alt held; a style swatch chosen turns it off (set below)
function eraseSwatch(host, erase, text, swatch, data = {}) {
  return h(
    'span',
    { key: 'erase' },
    chip(text + ' ✕', () => host.buildDo({ type: 'erase', on: true }), {
      on: erase,
      erase: true,
      swatch,
      title: tr('build.keys.erase'),
      data: { ...data, 'data-action': 'erase' },
    }),
  );
}
// a brush choice: Erase off, then the patch
const brushDo = (host, patch) => {
  host.buildDo({ type: 'erase', on: false });
  host.buildDo({ type: 'brush', patch });
};
// Flowers: "Grass ✕" and the flowers (the one cover kind, Catalog.COVER)
const coverRows = (host, b, erase) => [
  h(
    'div',
    { key: 's', style: ROW },
    label(tr('build.props.style')),
    eraseSwatch(host, erase, nameOf(FLOOR_NAME, 'grass'), GRASS_SWATCH),
    h(
      'span',
      { key: 'flower' },
      chip(tr('build.tool.cover'), () => brushDo(host, { cover: 'flower' }), {
        on: !erase,
        data: { 'data-cover-style': 'flower' },
      }),
    ),
  ),
];
// (name, brush lv, the chip's text and its tooltip: literal tr() calls, the key check reads them)
const LEVELS = [
  ['auto', null, () => tr('build.floor.level.auto'), () => tr('build.floor.level.auto.tip')],
  ['flat', 0, () => tr('build.floor.level.flat'), () => tr('build.floor.level.flat.tip')],
  ['raised', 1, () => tr('build.floor.level.raised'), () => tr('build.floor.level.raised.tip')],
];
function floorRows(host, b, erase) {
  const set = patch => brushDo(host, { floor: patch });
  return [
    h(
      'div',
      { key: 's', style: ROW },
      label(tr('build.props.style')),
      // Grass: no floor, so choosing it is Erase on (no style in the document)
      eraseSwatch(host, erase, nameOf(FLOOR_NAME, 'grass'), GRASS_SWATCH, { 'data-floor-style': 'grass' }),
      Catalog.FLOOR_STYLES.map(st =>
        h(
          'span',
          { key: st },
          chip(nameOf(FLOOR_NAME, st), () => set({ st, c: 0 }), {
            on: !erase && b.st === st,
            swatch: Catalog.FLOOR_COLORS[st][0],
            data: { 'data-floor-style': st },
          }),
        ),
      ),
    ),
    h(
      'div',
      { key: 'c', style: ROW },
      label(tr('build.props.color')),
      colours(Catalog.FLOOR_COLORS[b.st], b.c, c => set({ c }), 'data-floor-colour', nameOf(FLOOR_NAME, b.st)),
    ),
    // Height: the brush's lv, null (the level of the building it touches), 0 flat or 1 raised; no height to erase
    erase
      ? null
      : h(
          'div',
          { key: 'l', style: ROW },
          label(tr('build.floor.level')),
          LEVELS.map(([name, lv, text, tip]) =>
            h(
              'span',
              { key: name },
              chip(text(), () => set({ lv }), {
                on: b.lv === lv,
                title: tip(),
                data: { 'data-floor-level': name },
              }),
            ),
          ),
        ),
  ];
}
function wallRows(host, b, erase) {
  const set = patch => brushDo(host, { wall: patch });
  return [
    h(
      'div',
      { key: 'k', style: ROW },
      label(tr('build.wallKind')),
      Catalog.WALL_KINDS.map(k =>
        h(
          'span',
          { key: k },
          chip(nameOf(KIND_NAME, k), () => set({ k }), { on: !erase && b.k === k, data: { 'data-wall-kind': k } }),
        ),
      ),
    ),
    h(
      'div',
      { key: 's', style: ROW },
      label(tr('build.props.style')),
      eraseSwatch(host, erase, tr('build.erase'), null),
      Catalog.WALL_STYLES.map(st =>
        h(
          'span',
          { key: st },
          chip(nameOf(WALL_NAME, st), () => set({ st, c: 0 }), {
            on: !erase && b.st === st,
            swatch: Catalog.WALL_COLORS[st][0],
            data: { 'data-wall-style': st },
          }),
        ),
      ),
    ),
    h(
      'div',
      { key: 'c', style: ROW },
      label(tr('build.props.color')),
      colours(Catalog.WALL_COLORS[b.st], erase ? -1 : b.c, c => set({ c }), 'data-wall-colour', wallName(b.st)),
    ),
  ];
}
// What the document's paths come to, once per document change (the draft's paths array is replaced by every edit of
// them): the runs, 4-connected cells of one style, and the cells
const RUNS = new WeakMap();
function pathStats(doc) {
  const list = doc.paths;
  if (!list || !list.length) return { runs: 0, cells: 0 };
  let r = RUNS.get(list);
  if (r) return r;
  const at = new Map();
  for (const p of list) if (p.k === 'tiles') for (let i = 0; i < p.n; i++) at.set((p.x + i) * 65536 + p.y, p.st);
  const seen = new Set();
  let runs = 0;
  for (const [k, st] of at) {
    if (seen.has(k)) continue;
    runs++;
    seen.add(k);
    const todo = [k];
    while (todo.length) {
      const c = todo.pop(),
        x = Math.floor(c / 65536),
        y = c % 65536;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const q = (x + dx) * 65536 + y + dy;
        if (x + dx >= 0 && y + dy >= 0 && !seen.has(q) && at.get(q) === st) (seen.add(q), todo.push(q));
      }
    }
  }
  RUNS.set(list, (r = { runs, cells: at.size }));
  return r;
}
function pathRows(host, b, erase) {
  const st0 = host.edit.draft ? pathStats(host.edit.draft) : { runs: 0, cells: 0 };
  return [
    h(
      'div',
      { key: 's', style: ROW },
      label(tr('build.props.style')),
      eraseSwatch(host, erase, nameOf(FLOOR_NAME, 'grass'), GRASS_SWATCH, { 'data-path-style': 'grass' }),
      Catalog.PATH_STYLES.map(st =>
        h(
          'span',
          { key: st },
          chip(nameOf(PATH_NAME, st), () => brushDo(host, { path: { st } }), {
            on: !erase && b.st === st,
            swatch: PATH_SWATCH[st] || null,
            data: { 'data-path-style': st },
          }),
        ),
      ),
    ),
    h(
      'div',
      { key: 'n', 'data-path-count': '', style: { fontSize: 11, color: 'var(--muted)' } },
      tr('build.path.onIsland', { n: String(st0.runs), m: String(st0.cells) }),
    ),
  ];
}
const ROWS = { floor: floorRows, wall: wallRows, path: pathRows, cover: coverRows };

function options(host) {
  const s = host.edit;
  if (!s || !ROWS[s.tool]) return null;
  const b = s.brush[s.tool],
    erase = !!s.erase,
    lang = tr('build.tools'),
    paths = s.tool === 'path' && s.draft ? s.draft.paths || null : null,
    c = host.shellOptsEl;
  if (c && c.tool === s.tool && c.b === b && c.lang === lang && c.erase === erase && c.paths === paths) return c.el;
  const el = h(
    'div',
    { 'data-section': 'tool-options', 'data-for': s.tool, style: { display: 'flex', flexDirection: 'column', gap: 4 } },
    ...ROWS[s.tool](host, b, erase),
  );
  host.shellOptsEl = { tool: s.tool, b, lang, erase, paths, el };
  return el;
}

export const EditShellUi = { caption, options, chip, pathStats, TOOLS, TOOL_NAME, TOOL_KEY, TOOL_ICON };
