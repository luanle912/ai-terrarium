// Phase 1 (50) entries for /assets, spread into KIT in web/assets-cat-office.js.
import { tr } from './i18n.js';
import { AssetsStage } from './assets-stage.js';
import { OfficeDecor } from './office-decor.js';

const F = OfficeDecor.F;
const kitOf = (ctx, view) => AssetsStage.stage(ctx, view).kit;
const { axis } = AssetsStage;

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
const WALL_SIDE = axis('wall', () => tr('assets.axis.wall'), [
  { id: 'back', label: () => tr('assets.wall.back') },
  { id: 'left', label: () => tr('assets.wall.left') },
]);

const TL = 'web/decor-tech-lab.js',
  CB = 'web/decor-cafe-bistro.js',
  HA = 'web/decor-home-accents.js';
const O = { dir: 's', wall: 'back', night: false, snow: 0, christmas: false, C: null };

const item = (
  key,
  def,
  file,
  name,
  { rot2, dir4, wall, anim, light, out, xmas, where = 'office' } = {},
) => {
  const axes = [dir4 && DIR4_AXIS, rot2 && DIR2_AXIS, wall && WALL_SIDE].filter(Boolean);
  const uses = [
    ...(light || out ? ['light'] : []),
    ...(xmas ? ['season'] : []),
    ...(out ? ['snow'] : []),
    ...(xmas ? ['event'] : []),
  ];
  return {
    id: 'office.' + def,
    def,
    cat: 'office',
    name,
    when: { always: true },
    where: out ? 'lawn' : where,
    catalogueOnly: true,
    tags: [anim && 'animated'].filter(Boolean),
    uses,
    axes,
    source: [{ file, fn: 'F.' + key }],
    draw(ctx, view, t) {
      O.dir = dir4 ? view.pick.direction || 's' : view.pick.direction || 'front';
      O.wall = view.pick.wall || 'back';
      O.night = view.env.df < 0.5;
      O.snow = view.env.snow || 0;
      O.christmas =
        view.env.pack === 'christmas' ||
        !!(view.env.look && view.env.look.extras && view.env.look.extras.size > 0);
      F[key](kitOf(ctx, view), t, O);
    },
  };
};

