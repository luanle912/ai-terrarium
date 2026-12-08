// Places Wave 1 v2 (10) architectural destination landmarks scaled to 21z standing Agent (5x5 up to 10x7 & 9x9).
// Front patio/courtyard/sideline rows use walkable 's' cells so Agents walk directly inside each Place to interact.
import { item } from './catalog-item.js';

const zoned = (w, solidH, walkH) => [
  ...Array.from({ length: solidH }, () => '#'.repeat(w)),
  ...Array.from({ length: walkH }, () => 's'.repeat(w)),
];
const place = (slug, size, solidH, height, rot, extra = {}) =>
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
    mask: zoned(size[0], solidH, size[1] - solidH),
    height,
    max: 2,
    maxBy: { xs: 1, s: 1, l: 3 },
    asset: 'outdoor.place-' + slug,
    ...extra,
  });

export const PLACES_W1_DEFS = [
  place('coffee-kiosk', [5, 5], 3, 48, 2, {
    light: { z: 28, r: 30 },
    spots: [
      { act: 'coffee', tile: [1, 4], pt: [1.0, 4.1], front: false, stool: 1 },
      { act: 'coffee', tile: [2, 4], pt: [2.5, 4.15], front: false, stool: 1 },
      { act: 'coffee', tile: [4, 4], pt: [4.0, 4.05], front: false, stool: 1 },
    ],
  }),
  place('ramen-stall', [5, 5], 3, 48, 2, {
    light: { z: 28, r: 30 },
    spots: [
      { act: 'snack', tile: [1, 3], pt: [1.0, 3.6], front: false, stool: 1 },
      { act: 'snack', tile: [2, 3], pt: [2.0, 3.6], front: false, stool: 1 },
      { act: 'snack', tile: [3, 3], pt: [3.0, 3.6], front: false, stool: 1 },
      { act: 'snack', tile: [4, 3], pt: [4.0, 3.6], front: false, stool: 1 },
    ],
  }),
  place('night-market', [9, 8], 7, 54, 2, {
    max: 1,
    maxBy: { xs: 1, s: 1, l: 2 },
    light: { z: 34, r: 44 },
    spots: [
      { act: 'snack', tile: [1, 7], pt: [1.5, 7.2], front: false },
      { act: 'table', tile: [3, 7], pt: [3.5, 7.2], front: false },
      { act: 'snack', tile: [5, 7], pt: [5.5, 7.2], front: false },
      { act: 'table', tile: [7, 7], pt: [7.5, 7.2], front: false },
    ],
  }),
  place('onsen-ryokan', [8, 8], 7, 58, 2, {
    max: 1,
    maxBy: { xs: 1, s: 1, l: 2 },
    light: { z: 24, r: 38 },
    spots: [
      { act: 'bath', tile: [2, 7], pt: [2.2, 7.15], front: false },
      { act: 'bench', tile: [4, 7], pt: [4.0, 7.15], front: true, stool: 1 },
      { act: 'bench', tile: [6, 7], pt: [6.0, 7.15], front: true, stool: 1 },
    ],
  }),
  place('resort-pool', [9, 8], 7, 52, 2, {
    max: 1,
    maxBy: { xs: 1, s: 1, l: 2 },
    light: { z: 22, r: 42 },
    spots: [
      { act: 'bath', tile: [2, 7], pt: [2.2, 7.15], front: false },
      { act: 'bath', tile: [4, 7], pt: [4.2, 7.15], front: false },
      { act: 'bench', tile: [6, 7], pt: [6.4, 7.15], front: true, stool: 1 },
      { act: 'bench', tile: [8, 7], pt: [7.8, 7.15], front: true, stool: 1 },
    ],
  }),
  place('amphitheater', [8, 8], 6, 56, 2, {
    max: 1,
    maxBy: { xs: 1, s: 1, l: 2 },
    light: { z: 32, r: 44 },
    spots: [
      { act: 'music', tile: [1, 7], pt: [1.4, 7.3], front: false },
      { act: 'bench', tile: [3, 7], pt: [3.1, 7.35], front: false, stool: 1 },
      { act: 'bench', tile: [5, 7], pt: [4.9, 7.35], front: false, stool: 1 },
      { act: 'bench', tile: [6, 7], pt: [6.6, 7.3], front: false, stool: 1 },
    ],
  }),
  place('pagoda-complex', [8, 9], 8, 76, 1, {
    max: 1,
    maxBy: { xs: 1, s: 1, l: 2 },
    light: { z: 24, r: 38 },
    spots: [
      { act: 'bench', tile: [2, 8], pt: [2.5, 8.35], front: false },
      { act: 'bench', tile: [4, 8], pt: [4.0, 8.35], front: false },
      { act: 'bench', tile: [5, 8], pt: [5.5, 8.35], front: false },
    ],
  }),
  place('tennis-court', [10, 7], 6, 48, 2, {
    max: 1,
    maxBy: { xs: 1, s: 1, l: 2 },
    light: { z: 44, r: 48 },
    spots: [
      { act: 'tinker', tile: [2, 6], pt: [2.2, 6.25], front: false },
      { act: 'bench', tile: [4, 6], pt: [4.2, 6.25], front: false, stool: 1 },
      { act: 'bench', tile: [6, 6], pt: [6.2, 6.25], front: false, stool: 1 },
      { act: 'tinker', tile: [8, 6], pt: [8.0, 6.25], front: false },
    ],
  }),
  place('ferris-fair', [9, 9], 8, 88, 1, {
    max: 1,
    maxBy: { xs: 1, s: 1, l: 2 },
    light: { z: 50, r: 52 },
    spots: [
      { act: 'snack', tile: [2, 8], pt: [2.2, 8.35], front: false },
      { act: 'bench', tile: [4, 8], pt: [4.0, 8.35], front: false },
      { act: 'bench', tile: [5, 8], pt: [5.2, 8.35], front: false },
      { act: 'snack', tile: [7, 8], pt: [7.0, 8.35], front: false },
    ],
  }),
  place('observatory', [8, 8], 7, 74, 1, {
    max: 1,
    maxBy: { xs: 1, s: 1, l: 2 },
    light: { z: 28, r: 36 },
    spots: [
      { act: 'tinker', tile: [2, 7], pt: [2.2, 7.35], front: false },
      { act: 'bench', tile: [4, 7], pt: [4.0, 7.35], front: false },
      { act: 'tinker', tile: [6, 7], pt: [6.0, 7.35], front: false },
    ],
  }),
];
