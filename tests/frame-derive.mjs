// How web/layout-frame.js's pinned frames are worked out (docs/plans/2026-11-23-island-builder-gd4a-plan.md, Q9), for
// the tests only: the page never runs it, it reads the constants.
//   landBox(island)  { x0, x1, y0, y1, top }: the land's box on screen (px from tile 0,0), the way SkyLogic.sceneFrame
//                    takes it without the office's walls and without the decor (what the user puts there): every
//                    cell's top and its cliff down to its depth, the main falls under its lake tile, the mountain's
//                    peaks with their sky (only as high as sceneFrame lets the peaks raise the top). top is the
//                    lowest point of the land's top surface (sceneFrame's topY), which the fitted height FH is
//                    measured to.
//   marginOf(frame, box)  { left, right, top, bottom, fit }: how far the frame reaches past the box on each side, and
//                    FH past top (LayoutFrame.MARGIN is the medium frame's round the medium land)
//   derive(island, margin)  { LW, LH, OX, OY, FH }: the box with the margin round it
import { loadWeb } from './web.mjs'
import { loadSkyLogic } from './load-sky-logic.mjs'

const SkyLogic = loadSkyLogic()
const TW = 16, TH = 8
// sceneFrame's own: the sky kept over a peak, the room under the lowest shore, the pad round the frame
const PEAK_ROOM = 12, FOCUS_UNDER = 40, PAD = 16

export function landBox(island) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, top = -Infinity
  const take = (x, y, z) => {
    const sx = (x - y) * TW, sy = (x + y) * TH - z
    x0 = Math.min(x0, sx), x1 = Math.max(x1, sx), y0 = Math.min(y0, sy), y1 = Math.max(y1, sy)
    return sy
  }
  for (const c of island.list) {
    top = Math.max(top, take(c.x + 1, c.y + 1, 0))
    take(c.x, c.y, 0), take(c.x + 1, c.y, 0), take(c.x, c.y + 1, 0)
    take(c.x + 1, c.y + 1, -c.d), take(c.x + 1, c.y, -c.d), take(c.x, c.y + 1, -c.d)
  }
  const f = island.waterfall
  take(f.x + 0.5, f.y + 1, -1 - SkyLogic.WATERFALL_LEN)
  const flatTop = Math.floor(y0), flatFH = Math.ceil(top + FOCUS_UNDER) - flatTop + 2 * PAD
  for (const p of island.mountain.peaks) take(p.x + 0.5, p.y + 0.5, p.h + PEAK_ROOM)
  return {
    x0: Math.floor(x0),
    x1: Math.ceil(x1),
    y0: Math.max(Math.floor(y0), flatTop - Math.floor(flatFH / 9)),
    y1: Math.ceil(y1),
    top: Math.ceil(top),
  }
}

export const marginOf = (F, b) => ({
  left: F.OX + b.x0,
  right: F.LW - F.OX - b.x1,
  top: F.OY + b.y0,
  bottom: F.LH - F.OY - b.y1,
  fit: F.FH - F.OY - b.top,
})

export function derive(island, margin = loadWeb('layout-frame').LayoutFrame.MARGIN) {
  const b = landBox(island), OX = margin.left - b.x0, OY = margin.top - b.y0
  return {
    LW: b.x1 - b.x0 + margin.left + margin.right,
    LH: b.y1 - b.y0 + margin.top + margin.bottom,
    OX,
    OY,
    FH: OY + b.top + margin.fit,
  }
}