export const PHASE1_ASSETS = [
  // Pack 1 — AI Tech Lab & Dev Studio (20)
  item('standingDesk', 'standing-desk', TL, () => tr('assets.item.office.standing-desk'), {
    dir4: true,
    light: true,
  }),
  item('streamingPod', 'streaming-pod', TL, () => tr('assets.item.office.streaming-pod'), {
    dir4: true,
    anim: true,
    light: true,
  }),
  item('gpuCluster', 'gpu-cluster', TL, () => tr('assets.item.office.gpu-cluster'), {
    dir4: true,
    anim: true,
    light: true,
  }),
  item('printer3d', 'printer-3d', TL, () => tr('assets.item.office.printer-3d'), { dir4: true, anim: true }),
  item('solderingBench', 'soldering-bench', TL, () => tr('assets.item.office.soldering-bench'), {
    dir4: true,
    light: true,
  }),
  item('robotArm', 'robot-arm', TL, () => tr('assets.item.office.robot-arm'), { dir4: true, anim: true }),
  item('phoneBooth', 'phone-booth', TL, () => tr('assets.item.office.phone-booth'), { dir4: true, light: true }),
  item('podcastDesk', 'podcast-desk', TL, () => tr('assets.item.office.podcast-desk'), { dir4: true, light: true }),
  item('vrStand', 'vr-stand', TL, () => tr('assets.item.office.vr-stand'), { dir4: true, light: true }),
  item('upsBattery', 'ups-battery', TL, () => tr('assets.item.office.ups-battery'), { dir4: true }),
  item('kanbanBoard', 'kanban-board', TL, () => tr('assets.item.office.kanban-board'), { wall: true }),
  item('acousticPanel', 'acoustic-panel', TL, () => tr('assets.item.office.acoustic-panel'), { wall: true }),
  item('neonCode', 'neon-code', TL, () => tr('assets.item.office.neon-code'), { wall: true, light: true }),
  item('statusWall', 'status-wall', TL, () => tr('assets.item.office.status-wall'), { wall: true, anim: true }),
  item('mechKbCase', 'mech-kb-case', TL, () => tr('assets.item.office.mech-kb-case'), { rot2: true }),
  item('deskOrganizer', 'desk-organizer', TL, () => tr('assets.item.office.desk-organizer')),
  item('rubberDuck', 'rubber-duck', TL, () => tr('assets.item.office.rubber-duck')),
  item('miniSucculent', 'mini-succulent', TL, () => tr('assets.item.office.mini-succulent')),
  item('ringLight', 'ring-light', TL, () => tr('assets.item.office.ring-light'), { light: true }),
  item('cableMat', 'cable-mat', TL, () => tr('assets.item.office.cable-mat')),
  // Pack 2 — Cozy Cafe, Bakery & Bistro (20)
  item('pastryCase', 'pastry-case', CB, () => tr('assets.item.office.pastry-case'), { dir4: true, light: true }),
  item('bobaCounter', 'boba-counter', CB, () => tr('assets.item.office.boba-counter'), { dir4: true }),
  item('icecreamCart', 'icecream-cart', CB, () => tr('assets.item.office.icecream-cart'), {
    dir4: true,
    out: true,
    xmas: true,
  }),
  item('popcornCart', 'popcorn-cart', CB, () => tr('assets.item.office.popcorn-cart'), {
    dir4: true,
    anim: true,
    out: true,
  }),
  item('jukebox', 'jukebox', CB, () => tr('assets.item.office.jukebox'), { dir4: true, anim: true, light: true }),
  item('bistroTable', 'bistro-table', CB, () => tr('assets.item.office.bistro-table'), { out: true }),
  item('patioUmbrellaTable', 'patio-umbrella-table', CB, () => tr('assets.item.office.patio-umbrella-table'), {
    anim: true,
    out: true,
    xmas: true,
  }),
  item('breadRack', 'bread-rack', CB, () => tr('assets.item.office.bread-rack'), { dir4: true }),
  item('coffeeBarrel', 'coffee-barrel', CB, () => tr('assets.item.office.coffee-barrel'), { out: true }),
  item('menuAframe', 'menu-aframe', CB, () => tr('assets.item.office.menu-aframe'), {
    dir4: true,
    out: true,
    xmas: true,
  }),
  item('chalkboardMenu', 'chalkboard-menu', CB, () => tr('assets.item.office.chalkboard-menu'), { wall: true }),
  item('cafeAwning', 'cafe-awning', CB, () => tr('assets.item.office.cafe-awning'), { wall: true, xmas: true }),
  item('cafeArchLights', 'cafe-arch-lights', CB, () => tr('assets.item.office.cafe-arch-lights'), {
    rot2: true,
    anim: true,
    out: true,
    xmas: true,
  }),
  item('cakeStand', 'cake-stand', CB, () => tr('assets.item.office.cake-stand')),
  item('pouroverSet', 'pourover-set', CB, () => tr('assets.item.office.pourover-set'), { anim: true }),
  item('waffleMaker', 'waffle-maker', CB, () => tr('assets.item.office.waffle-maker')),
  item('posRegister', 'pos-register', CB, () => tr('assets.item.office.pos-register')),
  item('copperPots', 'copper-pots', CB, () => tr('assets.item.office.copper-pots'), { rot2: true }),
  item('cafeDoormat', 'cafe-doormat', CB, () => tr('assets.item.office.cafe-doormat')),
  item('espressoBench', 'espresso-bench', CB, () => tr('assets.item.office.espresso-bench'), { dir4: true, out: true }),
  // Pack 3–4 — Home/Kitchen Accents (10)
  item('persianRug', 'persian-rug', HA, () => tr('assets.item.office.persian-rug'), { rot2: true }),
  item('braidedRug', 'braided-rug', HA, () => tr('assets.item.office.braided-rug')),
  item('wallTapestry', 'wall-tapestry', HA, () => tr('assets.item.office.wall-tapestry'), { wall: true }),
  item('windowCurtains', 'window-curtains', HA, () => tr('assets.item.office.window-curtains'), { wall: true }),
  item('wallSconce', 'wall-sconce', HA, () => tr('assets.item.office.wall-sconce'), { wall: true, light: true }),
  item('globeStand', 'globe-stand', HA, () => tr('assets.item.office.globe-stand')),
  item('aromaDiffuser', 'aroma-diffuser', HA, () => tr('assets.item.office.aroma-diffuser'), { anim: true }),
  item('hangingPothos', 'hanging-pothos', HA, () => tr('assets.item.office.hanging-pothos')),
  item('riceCooker', 'rice-cooker', HA, () => tr('assets.item.office.rice-cooker'), { anim: true }),
  item('fruitBowl', 'fruit-bowl', HA, () => tr('assets.item.office.fruit-bowl')),
];
