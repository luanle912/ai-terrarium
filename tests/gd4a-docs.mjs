// GĐ4a's documents and lands as they were before GĐ4b Task 3 (docs/plans/2026-11-24-island-builder-gd4b-plan.md, Q11,
// Q12): the blank island then kept the default's lake, mountain, falls, pavilion and fishing chair, on the small and
// large islands where their land had them (IslandLand.SHIFT then; LayoutShrink.AT now, frozen as numbers). A document
// saved so is no longer what LayoutDefault.blank makes, but it still loads, with its scenery as its own items.
//   oldBlank(size)  GĐ4a's blank(size): the five kept items (the default's, in its order) where that land had them
//   KEPT            their definitions
//   oldLand(size)   the land of that size with the scenery of oldBlank's items over it (its view fields and lists, as
//                   GĐ4a's land had them: the frames were pinned round it, tests/frame-derive.mjs)
import { loadWeb } from './web.mjs'

const { LayoutDefault } = loadWeb('layout-default')
const { LayoutShrink } = loadWeb('layout-shrink')
const { IslandLand } = loadWeb('island-land')
const { IslandScenery } = loadWeb('island-scenery')
const { BuildLand } = loadWeb('build-land')
const { Catalog } = loadWeb('catalog')

export const KEPT = Object.freeze(
  ['scenery.lake.l', 'scenery.mountain.l', 'scenery.falls', 'pavilion', 'fishing-chair'])

export function oldBlank(size) {
  const items = LayoutDefault.make().items.filter(it => KEPT.includes(it.d))
  if (size !== 'm') for (const it of items) [it.x, it.y] = LayoutShrink.AT[size][it.d]
  return { ...LayoutDefault.blank(size), items }
}

export function oldLand(size) {
  const I = IslandLand.landOf(size),
    lists = BuildLand.scenery(oldBlank(size).items.map(it => ({ it, def: Catalog.get(it.d) })), I),
    chair = oldBlank(size).items.find(it => it.d === 'fishing-chair')
  return IslandScenery.attach(
    { ...I, ...IslandScenery.view(lists), rest: { ...I.rest, fish: { x: chair.x, y: chair.y } } }, lists)
}
