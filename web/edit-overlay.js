// The builder's overlay (docs/specs/2026-11-20-island-builder-design.md §7.4): a second canvas in the scene's wrapper,
// the scene canvas's size and transform, so the camera's pan and zoom (the wrapper's CSS transform) move it with the
// scene. It is drawn only when the builder's state or the view changes (one requestAnimationFrame for any number of
// changes), never from the frame loop; out of build mode it is hidden, its bitmap dropped: no canvas call at all.
//   EditOverlay.create(wrap, { raf, caf }) -> { canvas, draw(state, view, places), hide(), destroy() }
//     wrap   the scene's wrapper element (the canvas is appended to it); raf/caf the frame scheduler (the window's)
//     draw(state, view)  state an EditState state; view { rk, host, t, day }: rk the scene canvas's px per scene px
//            (the office's k), host the office (its theme, look, env: what the ghost's painters read; none: no
//            ghost), t the clock the ghost is painted at, day the island bake's light step (0..10: the grid's
//            colour). Called again with the same state and view: nothing. The page hands a new view only when rk,
//            the host, its look or its light changes (web/office-build.js buildView, so a ghost up repaints in the
//            new light): the camera's pan and zoom are the wrapper's, not the overlay's; places: below (the dock)
//     hide()  out of build mode: the pending draw dropped, the canvas hidden and emptied
// What it draws, bottom to top:
//   the grid       a line round every island cell (on the floor's top where raised), when state.view.grid: baked
//                  once per island, rk and light into a canvas of its own, stamped with one drawImage; white by
//                  night, dark by day (view.day, the bake's light step, at 5 of 10 or more)
//   the cells      the ghost's footprint: green #46a75880 where it fits, red #e5484d80 where not, outlined; a
//                  mountain's shadow (where nothing may stand) dashed round each cell
//   the ghost      the item as its own painter draws it (ItemPaint through office-draw-paint.js painted()), tinted
//                  over its own pixels (green a little, red strongly: a red ghost reads as red), at 60%:
//                  the piece being placed, or the items being moved at the drag's cell (a block that draws the
//                  scene's own one, on an island with none: its picture made once, EditThumb.sprite, stamped; a lake
//                  or a mountain: its definition's picture, made once per look and scale, SceneryGhost.sprite,
//                  stamped, so no water is painted as the pointer moves; what rides a moved lake goes with it). The
//                  ghost is painted whole,
//                  then its alpha scaled to 0.6 in one pass ('destination-in'), so a painter's own globalAlpha does
//                  not show through; the cells and the grid go under it ('destination-over')
//   stranded falls a falls the island does not pour (falls.shore: its lake moved inland), painted dim at its cell
//                  (made once per Built), so it can be seen, clicked and deleted
//   built.hidden   an event's pieces kept while their event is off, and the hidden items (hide: the default's
//                  fishing chair, GĐ4b Q8, picked by EditPick): their cells, dashed (violet)
//   the dock       the boat dock (built.landing, GĐ5 Q2), kept clear: its cell dashed, its name over it, only when it
//                  helps (PO 01/12; in the cached key): the panel's inventory on the places (draw's places, the
//                  page's EditPanelFrame.places), a ghost's cell within DOCK_NEAR (3) of it, a dockIssue listed
//   the slots      while a counter-top piece is placed or dragged, a small yellow diamond on each free slot
//                  (EditPick.slots, once per Built) of every host; its ghost stands in the slot under the pointer
//   the selection  each selected item's pick box (EditPick.box: what a click finds) as a wireframe; the hovered item
//                  lighter; a fixed item under the pointer (hover.lock) slate #5d6578, dashed; neither while a
//                  shell tool has the pointer
//   the arrows     where the ghost and each selected piece face (r: web/edit-overlay-dir.js), over the selection
//   the box drag   the cells between its corners
//   the key cursor the keyboard's cell cursor (state.kcur, GĐ5 Task 10 fix round 1) while the Select tool has nothing
//                  selected and no drag, unless the mouse hid it (state.kcurOff, GĐ5 Task 11): a 2 px diamond on a
//                  canvas of its own (class build-kcur, pulsed by CSS), dark on a light cell, light (PALETTE.cursor) on
//                  a dark one, by the cell's luminance in the island's bake (host.buildLumAt; GĐ5 FW4 B14)
//   the shell      the shell's tools (web/edit-overlay-shell.js, GĐ3 Task 14): the zones' tints and names, a
//                  floor, path or flower stroke's frame, a wall stroke's edges, a hung piece's shadow, the edge lit
//   issue marks    a dot over each item (or the first cell) an issue names: reject #e5484d, pending #f5a524, warn
//                  #8b93a7 (C26: colours used for nothing else; the palette, EditOverlayShell.PALETTE, one meaning a
//                  colour)
// A group drag's cells are green when each item fits on its own (EditState's moveFits, the group's own overlaps left
// out); the drop runs the whole check (the reach, the overlaps among the moved items and what is left behind), so a
// green drop may still be refused (rare; the default's overlapping planters): the status line then says why.
// Cost: a draw is a few dozen calls plus the ghost's own; per Built (or per rk) only the grid's bake and the parsed
// hidden cells; nothing is drawn per frame.
import { Catalog } from './catalog.js';
import { EditPick } from './edit-pick.js';
import { EditOverlayShell } from './edit-overlay-shell.js';
import { EditOverlayDir } from './edit-overlay-dir.js';
import { Rot } from './rot.js';
import { painted } from './office-draw-paint.js';
import { EditThumb } from './edit-thumb.js';
import { SceneryGhost } from './scenery-ghost.js';
import { SceneryStamp } from './scenery-stamp.js';
import { P } from './office-scene.js';
import { officeG } from './office-util.js';
import { tr } from './i18n.js';

