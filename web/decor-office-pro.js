// Office & Tech Studio assets (10): meeting table, whiteboard stand, printer, server rack, filing cabinet,
// trash bin, coat rack, beanbag, reception desk and wall TV — detailed to match decor-furniture.js.
import { F, shade } from './decor-kit.js';
import { turn } from './decor-room.js';
import { ItemPaint } from './item-paint.js';
import { Catalog } from './catalog.js';
import { Light } from './light.js';

export function miniChair(R, x, y, fab = '#5b6b94', backSide = 'n') {
  R.box(x + 0.14, y + 0.14, 0.08, 0.08, 0, 4, '#4a5066');
  R.box(x + 0.04, y + 0.04, 0.28, 0.28, 4, 6.2, fab, shade(fab, -18), shade(fab, -32));
  if (backSide === 'n') R.box(x + 0.04, y + 0.02, 0.28, 0.06, 6.2, 13.5, shade(fab, 8));
  else if (backSide === 's') R.box(x + 0.04, y + 0.28, 0.28, 0.06, 6.2, 13.5, shade(fab, 8));
  else if (backSide === 'w') R.box(x + 0.02, y + 0.04, 0.06, 0.28, 6.2, 13.5, shade(fab, 8));
  else R.box(x + 0.28, y + 0.04, 0.06, 0.28, 6.2, 13.5, shade(fab, 8));
}

F.meetingTable = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 2.9, 1.8);
  const wood = '#c79a6b',
    metal = '#2d3142';
  // Back 3 chairs (with legs, seat, backrest)
  [0.4, 1.3, 2.2].forEach(cx => miniChair(R, cx, 0.02, '#5b6b94', 'n'));
  // Table legs + crossbars
  [
    [0.2, 0.38],
    [2.62, 0.38],
    [0.2, 1.34],
    [2.62, 1.34],
  ].forEach(([x, y]) => R.box(x, y, 0.08, 0.08, 0, 10, metal));
  R.box(0.24, 0.84, 2.42, 0.08, 3, 4, '#4a5066');
  // Wood tabletop + beveled edge
  R.box(0.12, 0.32, 2.66, 1.16, 10, 12, wood, shade(wood, -20), shade(wood, -35));
  R.faceL(0.2, 2.7, 1.482, 10.6, 11.4, '#86603c');
  // Center power strip + open laptop + notebooks + coffee mugs
  R.box(1.12, 0.68, 0.64, 0.36, 12, 12.8, '#2b2f3c');
  R.box(1.18, 0.64, 0.52, 0.06, 12.8, 19.5, '#1a1c24');
  R.faceL(1.22, 1.66, 0.702, 13.5, 18.8, '#0d2233');
  R.faceL(1.26, 1.56, 0.704, 16.5, 17.5, '#5ef2ff');
  R.faceL(1.26, 1.48, 0.704, 14.5, 15.5, '#50fa7b');
  [0.45, 2.25].forEach((nx, i) => {
    R.box(nx, 0.52, 0.28, 0.34, 12, 12.6, '#f6f4ee');
    R.box(nx + 0.32, 0.98, 0.12, 0.12, 12, 15, i ? '#e5484d' : '#3e8ed0');
  });
  // Front 3 chairs
  [0.4, 1.3, 2.2].forEach(cx => miniChair(R, cx, 1.44, '#5b6b94', 's'));
};

F.whiteboardStand = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 0.92, 0.44);
  [0.12, 0.74].forEach(x => {
    R.box(x, 0.08, 0.06, 0.28, 0, 2, '#2d3142');
    R.box(x + 0.01, 0.19, 0.04, 0.04, 2, 35, '#64748b');
  });
  R.box(0.06, 0.18, 0.8, 0.06, 13, 14.5, '#475569');
  R.box(0.06, 0.17, 0.8, 0.08, 14.5, 36, '#94a3b8', '#78859b', '#64748b');
  R.faceL(0.1, 0.82, 0.252, 16, 34.5, '#f8fafc');
  // Chart bars + flow arrows + sticky notes + markers on tray
  R.faceL(0.16, 0.24, 0.254, 19, 25, '#3e8ed0');
  R.faceL(0.28, 0.36, 0.254, 19, 29, '#46a758');
  R.faceL(0.4, 0.48, 0.254, 19, 27, '#f5a524');
  R.faceL(0.56, 0.74, 0.254, 28, 32, '#ffd166');
  R.faceL(0.56, 0.7, 0.254, 22, 26, '#ff79c6');
  R.box(0.2, 0.24, 0.12, 0.04, 14.5, 15.5, '#e5484d');
  R.box(0.36, 0.24, 0.12, 0.04, 14.5, 15.5, '#3e8ed0');
};

