// Outdoor Phase 2A (25) placeable definitions (Flora, Garden Architecture, Camp & Park), spread into OUTDOOR_DEFS.
import { item } from './catalog-item.js';

const out = o => item({ group: 'outdoor', ground: 'grass', movable: true, ...o });
const r1 = (id, h, extra = {}) =>
  out({ id, rot: 1, face0: null, max: 16, height: h, asset: 'outdoor.' + id, ...extra });
const r2 = (id, h, extra = {}) =>
  out({ id, rot: 2, face0: 'sw', flip: 'kit', max: 16, height: h, asset: 'outdoor.' + id, ...extra });
const r4 = (id, h, extra = {}) =>
  out({ id, rot: 4, face0: 'sw', flip: 'kit', max: 12, height: h, asset: 'outdoor.' + id, ...extra });
const flat = (id, size, extra = {}) =>
  out({
    id,
    rot: 1,
    face0: null,
    size,
    mask: Array.from({ length: size[1] }, () => '#'.repeat(size[0])),
    layer: 'flat',
    block: 'none',
    height: 1,
    max: 16,
    asset: 'outdoor.' + id,
    ...extra,
  });

const PLANT = { limit: 'plant', max: 60, maxBy: { xs: 16, s: 32, l: 72 } };

export const OUTDOOR_P2_DEFS = [
  // Group A — Botanical Flora & Natural Terrain (10)
  r1('tree-pine', 40, { ...PLANT, light: { z: 24, r: 14 } }),
  r1('tree-maple', 36, PLANT),
  r1('tree-willow', 36, PLANT),
  r2('hedge-trim', 16, { ...PLANT, size: [2, 1], mask: ['##'], light: { z: 12, r: 10 } }),
  r1('hedge-corner', 22, { ...PLANT, ground: 'both' }),
  flat('wildflower-patch', [2, 2], PLANT),
  r2('veggie-patch', 10, {
    ...PLANT,
    size: [2, 1],
    mask: ['##'],
    spots: [{ act: 'tinker', tile: [1, 1], pt: [0.95, 1.06], front: false }],
  }),
  r2('moss-boulders', 12, { size: [2, 1], mask: ['##'] }),
  r1('tree-stump', 10, { light: { z: 4, r: 12 } }),
  r1('bamboo-grove', 36, PLANT),
  // Group B — Garden Architecture & Paths (8)
  r2('garden-pergola', 36, { size: [3, 2], mask: ['###', '###'], block: 'none', light: { z: 30, r: 16 } }),
  r2('rose-arch', 36, { size: [2, 1], mask: ['##'], block: 'none' }),
  r2('torii-gate', 38, { size: [2, 1], mask: ['##'], block: 'none', light: { z: 28, r: 14 } }),
  r4('mini-greenhouse', 34, { size: [3, 2], mask: ['###', '###'], max: 6, light: { z: 18, r: 18 } }),
  r1('garden-gazebo', 38, {
    size: [2, 2],
    mask: ['##', '##'],
    max: 6,
    light: { z: 22, r: 18 },
    spots: [{ act: 'bench', tile: [1, 2], pt: [1.0, 2.05], front: true, stool: 1 }],
  }),
  r2('stone-wall', 14, { size: [2, 1], mask: ['##'], max: 32 }),
  r4('wooden-signpost', 26, { light: { z: 22, r: 12 } }),
  flat('stepping-stone-pad', [2, 2], { max: 24 }),
  // Group C — Camp, Park & Leisure (7)
  r1('campfire-pit', 16, {
    size: [2, 2],
    mask: ['##', '##'],
    max: 6,
    light: { z: 8, r: 22 },
    spots: [{ act: 'bench', tile: [1, 2], pt: [1.0, 2.05], front: false }],
  }),
  r4('glamping-tent', 32, {
    size: [3, 2],
    mask: ['###', '###'],
    max: 6,
    light: { z: 12, r: 20 },
    spots: [{ act: 'bench', tile: [1, 2], pt: [1.4, 2.05], front: false }],
  }),
  r2('picnic-table', 18, {
    size: [2, 2],
    mask: ['##', '##'],
    spots: [
      { act: 'table', tile: [0, 2], pt: [0.6, 2.05], front: false, stool: 1 },
      { act: 'table', tile: [1, 2], pt: [1.4, 2.05], front: false, stool: 1 },
    ],
  }),
  r2('tree-hammock', 18, {
    size: [2, 1],
    mask: ['##'],
    spots: [{ act: 'bench', tile: [1, 1], pt: [0.95, 1.06], front: true, stool: 1 }],
  }),
  r4('stargaze-telescope', 24, {
    light: { z: 4, r: 10 },
    spots: [{ act: 'tinker', tile: [0, 1], pt: [0.45, 1.06], front: false }],
  }),
  r4('outdoor-easel', 24, {
    ground: 'both',
    spots: [{ act: 'tinker', tile: [0, 1], pt: [0.45, 1.06], front: false }],
  }),
  flat('picnic-blanket', [2, 2]),
];
