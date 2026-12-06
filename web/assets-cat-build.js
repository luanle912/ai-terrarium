// The /assets catalogue: the build parts (web/build-art.js) and the new furniture (web/build-furniture.js). Floors in
// every style and colour, walls of every kind, style and colour on either side, the two doors and the wide window in
// a wall of each style, a flight of stairs; the fishing chair, the desk lamp, the zone sign and the dining table. The
// game does not draw any of them yet (phase 3 builds with them), so they live here only.
import { tr } from './i18n.js';
import { AssetsStage } from './assets-stage.js';
import { BuildArt } from './build-art.js';
import { deskLamp, diningTable, fishingChair, zoneSign } from './build-furniture.js';
import { DEPT_PAL } from './office-scene.js';
import {
  ALONG_X,
  ALONG_Y,
  aisleOf,
  aislePen,
  booksOf,
  drawAisle,
  drawBooks,
  drawLedges,
  drawWord,
  ledgesOf,
  wordColour,
  wordOf,
} from './shell-art.js';
import './catalog-build.js';

const { axis } = AssetsStage;
const ART = 'web/build-art.js',
  FURN = 'web/build-furniture.js',
  SHELL = 'web/shell-art.js';

// ---- the axes ----
const FLOOR_STYLE = axis('style', () => tr('assets.axis.style'), [
  { id: 'wood-light', label: () => tr('assets.floor.wood-light') },
  { id: 'wood-dark', label: () => tr('assets.floor.wood-dark') },
  { id: 'tile', label: () => tr('assets.floor.tile') },
  { id: 'carpet-grey', label: () => tr('assets.floor.carpet-grey') },
  { id: 'carpet-blue', label: () => tr('assets.floor.carpet-blue') },
  { id: 'concrete', label: () => tr('assets.floor.concrete') },
]);
const WALL_STYLE = axis('style', () => tr('assets.axis.style'), [
  { id: 'white', label: () => tr('assets.wallstyle.white') },
  { id: 'brick', label: () => tr('assets.wallstyle.brick') },
  { id: 'wood', label: () => tr('assets.wallstyle.wood') },
  { id: 'glass', label: () => tr('assets.wallstyle.glass') },
]);
const WALL_KIND = axis('kind', () => tr('assets.axis.kind'), [
  { id: 'wall', label: () => tr('assets.wallkind.wall') },
  { id: 'low', label: () => tr('assets.wallkind.low') },
  { id: 'planter', label: () => tr('assets.wallkind.planter') },
]);
// Every style has three colours (Catalog.FLOOR_COLORS, WALL_COLORS): the first its own.
const COLOUR = axis('colour', () => tr('assets.axis.colour'), [
  { id: 'c0', label: () => tr('assets.colour.n', { n: 1 }) },
  { id: 'c1', label: () => tr('assets.colour.n', { n: 2 }) },
  { id: 'c2', label: () => tr('assets.colour.n', { n: 3 }) },
]);
const WALL_SIDE = axis('wall', () => tr('assets.axis.wall'), [
  { id: 'back', label: () => tr('assets.wall.back') },
  { id: 'left', label: () => tr('assets.wall.left') },
]);
const STAIR_SIDE = axis('side', () => tr('assets.axis.side'), [
  { id: 'east', label: () => tr('assets.side.east') },
  { id: 'south', label: () => tr('assets.side.south') },
]);
const WIDTH = axis('width', () => tr('assets.axis.width'), [
  { id: '2', label: () => tr('assets.width.n', { n: 2 }) },
  { id: '1', label: () => tr('assets.width.n', { n: 1 }) },
]);
const TEAMS = DEPT_PAL.slice(0, 4).map((c, i) => ({
  id: 'team-' + (i + 1),
  label: () => tr('assets.team', { n: i + 1 }),
  swatch: c,
}));
// the picked team's colour (the first team's when none is picked)
const teamColour = pick => {
  const i = TEAMS.findIndex(v => v.id === pick.colour);
  return DEPT_PAL[i < 0 ? 0 : i];
};

// ---- drawing ----
// The floor word's length in cells (web/shell-art.js wordOf): six letters of 4 px a size 2.5 unit, less the last gap.
const WORD_LEN = ((4 * 6 - 1) * 2.5) / 16;
// The options handed to the art, filled in place before each draw.
const O = { c: 0, snow: 0, n: 1 };
const colourOf = pick =>
  Math.max(
    0,
    COLOUR.values.findIndex(v => v.id === pick.colour),
  );
