// The /assets catalogue: the pantry. All of PantryItems.I (web/pantry-kitchen.js, web/pantry-lounge.js), each drawn
// with the pantry kit as the office draws it: the same contact shadow under the pieces that stand on the floor, the
// light it casts after dark (night) and, for the pieces people use, idle or in use.
import { tr } from './i18n.js';
import { AssetsStage } from './assets-stage.js';
import { PantryItems } from './pantry-items.js';
import { Catalog } from './catalog.js';
import { rotKit } from './rot-kit.js';

const NAMES = {
  fridge: () => tr('assets.item.pantry.fridge'),
  cabinet: () => tr('assets.item.pantry.cabinet'),
  espresso: () => tr('assets.item.pantry.espresso'),
  grinder: () => tr('assets.item.pantry.grinder'),
  sink: () => tr('assets.item.pantry.sink'),
  microwave: () => tr('assets.item.pantry.microwave'),
  drinkfridge: () => tr('assets.item.pantry.drinkfridge'),
  wallcab: () => tr('assets.item.pantry.wallcab'),
  neon: () => tr('assets.item.pantry.neon'),
  island: () => tr('assets.item.pantry.island'),
  stool: () => tr('assets.item.pantry.stool'),
  pendant: () => tr('assets.item.pantry.pendant'),
  sofa: () => tr('assets.item.pantry.sofa'),
  coffeetable: () => tr('assets.item.pantry.coffeetable'),
  armchair: () => tr('assets.item.pantry.armchair'),
  floorlamp: () => tr('assets.item.pantry.floorlamp'),
  rug: () => tr('assets.item.pantry.rug'),
  booth: () => tr('assets.item.pantry.booth'),
  cafetable: () => tr('assets.item.pantry.cafetable'),
  arcade: () => tr('assets.item.pantry.arcade'),
  foosball: () => tr('assets.item.pantry.foosball'),
  planter: () => tr('assets.item.pantry.planter'),
  potplant: () => tr('assets.item.pantry.potplant'),
};
const KITCHEN = new Set(['fridge', 'cabinet', 'espresso', 'grinder', 'sink', 'microwave', 'drinkfridge', 'wallcab']);
const BAR = new Set(['neon', 'island', 'stool', 'pendant']);
// Pieces someone uses (web/prop-use.js lights or moves them only then), and pieces that change after dark.
const USED = new Set([
  'fridge',
  'espresso',
  'grinder',
  'sink',
  'microwave',
  'drinkfridge',
  'island',
  'cafetable',
  'arcade',
  'foosball',
]);
// Pieces whose use shows only on their front (the microwave's and the drinks cooler's lit window).
const FACE_ONLY = new Set(['microwave', 'drinkfridge']);
const NIGHT = new Set(['wallcab', 'neon', 'pendant', 'floorlamp', 'cafetable', 'arcade', 'planter']);
const MOVING = new Set([
  'espresso',
  'grinder',
  'sink',
  'microwave',
  'drinkfridge',
  'neon',
  'cafetable',
  'arcade',
  'foosball',
  'planter',
]);
const USE_AXIS = {
  id: 'use',
  label: () => tr('assets.axis.use'),
  values: [
    { id: 'idle', label: () => tr('assets.use.idle') },
    { id: 'use', label: () => tr('assets.use.use') },
  ],
};
// The office draws a soft shadow under a piece standing on the floor: not under rugs, wall pieces, the hanging
// lamps, the planters or what sits on a counter (web/office-draw-furniture.js pantryItems).
const onCounter = name => PantryItems.LAYOUT.some(([n, , , rz]) => n === name && rz > 0);
const shadowed = name => {
  const it = PantryItems.I[name];
  return !it.flat && !it.wall && name !== 'pendant' && name !== 'planter' && !onCounter(name);
};
// One options object for every draw, as the office does, so a frame allocates nothing (its r: the drawer's turn).
const PO = { night: false, use: 0, r: 0 };

function entry(name) {
  const it = PantryItems.I[name],
    shadow = shadowed(name),
    def = Catalog.get('pantry.' + name);
  return {
    id: 'pantry.' + name,
    def: 'pantry.' + name,
    cat: 'pantry',
    label: 'pantry.item',
    name: NAMES[name],
    tags: [MOVING.has(name) && 'animated', USED.has(name) && 'state'].filter(Boolean),
    when: { always: true },
    where: 'pantry',
    source: [
      { file: KITCHEN.has(name) || BAR.has(name) ? 'web/pantry-kitchen.js' : 'web/pantry-lounge.js', fn: 'I.' + name },
    ],
    axes: USED.has(name) ? [USE_AXIS] : [],
    // turned so its front faces away (90°, 180°), the lit front of a piece in use does not show
    turnHides: FACE_ONLY.has(name) ? { 1: ['use'], 2: ['use'] } : null,
    uses: NIGHT.has(name) ? ['light'] : [],
    footprint: it.size,
    // turned by the drawer (view.r) as its painter turns it (web/pantry-items.js), its shadow with it, and standing
    // where the office stands it: a piece on a counter casts none
    turns: true,
    draw(ctx, view, t) {
      const k = AssetsStage.stage(ctx, view).pantryKit,
        r = view.r || 0;
      if (shadow)
        (r ? rotKit(k, def.size[0], def.size[1], def.rot === 2 ? 3 : r) : k).shadow(0, 0, it.size[0], it.size[1], 0.22);
      PO.night = view.env.df < 0.5;
      PO.use = view.pick.use === 'use' ? 1 : 0;
      PO.r = r;
      it.draw(k, t, PO);
      PO.r = 0;
    },
  };
}

// The island bar the builder offers (island-bar, GĐ5 FW5 B16): the kitchen island's art a quarter cell along
// x, as its painter draws it (web/pantry-items.js), on its 4 x 1 cells.
function barEntry() {
  const it = PantryItems.I.island;
  return {
    ...entry('island'),
    id: 'pantry.island-bar',
    def: 'island-bar',
    name: () => tr('assets.item.pantry.island-bar'),
    footprint: [4, 1],
    // turned, its painter draws it (web/assets-ui-paint.js)
    turns: false,
    draw(ctx, view, t) {
      const st = AssetsStage.stage(ctx, view),
        k = PantryItems.kit(ctx, st.ox + 4, st.oy + 2);
      k.shadow(0, 0, it.size[0], it.size[1], 0.22);
      PO.night = view.env.df < 0.5;
      PO.use = view.pick.use === 'use' ? 1 : 0;
      it.draw(k, t, PO);
    },
  };
}
export const PANTRY = [...PantryItems.ORDER.filter(n => NAMES[n] && PantryItems.I[n]).map(entry), barEntry()];
