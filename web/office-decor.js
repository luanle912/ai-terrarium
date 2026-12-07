// Office Decor — detailed furniture rendering from design system

import './decor-wall.js';
import './decor-furniture.js';
import './decor-room.js';
import './decor-enhance.js';
import './decor-office-pro.js';
import './decor-home.js';
import './decor-lounge-pro.js';
import './decor-garden.js';
import './decor-tech-lab.js';
import './decor-cafe-bistro.js';
import './decor-home-accents.js';
import './decor-outdoor-flora.js';
import './decor-outdoor-arch.js';
import './decor-places-food.js';
import './decor-places-street.js';
import './decor-places-leisure.js';
import './decor-places-civic.js';
import './decor-places-mega.js';
import './decor-shinden-wall.js';
import './decor-shinden-indoor.js';
import './decor-shinden-garden.js';
import './decor-shinden-places.js';
import { BH, BW, boardSurface, drawUsageBoard, fmtReset } from './decor-boards.js';
import { F, dyOf, kit, makeKit, mix, mount, shade, skewRect, surf, text3, wallPen } from './decor-kit.js';
import { PAINTING_STYLES, clockDraw, doorDraw, exitDraw, paintingDraw, posterDraw, windowDraw } from './decor-wall.js';
import { ItemPaint } from './item-paint.js';
import { Catalog } from './catalog.js';
import { Rot } from './rot.js';
import { DeskSprite } from './desk-sprite.js';
import { SEAT, deskRot, deskX, deskY } from './desk-at.js';
export function SCREEN(K, t, mode) {
  const f = (x0, x1, z0, z1, c) => K.faceL(x0, x1, 0.22, z0, z1, c);
  const bg =
    {
      code: '#0d2233',
      read: '#e9eef6',
      term: '#06120b',
      think: '#0d2233',
      perm: '#0d2233',
      error: '#3a0f12',
      done: '#0f2a1a',
      off: '#08090d',
    }[mode] || '#0d2233';
  f(0.57, 1.43, 17.2, 30, bg);
  const ph = Math.floor(t * 4);
  const code = dim => {
    for (let k = 0; k < 5; k++) {
      const ind = ((ph + k) % 3) * 0.06,
        w = 0.14 + ((ph * 3 + k * 5) % 5) * 0.07;
      f(
        0.62 + ind,
        0.62 + ind + w,
        27.6 - k * 2.2,
        28.4 - k * 2.2,
        dim ? '#2a3a55' : ['#ff79c6', '#8be9fd', '#f1fa8c', '#50fa7b', '#bd93f9'][(k + ph) % 5],
      );
    }
  };
  if (mode === 'code') {
    code();
    if (Math.floor(t * 2) % 2) f(1.2, 1.25, 18.5, 20, '#e6e9ef');
  } else if (mode === 'read') {
    const sc = Math.floor(t * 1.5) % 3;
    for (let k = 0; k < 6; k++) {
      const w = [0.6, 0.45, 0.66, 0.3, 0.55, 0.4][(k + sc) % 6];
      f(0.62, 0.62 + w, 28.2 - k * 1.8, 28.8 - k * 1.8, k === 2 ? '#f5b83d' : '#8b93a7');
    }
    f(1.36, 1.4, 18, 29, '#c9d3e3');
    f(1.36, 1.4, 27 - sc * 2.5, 29 - sc * 2.5, '#5d6578');
  } else if (mode === 'term') {
    const sc = Math.floor(t * 3) % 4;
    for (let k = 0; k < 4; k++) {
      const w = [0.35, 0.55, 0.25, 0.45][(k + sc) % 4];
      f(0.62, 0.62 + w, 28.2 - k * 2, 28.8 - k * 2, '#50fa7b');
    }
    f(0.62, 0.68, 19.6, 20.6, '#ffd166');
    if (Math.floor(t * 2) % 2) f(0.72, 0.77, 19.6, 20.6, '#e6e9ef');
  } else if (mode === 'think') {
    code(true);
    for (let k = 0; k < 3; k++)
      f(0.88 + k * 0.1, 0.94 + k * 0.1, 22.6, 23.8, k === Math.floor(t * 3) % 3 ? '#ffffff' : '#3a4a66');
  } else if (mode === 'perm') {
    code(true);
    const b = Math.floor(t * 3) % 2;
    f(0.7, 1.3, 19.4, 27.4, b ? '#f5a524' : '#c98510');
    f(0.74, 1.26, 20, 26.8, '#1a1405');
    f(0.97, 1.03, 23.4, 26, '#f5a524');
    f(0.97, 1.03, 22.2, 23, '#f5a524');
    f(0.78, 0.96, 20.4, 21.4, '#46a758');
    f(1.04, 1.22, 20.4, 21.4, '#5d6578');
  } else if (mode === 'error') {
    for (let k = 0; k < 5; k++) {
      f(0.86 + k * 0.06, 0.92 + k * 0.06, 26.4 - k * 1.6, 27.6 - k * 1.6, '#ffffff');
      f(1.1 - k * 0.06, 1.16 - k * 0.06, 26.4 - k * 1.6, 27.6 - k * 1.6, '#ffffff');
    }
    if (Math.floor(t * 4) % 2) f(0.57, 1.43, 29.2, 30, '#ff5a5f');
  } else if (mode === 'done') {
    [
      [0.8, 22.6],
      [0.86, 21.2],
      [0.92, 19.8],
      [0.98, 21.2],
      [1.04, 22.6],
      [1.1, 24],
      [1.16, 25.4],
      [1.22, 26.8],
    ].forEach(([x, z]) => f(x, x + 0.07, z, z + 1.4, '#ffffff'));
  } else if (mode === 'off') {
    f(1.34, 1.38, 18, 18.8, Math.floor(t) % 2 ? '#e5484d' : '#3a1416');
  }
}
const ITEMS = [
  { key: 'desk', name: 'Bàn làm việc', fn: F.desk },
  { key: 'chair', name: 'Ghế xoay lưới', fn: F.chair },
  { key: 'chairBase', name: 'Ghế (chân+đệm)', fn: F.chairBase },
  { key: 'backrest', name: 'Tựa lưng ghế', fn: F.backrest },
  { key: 'bookshelf', name: 'Kệ sách', fn: F.bookshelf, wall: 'back' },
  { key: 'coffee', name: 'Quầy cà phê', fn: F.coffee, wall: 'back' },
  { key: 'fridge', name: 'Tủ lạnh', fn: F.fridge, wall: 'back' },
  { key: 'cooler', name: 'Cây nước', fn: F.cooler, wall: 'back' },
  { key: 'vending', name: 'Máy bán snack', fn: F.vending, wall: 'back' },
  { key: 'table', name: 'Bàn tròn pantry', fn: F.table },
  { key: 'partition', name: 'Vách kính', fn: F.partition },
  { key: 'plants', name: 'Cây xanh', fn: F.plants },
  { key: 'window', name: 'Cửa sổ', fn: F.window, wall: 'back' },
  { key: 'walldecor', name: 'Đồ treo tường', fn: F.walldecor, wall: 'back' },
  { key: 'door', name: 'Cửa ra vào', fn: F.door, wall: 'left' },
  { key: 'rug', name: 'Thảm', fn: F.rug },
  { key: 'bedSingle', name: 'Giường đơn', fn: F.bedSingle },
  { key: 'bedBunk', name: 'Giường 2 tầng', fn: F.bedBunk },
  { key: 'wardrobe', name: 'Tủ quần áo', fn: F.wardrobe },
  { key: 'aircon', name: 'Máy lạnh', fn: F.aircon, wall: 'back' },
  { key: 'standingFan', name: 'Quạt đứng', fn: F.standingFan },
  { key: 'painting', name: 'Tranh treo tường', fn: F.painting, wall: 'back' },
  { key: 'nightstand', name: 'Tab đầu giường', fn: F.nightstand },
  { key: 'rugSmall', name: 'Thảm nhỏ', fn: F.rugSmall },
  { key: 'sideboard', name: 'Kệ tủ thấp', fn: F.sideboard },
  { key: 'roomDivider', name: 'Bình phong gỗ', fn: F.roomDivider },
  { key: 'wallShelf', name: 'Kệ treo tường', fn: F.wallShelf, wall: 'back' },
  { key: 'ceilingFan', name: 'Quạt trần', fn: F.ceilingFan },
  { key: 'fence', name: 'Hàng rào gỗ', fn: F.fence },
  { key: 'bathroom', name: 'Phòng tắm gia đình', fn: F.bathroom },
  { key: 'meetingTable', name: 'Bàn họp dài', fn: F.meetingTable },
  { key: 'whiteboardStand', name: 'Bảng trắng di động', fn: F.whiteboardStand },
  { key: 'printer', name: 'Máy in văn phòng', fn: F.printer },
  { key: 'serverRack', name: 'Tủ Server', fn: F.serverRack },
  { key: 'filingCabinet', name: 'Tủ hồ sơ', fn: F.filingCabinet },
  { key: 'trashBin', name: 'Thùng rác', fn: F.trashBin },
  { key: 'coatRack', name: 'Cây treo áo', fn: F.coatRack },
  { key: 'beanbag', name: 'Ghế lười', fn: F.beanbag },
  { key: 'receptionDesk', name: 'Quầy lễ tân', fn: F.receptionDesk },
  { key: 'wallTv', name: 'TV treo tường', fn: F.wallTv, wall: 'back' },
  { key: 'bedDouble', name: 'Giường đôi', fn: F.bedDouble },
  { key: 'vanityTable', name: 'Bàn trang điểm', fn: F.vanityTable },
  { key: 'tvStand', name: 'Kệ Tivi', fn: F.tvStand },
  { key: 'washingMachine', name: 'Máy giặt', fn: F.washingMachine },
  { key: 'diningTableHome', name: 'Bàn ăn gia đình', fn: F.diningTableHome },
  { key: 'shoeCabinet', name: 'Tủ giày', fn: F.shoeCabinet },
  { key: 'clothesRack', name: 'Giá treo đồ', fn: F.clothesRack },
  { key: 'fireplace', name: 'Lò sưởi', fn: F.fireplace },
  { key: 'piano', name: 'Đàn Piano', fn: F.piano },
  { key: 'aquarium', name: 'Bể cá cảnh', fn: F.aquarium },
  { key: 'stove', name: 'Bếp nấu', fn: F.stove },
  { key: 'toasterKettle', name: 'Máy nướng & Ấm', fn: F.toasterKettle },
  { key: 'poolTable', name: 'Bàn Bi-a', fn: F.poolTable },
  { key: 'barShelf', name: 'Kệ quầy bar', fn: F.barShelf, wall: 'back' },
  { key: 'drinkVending', name: 'Máy bán nước', fn: F.drinkVending },
  { key: 'sofaL', name: 'Sofa chữ L', fn: F.sofaL },
  { key: 'waterDispenserHome', name: 'Bình lọc nước', fn: F.waterDispenserHome },
  { key: 'speakerTower', name: 'Loa cây', fn: F.speakerTower },
  { key: 'plantMonstera', name: 'Cây Monstera', fn: F.plantMonstera },
  { key: 'plantCactus', name: 'Cây Xương rồng', fn: F.plantCactus },
  { key: 'plantBamboo', name: 'Cây Tre cảnh', fn: F.plantBamboo },
  { key: 'plantBonsai', name: 'Chậu Bonsai', fn: F.plantBonsai },
  { key: 'treeSakura', name: 'Cây Anh đào', fn: F.treeSakura },
  { key: 'treePalm', name: 'Cây Dừa', fn: F.treePalm },
  { key: 'flowerBed', name: 'Luống hoa', fn: F.flowerBed },
  { key: 'woodenBridge', name: 'Cầu gỗ', fn: F.woodenBridge },
  { key: 'fountain', name: 'Đài phun nước', fn: F.fountain },
  { key: 'swing', name: 'Xích đu gỗ', fn: F.swing },
  { key: 'loungerUmbrella', name: 'Ghế tắm nắng', fn: F.loungerUmbrella },
  { key: 'bbqGrill', name: 'Bếp nướng BBQ', fn: F.bbqGrill },
  { key: 'mailbox', name: 'Hộp thư gỗ', fn: F.mailbox },
  { key: 'stoneLantern', name: 'Đèn lồng đá', fn: F.stoneLantern },
  { key: 'well', name: 'Giếng nước', fn: F.well },
  { key: 'bicycle', name: 'Xe đạp', fn: F.bicycle },
];
const SCREEN_MAP = {
  working: 'code',
  error: 'error',
  permission: 'perm',
  done: 'done',
  thinking: 'think',
  idle: 'off',
  waiting: 'term',
  talking: 'code',
  reading: 'read',
};
const NO_C = [];
// lit (0..1, web/prop-use.js): how far the desk is "on"; it eases up as the owner sits down and down as they leave.
// d.c: the desk item's colour indices (its wood, its chair's fabric; absent: today's). still: the frame draws its
// still parts from images (the large island's, web/draw-sprite.js; the frame's desks only, never a thumbnail).
// 4-dir rotation (r = 0..3): for r=0,3 (!Rot.isBack), draw desk -> chair -> sitter (back) -> backrest; for r=1,2
// (Rot.isBack), draw backrest -> chairBase -> sitter (drawSeatedFront) -> desk + monitor back housing. The furniture is
// never mirrored (spec §1). The sitter seen from behind types to the right (drawFigure: NE, the desk's r 0 look); at
// r 3 they look NW, so they alone are drawn mirrored round their own column (sitterCol), as the old flipped desk drew
// its sitter (a legacy f: 1 desk is r 3). The seated front pose (r 1, 2) types straight ahead with both hands: as
// it is.
function chairOrigin(d, push, r) {
  if (r === 1) return [d.gx + (1 - push[1]), d.gy + push[0]];
  if (r === 2) return [d.gx + (1 - push[0]), d.gy + (1 - push[1])];
  if (r === 3) return [d.gx + push[1], d.gy + (1 - push[0])];
  return [d.gx + push[0], d.gy + push[1]];
}
// The screen column the sitter at desk d is mirrored round (their seat's, rounded as drawPerson's), or NaN: none.
// (worked out once per desk, projection and turn, kept on the desk: nothing made a frame)
function sitterCol(d, PF, r) {
  if (r !== 3) return NaN;
  if (d.mxP !== PF || d.mxR !== r) {
    d.mx = Math.round(PF(deskX(d, SEAT[0], SEAT[1]), deskY(d, SEAT[0], SEAT[1]))[0]);
    d.mxP = PF;
    d.mxR = r;
  }
  return d.mx;
}
function deskWorkstation(ctx, PF, d, owner, t, drawPersonFn, lit, still = false) {
  const seated = owner && owner.seated && !owner.sleeping;
  const empty = !seated;
  const push = empty ? [0.62, 1.05] : [0.52, 1.05];
  const z0 = d.gx + d.gy;
  const r = deskRot(d);
  let scr = 'off';
  if (seated) {
    scr = SCREEN_MAP[owner.status] || 'code';
    if (owner.status === 'working' && owner.tool && owner.tool[0] === 'Bash') scr = 'term';
  }
  const items = [];
  items.push({
    z: z0 + 1.5,
    f: () => {
      const c = d.c || NO_C,
        o = { screen: scr, noMug: scr === 'term', lit, wood: c[0] || 0 },
        fab = c[1] || 0;
      const mx = empty ? NaN : sitterCol(d, PF, r);
      if (still) return DeskSprite.draw(ctx, PF, d, t, o, empty, push, fab, drawPersonFn, mx);
      // (kit() is one kit per canvas, moved to each origin: each part takes it at its own origin just before it
      // draws, never one made earlier, as a later kit() or the sitter's painter moves it)
      // (the chair kit taken without spreading its point: a desk facing away takes it twice, empty or not, and a
      // spread makes its own list a call, spec §5)
      const [cx, cy] = chairOrigin(d, push, r),
        DK = () => kit(ctx, ...PF(d.gx, d.gy)),
        CK = () => {
          const p = PF(cx, cy);
          return kit(ctx, p[0], p[1]);
        };
      if (Rot.isBack(r, 'sw')) {
        F.backrest(CK(), t, fab, r);
        F.chairBase(CK(), t, fab, r);
        if (!empty) DeskSprite.sitter(ctx, drawPersonFn, mx);
        F.desk(DK(), t, o, r);
      } else {
        F.desk(DK(), t, o, r);
        F.chair(CK(), t, fab, r);
        if (!empty) {
          DeskSprite.sitter(ctx, drawPersonFn, mx);
          F.backrest(CK(), t, fab, r);
        }
      }
    },
  });
  return items;
}
// The catalogue's painter (web/item-paint.js): an empty workstation, the desk with its chair pushed in, at the origin,
// in the item's colours (inst.c) and rotation (inst.r / inst.flip).
ItemPaint.register('desk', (K, inst, t) => {
  const r = ItemPaint.rotOf(inst, Catalog.get('desk'));
  deskWorkstation(K.ctx, K.PG, { gx: 0, gy: 0, c: inst.c, r }, null, t, null, inst.lit || 0).forEach(it => it.f());
});
export const OfficeDecor = {
  ITEMS,
  F,
  kit,
  makeKit,
  SCREEN,
  SCREEN_MAP,
  deskWorkstation,
  drawUsageBoard,
  boardSurface,
  BW,
  BH,
  fmtReset,
  mount,
  skewRect,
  wallPen,
  text3,
  surf,
  shade,
  mix,
  windowDraw,
  clockDraw,
  exitDraw,
  posterDraw,
  paintingDraw,
  PAINTING_STYLES,
  doorDraw,
  dyOf,
};
