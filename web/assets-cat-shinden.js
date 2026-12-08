// Shinden-zukuri (33) entries for /assets: 20 office/wall + 13 outdoor/places.
import { tr } from './i18n.js';
import { AssetsStage } from './assets-stage.js';
import { OfficeDecor } from './office-decor.js';

const F = OfficeDecor.F;
const SW = 'web/decor-shinden-wall.js',
  SI = 'web/decor-shinden-indoor.js',
  SG = 'web/decor-shinden-garden.js',
  SP = 'web/decor-shinden-places.js';
const O = { dir: 's', wall: 'back', night: false, snow: 0, season: 'summer', christmas: false, C: null };

const off = (key, def, file, name, { wall, dir4, anim, light, season } = {}) => {
  const uses = [
    ...(light ? ['light'] : []),
    ...(season ? ['season', 'event'] : []),
  ];
  return {
    id: 'office.' + def.replace(/\./g, '-'),
    def,
    cat: 'office',
    name,
    when: { always: true },
    where: 'office',
    catalogueOnly: true,
    tags: [anim && 'animated'].filter(Boolean),
    uses,
    axes: [],
    source: [{ file, fn: 'F.' + key }],
    draw(ctx, view, t) {
      O.wall = wall && view.r & 1 ? 'left' : 'back';
      O.dir = dir4 ? ['s', 'e', 'n', 'w'][view.r & 3] : view.r & 1 ? 'side' : 'front';
      O.night = view.env.df < 0.5;
      O.season = (view.env.look && view.env.look.season) || view.env.season || 'summer';
      const st = AssetsStage.stage(ctx, view);
      F[key](st.kit, t, O);
    },
  };
};

const out = (key, id, def, file, name, { dir4, anim, season, xmas } = {}) => {
  const uses = ['light', ...(season || xmas ? ['season'] : []), 'snow', ...(season || xmas ? ['event'] : [])];
  return {
    id,
    def,
    cat: 'outdoor',
    name,
    when: { always: true },
    where: 'lawn',
    catalogueOnly: true,
    tags: [anim && 'animated'].filter(Boolean),
    uses,
    axes: [],
    source: [{ file, fn: 'F.' + key }],
    draw(ctx, view, t) {
      O.dir = dir4 ? ['s', 'e', 'n', 'w'][view.r & 3] : view.r & 1 ? 'side' : 'front';
      O.night = view.env.df < 0.5;
      O.snow = view.env.snow || 0;
      O.season = (view.env.look && view.env.look.season) || view.env.season || 'summer';
      O.christmas =
        view.env.pack === 'christmas' || !!(view.env.look && view.env.look.extras && view.env.look.extras.size > 0);
      const st = AssetsStage.stage(ctx, view);
      O.C = st.C || null;
      F[key](st.kit, t, O);
    },
  };
};

export const SHINDEN_OFFICE_ASSETS = [
  off('shindenShitomido', 'shinden.shitomido', SW, () => tr('assets.item.office.shinden.shitomido'), {
    wall: true,
    light: true,
  }),
  off('shindenShojiDoor', 'shinden.shoji-door', SW, () => tr('assets.item.office.shinden.shoji-door'), {
    wall: true,
    light: true,
  }),
  off('shindenSudare', 'shinden.sudare', SW, () => tr('assets.item.office.shinden.sudare'), { wall: true }),
  off('shindenKakejiku', 'shinden.kakejiku', SW, () => tr('assets.item.office.shinden.kakejiku'), { wall: true }),
  off('shindenRanma', 'shinden.ranma', SW, () => tr('assets.item.office.shinden.ranma'), { wall: true }),
  off('shindenLanternWall', 'shinden.lantern-wall', SW, () => tr('assets.item.office.shinden.lantern-wall'), {
    wall: true,
    light: true,
  }),
  off('shindenDesk', 'desk.shinden', SI, () => tr('assets.item.office.desk.shinden'), {
    dir4: true,
    light: true,
  }),
  off('shindenKoranVeranda', 'shinden.koran-veranda', SI, () => tr('assets.item.office.shinden.koran-veranda')),
  off('shindenFuzukueDesk', 'shinden.fuzukue-desk', SI, () => tr('assets.item.office.shinden.fuzukue-desk'), {
    dir4: true,
    light: true,
  }),
  off('shindenTatamiMat', 'shinden.tatami-mat', SI, () => tr('assets.item.office.shinden.tatami-mat')),
  off('shindenByobuScreen', 'shinden.byobu-screen', SI, () => tr('assets.item.office.shinden.byobu-screen')),
  off('shindenKichoCurtain', 'shinden.kicho-curtain', SI, () => tr('assets.item.office.shinden.kicho-curtain')),
  off('shindenChabudaiMeet', 'shinden.chabudai-meet', SI, () => tr('assets.item.office.shinden.chabudai-meet')),
  off('shindenIroriHearth', 'shinden.irori-hearth', SI, () => tr('assets.item.office.shinden.irori-hearth'), {
    anim: true,
    light: true,
  }),
  off('shindenTansuShelf', 'shinden.tansu-shelf', SI, () => tr('assets.item.office.shinden.tansu-shelf'), {
    dir4: true,
  }),
  off('shindenTeaBar', 'shinden.tea-bar', SI, () => tr('assets.item.office.shinden.tea-bar'), { dir4: true }),
  off('shindenChodaiBed', 'shinden.chodai-bed', SI, () => tr('assets.item.office.shinden.chodai-bed')),
  off('shindenAndonLamp', 'shinden.andon-lamp', SI, () => tr('assets.item.office.shinden.andon-lamp'), {
    anim: true,
    light: true,
  }),
  off('shindenIkebanaStand', 'shinden.ikebana-stand', SI, () => tr('assets.item.office.shinden.ikebana-stand'), {
    season: true,
  }),
  off('shindenKotoStand', 'shinden.koto-stand', SI, () => tr('assets.item.office.shinden.koto-stand')),
];

