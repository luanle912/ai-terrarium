// Places Wave 1 v2 (10) entries for /assets, spread into OUTDOOR in web/assets-cat-outdoor.js.
import { tr } from './i18n.js';
import { AssetsStage } from './assets-stage.js';
import { OfficeDecor } from './office-decor.js';

const F = OfficeDecor.F;
const FD = 'web/decor-places-food.js',
  ST = 'web/decor-places-street.js',
  LS = 'web/decor-places-leisure.js',
  CV = 'web/decor-places-civic.js',
  MG = 'web/decor-places-mega.js';
const O = { dir: 'front', night: false, snow: 0, season: 'summer', christmas: false, C: null };

const item = (key, slug, file, name, { anim, season, xmas } = {}) => {
  const uses = ['light', ...(season || xmas ? ['season'] : []), 'snow', ...(season || xmas ? ['event'] : [])];
  return {
    id: 'outdoor.place-' + slug,
    def: 'place.' + slug,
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
      O.dir = view.r & 1 ? 'side' : 'front';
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

export const PLACES_W1_ASSETS = [
  item('placeCoffeeKiosk', 'coffee-kiosk', FD, () => tr('assets.item.outdoor.place-coffee-kiosk'), {
    anim: true,
    season: true,
    xmas: true,
  }),
  item('placeRamenStall', 'ramen-stall', FD, () => tr('assets.item.outdoor.place-ramen-stall'), { anim: true }),
  item('placeNightMarket', 'night-market', ST, () => tr('assets.item.outdoor.place-night-market'), {
    anim: true,
    xmas: true,
  }),
  item('placeOnsenRyokan', 'onsen-ryokan', ST, () => tr('assets.item.outdoor.place-onsen-ryokan'), {
    anim: true,
    season: true,
    xmas: true,
  }),
  item('placeResortPool', 'resort-pool', LS, () => tr('assets.item.outdoor.place-resort-pool'), { anim: true }),
  item('placeAmphitheater', 'amphitheater', LS, () => tr('assets.item.outdoor.place-amphitheater'), { anim: true }),
  item('placePagodaComplex', 'pagoda-complex', CV, () => tr('assets.item.outdoor.place-pagoda-complex'), {
    anim: true,
    season: true,
    xmas: true,
  }),
  item('placeTennisCourt', 'tennis-court', CV, () => tr('assets.item.outdoor.place-tennis-court')),
  item('placeFerrisFair', 'ferris-fair', MG, () => tr('assets.item.outdoor.place-ferris-fair'), {
    anim: true,
    xmas: true,
  }),
  item('placeObservatory', 'observatory', MG, () => tr('assets.item.outdoor.place-observatory')),
];
