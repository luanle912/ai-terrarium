// Where a point or cell of a 2x2 desk is across all 4 rotations (r = 0..3, face0 = 'sw').
// Pure: numbers only, zero allocation on scalar accessors (deskX, deskY, deskCellX, deskCellY).
import { Rot } from './rot.js';
// (a legacy flip read as Rot.of reads a desk's f: 1, spec §2: its turn facing the old mirror's, 3)
const DESK = Object.freeze({ rot: 4, face0: 'sw' }),
  LEGACY_F = Object.freeze({ f: 1 });
export const deskRot = d => {
  if (!d) return 0;
  if (Number.isInteger(d.r)) return ((d.r % 4) + 4) % 4;
  return d.f ? Rot.of(LEGACY_F, DESK) : 0;
};
export const deskX = (d, a, b) => {
  const r = deskRot(d);
  if (r === 1) return d.gx + (2 - b);
  if (r === 2) return d.gx + (2 - a);
  if (r === 3) return d.gx + b;
  return d.gx + a;
};
export const deskY = (d, a, b) => {
  const r = deskRot(d);
  if (r === 1) return d.gy + a;
  if (r === 2) return d.gy + (2 - b);
  if (r === 3) return d.gy + (2 - a);
  return d.gy + b;
};
export const deskPt = (d, a, b) => [deskX(d, a, b), deskY(d, a, b)];
// A cell [cx, cy] of the 2x2 desk (or surrounding tile), rotated around the box center via floor(pt(cx+0.5, cy+0.5)).
export const deskCellX = (d, cx, cy) => {
  const r = deskRot(d);
  if (r === 1) return d.gx + Math.floor(2 - (cy + 0.5));
  if (r === 2) return d.gx + Math.floor(2 - (cx + 0.5));
  if (r === 3) return d.gx + Math.floor(cy + 0.5);
  return d.gx + cx;
};
export const deskCellY = (d, cx, cy) => {
  const r = deskRot(d);
  if (r === 1) return d.gy + Math.floor(cx + 0.5);
  if (r === 2) return d.gy + Math.floor(2 - (cy + 0.5));
  if (r === 3) return d.gy + Math.floor(2 - (cx + 0.5));
  return d.gy + cy;
};
export const deskCell = (d, cx, cy) => [deskCellX(d, cx, cy), deskCellY(d, cx, cy)];
// The seat's point (where its sitter is drawn) of today's desk
export const SEAT = Object.freeze([1, 1.45]);
export const DeskAt = {
  rot: deskRot,
  x: deskX,
  y: deskY,
  pt: deskPt,
  cellX: deskCellX,
  cellY: deskCellY,
  cell: deskCell,
  of(d) {
    const r = deskRot(d);
    return {
      r,
      f: r === 3 ? 1 : 0,
      seat: deskPt(d, 1, 1.45),
      seatTile: deskCell(d, 0, 1),
      sleep: deskPt(d, 0.75, 0.62),
      monitor: deskPt(d, 1, 0.17),
      chair: deskPt(d, 1, 1.55),
      stand: deskPt(d, 2.45, 0.55),
    };
  },
};
