// Shinden-zukuri (寝殿造) Estate Collection (33 items):
// 20 indoor & wall items, 10 garden items, and 3 Mega Places.
import { item } from './catalog-item.js';

const office = o => item({ group: 'office', ground: 'floor', movable: true, ...o });
const slug = id => id.replace(/\./g, '-');
const r4 = (id, h, extra = {}) =>
  office({ id, rot: 4, face0: 'sw', max: 12, height: h, asset: 'office.' + slug(id), ...extra });
const r2 = (id, h, extra = {}) =>
  office({ id, rot: 2, face0: 'sw', max: 12, height: h, asset: 'office.' + slug(id), ...extra });
const r1 = (id, h, extra = {}) =>
  office({ id, rot: 1, face0: null, max: 16, height: h, asset: 'office.' + slug(id), ...extra });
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
    asset: 'office.' + slug(id),
  });
const out = o => item({ group: 'outdoor', ground: 'grass', movable: true, ...o });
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

export const SHINDEN_OFFICE_DEFS = [
  // Group 1 — Architectural Wall Openings & Hangings (6)
  mnt('shinden.shitomido', 46, 8, 46),
  mnt('shinden.shoji-door', 44, 0, 44),
  mnt('shinden.sudare', 46, 26, 46),
  mnt('shinden.kakejiku', 46, 17, 46, [1, 1], ['#']),
  mnt('shinden.ranma', 46, 36, 46),
  mnt('shinden.lantern-wall', 40, 25, 40, [1, 1], ['#']),
  // Group 2 — Chōdo Interior Furnishings & Workstations (14)
  office({
    id: 'desk.shinden',
    rot: 4,
    face0: 'sw',
    flip: 'kit',
    max: 32,
    maxBy: { xs: 8, s: 16, l: 38 },
    size: [2, 2],
    mask: ['##', 'ss'],
    ground: 'both',
    height: 22,
    limit: 'desk',
    surface: { z: 12, slots: [[1.15, 0]] },
    seats: [{ tile: [0, 1], pt: [1, 1.45] }],
    light: { z: 12, r: 14 },
    label: 'desk',
    asset: 'office.desk-shinden',
  }),
  r2('shinden.koran-veranda', 16, {
    flip: 'kit',
    size: [3, 1],
    mask: ['###'],
    block: 'none',
    max: 24,
  }),
  r4('shinden.fuzukue-desk', 15, {
    size: [2, 2],
    mask: ['##', '##'],
    light: { z: 12, r: 10 },
    spots: [{ act: 'meeting', tile: [1, 2], pt: [1.0, 2.05], front: false }],
  }),
  office({
    id: 'shinden.tatami-mat',
    rot: 1,
    face0: null,
    size: [2, 2],
    mask: ['##', '##'],
    layer: 'flat',
    block: 'none',
    height: 1,
    max: 24,
    asset: 'office.shinden-tatami-mat',
  }),
  r2('shinden.byobu-screen', 26, { size: [2, 1], mask: ['##'] }),
  r2('shinden.kicho-curtain', 26, { size: [2, 1], mask: ['##'] }),
  r2('shinden.chabudai-meet', 12, {
    size: [3, 2],
    mask: ['###', '###'],
    spots: [
      { act: 'table', tile: [1, 2], pt: [1.0, 2.05], front: false },
      { act: 'table', tile: [2, 2], pt: [2.0, 2.05], front: false },
    ],
  }),
  r1('shinden.irori-hearth', 26, {
    size: [2, 2],
    mask: ['##', '##'],
    light: { z: 8, r: 22 },
    spots: [{ act: 'bench', tile: [1, 2], pt: [1.0, 2.05], front: false }],
  }),
  r4('shinden.tansu-shelf', 34, { size: [2, 1], mask: ['##'] }),
  r4('shinden.tea-bar', 20, {
    size: [2, 1],
    mask: ['##'],
    spots: [{ act: 'coffee', tile: [1, 1], pt: [0.95, 1.06], front: false }],
  }),
  r2('shinden.chodai-bed', 32, {
    size: [2, 2],
    mask: ['##', '##'],
    spots: [{ act: 'bench', tile: [1, 2], pt: [1.0, 2.05], front: false }],
  }),
  r1('shinden.andon-lamp', 22, { light: { z: 12, r: 16 } }),
  r1('shinden.ikebana-stand', 30),
  r2('shinden.koto-stand', 10, {
    size: [2, 1],
    mask: ['##'],
    spots: [{ act: 'music', tile: [1, 1], pt: [0.95, 1.06], front: false }],
  }),
];

