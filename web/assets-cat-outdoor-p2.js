// Outdoor Phase 2A (25) entries for /assets, spread into OUTDOOR in web/assets-cat-outdoor.js.
import { tr } from './i18n.js';
import { AssetsStage } from './assets-stage.js';
import { OfficeDecor } from './office-decor.js';

const F = OfficeDecor.F;
const FL = 'web/decor-outdoor-flora.js',
  OA = 'web/decor-outdoor-arch.js';
const O = { dir: 's', night: false, snow: 0, season: 'summer', christmas: false, C: null };

const item = (key, def, file, name, { dir4, anim, season, xmas } = {}) => {
  const uses = ['light', ...(season || xmas ? ['season'] : []), 'snow', ...(season || xmas ? ['event'] : [])];
  return {
    id: 'outdoor.' + def,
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
      O.dir = dir4 ? 's' : 'front';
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

export const OUTDOOR_P2_ASSETS = [
  // Group A — Botanical Flora & Natural Terrain (10)
  item('treePine', 'tree-pine', FL, () => tr('assets.item.outdoor.tree-pine'), { anim: true, xmas: true }),
  item('treeMaple', 'tree-maple', FL, () => tr('assets.item.outdoor.tree-maple'), { anim: true, season: true }),
  item('treeWillow', 'tree-willow', FL, () => tr('assets.item.outdoor.tree-willow'), { anim: true, season: true }),
  item('hedgeTrim', 'hedge-trim', FL, () => tr('assets.item.outdoor.hedge-trim'), {
    anim: true,
    season: true,
    xmas: true,
  }),
  item('hedgeCorner', 'hedge-corner', FL, () => tr('assets.item.outdoor.hedge-corner')),
  item('wildflowerPatch', 'wildflower-patch', FL, () => tr('assets.item.outdoor.wildflower-patch'), { season: true }),
  item('veggiePatch', 'veggie-patch', FL, () => tr('assets.item.outdoor.veggie-patch'), { season: true }),
  item('mossBoulders', 'moss-boulders', FL, () => tr('assets.item.outdoor.moss-boulders')),
  item('treeStump', 'tree-stump', FL, () => tr('assets.item.outdoor.tree-stump')),
  item('bambooGrove', 'bamboo-grove', FL, () => tr('assets.item.outdoor.bamboo-grove'), { anim: true }),
  // Group B — Garden Architecture & Paths (8)
  item('gardenPergola', 'garden-pergola', OA, () => tr('assets.item.outdoor.garden-pergola'), {
    anim: true,
    season: true,
    xmas: true,
  }),
  item('roseArch', 'rose-arch', OA, () => tr('assets.item.outdoor.rose-arch'), { season: true, xmas: true }),
  item('toriiGate', 'torii-gate', OA, () => tr('assets.item.outdoor.torii-gate')),
  item('miniGreenhouse', 'mini-greenhouse', OA, () => tr('assets.item.outdoor.mini-greenhouse'), { dir4: true }),
  item('gardenGazebo', 'garden-gazebo', OA, () => tr('assets.item.outdoor.garden-gazebo'), { xmas: true }),
  item('stoneWall', 'stone-wall', OA, () => tr('assets.item.outdoor.stone-wall')),
  item('woodenSignpost', 'wooden-signpost', OA, () => tr('assets.item.outdoor.wooden-signpost'), { dir4: true }),
  item('steppingStonePad', 'stepping-stone-pad', OA, () => tr('assets.item.outdoor.stepping-stone-pad')),
  // Group C — Camp, Park & Leisure (7)
  item('campfirePit', 'campfire-pit', OA, () => tr('assets.item.outdoor.campfire-pit'), { anim: true }),
  item('glampingTent', 'glamping-tent', OA, () => tr('assets.item.outdoor.glamping-tent'), { dir4: true }),
  item('picnicTable', 'picnic-table', OA, () => tr('assets.item.outdoor.picnic-table')),
  item('treeHammock', 'tree-hammock', OA, () => tr('assets.item.outdoor.tree-hammock'), { anim: true }),
  item('stargazeTelescope', 'stargaze-telescope', OA, () => tr('assets.item.outdoor.stargaze-telescope'), {
    dir4: true,
  }),
  item('outdoorEasel', 'outdoor-easel', OA, () => tr('assets.item.outdoor.outdoor-easel'), { dir4: true }),
  item('picnicBlanket', 'picnic-blanket', OA, () => tr('assets.item.outdoor.picnic-blanket')),
];