const TW = 16,
  TH = 8,
  FLOOR = EditPick.FLOOR;
// the palette (web/edit-overlay-shell.js PALETTE: one colour, one meaning; C26)
const C = EditOverlayShell.PALETTE,
  MARK = EditOverlayShell.MARK,
  GREEN = C.fits + '80',
  RED = C.refused + '80',
  TINT_OK = 'rgba(70,167,88,0.25)',
  TINT_BAD = 'rgba(229,72,77,0.55)',
  EDGE_OK = C.fits,
  EDGE_BAD = C.refused,
  GRID = C.grid,
  // by day a light line vanishes on the lawn and the floors: a dark one
  GRID_DAY = C.gridDay,
  SEL = C.selected,
  HOVER = C.hover,
  LOCK = C.fixed,
  BOX_FILL = 'rgba(62,142,208,0.14)',
  SLOT = C.slot,
  HIDDEN = C.hidden,
  DOCK = C.dock,
  DOCK_NEAR = 3, // (how near the dock a ghost's cell shows its marker, cells either way)
  DASH = [3, 2],
  SOLID = [];
const near = (d, x, y) => Math.abs(x - d[0]) <= DOCK_NEAR && Math.abs(y - d[1]) <= DOCK_NEAR;
// The keyboard cursor's ink (GĐ5 FW4 B14): dark on a light cell, light on a dark one, by the cell's relative luminance
// (WCAG, 0..1; unknown: the light one, as before). The two meet at 0.18, where each is 4:1 against the cell.
const KM = 3, // (the cursor canvas's margin round its cell, scene px: the 2 px line's half and the round-off)
  INK_DARK = C.cursorDark,
  INK_LIGHT = C.cursor;
