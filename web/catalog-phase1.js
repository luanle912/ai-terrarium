// Phase 1 (50) placeable definitions (Tech Lab, Cafe/Bistro, Home/Kitchen accents), spread into OFFICE_DEFS.
import { item } from './catalog-item.js';

const office = o => item({ group: 'office', ground: 'floor', movable: true, ...o });
const r4 = (id, h, extra = {}) =>
  office({ id, rot: 4, face0: 'sw', flip: 'kit', max: 12, height: h, asset: 'office.' + id, ...extra });
const r2 = (id, h, extra = {}) =>
  office({ id, rot: 2, face0: 'sw', flip: 'kit', max: 12, height: h, asset: 'office.' + id, ...extra });
const r1 = (id, h, extra = {}) =>
  office({ id, rot: 1, face0: null, max: 16, height: h, asset: 'office.' + id, ...extra });
const top = (id, h, extra = {}) =>
  r1(id, h, { layer: 'top', block: 'none', max: 20, ...extra });
const flat = (id, size, extra = {}) =>
  office({
    id,
    rot: size[0] === size[1] ? 1 : 2,
    face0: size[0] === size[1] ? null : 'sw',
    flip: size[0] === size[1] ? 'none' : 'kit',
    size,
    mask: Array.from({ length: size[1] }, () => '#'.repeat(size[0])),
    layer: 'flat',
    block: 'none',
    height: 1,
    max: 12,
    asset: 'office.' + id,
    ...extra,
  });
const mnt = (id, h, m0, m1, size = [2, 1], mask = ['##']) =>
  office({
    id,
    rot: 1,
    face0: null,
    flip: 'kit',
    max: 12,
    size,
    mask,
    layer: 'mount',
    block: 'none',
    height: h,
    mount: [m0, m1],
    asset: 'office.' + id,
  });

export const PHASE1_DEFS = [
  // Pack 1 — AI Tech Lab & Dev Studio (20)
  r4('standing-desk', 32, {
    size: [2, 1],
    mask: ['##'],
    light: { z: 24, r: 10 },
    spots: [{ act: 'meeting', tile: [1, 1], pt: [0.95, 1.06], front: false }],
  }),
  r4('streaming-pod', 30, {
    size: [2, 1],
    mask: ['##'],
    light: { z: 22, r: 14 },
    spots: [{ act: 'stream', tile: [1, 1], pt: [0.95, 1.06], front: false, stool: 1 }],
  }),
  r4('gpu-cluster', 44, { light: { z: 24, r: 14 } }),
  r4('printer-3d', 30, {
    spots: [{ act: 'tinker', tile: [0, 1], pt: [0.45, 1.06], front: false }],
  }),
  r4('soldering-bench', 28, {
    size: [2, 1],
    mask: ['##'],
    light: { z: 22, r: 10 },
    spots: [{ act: 'tinker', tile: [1, 1], pt: [0.95, 1.06], front: false }],
  }),
  r4('robot-arm', 26),
  r4('phone-booth', 44, {
    light: { z: 36, r: 10 },
    spots: [{ act: 'call', tile: [0, 1], pt: [0.45, 1.06], front: false }],
  }),
  r4('podcast-desk', 28, {
    size: [2, 1],
    mask: ['##'],
    spots: [{ act: 'podcast', tile: [1, 1], pt: [0.95, 1.06], front: false, stool: 1 }],
  }),
  r4('vr-stand', 26, {
    light: { z: 22, r: 8 },
    spots: [{ act: 'vr', tile: [0, 1], pt: [0.45, 1.06], front: false }],
  }),
  r4('ups-battery', 26),
  mnt('kanban-board', 46, 22, 46),
  mnt('acoustic-panel', 46, 12, 46),
  mnt('neon-code', 42, 28, 42),
  mnt('status-wall', 46, 22, 46),
  top('mech-kb-case', 6, { rot: 2, face0: 'sw', flip: 'kit' }),
  top('desk-organizer', 8),
  top('rubber-duck', 8),
  top('mini-succulent', 8),
  r1('ring-light', 36, { light: { z: 30, r: 14 } }),
  flat('cable-mat', [2, 2]),
  // Pack 2 — Cozy Cafe, Bakery & Bistro (20)
  r4('pastry-case', 24, {
    size: [2, 1],
    mask: ['##'],
    light: { z: 16, r: 12 },
    spots: [{ act: 'snack', tile: [1, 1], pt: [0.95, 1.06], front: false }],
  }),
  r4('boba-counter', 26, {
    size: [2, 1],
    mask: ['##'],
    spots: [{ act: 'coffee', tile: [1, 1], pt: [0.95, 1.06], front: false }],
  }),
  r4('icecream-cart', 28, {
    ground: 'both',
    size: [2, 1],
    mask: ['##'],
    spots: [{ act: 'snack', tile: [1, 1], pt: [0.95, 1.06], front: false }],
  }),
  r4('popcorn-cart', 26, { ground: 'both' }),
  r4('jukebox', 34, {
    light: { z: 22, r: 14 },
    spots: [{ act: 'music', tile: [0, 1], pt: [0.45, 1.06], front: false }],
  }),
  r1('bistro-table', 16, {
    ground: 'both',
    spots: [{ act: 'table', tile: [0, 1], pt: [0.45, 1.06], front: false, stool: 1 }],
  }),
  r1('patio-umbrella-table', 28, {
    ground: 'grass',
    size: [2, 2],
    mask: ['##', '##'],
    spots: [{ act: 'table', tile: [0, 2], pt: [0.7, 2.05], front: false, stool: 1 }],
  }),
  r4('bread-rack', 28),
  r1('coffee-barrel', 16, { ground: 'both' }),
  r4('menu-aframe', 18, { ground: 'both' }),
  mnt('chalkboard-menu', 46, 24, 46),
  mnt('cafe-awning', 48, 42, 48),
  r2('cafe-arch-lights', 36, { ground: 'grass', size: [2, 1], mask: ['##'], light: { z: 32, r: 16 } }),
  top('cake-stand', 8),
  top('pourover-set', 8),
  top('waffle-maker', 6),
  top('pos-register', 10),
  r2('copper-pots', 48, { size: [2, 1], mask: ['##'], layer: 'ceiling', block: 'none' }),
  flat('cafe-doormat', [1, 1]),
  r4('espresso-bench', 16, {
    ground: 'both',
    size: [2, 1],
    mask: ['##'],
    spots: [{ act: 'bench', tile: [1, 1], pt: [0.95, 0.96], front: true, stool: 1 }],
  }),
  // Pack 3–4 — High-Impact Home/Kitchen Accents (10)
  flat('persian-rug', [3, 2]),
  flat('braided-rug', [2, 2]),
  mnt('wall-tapestry', 44, 20, 44),
  mnt('window-curtains', 50, 14, 50),
  mnt('wall-sconce', 40, 28, 40, [1, 1], ['#']),
  top('globe-stand', 12),
  top('aroma-diffuser', 10),
  r1('hanging-pothos', 56, { layer: 'ceiling', block: 'none' }),
  top('rice-cooker', 10),
  top('fruit-bowl', 8),
];
