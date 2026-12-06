// The /assets catalogue: the office. The sixteen pieces of OfficeDecor.ITEMS (ten of them never drawn by the live
// game, each now a catalogue definition: its def), the usage board on the wall, the glass walls between departments
// and the older desk (both office methods, run on the stage's stand-in host), and the Christmas touches: the wreath
// and the little things on owned desks.
import { tr } from './i18n.js';
import { AssetsStage } from './assets-stage.js';
import { OfficeDecor } from './office-decor.js';
import { drawUsageBoard } from './decor-boards.js';
import { DECOR_SPOT, WREATH_SPOT, deskDecor, wreath } from './office-draw-xmas.js';
import { DOOR_KIT } from './office-draw.js';
import { layWindow } from './office-draw-festive.js';
import { doorBack, windowLeft } from './decor-wall.js';
import { DEPT_PAL, DESKS, SEGS, THEMES, ZONES } from './office-scene.js';
import { KIT_MORE } from './assets-cat-office-more.js';

const F = OfficeDecor.F;
const kitOf = (ctx, view) => AssetsStage.stage(ctx, view).kit;
const FURN = 'web/decor-furniture.js',
  ROOM = 'web/decor-room.js',
  ENH = 'web/decor-enhance.js',
  WALL = 'web/decor-wall.js';
const { axis } = AssetsStage;

// ---- the kit furniture (OfficeDecor.ITEMS) ----
// One options object per piece, filled in place before each draw.
const DESK_O = { screen: 'code', noMug: false, lit: 1 };
const SCREENS = axis('screen', () => tr('assets.axis.screen'), [
  { id: 'code', label: () => tr('assets.screen.code') },
  { id: 'read', label: () => tr('assets.screen.read') },
  { id: 'term', label: () => tr('assets.screen.term') },
  { id: 'think', label: () => tr('office.status.thinking') },
  { id: 'perm', label: () => tr('office.status.permission') },
  { id: 'error', label: () => tr('office.status.error') },
  { id: 'done', label: () => tr('office.status.done') },
  { id: 'off', label: () => tr('assets.screen.off') },
]);
const PART_O = { color: DEPT_PAL[0] };
const TEAMS = DEPT_PAL.map((c, i) => ({
  id: 'team-' + (i + 1),
  label: () => tr('assets.team', { n: i + 1 }),
  swatch: c,
}));
// the picked team's colour (the first team's when none is picked)
const teamColour = pick => {
  const i = TEAMS.findIndex(v => v.id === pick.colour);
  return DEPT_PAL[i < 0 ? 0 : i];
};
const kitPiece = (key, file, more) => ({
  id: 'office.' + key.replace(/[A-Z]/g, c => '-' + c.toLowerCase()),
  cat: 'office',
  when: { always: true },
  where: 'office',
  source: [{ file, fn: 'F.' + key }],
  draw: (ctx, view, t) => F[key](kitOf(ctx, view), t),
  ...more,
});

// The wall a wall piece hangs on: the back wall's first (the window's, today's) or the left one.
const WALL_SIDE = axis('wall', () => tr('assets.axis.wall'), [
  { id: 'back', label: () => tr('assets.wall.back') },
  { id: 'left', label: () => tr('assets.wall.left') },
]);
const NIGHTSTAND_O = { dir: 'front', night: false },
  SIDEBOARD_O = { dir: 'front' },
  DIVIDER_O = { dir: 'front' },
  WSHELF_O = { wall: 'back' },
  CFAN_O = { power: 'on' },
  FENCE_O = { dir: 'front' },
  BATH_O = { dir: 'front', night: false };
const BED_O = { tone: 'sage', dir: 's' },
  BUNK_O = { dir: 's' },
  WARDROBE_O = { door: 'closed', dir: 'front' },
  AC_O = { power: 'on', wall: 'back', night: false },
  FAN_O = { power: 'on', dir: 'front' },
  PAINT_O = { style: 'sunset', wall: 'back' };
