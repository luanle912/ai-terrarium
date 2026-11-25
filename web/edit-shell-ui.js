// The shell tools in the builder's panel (docs/plans/2026-11-20-island-builder-gd3-plan.md, Tasks 15, 15b): the tool
// buttons (Pan, Select, Floor, Path, Flowers, Wall, Zone: an icon each, its name and key on hover; under them a line
// naming the tool on, its key and what it does, data-tool-caption (review I4); and Hide walls) and the chosen tool's
// options (Floor: its six
// styles, Catalog.FLOOR_STYLES, and the style's colours, FLOOR_COLORS; Wall: its three kinds, WALL_KINDS, its four
// styles, WALL_STYLES, and the style's colours, WALL_COLORS; Path: its three styles, PATH_STYLES). Each is a section
// of its own (its root carries data-section), placed by whoever shows it; the buttons carry data-tool,
// data-action="hide-walls", data-floor-style, data-floor-colour, data-wall-kind, data-wall-style, data-wall-colour and
// data-path-style, data-floor-style="grass" (Erase on). React elements through h(); every string through tr(); the
// state is the office's (host.edit).
//   EditShellUi.tools(host)    the tool buttons; the same element while the tool, Hide walls, Select many, the
//                              screen's pointer and the language stay. On a touch screen ((pointer: coarse), office.js
//                              coarseMq) each tool's name under its icon where it fits (else the icon alone, the
//                              name its title and aria-label: GĐ5 Q14), and Select many (data-action="multi",
//                              view.multi: a tap adds to the selection or takes out, as Shift), shown there or while on
//   EditShellUi.options(host)  the chosen tool's options, or null (Select, Zone, Pan: none); Floor, Path, Flowers and
//                              Wall: the Erase toggle (data-action="erase") first; the same element
//                              while the tool, the brush and the language stay
// Nothing here runs per frame or per pointer move: the toolbar renders when what it shows changed (office-build.js
// buildUi), and each section answers from its cache then.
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
function caption(tool, coarse = false, erase = false) {
  const t = TOOL_NAME[tool] ? tool : 'select',
    hint =
      erase && ERASE_HINT[t]
        ? tr('build.erase') + ': ' + ERASE_HINT[t]()
        : coarse && t === 'select'
          ? tr('build.toolHint.selectTouch')
          : TOOL_HINT[t]();
  return h(
    'div',
    { 'data-tool-caption': t, style: { flexBasis: '100%', fontSize: 11, color: 'var(--muted)' } },
    h('strong', { style: { color: 'var(--fg)' } }, TOOL_NAME[t]() + (TOOL_KEY[t] ? ' (' + TOOL_KEY[t] + ')' : '')),
    ' · ' + hint,
  );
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
const nameOf = (table, k) => (table[k] ? table[k]() : k);

const ROW = { display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' };
const chip = (label, onClick, { on = false, title, data = {}, swatch = null } = {}) =>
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
        outline: on ? '2px solid #ffd166' : 'none',
        ...(swatch && !label ? { width: 22, height: 22, background: swatch } : null),
      },
    },
    swatch && label
      ? h('span', { style: { width: 10, height: 10, background: swatch, border: '1px solid var(--border)' } })
      : null,
    label || null,
  );
const label = text => h('span', { style: { fontSize: 10, color: 'var(--muted)' } }, text);