const lin = c => ((c /= 255) <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const luminance = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const cursorInk = lum => (lum > 0.18 ? INK_DARK : INK_LIGHT);
const dockIssue = q => q.code === 'fit.dock' || q.code === 'warn.dock'; // (warn: a document saved so)
// One cell's diamond, its top corner the point (x, y) of the projection, z px up.
function diamond(ctx, OX, OY, x, y, z) {
  const px = OX + (x - y) * TW,
    py = OY + (x + y) * TH - z;
  ctx.moveTo(px, py);
  ctx.lineTo(px + TW, py + TH);
  ctx.lineTo(px, py + 2 * TH);
  ctx.lineTo(px - TW, py + TH);
  ctx.closePath();
}

// (a hung piece's ghost has no cells of its own)
const NO_CELLS = new Int32Array(0);
// The cells of built.hidden and of the hidden items (hide: the default's fishing chair, GĐ4b Q8: picked, shown dashed)
// as numbers (x, y pairs), parsed once per Built.
// { base, cold }: the hidden cells; cold adds the winter-only igloo's (wn, GĐ5 Q17-B), dashed out of winter
const HIDDEN_CELLS = new WeakMap();
function hiddenCells(built) {
  let c = HIDDEN_CELLS.get(built);
  if (c) return c;
  const all = [],
    cold = [];
  for (const h of built.hidden || []) for (const k of h.cells) all.push(...k.split(',').map(Number));
  for (const { it, def } of built.items) {
    if (!(it.hide || it.wn) || it.at || !Number.isInteger(it.x) || !Number.isInteger(it.y)) continue;
    for (const q of feet(def, Rot.of(it, def))) (it.wn ? cold : all).push(it.x + q[0], it.y + q[1]);
  }
  const base = Int32Array.from(all);
  HIDDEN_CELLS.set(built, (c = { base, cold: cold.length ? Int32Array.from([...all, ...cold]) : base }));
  return c;
}
// The falls a build does not pour (falls.shore: its lake moved inland, or none under it), each painted at its own
// cell, so a piece placed is seen in the builder (PO: placed means visible) and can be clicked (EditPick) and deleted;
// made once per Built ({ id, o: the painted item }). Out of the builder it is not drawn (pending: Done is off).
const STRANDED = new WeakMap();
function strandedOf(built) {
  let list = STRANDED.get(built);
  if (list) return list;
  list = [];
  const poured = new Set((built.island.falls || []).map(f => f.id));
  for (const p of built.items)
    if (p.def.id === 'scenery.falls' && !p.it.hide && !p.it.at && !poured.has(p.it.id)) {
      const o = painted(p, built.byId);
      if (o) list.push(o);
    }
  STRANDED.set(built, list);
  return list;
}
// a definition's footprint cells turned r, kept per definition and r
const feet = EditOverlayDir.feet;

// A lake's or a mountain's ghost: its definition's picture (SceneryGhost.sprite, made once per look and scale)
// stamped with its anchor at (x, y); its shadow's cells (a mountain's) into shade.
function sceneryGhost(def, x, y, v, shade) {
  const host = v && v.host,
    th = host && host.theme,
    look = {
      df: th && th._day != null ? th._day : 1,
      season: host && host.env ? host.env.season : undefined,
      snow: (host && host.snowShown) || 0,
    },
    spr = host ? SceneryGhost.sprite(def, look, v.rk) : null,
    S = SceneryStamp.of(def.id);
  if (S && S.kind === 'mountain') for (const [dx, dy] of S.clear) shade.push(x + dx, y + dy);
  if (!spr) return null;
  const ox = (x - y) * TW,
    oy = (x + y) * TH;
  return { draw: G => G.ctx.drawImage(spr.cv, G.OX0 + ox + spr.x0, G.OY0 + oy + spr.y0, spr.w, spr.h) };
}

// A drag's ids as a set, once per drag (its ids are the same array from the press to the drop).
const ID_SETS = new WeakMap();
function idSet(ids) {
  let set = ID_SETS.get(ids);
  if (!set) ID_SETS.set(ids, (set = new Set(ids)));
  return set;
}

function create(wrap, { raf = globalThis.requestAnimationFrame, caf = globalThis.cancelAnimationFrame } = {}) {
  const doc = wrap.ownerDocument || globalThis.document,
    canvas = doc.createElement('canvas'),
    ctx = canvas.getContext('2d');
  Object.assign(canvas.style, {
    position: 'absolute',
    left: '0',
    top: '0',
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
    zIndex: '2',
    imageRendering: 'pixelated',
    display: 'none',
  });
  canvas.width = canvas.height = 0;
  wrap.appendChild(canvas);
  const G = officeG(ctx, P, null),
    BX = new Float64Array(7);
  // what was asked (s, v), what the canvas shows (the parts of a state it draws), the pending frame
  let s = null,
    v = null,
    pend = 0,
    shown = null,
    grid = null,
    ghost = null,
    kc = null,
    pl = false;

  // The keyboard's cell cursor on a canvas of its own, one cell big (B14): pulsed by CSS (styles.css .build-kcur, the
  // compositor's: no frame of ours), drawn only when it moves or its cell's ink changes; made at its first showing.
  function kcurDraw(at, OX, OY, LW, LH, rk) {
    if (!kc) {
      kc = doc.createElement('canvas');
      kc.className = 'build-kcur';
      Object.assign(kc.style, {
        position: 'absolute',
        pointerEvents: 'none',
        zIndex: '3',
        imageRendering: 'pixelated',
      });
      wrap.appendChild(kc);
    }
    const z = at.z || 0,
      px = OX + (at.x - at.y) * TW,
      py = OY + (at.x + at.y) * TH - z,
      x0 = px - TW - KM,
      y0 = py - KM,
      w = 2 * TW + 2 * KM,
      h = 2 * TH + 2 * KM,
      bw = Math.ceil(w * rk),
      bh = Math.ceil(h * rk),
      st = kc.style,
      g = kc.getContext('2d');
    if (kc.width !== bw || kc.height !== bh) (kc.width = bw), (kc.height = bh);
    st.left = (100 * x0) / LW + '%';
    st.top = (100 * y0) / LH + '%';
    st.width = (100 * w) / LW + '%';
    st.height = (100 * h) / LH + '%';
    st.display = '';
    const host = v && v.host,
      ink = cursorInk(host && host.buildLumAt ? host.buildLumAt(px, py + TH) : NaN);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, bw, bh);
    g.setTransform(rk, 0, 0, rk, -x0 * rk, -y0 * rk);
    g.beginPath();
    diamond(g, OX, OY, at.x, at.y, z);
    g.fillStyle = ink;
    g.globalAlpha = 0.2;
    g.fill();
    g.globalAlpha = 1;
    g.strokeStyle = ink;
    g.lineWidth = 2; // (2 scene px: 2 CSS px at the home view, thinner zoomed out, thicker zoomed in; review N4)
    g.stroke();
  }
  const kcurHide = () => kc && (kc.style.display = 'none');

  // The grid baked for the island of built at rk: { img, x, y (its top-left in scene px), key }.
  function gridOf(built, rk, day) {
    if (grid && gridSame(grid, built, rk, day)) return grid;
    const { island, frame } = built,
      { minX, maxX, minY, maxY } = island.bounds,
      x0 = frame.OX + (minX - maxY) * TW - 2,
      y0 = frame.OY + (minX + minY) * TH - FLOOR - 2,
      w = (maxX - minY - minX + maxY) * TW + 4,
      h = (maxX + maxY - minX - minY + 2) * TH + FLOOR + 4;
    const img = (grid && grid.img) || doc.createElement('canvas');
    img.width = Math.ceil(w * rk);
    img.height = Math.ceil(h * rk);
    const g = img.getContext('2d'),
      raised = EditPick.raisedOf(built);
    g.setTransform(rk, 0, 0, rk, -x0 * rk, -y0 * rk);
    g.beginPath();
    for (const c of island.list) diamond(g, frame.OX, frame.OY, c.x, c.y, raised(c.x, c.y) ? FLOOR : 0);
    g.strokeStyle = day ? GRID_DAY : GRID;
    g.lineWidth = 1 / rk;
    g.stroke();
    return (grid = gridMark({ img, x: x0, y: y0 }, built, rk, day));
  }

  // The ghost: the painted items (office-draw-paint.js Painted) of the piece being placed or the items being moved,
  // made again only when what it shows changes (the cell, the piece, its turn r), never per draw.
  function ghostOf(st, v) {
    const p = st.tool === 'place' ? st.placing : null,
      g = st.drag && st.drag.kind === 'move' ? st.drag : null;
    // a hung piece put up or dragged along the walls: its own art where it would hang (the edge under the pointer,
    // from its start: LayoutOps.addMount, moveMount), as it lands (GĐ5 FW5; the band on the wall is the shell
    // overlay's)
    const hung = p && typeof p.at === 'string' && !p.to ? p : g && g.hung && g.at && g.at !== g.home ? g : null;
    if (hung) return hungGhost(st, v, hung);
    const moved = g && (g.to.x !== g.from.x || g.to.y !== g.from.y),
      at = p && p.to ? p : g && g.top ? (g.at || (moved && !g.home) ? g : null) : moved ? g : null;
    if (!at) return (ghost = null);
    if (ghost && ghost.built === st.built && ghost.at === at && ghost.v === v) return ghost;
    const list = [],
      cells = [],
      shade = [],
      { built } = st;
    if (p || g.top) {
      // the piece being placed; a counter-top one in the slot under the pointer (on its host's top), else red where
      // the pointer is
      const d = p ? p.d : g.d,
        def = Catalog.get(d),
        src = g ? built.byId.get(g.ids[0]) : null,
        r = p ? Rot.clamp(p.r, def) : src ? Rot.of(src.it, def) : 0,
        c = p ? p.c : src && src.it.c;
      if (def && SceneryGhost.has(def)) {
        list.push(sceneryGhost(def, at.to.x, at.to.y, v, shade));
        for (const q of feet(def, 0)) cells.push(at.to.x + q[0], at.to.y + q[1]);
      } else if (def) {
        // (as EditState writes it down: a 2-way kit piece turned as f, as LayoutOps.rotateItems writes one)
        const it = { id: '', d, x: at.to.x, y: at.to.y, c, ...(def.flip === 'kit' ? { f: r & 1 } : { r }) };
        if (at.at) {
          const x = Math.floor(at.at.ax),
            y = Math.floor(at.at.ay);
          Object.assign(it, { x, y, nudge: [at.at.ax - x, at.at.ay - y], on: [at.at.host] });
        }
        const o = painted({ it, def }, built.byId),
          spr = o && v && v.host && EditThumb.standIn(def) ? EditThumb.sprite(v.host, def, r, v.rk) : null;
        // (stamped where the piece's own art would stand: its origin)
        if (spr) list.push({ draw: G => G.ctx.drawImage(spr.cv, o.ox + spr.x0, o.oy + spr.y0, spr.w, spr.h) });
        else list.push(o);
        if (def.layer !== 'top') for (const q of feet(def, r)) cells.push(at.to.x + q[0], at.to.y + q[1]);
      }
    } else {
      const dx = g.to.x - g.from.x,
        dy = g.to.y - g.from.y,
        ids = idSet(g.ids),
        lake = g.rides && g.rides.length ? idSet(g.rides) : null;
      // the moved items, the pieces riding them (on) and what stands on a moved lake, each where it would stand
      for (const q of built.items) {
        const it = q.it,
          rides = (!!it.on && it.on.some(id => ids.has(id))) || (!!lake && lake.has(it.id));
        // (a hidden item moved itself is drawn: its move shows it, LayoutOps; one riding a lake stays hidden)
        if (it.at || (it.hide && !ids.has(it.id)) || (!ids.has(it.id) && !rides)) continue;
        if (SceneryGhost.has(q.def)) {
          list.push(sceneryGhost(q.def, it.x + dx, it.y + dy, v, shade));
          for (const c of feet(q.def, 0)) cells.push(it.x + dx + c[0], it.y + dy + c[1]);
          continue;
        }
        const moved = { ...it, x: it.x + dx, y: it.y + dy };
        if (!rides) {
          delete moved.nudge;
          delete moved.hide;
        }
        list.push(painted({ it: moved, def: q.def }, built.byId));
        if (rides || q.def.layer === 'top') continue;
        for (const c of feet(q.def, Rot.of(it, q.def))) cells.push(moved.x + c[0], moved.y + c[1]);
      }
    }
    return (ghost = {
      ...{ built, at, v, ok: at.ok !== false, list: list.filter(Boolean) },
      ...{ cells: Int32Array.from(cells), shade: Int32Array.from(shade) },
    });
  }

  function hungGhost(st, v, at) {
    if (ghost && ghost.built === st.built && ghost.at === at && ghost.v === v) return ghost;
    const def = Catalog.get(at.d),
      it = { id: '', d: at.d, at: at.at },
      o = def ? painted({ it, def }, st.built.byId, undefined, st.built.shell) : null;
    return (ghost = {
      built: st.built,
      at,
      v,
      ok: at.ok !== false,
      list: o ? [o] : [],
      cells: NO_CELLS,
      shade: NO_CELLS,
    });
  }

  // An item's pick box as a wireframe: its silhouette and the three edges of its front corner (X, Y: the projection,
  // over the frame of the picture being drawn, set in outline()).
  let fx = 0,
    fy = 0;
  const X = (x, y) => fx + (x - y) * TW,
    Y = (x, y, z) => fy + (x + y) * TH - z;
  function wire(b) {
    const x0 = b[0],
      y0 = b[1],
      x1 = b[2],
      y1 = b[3],
      z0 = b[4],
      z1 = z0 + b[5];
    ctx.moveTo(X(x0, y0), Y(x0, y0, z1));
    ctx.lineTo(X(x1, y0), Y(x1, y0, z1));
    ctx.lineTo(X(x1, y0), Y(x1, y0, z0));
    ctx.lineTo(X(x1, y1), Y(x1, y1, z0));
    ctx.lineTo(X(x0, y1), Y(x0, y1, z0));
    ctx.lineTo(X(x0, y1), Y(x0, y1, z1));
    ctx.closePath();
    ctx.moveTo(X(x1, y0), Y(x1, y0, z1));
    ctx.lineTo(X(x1, y1), Y(x1, y1, z1));
    ctx.lineTo(X(x0, y1), Y(x0, y1, z1));
    ctx.moveTo(X(x1, y1), Y(x1, y1, z1));
    ctx.lineTo(X(x1, y1), Y(x1, y1, z0));
  }
  function outline(st, id, colour, dash) {
    if (!EditPick.box(st.built, id, BX)) return;
    fx = st.built.frame.OX;
    fy = st.built.frame.OY;
    ctx.beginPath();
    wire(BX);
    ctx.setLineDash(dash);
    ctx.strokeStyle = colour;
    ctx.stroke();
  }
  // a dot with "!" over the item an issue names (or id, another it names), or on its first cell
  function mark(st, q, raised, id = q.id) {
    const colour = MARK[q.cls];
    if (!colour) return;
    const { OX, OY } = st.built.frame;
    let x, y, z;
    if (id && EditPick.box(st.built, id, BX)) {
      (x = (BX[0] + BX[2]) / 2), (y = (BX[1] + BX[3]) / 2), (z = BX[4] + BX[5] + 6);
    } else if (q.cells && q.cells.length) {
      (x = q.cells[0][0] + 0.5), (y = q.cells[0][1] + 0.5), (z = raised(q.cells[0][0], q.cells[0][1]) ? FLOOR : 0);
    } else return;
    const px = OX + (x - y) * TW,
      py = OY + (x + y) * TH - z;
    ctx.beginPath();
    ctx.arc(px, py, 4, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
    ctx.fillStyle = C.ink;
    ctx.fillText('!', px, py + 0.5);
  }

  // What a state shows: when none of it changed (the pointer moved within a cell, a save), the canvas is left alone.
  const partsOf = st => [
    ...[st.built, st.sel, st.tool === 'place' ? st.placing : null, st.drag, st.issues, st.view.grid],
    ...[st.hover && st.hover.id, st.hover && st.hover.lock, v],
    // the shell's tools (edit-overlay-shell.js): the tool (the zones' tint), the zone asked about, the edge lit
    ...[st.tool, st.zonePick, st.edge, st.pathSel],
    // the keyboard's cell cursor, hidden by the mouse
    st.kcur,
    st.kcurOff,
    dockOn(st), // (the dock's marker: last, render reads it there)
  ];
  // the inventory on the places, a fit.dock listed, a ghost's cell near it (ghostOf keeps the ghost: once per cell)
  function dockOn(st) {
    const d = st.built.landing;
    if (!d || pl || st.issues.some(dockIssue)) return !!d;
    const c = (v && ghostOf(st, v)?.cells) || NO_CELLS;
    for (let i = 0; i < c.length; i += 2) if (near(d, c[i], c[i + 1])) return true;
    return false;
  }

  function render() {
    pend = 0;
    if (!s || !v) return;
    const parts = partsOf(s);
    if (shown && shown.every((x, i) => x === parts[i])) return;
    shown = parts;
    const st = s,
      rk = v.rk,
      { built } = st,
      { LW, LH, OX, OY } = built.frame,
      w = Math.round(LW * rk),
      h = Math.round(LH * rk),
      raised = EditPick.raisedOf(built);
    if (canvas.width !== w || canvas.height !== h) (canvas.width = w), (canvas.height = h);
    canvas.style.display = '';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(rk, 0, 0, rk, 0, 0);
    ctx.imageSmoothingEnabled = false;
    // the ghost, scaled to 60% once whole
    const gh = ghostOf(st, v);
    if (gh && gh.list.length && v.host) {
      const host = v.host,
        th = host.theme;
      (G.th = th), (G.t = v.t || 0), (G.df = th && th._day != null ? th._day : 1), (G.look = host.look);
      (G.cold = false), (G.OX0 = OX), (G.OY0 = OY);
      for (const q of gh.list) {
        ctx.save();
        q.draw(G, host);
        ctx.restore();
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      // tinted over its own pixels (red where it may not go), so the colour shows on the piece and not only on the
      // cells it hides
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = gh.ok ? TINT_OK : TINT_BAD;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(0, 0, w, h);
      ctx.setTransform(rk, 0, 0, rk, 0, 0);
    }
    // under it: its cells, then the grid
    ctx.globalCompositeOperation = 'destination-over';
    if (gh && gh.cells.length) {
      ctx.beginPath();
      const c = gh.cells;
      for (let i = 0; i < c.length; i += 2) diamond(ctx, OX, OY, c[i], c[i + 1], raised(c[i], c[i + 1]) ? FLOOR : 0);
      ctx.fillStyle = gh.ok ? GREEN : RED;
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = gh.ok ? EDGE_OK : EDGE_BAD;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.globalCompositeOperation = 'destination-over';
    }
    // a mountain's shadow, dashed: where nothing may stand
    if (gh && gh.shade.length) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.beginPath();
      const c = gh.shade;
      for (let i = 0; i < c.length; i += 2) diamond(ctx, OX, OY, c[i], c[i + 1], 0);
      ctx.setLineDash(DASH);
      ctx.strokeStyle = gh.ok ? EDGE_OK : EDGE_BAD;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash(SOLID);
      ctx.globalCompositeOperation = 'destination-over';
    }
    if (st.view.grid) {
      const gr = gridOf(built, rk, v.day >= 5);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(gr.img, Math.round(gr.x * rk), Math.round(gr.y * rk));
      ctx.setTransform(rk, 0, 0, rk, 0, 0);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineWidth = 1;
    // a falls the island does not pour (falls.shore), dimmed at its cell; its issue's dot marks it (below)
    const sf = v.host ? strandedOf(built) : null;
    if (sf && sf.length) {
      const host = v.host,
        th = host.theme;
      (G.th = th), (G.t = v.t || 0), (G.df = th && th._day != null ? th._day : 1), (G.look = host.look);
      (G.cold = false), (G.OX0 = OX), (G.OY0 = OY);
      for (const o of sf) {
        ctx.save();
        ctx.globalAlpha = 0.55;
        o.draw(G, host);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    // an event's pieces kept while their event is off, and the hidden items (the default's fishing chair)
    // (and the default's winter-only igloo while the look has no winter: it is not drawn then)
    const hid = hiddenCells(built),
      look = v.host && v.host.look,
      hc = look && look.extras && look.extras.has('igloo') ? hid.base : hid.cold;
    if (hc.length) {
      ctx.beginPath();
      for (let i = 0; i < hc.length; i += 2)
        diamond(ctx, OX, OY, hc[i], hc[i + 1], raised(hc[i], hc[i + 1]) ? FLOOR : 0);
      ctx.setLineDash(DASH);
      ctx.strokeStyle = HIDDEN;
      ctx.stroke();
    }
    // the boat dock: its cell dashed, its name just over it
    const dk = parts[parts.length - 1] ? built.landing : null;
    if (dk) {
      ctx.beginPath();
      diamond(ctx, OX, OY, dk[0], dk[1], 0);
      ctx.setLineDash(DASH);
      ctx.strokeStyle = DOCK;
      ctx.stroke();
      ctx.setLineDash(SOLID);
      ctx.font = 'bold 6px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = DOCK;
      ctx.fillText(tr('build.dock'), OX + (dk[0] - dk[1]) * TW, OY + (dk[0] + dk[1]) * TH - 1);
    }
    // the free slots a counter-top piece being placed or dragged may go into
    const top = st.drag && st.drag.top ? st.drag : st.tool === 'place' && st.placing ? st.placing : null;
    if (top && (top.top || Catalog.get(top.d)?.layer === 'top')) {
      const self = top.top ? top.ids[0] : null,
        list = EditPick.slots(built);
      ctx.beginPath();
      for (let i = 0; i < list.length; i++) {
        const r = list[i];
        if (r.by !== null && r.by !== self) continue;
        // a small flat diamond on the host's top
        ctx.moveTo(r.px, r.py - 3);
        ctx.lineTo(r.px + 5, r.py);
        ctx.lineTo(r.px, r.py + 3);
        ctx.lineTo(r.px - 5, r.py);
        ctx.closePath();
      }
      ctx.setLineDash(SOLID);
      ctx.fillStyle = SLOT;
      ctx.fill();
    }
    // the box being dragged out
    const g = st.drag;
    if (g && g.kind === 'box') {
      const [x0, x1] = g.from.x < g.to.x ? [g.from.x, g.to.x + 1] : [g.to.x, g.from.x + 1],
        [y0, y1] = g.from.y < g.to.y ? [g.from.y, g.to.y + 1] : [g.to.y, g.from.y + 1],
        z = g.from.z || 0;
      ctx.beginPath();
      ctx.moveTo(OX + (x0 - y0) * TW, OY + (x0 + y0) * TH - z);
      ctx.lineTo(OX + (x1 - y0) * TW, OY + (x1 + y0) * TH - z);
      ctx.lineTo(OX + (x1 - y1) * TW, OY + (x1 + y1) * TH - z);
      ctx.lineTo(OX + (x0 - y1) * TW, OY + (x0 + y1) * TH - z);
      ctx.closePath();
      ctx.fillStyle = BOX_FILL;
      ctx.fill();
      ctx.setLineDash(DASH);
      ctx.strokeStyle = SEL;
      ctx.stroke();
    }
    // the keyboard's cell cursor (web/edit-keys.js): the Select tool with nothing selected; on its own canvas, a 2 px
    // diamond in the ink its cell's luminance asks, filled faintly (B14)
    const at = st.kcur;
    if (at && !st.kcurOff && st.tool === 'select' && !st.sel.length && !g) kcurDraw(at, OX, OY, LW, LH, rk);
    else kcurHide();
    // the shell's tools: the zones, a stroke's frame or edges, a hung piece's shadow, the edge under the pointer
    EditOverlayShell.draw(ctx, st, raised);
    // the hovered item, the fixed one under the pointer, the selection (not while a shell tool has the pointer)
    const hv = g || st.tool !== 'select' ? null : st.hover;
    if (hv && hv.id && !st.sel.includes(hv.id)) outline(st, hv.id, HOVER, SOLID);
    if (hv && !hv.id && hv.lock) outline(st, hv.lock, LOCK, DASH);
    for (const id of st.sel) outline(st, id, SEL, SOLID);
    ctx.setLineDash(SOLID);
    EditOverlayDir.draw(ctx, st, raised);
    // the issues' marks
    if (st.issues.length) {
      ctx.font = 'bold 7px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const q of st.issues) {
        mark(st, q, raised);
        // a mountain's shadow: each piece it hides marked too (what to move)
        if (q.code === 'fit.shadow' && q.args && Array.isArray(q.args.with))
          for (const id of q.args.with) mark(st, q, raised, id);
      }
    }
  }

  function draw(state, view, places = false) {
    if (state === s && view === v && !!places === pl) return;
    s = state;
    v = view;
    pl = !!places;
    if (!pend) pend = raf(render) || 1;
  }
  function hide() {
    if (pend && caf) caf(pend);
    pend = 0;
    s = v = shown = ghost = null;
    canvas.style.display = 'none';
    canvas.width = canvas.height = 0;
    kcurHide();
  }
  function destroy() {
    hide();
    if (grid) grid.img.width = grid.img.height = 0;
    grid = null;
    if (canvas.remove) canvas.remove();
    else wrap.removeChild(canvas);
    if (kc && kc.remove) kc.remove();
    else if (kc) wrap.removeChild(kc);
    kc = null;
  }
  return { canvas, draw, hide, destroy };
}

// The grid's bake key (GĐ5 FW2 M4): the land's cells, the frame, the shell's floors (rev.shell: their levels, which
// lift a diamond; the land is shared from build to build, and W, H stay 0 on an island with no door), the restroom's
// box and level (a raised one lifts its cells), the zoom and the light. Kept on the grid's own record: comparing
// allocates nothing.
//   EditOverlay.gridMark(rec, built, rk, day) -> rec (a new one for null) with the key's fields set
//   EditOverlay.gridSame(rec, built, rk, day) -> whether rec's grid is the one built, rk and day would bake
function gridMark(rec, built, rk, day) {
  const r = rec || {},
    WC = built.legacy.WC;
  r.cells = built.island.cells;
  r.OX = built.frame.OX;
  r.OY = built.frame.OY;
  r.shell = built.rev ? built.rev.shell : built;
  r.wc = WC ? [WC.x0, WC.y0, WC.x1, WC.y1, WC.lv].join() : '';
  r.wcRef = WC || null;
  r.rk = rk;
  r.day = day;
  return r;
}
function gridSame(r, built, rk, day) {
  const WC = built.legacy.WC;
  if (r.cells !== built.island.cells || r.OX !== built.frame.OX || r.OY !== built.frame.OY) return false;
  if (r.shell !== (built.rev ? built.rev.shell : built) || r.rk !== rk || r.day !== day) return false;
  return WC ? r.wcRef === WC || wcSame(r, WC) : r.wc === '';
}
function wcSame(r, WC) {
  if (r.wc !== [WC.x0, WC.y0, WC.x1, WC.y1, WC.lv].join()) return false;
  r.wcRef = WC;
  return true;
}

export const EditOverlay = { create, gridMark, gridSame, cursorInk, luminance, GREEN, RED, DOCK_NEAR };