const TONE_AXIS = axis('tone', () => tr('assets.axis.tone'), [
  { id: 'sage', label: () => tr('assets.tone.sage') },
  { id: 'terracotta', label: () => tr('assets.tone.terracotta') },
  { id: 'navy', label: () => tr('assets.tone.navy') },
]);
const DOOR_AXIS = axis('door', () => tr('assets.axis.door'), [
  { id: 'closed', label: () => tr('assets.door.closed') },
  { id: 'open', label: () => tr('assets.door.open') },
]);
const POWER_AXIS = axis('power', () => tr('assets.axis.power'), [
  { id: 'on', label: () => tr('assets.power.on') },
  { id: 'off', label: () => tr('assets.power.off') },
]);
const DIR2_AXIS = axis('direction', () => tr('assets.axis.direction'), [
  { id: 'front', label: () => tr('assets.dir.front') },
  { id: 'side', label: () => tr('assets.dir.side') },
]);
const DIR4_AXIS = axis('direction', () => tr('assets.axis.direction'), [
  { id: 's', label: () => tr('assets.dir.s') },
  { id: 'e', label: () => tr('assets.dir.e') },
  { id: 'n', label: () => tr('assets.dir.n') },
  { id: 'w', label: () => tr('assets.dir.w') },
]);
const PAINT_STYLE_AXIS = axis('style', () => tr('assets.axis.style'), [
  { id: 'sunset', label: () => tr('assets.painting.sunset') },
  { id: 'starry', label: () => tr('assets.painting.starry') },
  { id: 'geometric', label: () => tr('assets.painting.geometric') },
  { id: 'botanical', label: () => tr('assets.painting.botanical') },
  { id: 'wave', label: () => tr('assets.painting.wave') },
  { id: 'cat', label: () => tr('assets.painting.cat') },
]);
const KIT = [
  kitPiece('desk', FURN, {
    def: 'desk',
    name: () => tr('assets.item.office.desk'),
    labels: ['desk', 'monitor'],
    tags: ['animated', 'state'],
    axes: [SCREENS],
    // as the office's workstation sets it: the mug makes way for the terminal, an idle screen is off; turned by the
    // drawer (view.r) as the workstation turns its desk (web/office-decor.js deskWorkstation), its screen with it
    turns: true,
    draw(ctx, view, t) {
      const s = view.pick.screen || 'code';
      DESK_O.screen = s;
      DESK_O.noMug = s === 'term';
      DESK_O.lit = s === 'off' ? 0 : 1;
      F.desk(kitOf(ctx, view), t, DESK_O, view.r || 0);
    },
  }),
  kitPiece('chair', FURN, { name: () => tr('assets.item.office.chair'), label: 'chair' }),
  kitPiece('chairBase', FURN, { name: () => tr('assets.item.office.chair-base'), label: 'chair' }),
  kitPiece('backrest', FURN, { name: () => tr('assets.item.office.backrest'), label: 'chair' }),
  kitPiece('bookshelf', FURN, {
    def: 'bookshelf',
    name: () => tr('assets.item.office.bookshelf'),
    catalogueOnly: true,
  }),
  kitPiece('coffee', FURN, {
    def: 'coffee-bar',
    name: () => tr('assets.item.office.coffee'),
    catalogueOnly: true,
    tags: ['animated'],
  }),
  kitPiece('fridge', FURN, { def: 'fridge', name: () => tr('assets.item.office.fridge'), catalogueOnly: true }),
  kitPiece('cooler', FURN, {
    def: 'cooler',
    name: () => tr('assets.item.office.cooler'),
    catalogueOnly: true,
    tags: ['animated'],
  }),
  kitPiece('vending', FURN, {
    def: 'vending',
    name: () => tr('assets.item.office.vending'),
    catalogueOnly: true,
    tags: ['animated'],
  }),
  kitPiece('table', FURN, { def: 'table.pantry', name: () => tr('assets.item.office.table'), catalogueOnly: true }),
  kitPiece('partition', FURN, {
    def: 'partition',
    name: () => tr('assets.item.office.partition'),
    catalogueOnly: true,
    axes: [axis('colour', () => tr('assets.axis.colour'), TEAMS)],
    draw(ctx, view, t) {
      PART_O.color = teamColour(view.pick);
      F.partition(kitOf(ctx, view), t, PART_O);
    },
    // turned (web/assets-ui-paint.js), its painter takes the team's colour from its inst
    inst: pick => ({ color: teamColour(pick) }),
  }),
  kitPiece('plants', FURN, {
    def: 'plants',
    name: () => tr('assets.item.office.plants'),
    catalogueOnly: true,
    tags: ['animated'],
  }),
  // the double planter's plants one to a cell, and the one-cell bookshelf: what the builder offers (GĐ5 FW5 R4)
  kitPiece('plantFern', FURN, {
    def: 'plant.fern',
    name: () => tr('assets.item.office.plant-fern'),
    catalogueOnly: true,
    tags: ['animated'],
  }),
  kitPiece('plantGrass', FURN, {
    def: 'plant.grass',
    name: () => tr('assets.item.office.plant-grass'),
    catalogueOnly: true,
  }),
  kitPiece('plantTree', FURN, {
    def: 'plant.tree',
    name: () => tr('assets.item.office.plant-tree'),
    catalogueOnly: true,
  }),
  kitPiece('bookshelfOne', FURN, {
    def: 'bookshelf.one',
    name: () => tr('assets.item.office.bookshelf-one'),
    catalogueOnly: true,
    source: [{ file: FURN, fn: 'F.bookshelf' }],
    // (an eighth of a cell back, as its painter draws it: web/decor-furniture.js)
    draw: (ctx, view, t) => {
      const st = AssetsStage.stage(ctx, view);
      F.bookshelf(OfficeDecor.kit(ctx, st.ox - 2, st.oy - 1), t);
    },
  }),
  kitPiece('window', WALL, {
    def: 'wall.window',
    name: () => tr('assets.item.office.window'),
    label: 'window',
    tags: ['animated'],
    uses: ['light', 'event'],
    axes: [WALL_SIDE],
    draw(ctx, view, t) {
      const K = kitOf(ctx, view),
        left = view.pick.wall === 'left';
      // turned onto the left wall as the catalogue's flipped window
      (left ? windowLeft : F.window)(K, t, view.env.df < 0.5 ? NIGHT_ON : NIGHT_OFF);
      // what the look lays on a window (frost, a star), off the pane's mount as the office lays it (GĐ4b Task 9: on
      // either wall)
      if (left) layWindow({ ctx, t, df: view.env.df }, view.env.look, ...K.P(0, 0.3 + 38 / 16, 54), 'w');
      else layWindow({ ctx, t, df: view.env.df }, view.env.look, ...K.P(0.3, 0, 54));
    },
  }),
  kitPiece('walldecor', WALL, {
    def: 'wall.decor',
    name: () => tr('assets.item.office.walldecor'),
    catalogueOnly: true,
    tags: ['animated'],
  }),
  kitPiece('door', WALL, {
    def: 'door.exit',
    name: () => tr('assets.item.office.door'),
    tags: ['animated'],
    label: 'door',
    axes: [axis('wall', () => tr('assets.axis.wall'), [...WALL_SIDE.values].reverse())],
    // turned onto the back wall as the catalogue's flipped EXIT door
    draw: (ctx, view, t) => (view.pick.wall === 'back' ? doorBack : F.door)(kitOf(ctx, view), t),
  }),
  kitPiece('rug', WALL, { def: 'rug', name: () => tr('assets.item.office.rug'), catalogueOnly: true }),
  kitPiece('bedSingle', ROOM, {
    def: 'bed.single',
    name: () => tr('assets.item.office.bed-single'),
    catalogueOnly: true,
    axes: [TONE_AXIS, DIR4_AXIS],
    draw(ctx, view, t) {
      BED_O.tone = view.pick.tone || 'sage';
      BED_O.dir = view.pick.direction || 's';
      F.bedSingle(kitOf(ctx, view), t, BED_O);
    },
  }),
  kitPiece('bedBunk', ROOM, {
    def: 'bed.bunk',
    name: () => tr('assets.item.office.bed-bunk'),
    catalogueOnly: true,
    axes: [DIR4_AXIS],
    draw(ctx, view, t) {
      BUNK_O.dir = view.pick.direction || 's';
      F.bedBunk(kitOf(ctx, view), t, BUNK_O);
    },
  }),
  kitPiece('wardrobe', ROOM, {
    def: 'wardrobe',
    name: () => tr('assets.item.office.wardrobe'),
    catalogueOnly: true,
    tags: ['state'],
    axes: [DOOR_AXIS, DIR2_AXIS],
    draw(ctx, view, t) {
      WARDROBE_O.door = view.pick.door || 'closed';
      WARDROBE_O.dir = view.pick.direction || 'front';
      F.wardrobe(kitOf(ctx, view), t, WARDROBE_O);
    },
  }),
  kitPiece('aircon', ROOM, {
    def: 'aircon',
    name: () => tr('assets.item.office.aircon'),
    catalogueOnly: true,
    tags: ['animated', 'state'],
    uses: ['light'],
    axes: [POWER_AXIS, WALL_SIDE],
    draw(ctx, view, t) {
      AC_O.power = view.pick.power || 'on';
      AC_O.wall = view.pick.wall || 'back';
      AC_O.night = view.env.df < 0.5;
      F.aircon(kitOf(ctx, view), t, AC_O);
    },
  }),
  kitPiece('standingFan', ROOM, {
    def: 'standing-fan',
    name: () => tr('assets.item.office.standing-fan'),
    catalogueOnly: true,
    tags: ['animated', 'state'],
    axes: [POWER_AXIS, DIR2_AXIS],
    draw(ctx, view, t) {
      FAN_O.power = view.pick.power || 'on';
      FAN_O.dir = view.pick.direction || 'front';
      F.standingFan(kitOf(ctx, view), t, FAN_O);
    },
  }),
  kitPiece('painting', WALL, {
    def: 'painting',
    name: () => tr('assets.item.office.painting'),
    catalogueOnly: true,
    axes: [PAINT_STYLE_AXIS, WALL_SIDE],
    draw(ctx, view, t) {
      PAINT_O.style = view.pick.style || 'sunset';
      PAINT_O.wall = view.pick.wall || 'back';
      F.painting(kitOf(ctx, view), t, PAINT_O);
    },
  }),
  kitPiece('nightstand', ENH, {
    def: 'nightstand',
    name: () => tr('assets.item.office.nightstand'),
    catalogueOnly: true,
    uses: ['light'],
    axes: [DIR2_AXIS],
    draw(ctx, view, t) {
      NIGHTSTAND_O.dir = view.pick.direction || 'front';
      NIGHTSTAND_O.night = view.env.df < 0.5;
      F.nightstand(kitOf(ctx, view), t, NIGHTSTAND_O);
    },
  }),
  kitPiece('rugSmall', ENH, {
    def: 'rug.small',
    name: () => tr('assets.item.office.rug-small'),
    catalogueOnly: true,
  }),
  kitPiece('sideboard', ENH, {
    def: 'sideboard',
    name: () => tr('assets.item.office.sideboard'),
    catalogueOnly: true,
    axes: [DIR2_AXIS],
    draw(ctx, view, t) {
      SIDEBOARD_O.dir = view.pick.direction || 'front';
      F.sideboard(kitOf(ctx, view), t, SIDEBOARD_O);
    },
  }),
  kitPiece('roomDivider', ENH, {
    def: 'room-divider',
    name: () => tr('assets.item.office.room-divider'),
    catalogueOnly: true,
    axes: [DIR2_AXIS],
    draw(ctx, view, t) {
      DIVIDER_O.dir = view.pick.direction || 'front';
      F.roomDivider(kitOf(ctx, view), t, DIVIDER_O);
    },
  }),
  kitPiece('wallShelf', ENH, {
    def: 'wall-shelf',
    name: () => tr('assets.item.office.wall-shelf'),
    catalogueOnly: true,
    axes: [WALL_SIDE],
    draw(ctx, view, t) {
      WSHELF_O.wall = view.pick.wall || 'back';
      F.wallShelf(kitOf(ctx, view), t, WSHELF_O);
    },
  }),
  kitPiece('ceilingFan', ENH, {
    def: 'ceiling-fan',
    name: () => tr('assets.item.office.ceiling-fan'),
    catalogueOnly: true,
    tags: ['animated', 'state'],
    axes: [POWER_AXIS],
    draw(ctx, view, t) {
      CFAN_O.power = view.pick.power || 'on';
      F.ceilingFan(kitOf(ctx, view), t, CFAN_O);
    },
  }),
  kitPiece('fence', ENH, {
    def: 'fence',
    name: () => tr('assets.item.office.fence'),
    where: 'lawn',
    catalogueOnly: true,
    axes: [DIR2_AXIS],
    draw(ctx, view, t) {
      FENCE_O.dir = view.pick.direction || 'front';
      F.fence(kitOf(ctx, view), t, FENCE_O);
    },
  }),
  kitPiece('bathroom', ENH, {
    def: 'bathroom',
    name: () => tr('assets.item.office.bathroom'),
    catalogueOnly: true,
    uses: ['light'],
    axes: [DIR2_AXIS],
    draw(ctx, view, t) {
      BATH_O.dir = view.pick.direction || 'front';
      BATH_O.night = view.env.df < 0.5;
      F.bathroom(kitOf(ctx, view), t, BATH_O);
    },
  }),
  ...KIT_MORE,
];
const NIGHT_ON = { night: true },
  NIGHT_OFF = { night: false };