// On a touch screen ((pointer: coarse)) a tool's button is its icon with its name under it, 44 px tall (the seven
// in one row of the panel, a grid of 7); a name wider than its 38 px (vi "Di chuyển", es "Seleccionar": GĐ5 Q14) is
// left out, the icon alone, the name in its title and aria-label (and in the caption under the row once it is on).
// The width is the name's at 9 px in the panel's JetBrains Mono: 0.6 em a Latin letter, 1 em a CJK or Hangul one,
// about 0.62 em a Thai one; the marks over or under a letter none. Once per language (the tools' cache: tools() below).
const NAME_PX = 38;
// With a mouse (GĐ5 FW4 R3b) the tools are 4 a row, each its icon and its name beside it where the name fits: a
// column of the panel's 320 px inside (less 3 gaps of 4) is 77 px, less the button's borders (4), padding (8), the
// icon (15) and the gap (4): 46 px for the name at 10 px. (The panel is zoomed as a whole, so this holds at any
// scale.) Else the icon alone, the name its title and aria-label.
const ROW_NAME_PX = 46;
const MARK = c => (c >= 0x300 && c <= 0x36f) || c === 0xe31 || (c >= 0xe34 && c <= 0xe3a) || (c >= 0xe47 && c <= 0xe4e);
function fits(name, px = NAME_PX, size = 9) {
  let w = 0;
  for (const ch of name.normalize('NFC')) {
    const c = ch.codePointAt(0);
    if (!MARK(c)) w += c >= 0x2e80 ? size : c >= 0xe00 && c <= 0xe7f ? size * 0.62 : size * 0.6;
  }
  return w <= px + 1e-9;
}
const named = (t, onClick, on, name = TOOL_NAME[t]()) =>
  h(
    'button',
    {
      'data-tool': t,
      'aria-label': name,
      'aria-pressed': on,
      className: 'btn' + (on ? ' btn-active' : ''),
      title: name,
      onClick,
      style: {
        width: '100%',
        height: 44,
        padding: 0,
        display: 'inline-flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 1,
        outline: on ? '2px solid #ffd166' : 'none',
      },
    },
    h('span', { style: { fontSize: 15, lineHeight: '16px' } }, TOOL_ICON[t]),
    fits(name, NAME_PX, 9)
      ? h(
          'span',
          { style: { fontSize: 9, lineHeight: '10px', maxWidth: NAME_PX, overflow: 'hidden', whiteSpace: 'nowrap' } },
          name,
        )
      : null,
  );
// a mouse's tool button: its icon, its name beside it where it fits (ROW_NAME_PX), its key in the title
const beside = (t, onClick, on, name = TOOL_NAME[t]()) =>
  h(
    'button',
    {
      'data-tool': t,
      'aria-label': name,
      'aria-pressed': on,
      className: 'btn' + (on ? ' btn-active' : ''),
      title: name + (TOOL_KEY[t] ? ' (' + TOOL_KEY[t] + ')' : ''),
      onClick,
      style: {
        width: '100%',
        minHeight: 32,
        padding: '0 4px',
        display: 'inline-flex',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        outline: on ? '2px solid #ffd166' : 'none',
      },
    },
    h('span', { style: { fontSize: 15, lineHeight: '16px', flex: 'none' } }, TOOL_ICON[t]),
    fits(name, ROW_NAME_PX, 10) ? h('span', { style: { fontSize: 10, lineHeight: '12px' } }, name) : null,
  );
