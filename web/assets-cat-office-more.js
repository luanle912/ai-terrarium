// Extra 44 office/home/lounge/garden entries for /assets, spread into KIT in web/assets-cat-office.js.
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
const TONE_AXIS = axis('tone', () => tr('assets.axis.tone'), [
  { id: 'sage', label: () => tr('assets.tone.sage') },
  { id: 'terracotta', label: () => tr('assets.tone.terracotta') },
  { id: 'navy', label: () => tr('assets.tone.navy') },
]);

const PRO = 'web/decor-office-pro.js',
  HOME = 'web/decor-home.js',
  LNG = 'web/decor-lounge-pro.js',
  GDN = 'web/decor-garden.js';
const O = { dir: 'front', wall: 'back', tone: 'sage', night: false, snow: 0, frozen: false, christmas: false };

const item = (
  key,
  def,
  file,
  name,
  { rot2, wall, dir4, tone, anim, light, season, xmas, where = 'office' } = {},
) => {
  const kebab = key.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
  const axes = [tone && TONE_AXIS, dir4 && DIR4_AXIS, rot2 && DIR2_AXIS, wall && WALL_SIDE].filter(Boolean);
  const lawn = where === 'lawn';
  const uses = [
    ...(light || lawn ? ['light'] : []),
    ...(season ? ['season'] : []),
    ...(lawn ? ['snow'] : []),
    ...(xmas ? ['event'] : []),
  ];
  return {
    id: 'office.' + kebab,
    def,
    cat: 'office',
    name,
    when: { always: true },
    where,
    catalogueOnly: true,
    tags: [anim && 'animated'].filter(Boolean),
    uses,
    axes,
    source: [{ file, fn: 'F.' + key }],
    draw(ctx, view, t) {
      O.dir = dir4 ? view.pick.direction || 's' : view.pick.direction || 'front';
      O.wall = view.pick.wall || 'back';
      O.tone = view.pick.tone || 'sage';
      O.night = view.env.df < 0.5;
      O.snow = view.env.snow || 0;
      O.frozen = !!view.env.frozen;
      O.christmas =
        view.env.pack === 'christmas' ||
        !!(view.env.look && view.env.look.extras && view.env.look.extras.size > 0);
      F[key](kitOf(ctx, view), t, O);
    },
  };
};