// ---- the usage board (web/decor-boards.js) ----
const LEVELS = { low: [0.22, 0.35], mid: [0.66, 0.58], high: [0.93, 0.88] };
const BOARD_O = { variant: 'led', night: false, h5: 0, d7: 0, r5: 135, r7: 4210 };
const BOARD = {
  id: 'office.usage-board',
  def: 'usage-board',
  label: 'board.usage',
  cat: 'office',
  name: () => tr('assets.item.office.usage-board'),
  tags: ['animated', 'state'],
  when: { always: true },
  where: 'office',
  source: [{ file: 'web/decor-boards.js', fn: 'drawUsageBoard' }],
  axes: [
    axis('variant', () => tr('assets.axis.style'), [
      { id: 'led', label: () => tr('assets.board.led') },
      { id: 'whiteboard', label: () => tr('assets.board.whiteboard') },
      { id: 'gauge', label: () => tr('assets.board.gauge') },
    ]),
    axis('level', () => tr('assets.axis.usage'), [
      { id: 'low', label: () => tr('assets.usage.low') },
      { id: 'mid', label: () => tr('assets.usage.mid') },
      { id: 'high', label: () => tr('assets.usage.high') },
    ]),
    axis('wall', () => tr('assets.axis.wall'), [
      { id: 'left', label: () => tr('assets.wall.left') },
      { id: 'back', label: () => tr('assets.wall.back') },
    ]),
  ],
  uses: ['light'],
  draw(ctx, view, t) {
    const [h5, d7] = LEVELS[view.pick.level] || LEVELS.low;
    BOARD_O.variant = view.pick.variant || 'led';
    BOARD_O.night = view.env.df < 0.5;
    BOARD_O.h5 = h5;
    BOARD_O.d7 = d7;
    drawUsageBoard(ctx, view.ox, view.oy, BOARD_O, t, view.pick.wall || 'left');
  },
};