export const SHINDEN_OUTDOOR_ASSETS = [
  out('shindenTachibana', 'outdoor.shinden-tachibana', 'shinden.tachibana', SG, () =>
    tr('assets.item.outdoor.shinden.tachibana'),
    { season: true },
  ),
  out('shindenTsuijibeiCorner', 'outdoor.shinden-tsuijibei-corner', 'shinden.tsuijibei-corner', SG, () =>
    tr('assets.item.outdoor.shinden.tsuijibei-corner'),
    { dir4: true },
  ),
  out('shindenChumonRo', 'outdoor.shinden-chumon-ro', 'shinden.chumon-ro', SG, () =>
    tr('assets.item.outdoor.shinden.chumon-ro'),
  ),
  out('shindenYarimizuTurn', 'outdoor.shinden-yarimizu-turn', 'shinden.yarimizu-turn', SG, () =>
    tr('assets.item.outdoor.shinden.yarimizu-turn'),
    { dir4: true, anim: true, season: true },
  ),
  out('shindenShirasuRock', 'outdoor.shinden-shirasu-rock', 'shinden.shirasu-rock', SG, () =>
    tr('assets.item.outdoor.shinden.shirasu-rock'),
  ),
  out('shindenWatadono', 'outdoor.shinden-watadono', 'shinden.watadono', SG, () =>
    tr('assets.item.outdoor.shinden.watadono'),
  ),
  out('shindenTsuijibei', 'outdoor.shinden-tsuijibei', 'shinden.tsuijibei', SG, () =>
    tr('assets.item.outdoor.shinden.tsuijibei'),
  ),
  out('shindenTaikobashi', 'outdoor.shinden-taikobashi', 'shinden.taikobashi', SG, () =>
    tr('assets.item.outdoor.shinden.taikobashi'),
  ),
  out('shindenYarimizu', 'outdoor.shinden-yarimizu', 'shinden.yarimizu', SG, () =>
    tr('assets.item.outdoor.shinden.yarimizu'),
    { anim: true, season: true },
  ),
  out('shindenKaresansui', 'outdoor.shinden-karesansui', 'shinden.karesansui', SG, () =>
    tr('assets.item.outdoor.shinden.karesansui'),
  ),
  out('placeTsuridono', 'outdoor.place-tsuridono', 'place.tsuridono', SP, () =>
    tr('assets.item.outdoor.place-tsuridono'),
    { anim: true, season: true, xmas: true },
  ),
  out('placeChumonGate', 'outdoor.place-chumon-gate', 'place.chumon-gate', SP, () =>
    tr('assets.item.outdoor.place-chumon-gate'),
    { xmas: true },
  ),
  out('placeShindenPavilion', 'outdoor.place-shinden-pavilion', 'place.shinden-pavilion', SP, () =>
    tr('assets.item.outdoor.place-shinden-pavilion'),
    { season: true, xmas: true },
  ),
];