export const KIT_MORE = [
  item('meetingTable', 'meeting-table', PRO, () => tr('assets.item.office.meeting-table'), { rot2: true }),
  item('whiteboardStand', 'whiteboard-stand', PRO, () => tr('assets.item.office.whiteboard-stand'), { rot2: true }),
  item('printer', 'printer', PRO, () => tr('assets.item.office.printer'), { rot2: true }),
  item('serverRack', 'server-rack', PRO, () => tr('assets.item.office.server-rack'), {
    rot2: true,
    anim: true,
    light: true,
  }),
  item('filingCabinet', 'filing-cabinet', PRO, () => tr('assets.item.office.filing-cabinet'), { rot2: true }),
  item('trashBin', 'trash-bin', PRO, () => tr('assets.item.office.trash-bin')),
  item('coatRack', 'coat-rack', PRO, () => tr('assets.item.office.coat-rack')),
  item('beanbag', 'beanbag', PRO, () => tr('assets.item.office.beanbag')),
  item('receptionDesk', 'reception-desk', PRO, () => tr('assets.item.office.reception-desk'), { rot2: true }),
  item('wallTv', 'wall-tv', PRO, () => tr('assets.item.office.wall-tv'), { wall: true, anim: true, light: true }),
  item('bedDouble', 'bed.double', HOME, () => tr('assets.item.office.bed-double'), { dir4: true, tone: true }),
  item('vanityTable', 'vanity-table', HOME, () => tr('assets.item.office.vanity-table'), { rot2: true }),
  item('tvStand', 'tv-stand', HOME, () => tr('assets.item.office.tv-stand'), { rot2: true, anim: true, light: true }),
  item('washingMachine', 'washing-machine', HOME, () => tr('assets.item.office.washing-machine'), {
    rot2: true,
    anim: true,
  }),
  item('diningTableHome', 'dining-table-home', HOME, () => tr('assets.item.office.dining-table-home')),
  item('shoeCabinet', 'shoe-cabinet', HOME, () => tr('assets.item.office.shoe-cabinet'), { rot2: true }),
  item('clothesRack', 'clothes-rack', HOME, () => tr('assets.item.office.clothes-rack'), { rot2: true }),
  item('fireplace', 'fireplace', HOME, () => tr('assets.item.office.fireplace'), {
    rot2: true,
    anim: true,
    light: true,
  }),
  item('piano', 'piano', HOME, () => tr('assets.item.office.piano'), { rot2: true }),
  item('aquarium', 'aquarium', HOME, () => tr('assets.item.office.aquarium'), { rot2: true, anim: true, light: true }),
  item('stove', 'stove', LNG, () => tr('assets.item.office.stove'), { rot2: true, anim: true }),
  item('toasterKettle', 'toaster-kettle', LNG, () => tr('assets.item.office.toaster-kettle'), { rot2: true }),
  item('poolTable', 'pool-table', LNG, () => tr('assets.item.office.pool-table'), { rot2: true }),
  item('barShelf', 'bar-shelf', LNG, () => tr('assets.item.office.bar-shelf'), { wall: true }),
  item('drinkVending', 'drink-vending', LNG, () => tr('assets.item.office.drink-vending'), {
    rot2: true,
    anim: true,
    light: true,
  }),
  item('sofaL', 'sofa-l', LNG, () => tr('assets.item.office.sofa-l'), { rot2: true }),
  item('waterDispenserHome', 'water-dispenser-home', LNG, () => tr('assets.item.office.water-dispenser-home'), {
    rot2: true,
  }),
  item('speakerTower', 'speaker-tower', LNG, () => tr('assets.item.office.speaker-tower'), { rot2: true }),
  item('plantMonstera', 'plant-monstera', GDN, () => tr('assets.item.office.plant-monstera')),
  item('plantCactus', 'plant-cactus', GDN, () => tr('assets.item.office.plant-cactus')),
  item('plantBamboo', 'plant-bamboo', GDN, () => tr('assets.item.office.plant-bamboo')),
  item('plantBonsai', 'plant-bonsai', GDN, () => tr('assets.item.office.plant-bonsai')),
  item('treeSakura', 'tree-sakura', GDN, () => tr('assets.item.office.tree-sakura'), {
    anim: true,
    where: 'lawn',
    season: true,
    xmas: true,
  }),
  item('treePalm', 'tree-palm', GDN, () => tr('assets.item.office.tree-palm'), { where: 'lawn' }),
  item('flowerBed', 'flower-bed', GDN, () => tr('assets.item.office.flower-bed'), { rot2: true, where: 'lawn' }),
  item('woodenBridge', 'wooden-bridge', GDN, () => tr('assets.item.office.wooden-bridge'), {
    rot2: true,
    where: 'lawn',
  }),
  item('fountain', 'fountain', GDN, () => tr('assets.item.office.fountain'), {
    anim: true,
    where: 'lawn',
    season: true,
    xmas: true,
  }),
  item('swing', 'swing', GDN, () => tr('assets.item.office.swing'), {
    rot2: true,
    anim: true,
    where: 'lawn',
    season: true,
    xmas: true,
  }),
  item('loungerUmbrella', 'lounger-umbrella', GDN, () => tr('assets.item.office.lounger-umbrella'), {
    rot2: true,
    anim: true,
    where: 'lawn',
    season: true,
    xmas: true,
  }),
  item('bbqGrill', 'bbq-grill', GDN, () => tr('assets.item.office.bbq-grill'), {
    rot2: true,
    anim: true,
    where: 'lawn',
  }),
  item('mailbox', 'mailbox', GDN, () => tr('assets.item.office.mailbox'), {
    rot2: true,
    where: 'lawn',
    season: true,
    xmas: true,
  }),
  item('stoneLantern', 'stone-lantern', GDN, () => tr('assets.item.office.stone-lantern'), {
    light: true,
    where: 'lawn',
    season: true,
    xmas: true,
  }),
  item('well', 'well', GDN, () => tr('assets.item.office.well'), {
    anim: true,
    where: 'lawn',
    season: true,
    xmas: true,
  }),
  item('bicycle', 'bicycle', GDN, () => tr('assets.item.office.bicycle'), { rot2: true, where: 'lawn' }),
];