// the tool buttons' grid: 7 in a row on a touch screen (44 px each), 4 a row with a mouse
const grid = coarse => ({
  display: 'grid',
  gridTemplateColumns: coarse ? 'repeat(7, minmax(0, 1fr))' : 'repeat(4, minmax(0, 1fr))',
  gap: coarse ? 2 : 4,
  flexBasis: '100%',
});
const coarseOf = host => !!(host.coarseMq && host.coarseMq.matches);
function tools(host) {
  const s = host.edit;
  if (!s) return null;
  const hide = !!s.view.hideWalls,
    multi = !!s.view.multi,
    erase = !!s.erase,
    coarse = coarseOf(host),
    lang = tr('build.tools'),
    c = host.shellToolsEl;
  if (
    c &&
    c.tool === s.tool &&
    c.hide === hide &&
    c.lang === lang &&
    c.multi === multi &&
    c.coarse === coarse &&
    c.erase === erase
  )
    return c.el;
  const el = h(
    'div',
    { role: 'group', 'aria-label': lang, 'data-section': 'tools', style: { ...ROW, rowGap: 6 } },
    h(
      'div',
      { 'data-tool-grid': coarse ? 'touch' : 'mouse', style: grid(coarse) },
      TOOLS.map(t => {
        const on = s.tool === t || (t === 'select' && s.tool === 'place'),
          pick = () => host.buildDo({ type: 'tool', tool: t });
        return h('span', { key: t, style: { display: 'flex' } }, (coarse ? named : beside)(t, pick, on));
      }),
    ),
    caption(s.tool, coarse, erase),
    chip(tr('build.hideWalls'), () => host.buildDo({ type: 'view', patch: { hideWalls: !hide } }), {
      on: hide,
      data: { 'data-action': 'hide-walls' },
    }),
    // Select many (GĐ4a Q10): a tap or a click on a piece adds it to the selection or takes it out, as Shift does;
    // on a touch screen, or while it is on
    coarse || multi
      ? chip(tr('build.multi'), () => host.buildDo({ type: 'view', patch: { multi: !multi } }), {
          on: multi,
          title: tr('build.keys.multi'),
          data: { 'data-action': 'multi' },
        })
      : null,
  );
  host.shellToolsEl = { tool: s.tool, hide, lang, multi, coarse, erase, el };
  return el;
}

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
// The Erase toggle of the four strokes' tools (data-action="erase"): a stroke erases, as with Alt held
function eraseRow(host, erase) {
  return h(
    'div',
    { key: 'e', style: ROW },
    chip(tr('build.erase'), () => host.buildDo({ type: 'erase' }), {
      on: erase,
      title: tr('build.keys.erase'),
      data: { 'data-action': 'erase' },
    }),
  );
}
const coverRows = (host, b, erase) => [eraseRow(host, erase)];
// (name, brush lv, the chip's text and its tooltip: literal tr() calls, the key check reads them)
const LEVELS = [
  ['auto', null, () => tr('build.floor.level.auto'), () => tr('build.floor.level.auto.tip')],
  ['flat', 0, () => tr('build.floor.level.flat'), () => tr('build.floor.level.flat.tip')],
  ['raised', 1, () => tr('build.floor.level.raised'), () => tr('build.floor.level.raised.tip')],
];
function floorRows(host, b, erase) {
  const set = patch => {
    host.buildDo({ type: 'erase', on: false });
    host.buildDo({ type: 'brush', patch: { floor: patch } });
  };
  return [
    eraseRow(host, erase),
    h(
      'div',
      { key: 's', style: ROW },
      label(tr('build.props.style')),
      // Grass: no floor, so choosing it is Erase on (no style in the document)
      h(
        'span',
        { key: 'grass' },
        chip(nameOf(FLOOR_NAME, 'grass'), () => host.buildDo({ type: 'erase', on: true }), {
          on: erase,
          swatch: GRASS_SWATCH,
          data: { 'data-floor-style': 'grass' },
        }),
      ),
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
  const set = patch => host.buildDo({ type: 'brush', patch: { wall: patch } });
  return [
    eraseRow(host, erase),
    h(
      'div',
      { key: 'k', style: ROW },
      label(tr('build.wallKind')),
      Catalog.WALL_KINDS.map(k =>
        h(
          'span',
          { key: k },
          chip(nameOf(KIND_NAME, k), () => set({ k }), { on: b.k === k, data: { 'data-wall-kind': k } }),
        ),
      ),
    ),
    h(
      'div',
      { key: 's', style: ROW },
      label(tr('build.props.style')),
      Catalog.WALL_STYLES.map(st =>
        h(
          'span',
          { key: st },
          chip(nameOf(WALL_NAME, st), () => set({ st, c: 0 }), {
            on: b.st === st,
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
      colours(Catalog.WALL_COLORS[b.st], b.c, c => set({ c }), 'data-wall-colour', nameOf(WALL_NAME, b.st)),
    ),
  ];
}
function pathRows(host, b, erase) {
  return [
    eraseRow(host, erase),
    h(
      'div',
      { key: 's', style: ROW },
      label(tr('build.props.style')),
      Catalog.PATH_STYLES.map(st =>
        h(
          'span',
          { key: st },
          chip(nameOf(PATH_NAME, st), () => host.buildDo({ type: 'brush', patch: { path: { st } } }), {
            on: b.st === st,
            swatch: PATH_SWATCH[st] || null,
            data: { 'data-path-style': st },
          }),
        ),
      ),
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
    c = host.shellOptsEl;
  if (c && c.tool === s.tool && c.b === b && c.lang === lang && c.erase === erase) return c.el;
  const el = h(
    'div',
    { 'data-section': 'tool-options', 'data-for': s.tool, style: { display: 'flex', flexDirection: 'column', gap: 4 } },
    ...ROWS[s.tool](host, b, erase),
  );
  host.shellOptsEl = { tool: s.tool, b, lang, erase, el };
  return el;
}

export const EditShellUi = { tools, options, TOOLS, ROW_NAME_PX };