// The edge `i` cells along a wall on the picked side: its back wall (along x) or its left wall (along y).
const edgeAt = (pick, i) => (pick.wall === 'left' ? '0,' + i + ',w' : i + ',0,n');
// A wall of n edges in the picked style, with what the snow leaves on it.
function wall(ctx, view, n, kind, style) {
  const s = AssetsStage.stage(ctx, view);
  O.c = colourOf(view.pick);
  O.snow = view.env.snow;
  BuildArt.wallRun(ctx, s.PG, edgeAt(view.pick, 0), n, kind, style, view.env.theme, O);
  O.c = 0;
  return s;
}
// three cells by three of today's boards, under the floor's paint
function boards(ctx, view) {
  const s = AssetsStage.stage(ctx, view);
  for (let y = 0; y < 3; y++)
    for (let x = 0; x < 3; x++) BuildArt.floorTile(ctx, s.PG, x, y, 'wood-light', view.env.theme);
  return s;
}
const base = (id, name, more) => ({
  id,
  cat: id.split('.')[0],
  name,
  when: { always: true },
  where: 'office',
  ...more,
});

const BUILD = [
  base('build.floor', () => tr('assets.item.build.floor'), {
    region: 'floor',
    source: [{ file: ART, fn: 'floorTile' }],
    axes: [FLOOR_STYLE, COLOUR],
    uses: ['light'],
    draw(ctx, view) {
      const s = AssetsStage.stage(ctx, view);
      O.c = colourOf(view.pick);
      for (let y = 0; y < 3; y++)
        for (let x = 0; x < 3; x++) BuildArt.floorTile(ctx, s.PG, x, y, view.pick.style, view.env.theme, O);
      O.c = 0;
    },
  }),
  base('build.wall', () => tr('assets.item.build.wall'), {
    region: 'wall',
    source: [{ file: ART, fn: 'wallRun' }],
    // the side first: the card's frame is measured over a spread of the variants, and must take in both sides
    axes: [WALL_SIDE, WALL_KIND, WALL_STYLE, COLOUR],
    uses: ['light', 'snow'],
    draw: (ctx, view) => wall(ctx, view, 3, view.pick.kind, view.pick.style),
  }),
  ...['plain', 'glass'].map(st =>
    base(
      'build.door-' + st,
      st === 'plain' ? () => tr('assets.item.build.door-plain') : () => tr('assets.item.build.door-glass'),
      {
        def: 'door.' + st,
        source: [{ file: ART, fn: 'door' }],
        axes: [WALL_STYLE, WALL_SIDE],
        uses: ['light', 'snow'],
        draw(ctx, view) {
          const s = wall(ctx, view, 3, 'wall', view.pick.style);
          BuildArt.door(ctx, s.PG, edgeAt(view.pick, 1), st, view.env.theme);
        },
      },
    ),
  ),
  base('build.window-wide', () => tr('assets.item.build.window-wide'), {
    def: 'wall.window-wide',
    source: [{ file: ART, fn: 'windowRun' }],
    axes: [WALL_STYLE, WALL_SIDE],
    uses: ['light', 'snow'],
    draw(ctx, view) {
      const s = wall(ctx, view, 4, 'wall', view.pick.style);
      BuildArt.window(ctx, s.PG, edgeAt(view.pick, 0), 4, view.env.theme);
    },
  }),
  // the small window: the wide one's frame across one edge (C2)
  base('build.window-small', () => tr('assets.item.build.window-small'), {
    def: 'wall.window-small',
    source: [{ file: ART, fn: 'windowRun' }],
    axes: [WALL_STYLE, WALL_SIDE],
    uses: ['light', 'snow'],
    draw(ctx, view) {
      const s = wall(ctx, view, 3, 'wall', view.pick.style);
      BuildArt.window(ctx, s.PG, edgeAt(view.pick, 1), 1, view.env.theme);
    },
  }),
  // the shell's fixed pieces made items (GĐ3 Task 6): the ledges and the books on a white wall, the floor's paint
  base('build.ledges', () => tr('assets.item.build.ledges'), {
    def: 'wall.ledges',
    source: [{ file: SHELL, fn: 'ledgesOf' }],
    axes: [WALL_SIDE],
    uses: ['light', 'snow'],
    draw(ctx, view) {
      const s = wall(ctx, view, 3, 'wall', 'white');
      drawLedges(ctx, ledgesOf(s.PG, 0, 0, view.pick.wall === 'left' ? 'w' : 'n'));
    },
  }),
  base('build.books', () => tr('assets.item.build.books'), {
    def: 'wall.books',
    source: [{ file: SHELL, fn: 'booksOf' }],
    axes: [WALL_SIDE],
    uses: ['light', 'snow'],
    draw(ctx, view) {
      const s = wall(ctx, view, 3, 'wall', 'white');
      drawBooks(ctx, booksOf(s.PG, 0, 0, view.pick.wall === 'left' ? 'w' : 'n'), view.env.theme);
    },
  }),
  base('build.aisle', () => tr('assets.item.build.aisle'), {
    def: 'floor.aisle',
    region: 'floor',
    source: [{ file: SHELL, fn: 'aisleOf' }],
    uses: ['light'],
    // turned by the drawer (view.r 1), the mark runs along x, as its painter turns it (web/shell-art.js)
    turns: true,
    draw(ctx, view) {
      const s = boards(ctx, view);
      ctx.strokeStyle = aislePen(view.env.theme, view.env.df);
      ctx.lineWidth = 1;
      drawAisle(ctx, view.r ? aisleOf(s.PG, 0, 1, true, 3, 0.5) : aisleOf(s.PG, 1, 0, false, 3, 0.5));
    },
  }),
  base('build.word', () => tr('assets.item.build.word'), {
    def: 'floor.word',
    region: 'floor',
    source: [{ file: SHELL, fn: 'wordOf' }],
    uses: ['light'],
    // turned by the drawer (view.r 1), the word reads along y, as its painter turns it (web/shell-art.js ALONG_Y: from
    // its corner towards -y), over the cells it covered along x with x and y swapped
    turns: true,
    draw(ctx, view) {
      const s = boards(ctx, view),
        w = view.r
          ? wordOf(s.PG, 1.2, 0.3 + WORD_LEN, 'PANTRY', 2.5, ALONG_Y)
          : wordOf(s.PG, 0.3, 1.2, 'PANTRY', 2.5, ALONG_X);
      drawWord(ctx, w, wordColour(view.env.df), view.env.theme);
    },
  }),
  base('build.stairs', () => tr('assets.item.build.stairs'), {
    where: 'lawn',
    source: [{ file: ART, fn: 'stairs' }],
    axes: [STAIR_SIDE, WIDTH],
    uses: ['light', 'snow'],
    draw(ctx, view) {
      const s = AssetsStage.stage(ctx, view);
      O.n = +view.pick.width || 2;
      O.snow = view.env.snow;
      BuildArt.stairs(ctx, s.PG, view.pick.side === 'south' ? '0,0,n' : '0,0,w', view.env.theme, O);
      O.n = 1;
    },
  }),
  base('outdoor.fishing-chair', () => tr('assets.item.outdoor.fishing-chair'), {
    def: 'fishing-chair',
    where: 'lake',
    source: [{ file: FURN, fn: 'fishingChair' }],
    uses: ['light'],
    draw: (ctx, view, t) => fishingChair(AssetsStage.stage(ctx, view).kit, t, view.env.df),
  }),
  base('office.desk-lamp', () => tr('assets.item.office.desk-lamp'), {
    def: 'lamp.desk',
    source: [{ file: FURN, fn: 'deskLamp' }],
    uses: ['light'],
    draw: (ctx, view) => deskLamp(AssetsStage.stage(ctx, view).kit, view.env.df),
  }),
  base('office.zone-sign', () => tr('assets.item.office.zone-sign'), {
    def: 'sign.zone',
    source: [{ file: FURN, fn: 'zoneSign' }],
    axes: [axis('colour', () => tr('assets.axis.colour'), TEAMS)],
    uses: ['light'],
    draw: (ctx, view) => zoneSign(AssetsStage.stage(ctx, view).kit, view.env.df, 'ZONE', teamColour(view.pick)),
    // turned (web/assets-ui-paint.js), its painter takes the word and the colour from its inst
    inst: pick => ({ text: 'ZONE', color: teamColour(pick) }),
  }),
  base('pantry.dining-table', () => tr('assets.item.pantry.dining-table'), {
    def: 'table.dining',
    where: 'pantry',
    source: [{ file: FURN, fn: 'diningTable' }],
    draw: (ctx, view) => diningTable(AssetsStage.stage(ctx, view).kit),
  }),
];
export { BUILD };
