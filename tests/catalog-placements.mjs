// Today's placements, read from the scene fixture (tests/fixtures/scene-default.json): evidence for
// tests/catalog-coverage.test.mjs that the catalogue can describe today's island. The rule itself (the anchor of each
// piece, the signed nudge, the blockers) lives in web/layout-placements.js, where the default layout
// (web/layout-default.js) reads it too.
//   placements({ events })  Placements.of(FIXTURE, { events }): [{ id, cell: [x, y], flip, nudge, from, u?, n?, ... }]
//   BLOCKERS                the blocked office cells no real item explains, each with why
//   NOT_DRAWN_TODAY         default placements today's island does not draw, each with why: the default layout keeps
//                           them undrawn (hide: true, LayoutDefault.HIDDEN) to stay bit-exact
import { readFileSync } from 'node:fs'
import { loadWeb } from './web.mjs'

export const FIXTURE = JSON.parse(readFileSync(new URL('./fixtures/scene-default.json', import.meta.url), 'utf8'))
  .exports

const { Placements } = loadWeb('layout-placements')
const { LayoutDefault } = loadWeb('layout-default')

export const BLOCKERS = Placements.BLOCKERS
// tests/catalog-coverage.test.mjs checks each is a default placement with a registered painter.
export const NOT_DRAWN_TODAY = LayoutDefault.HIDDEN

export const placements = ({ events = false } = {}) => Placements.of(FIXTURE, { events })
