// The island of QA's B3 and B4 (.superpowers/sdd/2026-11-24-island-builder-gd5-plan/qa-report.md): the blank medium
// island, one flat floor [0, 23) x [-5, 17), walls on its north and west edges only (east and south open), wooden doors
// on the north wall at x = 1, 3, 5, and one desk (desks: how many, in a row from (10, 4)).
import { loadWeb } from '../web.mjs'

export const DOORS = [1, 3, 5]
export function b3doc(desks = 1) {
  const { LayoutDefault } = loadWeb('layout-default')
  const doc = LayoutDefault.blank('m')
  const W = (e, n, more = {}) => ({ e, n, k: 'wall', st: 'white', ...more })
  for (let y = -5; y <= 16; y++) doc.floors.push({ x: 0, y, n: 23, st: 'wood-light', lv: 0 })
  // the north wall, a door at each of DOORS
  let x = 0
  for (const d of DOORS) {
    if (d > x) doc.walls.push(W(x + ',-5,n', d - x))
    doc.walls.push(W(d + ',-5,n', 1, { open: 'door' }))
    doc.items.push({ id: 'door.' + d, d: 'door.plain', at: d + ',-5,n' })
    x = d + 1
  }
  doc.walls.push(W(x + ',-5,n', 23 - x), W('0,-5,w', 22))
  for (let i = 0; i < desks; i++) doc.items.push({ id: 'desk.' + i, d: 'desk', x: 10 + 3 * i, y: 4 })
  return doc
}

// A floor of three cells, (10..12, 5), no walls, no door, no desk: three places to stand, the rest of the people
// spill onto the lawn round it (FW3 B4).
export function tinyDoc() {
  const { LayoutDefault } = loadWeb('layout-default')
  const doc = LayoutDefault.blank('m')
  doc.floors.push({ x: 10, y: 5, n: 3, st: 'wood-light', lv: 0 })
  return doc
}

// FW3 review 1: a building at the medium island's north edge, floor [0, 10) x [-16, -12], walls north, west and east
// (south open), a wooden door on the north wall at x = 3 whose outer cell (3, -17) is off the island.
export function edgeDoc() {
  const { LayoutDefault } = loadWeb('layout-default')
  const doc = LayoutDefault.blank('m')
  const W = (e, n, more = {}) => ({ e, n, k: 'wall', st: 'white', ...more })
  for (let y = -16; y <= -12; y++) doc.floors.push({ x: 0, y, n: 10, st: 'wood-light', lv: 0 })
  doc.walls.push(W('0,-16,n', 3), W('3,-16,n', 1, { open: 'door' }), W('4,-16,n', 6), W('0,-16,w', 5), W('10,-16,w', 5))
  doc.items.push({ id: 'door.edge', d: 'door.plain', at: '3,-16,n' })
  return doc
}

// FW3 review 9: a room of three floor cells (10..12, 5) walled round, its one door on the south wall at x = 11: the
// cells north of the room are next to it across the wall, those south of the door nearest on foot.
export function roomDoc() {
  const { LayoutDefault } = loadWeb('layout-default')
  const doc = LayoutDefault.blank('m')
  const W = (e, n, more = {}) => ({ e, n, k: 'wall', st: 'white', ...more })
  doc.floors.push({ x: 10, y: 5, n: 3, st: 'wood-light', lv: 0 })
  doc.walls.push(W('10,5,n', 3), W('10,6,n', 1), W('11,6,n', 1, { open: 'door' }), W('12,6,n', 1), W('10,5,w', 1),
    W('13,5,w', 1))
  doc.items.push({ id: 'door.room', d: 'door.plain', at: '11,6,n' })
  return doc
}