F.printer = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 0.88, 0.78);
  // Stand cabinet + paper trays + scanner lid + control panel
  R.box(0.08, 0.08, 0.72, 0.6, 0, 10, '#94a3b8', '#78859b', '#64748b');
  R.faceL(0.14, 0.74, 0.682, 2, 5, '#cbd5e1');
  R.faceL(0.14, 0.74, 0.682, 6, 9, '#cbd5e1');
  R.box(0.06, 0.06, 0.76, 0.64, 10, 16.5, '#f1f5f9', '#dce3ee', '#b8c3d4');
  R.box(0.18, 0.6, 0.5, 0.14, 10.5, 12, '#334155');
  R.box(0.22, 0.62, 0.42, 0.12, 12, 12.6, '#ffffff');
  R.box(0.1, 0.1, 0.68, 0.46, 16.5, 18, '#e2e8f0');
  R.box(0.24, 0.16, 0.36, 0.18, 18, 20.5, '#ffffff');
  R.faceL(0.56, 0.74, 0.702, 13, 15.5, '#1e293b');
  const [lx, ly] = R.pt(0.68, 0.705, 14.2);
  K.rect(lx, ly, 2, 2, '#50fa7b');
};

F.serverRack = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 0.82, 0.78);
  R.box(0.08, 0.08, 0.66, 0.62, 0, 44, '#1e293b', '#141c2b', '#0f172a');
  // Top fan vent
  R.box(0.18, 0.18, 0.46, 0.42, 44, 45, '#334155');
  // Glass door frame + server blades + blinking LEDs
  R.faceL(0.12, 0.7, 0.702, 3, 42, '#0b1220');
  const ph = Math.floor(t * 4);
  for (let z = 5; z < 40; z += 5) {
    R.faceL(0.15, 0.67, 0.704, z, z + 3.8, '#2b3447');
    R.faceL(0.18, 0.38, 0.706, z + 1.2, z + 2.4, '#141c2b');
    const [bx, by] = R.pt(0.46 + ((z / 5 + ph) % 3) * 0.07, 0.708, z + 1.8);
    K.rect(bx, by, 2, 2, o.night ? '#5ef2ff' : (z + ph) % 2 ? '#50fa7b' : '#f59e0b');
  }
  if (o.night) {
    K.alpha(0.16, () => {
      const [gx, gy] = R.pt(0.4, 0.85, 10);
      K.ell(gx, gy, 14, 7, '#5ef2ff');
    });
  }
};

F.filingCabinet = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 0.78, 0.68);
  R.box(0.08, 0.08, 0.62, 0.52, 0, 32, '#8b93a7', '#717a8f', '#5d6578');
  R.box(0.06, 0.06, 0.66, 0.56, 32, 33.5, '#a3abbf', '#8b93a7', '#6d768c');
  [3, 12.5, 22].forEach(z => {
    R.faceL(0.14, 0.64, 0.602, z, z + 8, '#cbd5e1');
    R.faceL(0.32, 0.46, 0.604, z + 5, z + 6.8, '#ffffff');
    const [hx, hy] = R.pt(0.39, 0.606, z + 3);
    K.rect(hx - 2, hy, 5, 1.5, '#2d3142');
  });
};

F.trashBin = K => {
  K.cyl(0.5, 0.5, 0, 12, 0.18, '#334155', '#475569');
  K.cyl(0.5, 0.5, 11, 12.6, 0.2, '#1e293b', '#64748b');
  const [px, py] = K.P(0.5, 0.5, 12.5);
  K.rect(px - 3, py - 2, 3, 2, '#f8fafc');
  K.rect(px + 1, py - 1, 2, 2, '#e2e8f0');
};

