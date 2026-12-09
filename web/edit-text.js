// The builder's words for what the rules and the inventory say (docs/specs/2026-11-20-island-builder-design.md §7.3):
// one line per issue of web/layout-rules.js, in the language shown, shared by the toolbar (web/edit-ui.js), the
// inventory (web/edit-inventory.js) and the item panel (web/edit-props.js). Every key a literal tr() call (the i18n
// test checks each one used).
//   EditText.issue(q)   an issue ({ code, args }) as one line; an op's code (EditText.op) too; else build.refused
//                       a limit the document is over names its group and how many to take away (over)
//   EditText.open(q)    an open issue as the status line says it (a stranded falls: how to select it)
//   EditText.removed(ds)  the status line after a lake's delete: the pieces that went with it (g3)
//   EditText.op(code)   what a refused edit (LayoutOps' OpError code, web/layout-op-base.js CODES) says; an unknown
//                       code: build.refused. Every RULES code and every CODES code has its own line (i18n test)
//   EditText.event(e)   an event's name ('christmas')
import { tr } from './i18n.js';
import { CatalogNames } from './catalog-names.js';

// One line per rule (the limits share theirs: the group's max says which).
const max = q => String((q.args && q.args.max) ?? '');
const EVENT = { christmas: () => tr('event.christmas') };
const event = e => (EVENT[e] ? EVENT[e]() : String(e || ''));
const RULE_TEXT = {
  // a kit the island has no room for under a limit (web/edit-gallery-state.js kitPlace): its group or piece, its max
  'kit.limit': q => {
    const a = q.args || {},
      group = a.code === 'limit.item' ? CatalogNames.name(a.d) : CatalogNames.limit(String(a.code || '').slice(6));
    return tr('build.kit.limit', { group, max: String(a.max ?? '') });
  },
  'fit.island': () => tr('rules.fit.island'),
  'fit.frame': () => tr('rules.fit.frame'),
  'fit.ground': () => tr('rules.fit.ground'),
  'fit.overlap': () => tr('rules.fit.overlap'),
  'fit.edge': () => tr('rules.fit.edge'),
  'fit.surface': () => tr('rules.fit.surface'),
  // a hidden piece's cell under a floor or a path (R6 fix round 2)
  'fit.hidden': () => tr('rules.fit.hidden'),
  // the stairs' (web/layout-rules-shell.js): a flight goes down from a raised floor's south or east edge
  'stairs.side': () => tr('rules.stairs.side'),
  // (at a flat floor's edge: how to raise it, GĐ5 FW2)
  'stairs.edge': q => (q.args && q.args.why === 'flat' ? tr('build.stairs.flat') : tr('rules.stairs.edge')),
  'limit.item': q => tr('rules.limit.item', { max: max(q) }),
  'event.twice': () => tr('rules.event.twice'),
  'event.blocked': () => tr('rules.event.blocked'),
  // the inventory's own: an event's piece while its event is off
  'event.hidden': q => tr('build.event.hidden', { event: event(q.args && q.args.event) }),
  // a season's piece out of its season (the snowman, R6: shown in winter or while an event is on)
  'when.hidden': () => tr('build.when.winter'),
  'reach.cut': () => tr('rules.reach.cut'),
  'reach.lost': () => tr('rules.reach.lost'),
  'build.failed': () => tr('rules.build.failed'),
  'order.cycle': () => tr('rules.order.cycle'),
  'order.inside': () => tr('rules.order.inside'),
  'order.parts': () => tr('rules.order.parts'),
  'warn.unreached': () => tr('rules.warn.unreached'),
  'warn.noDesk': () => tr('rules.warn.noDesk'),
  'warn.eventHidden': () => tr('rules.warn.eventHidden'),
  // a hidden floor piece with no floor under it (R6 fix round 3)
  'warn.hiddenBare': () => tr('rules.warn.hiddenBare'),
  'warn.mountSide': () => tr('rules.fit.mount.side'),
  'warn.bears': () => tr('rules.warn.bears'),
  'warn.noBench': () => tr('rules.warn.noBench'),
  'warn.noSmoking': () => tr('rules.warn.noSmoking'),
  // the shell's (web/layout-rules-shell.js); a hung piece says why it does not fit (args.why)
  'floor.margin': () => tr('rules.floor.margin'),
  // a stroke at one height touching a building at the other (R7): the two heights by their chips' words
  'floor.level': q => {
    const flat = String(tr('build.floor.level.flat')).toLowerCase(),
      raised = String(tr('build.floor.level.raised')).toLowerCase(),
      want = q.args && q.args.lv === 0;
    return tr('rules.floor.level', { lv: want ? flat : raised, other: want ? raised : flat });
  },
  'surface.land': () => tr('rules.surface.land'),
  'wall.island': () => tr('rules.wall.island'),
  'fit.mount': q => MOUNT_WHY[q.args && q.args.why]?.() ?? tr('rules.fit.mount'),
  'block.attach': () => tr('rules.block.attach'),
  'building.stairs': () => tr('rules.building.stairs'),
  'building.levels': () => tr('rules.building.levels'),
  'door.need': () => tr('rules.door.need'),
  'door.step': () => tr('rules.door.step'),
  'door.out': () => tr('rules.door.out'),
  'zone.seed': () => tr('rules.zone.seed'),
  // the big scenery's (web/layout-rules-scenery.js)
  // (only off the island's edge: words of their own, g2)
  'scenery.clear': q => (q.args && q.args.off ? tr('rules.scenery.off') : tr('rules.scenery.clear')),
  // the mountain's: the pieces its shadow hides, by name (args.ds); a ghost's (args.with the mountain) the rule's line
  // (the landing under it, where people come onto the island: that first, M3)
  'fit.shadow': q =>
    q.args && q.args.landing
      ? tr('rules.fit.shadow.landing')
      : q.args && Array.isArray(q.args.ds) && q.args.ds.length
        ? tr('rules.fit.shadow.hides', { what: q.args.ds.map(d => CatalogNames.name(d)).join(', ') })
        : tr('rules.fit.shadow'),
  // (its water meets the sea only to the east: a falls there, flipped with R, pours that way: GĐ5 Q16)
  // (no falls left to place, the size's cap reached: move the lake or remove one, GĐ5 Task 12 round 2)
  'lake.spill': q =>
    q.args && q.args.full
      ? tr('rules.lake.spill.full')
      : q.args && q.args.east
        ? tr('rules.lake.spill.east')
        : tr('rules.lake.spill'),
  'falls.shore': () => tr('rules.falls.shore'),
  // a lake dragged so that the falls it carries would pour onto the land (GĐ5 FW5 B5: the drag is refused)
  'falls.carried': () => tr('rules.falls.carried'),
  'pavilion.stones': () => tr('rules.pavilion.stones'),
  'pavilion.one': () => tr('rules.pavilion.one'),
  'chair.water': () => tr('rules.chair.water'),
  // the boat dock kept clear (web/layout-rules-dock.js)
  'fit.dock': () => tr('rules.fit.dock'),
  // a post straight behind a kennel (web/layout-rules-hide.js)
  'fit.behind': () => tr('rules.fit.behind'),
  'warn.behind': () => tr('rules.warn.behind'),
  // a piece on the big tree's cells before its presents, saved before it took them (web/layout-rules-tree.js)
  'warn.treeCells': () => tr('rules.warn.treeCells'),
  // a document saved before the dock was kept clear (web/layout-rules-dock.js)
  'warn.dock': () => tr('rules.warn.dock'),
  // a piece of a season: a wall across its box while hidden, its floor or box broken while it was (layout-rules-season)
  'warn.hiddenEdge': () => tr('rules.warn.hiddenEdge'),
  'warn.shownGround': () => tr('rules.warn.shownGround'),
  'warn.shownEdge': () => tr('rules.warn.shownEdge'),
};
// LayoutOps' refusals, by OpError code (no args: the op says only which rule it broke)
const OP_TEXT = {
  'def.unknown': () => tr('ops.def.unknown'),
  'def.fixed': () => tr('ops.def.fixed'),
  'item.unknown': () => tr('ops.item.unknown'),
  'top.host': () => tr('rules.fit.surface'),
  'top.full': () => tr('ops.top.full'),
  'top.alone': () => tr('ops.top.alone'),
  'top.split': () => tr('ops.top.split'),
  'top.place': () => tr('ops.top.place'),
  range: () => tr('ops.range'),
  'limit.item': () => tr('ops.limit.item'),
  value: () => tr('ops.value'),
  'patch.key': () => tr('ops.patch.key'),
  'size.same': () => tr('ops.size.same'),
  'reset.kind': () => tr('ops.reset.kind'),
  'edge.door': () => tr('ops.edge.door'),
  'door.wall': () => tr('ops.door.wall'),
  'mount.wall': () => tr('ops.mount.wall'),
  'mount.side': () => tr('rules.fit.mount.side'),
  rect: () => tr('ops.rect'),
  'zone.cell': () => tr('build.zone.noDesk'),
  // the builder's own: R, Shift+R or a Rotate button on pieces none of which turns (Catalog.rotOf 1; G8)
  'rotate.none': () => tr('build.rotate.none'),
  // a lake's or a mountain's copy with no room beside it (GĐ4b fix wave B-04)
  'dup.room': () => tr('build.dup.room'),
  // a kit with no spot near where all its pieces fit (the template gallery's Place, 2026-12-09)
  'kit.room': () => tr('build.kit.room'),
};
const MOUNT_WHY = {
  wall: () => tr('rules.fit.mount'),
  face: () => tr('rules.fit.mount.face'),
  door: () => tr('rules.fit.mount.door'),
  overlap: () => tr('rules.fit.mount.overlap'),
  side: () => tr('rules.fit.mount.side'),
};
const LISTS = new Set(['limit.walls', 'limit.wallEdges', 'limit.floors', 'limit.paths', 'limit.cover', 'limit.zones']);
// A limit the document is over (LayoutRules.check's n and over: a document saved before its caps fell, GĐ4a Task 12):
// the group, or the piece, its count against its cap and how many to take away; null for any other issue.
function over(q) {
  const a = q.args;
  if (!/^limit\./.test(q.code) || !a || !(a.over > 0)) return null;
  const group = q.code === 'limit.item' ? CatalogNames.name(a.d) : CatalogNames.limit(q.code.slice(6));
  return tr('rules.limit.over', { group, n: String(a.n), max: String(a.max), k: String(a.over) });
}
function issue(q) {
  if (!q || typeof q !== 'object') return String(q || '');
  const o = over(q);
  if (o) return o;
  const f = RULE_TEXT[q.code];
  if (f) return f(q);
  if (LISTS.has(q.code)) return tr('rules.limit.list');
  if (/^limit\./.test(q.code)) return tr('rules.limit.group', { max: max(q) });
  return op(q.code);
}
function op(code) {
  const f = OP_TEXT[code];
  return f ? f() : tr('build.refused');
}

// What keeps Done off, as the status line says it: a falls left off the island's edge (falls.shore of a placed one,
// its lake moved inland: not poured) says how to get at it (Task 5 carry M4); else the issue's line.
function open(q) {
  if (q && q.code === 'falls.shore' && q.id) return tr('rules.falls.shore.pick');
  return issue(q);
}
// What went with a deleted lake (GĐ5 Task 11, g3: EditState's status removed.with, ds its pieces' definitions), by the
// inventory cards' names
const removed = ds => tr('build.removed.with', { what: (ds || []).map(d => CatalogNames.name(d)).join(', ') });
export const EditText = { issue, open, op, event, removed };