export const SHINDEN_GARDEN_DEFS = [
  // Group 3 — Outdoor Jōdo Garden Architecture (10)
  out({
    id: 'shinden.tachibana',
    rot: 1,
    face0: null,
    height: 30,
    limit: 'plant',
    max: 16,
    asset: 'outdoor.shinden-tachibana',
  }),
  out({
    id: 'shinden.tsuijibei-corner',
    rot: 4,
    face0: 'sw',
    flip: 'kit',
    size: [2, 2],
    mask: ['##', '##'],
    height: 30,
    max: 12,
    asset: 'outdoor.shinden-tsuijibei-corner',
  }),
  out({
    id: 'shinden.chumon-ro',
    rot: 2,
    face0: 'sw',
    flip: 'kit',
    size: [2, 3],
    mask: ['##', '##', '##'],
    block: 'none',
    height: 42,
    max: 12,
    light: { z: 26, r: 18 },
    asset: 'outdoor.shinden-chumon-ro',
  }),
  out({
    id: 'shinden.yarimizu-turn',
    rot: 4,
    face0: 'sw',
    flip: 'kit',
    size: [2, 2],
    mask: ['##', '##'],
    height: 6,
    max: 12,
    asset: 'outdoor.shinden-yarimizu-turn',
  }),
  out({
    id: 'shinden.shirasu-rock',
    rot: 2,
    face0: 'sw',
    flip: 'kit',
    layer: 'flat',
    block: 'none',
    size: [2, 2],
    mask: ['##', '##'],
    height: 12,
    max: 16,
    asset: 'outdoor.shinden-shirasu-rock',
  }),
  out({
    id: 'shinden.watadono',
    rot: 2,
    face0: 'sw',
    flip: 'kit',
    size: [3, 2],
    mask: ['###', '###'],
    block: 'none',
    height: 42,
    max: 12,
    light: { z: 26, r: 18 },
    asset: 'outdoor.shinden-watadono',
  }),
  out({
    id: 'shinden.tsuijibei',
    rot: 2,
    face0: 'sw',
    flip: 'kit',
    size: [3, 1],
    mask: ['###'],
    height: 30,
    max: 24,
    asset: 'outdoor.shinden-tsuijibei',
  }),
  out({
    id: 'shinden.taikobashi',
    rot: 2,
    face0: 'sw',
    flip: 'kit',
    size: [3, 2],
    mask: ['###', '###'],
    block: 'none',
    height: 20,
    max: 8,
    asset: 'outdoor.shinden-taikobashi',
  }),
  out({
    id: 'shinden.yarimizu',
    rot: 2,
    face0: 'sw',
    flip: 'kit',
    size: [3, 2],
    mask: ['###', '###'],
    height: 6,
    max: 16,
    asset: 'outdoor.shinden-yarimizu',
  }),
  out({
    id: 'shinden.karesansui',
    rot: 1,
    face0: null,
    size: [3, 3],
    mask: ['###', '###', '###'],
    layer: 'flat',
    block: 'none',
    height: 1,
    max: 12,
    asset: 'outdoor.shinden-karesansui',
  }),
];

export const SHINDEN_PLACE_DEFS = [
  // Group 4 — Mega Shinden-zukuri Places (3)
  place('tsuridono', [6, 6], 5, 56, 2, {
    max: 1,
    maxBy: { xs: 1, s: 1, l: 2 },
    light: { z: 30, r: 34 },
    spots: [
      { act: 'fish', tile: [1, 5], pt: [1.5, 5.2], front: false },
      { act: 'bench', tile: [3, 5], pt: [3.0, 5.2], front: false },
      { act: 'fish', tile: [4, 5], pt: [4.5, 5.2], front: false },
    ],
  }),
  place('chumon-gate', [7, 5], 4, 62, 2, {
    max: 1,
    maxBy: { xs: 1, s: 1, l: 2 },
    light: { z: 18, r: 32 },
    spots: [
      { act: 'bench', tile: [2, 4], pt: [2.5, 4.2], front: false },
      { act: 'bench', tile: [4, 4], pt: [4.5, 4.2], front: false },
    ],
  }),
  place('shinden-pavilion', [8, 7], 5, 68, 2, {
    max: 1,
    maxBy: { xs: 1, s: 1, l: 2 },
    light: { z: 32, r: 40 },
    spots: [
      { act: 'coffee', tile: [2, 6], pt: [2.2, 6.2], front: false },
      { act: 'bench', tile: [3, 6], pt: [3.5, 6.2], front: false },
      { act: 'music', tile: [4, 6], pt: [4.6, 6.2], front: false },
      { act: 'bench', tile: [6, 6], pt: [5.8, 6.2], front: false },
    ],
  }),
];