F.coatRack = K => {
  K.cyl(0.5, 0.5, 0, 2, 0.22, '#5c3a22', '#3f2716');
  K.box(0.46, 0.46, 0.08, 0.08, 2, 41, '#8a5a3a');
  const [tx, ty] = K.P(0.5, 0.5, 37);
  K.rect(tx - 7, ty - 2, 5, 2, '#c79a6b');
  K.rect(tx + 2, ty - 2, 5, 2, '#c79a6b');
  K.rect(tx - 7, ty, 6, 12, '#3e8ed0');
  K.rect(tx + 1, ty, 6, 10, '#e07a5f');
  K.rect(tx - 2, ty - 6, 5, 4, '#d9a441');
};

F.beanbag = K => {
  const [bx, by] = K.P(0.5, 0.5, 0);
  K.ell(bx, by - 3, 12, 7.5, '#94503a');
  K.ell(bx, by - 6, 11, 7, '#d97757');
  K.ell(bx - 1, by - 10, 8, 5, '#e89072');
  K.ell(bx - 2, by - 11, 4, 2.5, '#f2a88d');
};

F.receptionDesk = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.dir === 'side' ? 'e' : 's', 1.9, 0.8);
  R.box(0.05, 0.1, 1.8, 0.58, 0, 18, '#a86b45', '#8a5a3a', '#6b4428');
  R.box(0.02, 0.08, 1.86, 0.26, 18, 25, '#f1f5f9', '#dce3ee', '#cbd5e1');
  // Front fluted panels & brass trim
  for (let x = 0.14; x < 1.7; x += 0.22) R.faceL(x, x + 0.14, 0.682, 3, 15, '#c79a6b');
  R.faceL(0.12, 1.78, 0.682, 16, 17.2, '#ffd166');
  // Monitor + phone + flower vase on top
  R.box(0.65, 0.34, 0.55, 0.08, 18, 26, '#1e293b');
  R.box(0.22, 0.18, 0.16, 0.16, 25, 29, '#c46a48');
  const [px, py] = R.pt(0.3, 0.26, 29);
  K.rect(px - 2, py - 4, 4, 4, '#46a758');
  K.rect(px - 1, py - 5, 2, 2, '#f472b6');
};

F.wallTv = (K, t, o) => {
  o = o || {};
  const R = turn(K, o.wall === 'left' ? 'e' : 's', 1.55, 0.22, 0.3125); // centred on its 2 cells
  R.box(0.08, 0, 1.38, 0.12, 25, 47, '#1e293b', '#0f172a', '#020617');
  R.faceL(0.14, 1.4, 0.122, 27, 45, o.night ? '#0d2233' : '#16294a');
  const ph = Math.floor(t * 2) % 3;
  // Dashboard header + chart + code lines
  R.faceL(0.18, 1.36, 0.124, 42.5, 44, '#2b3447');
  R.faceL(0.22, 0.72 + ph * 0.18, 0.124, 38, 40, '#50fa7b');
  R.faceL(0.22, 1.16, 0.124, 34, 36, '#5ef2ff');
  R.faceL(0.22, 0.9, 0.124, 30, 32, '#ffd166');
  R.faceL(1.02, 1.34, 0.124, 28, 33, '#bd93f9');
  if (o.night) {
    K.alpha(0.14, () => {
      const [gx, gy] = R.pt(0.78, 0.4, 24);
      K.ell(gx, gy, 18, 8, '#5ef2ff');
    });
  }
};

const OP_O = { dir: 'front', wall: 'back', night: false };
const reg2 = (id, fn) =>
  ItemPaint.register(id, (K, inst, t, st) => {
    const r = ItemPaint.rotOf(inst, Catalog.get(id));
    OP_O.dir = r & 1 ? 'side' : 'front';
    OP_O.night = Light.night(st.df);
    fn(K.kit, t, OP_O);
  });
reg2('meeting-table', F.meetingTable);
reg2('whiteboard-stand', F.whiteboardStand);
reg2('printer', F.printer);
reg2('server-rack', F.serverRack);
reg2('filing-cabinet', F.filingCabinet);
reg2('reception-desk', F.receptionDesk);
ItemPaint.register('trash-bin', (K, inst, t) => F.trashBin(K.kit, t));
ItemPaint.register('coat-rack', (K, inst, t) => F.coatRack(K.kit, t));
ItemPaint.register('beanbag', (K, inst, t) => F.beanbag(K.kit, t));
ItemPaint.register('wall-tv', (K, inst, t, st) => {
  OP_O.wall = inst.flip || inst.side === 'w' ? 'left' : 'back';
  OP_O.night = Light.night(st.df);
  F.wallTv(K.kit, t, OP_O);
});