// ---- office methods, run on the stand-in host ----
const THEME_AXIS = axis('theme', () => tr('assets.axis.theme'), [
  { id: 'light', label: () => tr('assets.theme.light') },
  { id: 'blueprint', label: () => tr('assets.theme.blueprint') },
]);
// The stage of the draw under way and what it shows: the office methods below run in scene() through fixed functions,
// so a card drawn frame after frame makes no closures. A stage starts every draw with the scene's own theme and a
// clean host (AssetsStage.stage), so nothing set here outlives the draw.
const NOW = { s: null, own: null };
function aim(ctx, view, t) {
  const s = (NOW.s = AssetsStage.stage(ctx, view, t));
  if (view.pick.theme === 'blueprint') s.G.th = THEMES.blueprint;
  return s;
}
// A glass wall along x, between two zones of desks; owned, its cap takes the department's colour.
const SEG = SEGS.find(sg => !sg.v && sg.zi >= 0 && sg.zi < ZONES.length),
  TEAM_DEPTS = new Map([['team', { color: DEPT_PAL[2] }]]),
  OWN_TEAM = ['team', 'team', 'team', 'team'],
  OWN_FREE = [null, null, null, null];
const drawSeg = () => NOW.s.host.drawSeg(NOW.s.G, SEG, NOW.own);
const GLASS = {
  id: 'office.glass-wall',
  label: 'wall.inner',
  cat: 'office',
  name: () => tr('assets.item.office.glass-wall'),
  tags: ['state'],
  when: { always: true },
  where: 'office',
  source: [{ file: 'web/office-draw-furniture.js', fn: 'drawSeg' }],
  axes: [
    axis('owner', () => tr('assets.axis.owner'), [
      { id: 'team', label: () => tr('assets.owner.team') },
      { id: 'free', label: () => tr('assets.owner.free') },
    ]),
    THEME_AXIS,
  ],
  uses: ['light'],
  draw(ctx, view, t) {
    const s = aim(ctx, view, t);
    s.host.depts = TEAM_DEPTS;
    NOW.own = view.pick.owner === 'free' ? OWN_FREE : OWN_TEAM;
    s.scene(SEG.x + 0.5, SEG.Y, 0, drawSeg);
  },
};
// The desk the office drew before the kit desk (still in the code, no longer called): who sits there, if anyone.
const DESK = DESKS[0];
const drawDesk = () => NOW.s.host.drawDesk(NOW.s.G, DESK, 0);
const OCCUPANTS = ['working', 'thinking', 'permission', 'error', 'done', 'idle'];
const SITTERS = {
  vacant: [],
  away: [{ desk: 0, seated: false, status: 'working', leaving: false, parent: null }],
  ...Object.fromEntries(
    OCCUPANTS.map(st => [st, [{ desk: 0, seated: true, status: st, leaving: false, parent: null }]]),
  ),
};
const STATUS = {
  working: () => tr('office.status.working'),
  thinking: () => tr('office.status.thinking'),
  permission: () => tr('office.status.permission'),
  error: () => tr('office.status.error'),
  done: () => tr('office.status.done'),
  idle: () => tr('office.status.idle'),
};
const OLD_DESK = {
  id: 'office.old-desk',
  labels: ['desk', 'monitor'],
  cat: 'office',
  name: () => tr('assets.item.office.old-desk'),
  tags: ['animated', 'state'],
  catalogueOnly: true,
  when: { always: true },
  where: 'office',
  source: [{ file: 'web/office-draw-furniture.js', fn: 'drawDesk' }],
  axes: [
    axis('occupant', () => tr('assets.axis.occupant'), [
      { id: 'working', label: STATUS.working },
      { id: 'vacant', label: () => tr('assets.occupant.vacant') },
      { id: 'away', label: () => tr('assets.occupant.away') },
      ...OCCUPANTS.slice(1).map(st => ({ id: st, label: STATUS[st] })),
    ]),
    THEME_AXIS,
  ],
  uses: ['light'],
  draw(ctx, view, t) {
    const s = aim(ctx, view, t);
    s.host.agents = SITTERS[view.pick.occupant] || SITTERS.vacant;
    s.scene(DESK.gx + 1, DESK.gy + 1, 0, drawDesk);
  },
};

