// Places Wave 1 (10) architectural destination landmarks (4x4 up to 8x5 & 7x7), spread into BLOCK_DEFS.
import { item } from './catalog-item.js';

const rect = (w, h) => Array.from({ length: h }, () => '#'.repeat(w));
const place = (slug, size, height, rot, extra = {}) =>
  item({
    id: 'place.' + slug,
    group: 'block',
    layer: 'stand',
    ground: 'grass',
    movable: true,
    rot,
    face0: rot > 1 ? 'sw' : null,
    flip: rot > 1 ? 'kit' : 'none',
    size,
    mask: rect(size[0], size[1]),
    height,
    max: 2,
    maxBy: { xs: 1, s: 1, l: 3 },
    asset: 'outdoor.place-' + slug,
    ...extra,
  });

export const PLACES_W1_DEFS = [
  place('coffee-kiosk', [4, 4], 36, 2, {
    light: { z: 22, r: 24 },
    spots: [
      { act: 'coffee', tile: [1, 4], pt: [0.9, 4.05], front: false },
      { act: 'coffee', tile: [2, 4], pt: [2.0, 4.05], front: false },
      { act: 'coffee', tile: [3, 4], pt: [3.1, 4.05], front: false },
    ],
  }),
  place('ramen-stall', [4, 4], 36, 2, {
    light: { z: 22, r: 24 },
    spots: [
      { act: 'snack', tile: [1, 4], pt: [0.9, 4.05], front: false, stool: 1 },
      { act: 'snack', tile: [2, 4], pt: [2.0, 4.05], front: false, stool: 1 },
      { act: 'snack', tile: [3, 4], pt: [3.1, 4.05], front: false, stool: 1 },
    ],
  }),
  place('night-market', [7, 6], 42, 2, {
    max: 1,
    maxBy: { xs: 1, s: 1, l: 2 },
    light: { z: 26, r: 34 },
    spots: [
      { act: 'snack', tile: [1, 6], pt: [1.2, 6.05], front: false },
      { act: 'table', tile: [3, 6], pt: [3.2, 6.05], front: false },
      { act: 'snack', tile: [5, 6], pt: [5.2, 6.05], front: false },
      { act: 'table', tile: [6, 6], pt: [6.2, 6.05], front: false },
    ],
  }),
  place('onsen-ryokan', [6, 6], 44, 2, {
    max: 1,
    maxBy: { xs: 1, s: 1, l: 2 },
    light: { z: 18, r: 30 },
    spots: [
      { act: 'bath', tile: [1, 6], pt: [1.5, 6.05], front: false },
      { act: 'bench', tile: [3, 6], pt: [3.0, 6.05], front: true, stool: 1 },
      { act: 'bench', tile: [5, 6], pt: [4.8, 6.05], front: true, stool: 1 },
    ],
  }),
  place('resort-pool', [7, 6], 38, 2, {
    max: 1,
    maxBy: { xs: 1, s: 1, l: 2 },
    light: { z: 16, r: 34 },
    spots: [
      { act: 'bath', tile: [1, 6], pt: [1.5, 6.05], front: false },
      { act: 'bath', tile: [3, 6], pt: [3.2, 6.05], front: false },
      { act: 'bench', tile: [5, 6], pt: [5.2, 6.05], front: true, stool: 1 },
      { act: 'bench', tile: [6, 6], pt: [6.2, 6.05], front: true, stool: 1 },
    ],
  }),
  place('amphitheater', [6, 6], 42, 2, {
    max: 1,
    maxBy: { xs: 1, s: 1, l: 2 },
    light: { z: 24, r: 34 },
    spots: [
      { act: 'music', tile: [1, 6], pt: [1.3, 6.05], front: false },
      { act: 'bench', tile: [2, 6], pt: [2.5, 6.05], front: false, stool: 1 },
      { act: 'bench', tile: [4, 6], pt: [4.0, 6.05], front: false, stool: 1 },
      { act: 'bench', tile: [5, 6], pt: [5.2, 6.05], front: false, stool: 1 },
    ],
  }),
  place('pagoda-complex', [6, 7], 54, 1, {
    max: 1,
    maxBy: { xs: 1, s: 1, l: 2 },
    light: { z: 16, r: 30 },
    spots: [
      { act: 'bench', tile: [2, 7], pt: [2.0, 7.05], front: false },
      { act: 'bench', tile: [3, 7], pt: [3.0, 7.05], front: false },
      { act: 'bench', tile: [4, 7], pt: [4.0, 7.05], front: false },
    ],
  }),
  place('tennis-court', [8, 5], 36, 2, {
    max: 1,
    maxBy: { xs: 1, s: 1, l: 2 },
    light: { z: 32, r: 36 },
    spots: [
      { act: 'tinker', tile: [1, 5], pt: [1.5, 5.05], front: false },
      { act: 'bench', tile: [3, 5], pt: [3.2, 5.05], front: false, stool: 1 },
      { act: 'bench', tile: [5, 5], pt: [5.0, 5.05], front: false, stool: 1 },
      { act: 'tinker', tile: [6, 5], pt: [6.5, 5.05], front: false },
    ],
  }),
  place('ferris-fair', [7, 7], 64, 1, {
    max: 1,
    maxBy: { xs: 1, s: 1, l: 2 },
    light: { z: 36, r: 40 },
    spots: [
      { act: 'snack', tile: [1, 7], pt: [1.3, 7.05], front: false },
      { act: 'bench', tile: [3, 7], pt: [3.0, 7.05], front: false },
      { act: 'bench', tile: [4, 7], pt: [4.2, 7.05], front: false },
      { act: 'snack', tile: [5, 7], pt: [5.6, 7.05], front: false },
    ],
  }),
  place('observatory', [6, 6], 54, 1, {
    max: 1,
    maxBy: { xs: 1, s: 1, l: 2 },
    light: { z: 22, r: 28 },
    spots: [
      { act: 'tinker', tile: [2, 6], pt: [2.2, 6.05], front: false },
      { act: 'bench', tile: [3, 6], pt: [3.0, 6.05], front: false },
      { act: 'tinker', tile: [4, 6], pt: [4.0, 6.05], front: false },
    ],
  }),
];