// ---- Christmas ----
// What the office puts on every desk during the event, someone at it or not, shown on a kit desk; and the wreath on
// every door: the EXIT's (big; the restroom's are the same size) or over a kennel's door (small). The palette is the
// decoration's own.
const DECOR = ['tree', 'stocking', 'tinsel'];
const DECOR_DESK = { screen: 'code', noMug: false, lit: 1 };
const own = draw => () => {
  const r = AssetsStage.recordingCtx();
  draw(r);
  return r.palette(8);
};
const DESK_DECOR = {
  id: 'office.desk-decor',
  label: 'desk',
  cat: 'office',
  name: () => tr('assets.item.office.desk-decor'),
  tags: ['animated'],
  when: { event: 'christmas' },
  where: 'office',
  source: [{ file: 'web/office-draw-xmas.js', fn: 'deskDecor' }],
  axes: [
    axis('kind', () => tr('assets.axis.kind'), [
      { id: 'tree', label: () => tr('assets.decor.tree') },
      { id: 'stocking', label: () => tr('assets.decor.stocking') },
      { id: 'tinsel', label: () => tr('assets.decor.tinsel') },
    ]),
  ],
  palette: view => own(r => deskDecor(r, Math.max(0, DECOR.indexOf(view.pick.kind)), 0, 0))(),
  draw(ctx, view, t) {
    const K = kitOf(ctx, view);
    F.desk(K, t, DECOR_DESK);
    // the kit desk stands on cell (0, 0): the spot is the game's, off a desk's cell
    const [x, y] = K.P(DECOR_SPOT[0], DECOR_SPOT[1], DECOR_SPOT[2]);
    deskDecor(ctx, Math.max(0, DECOR.indexOf(view.pick.kind)), Math.round(x), Math.round(y));
  },
};
const WREATH = {
  id: 'office.wreath',
  label: 'door',
  cat: 'office',
  name: () => tr('assets.item.office.wreath'),
  tags: ['animated'],
  when: { event: 'christmas' },
  where: 'office',
  source: [{ file: 'web/office-draw-xmas.js', fn: 'wreath' }],
  axes: [
    axis('size', () => tr('assets.axis.size'), [
      { id: 'door', label: () => tr('assets.wreath.door') },
      { id: 'kennel', label: () => tr('assets.wreath.kennel') },
    ]),
  ],
  palette: view => own(r => wreath(r, 0, 0, view.pick.size === 'kennel'))(),
  draw(ctx, view, t) {
    if (view.pick.size === 'kennel') return wreath(ctx, view.ox, view.oy, true);
    const K = kitOf(ctx, view);
    F.door(K, t);
    // the kit stands where the game stands the door's (DOOR_KIT): the wreath's spot is the game's, off that cell
    const [x, y] = K.P(WREATH_SPOT[0] - DOOR_KIT[0], WREATH_SPOT[1] - DOOR_KIT[1], WREATH_SPOT[2]);
    wreath(ctx, Math.round(x), Math.round(y), false);
  },
};

export const OFFICE = [...KIT, BOARD, GLASS, OLD_DESK, DESK_DECOR, WREATH];
