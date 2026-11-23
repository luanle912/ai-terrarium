// The builder's words for what the rules and the inventory say (docs/specs/2026-11-20-island-builder-design.md §7.3):
// one line per issue of web/layout-rules.js, in the language shown, shared by the toolbar (web/edit-ui.js), the
// inventory (web/edit-inventory.js) and the item panel (web/edit-props.js). Every key a literal tr() call (the i18n
// test checks each one used).
//   EditText.issue(q)   an issue ({ code, args }) as one line; an unknown code: build.refused
//   EditText.event(e)   an event's name ('christmas')
import { tr } from './i18n.js';

// One line per rule (the limits share theirs: the group's max says which).
const max = q => String((q.args && q.args.max) ?? '');
const EVENT = { christmas: () => tr('event.christmas') };
const event = e => (EVENT[e] ? EVENT[e]() : String(e || ''));
const RULE_TEXT = {
  'fit.island': () => tr('rules.fit.island'),
  'fit.frame': () => tr('rules.fit.frame'),
  'fit.ground': () => tr('rules.fit.ground'),
  'fit.overlap': () => tr('rules.fit.overlap'),
  'fit.edge': () => tr('rules.fit.edge'),
  'fit.surface': () => tr('rules.fit.surface'),
  // the stairs' (web/layout-rules-shell.js): a flight goes down from a raised floor's south or east edge
  'stairs.side': () => tr('rules.stairs.side'),
  'stairs.edge': () => tr('rules.stairs.edge'),
  'limit.item': q => tr('rules.limit.item', { max: max(q) }),
  'event.fixed': () => tr('rules.event.fixed'),
  'event.twice': () => tr('rules.event.twice'),
  'event.blocked': () => tr('rules.event.blocked'),
  // the inventory's own: an event's piece while its event is off
  'event.hidden': q => tr('build.event.hidden', { event: event(q.args && q.args.event) }),
  'reach.cut': () => tr('rules.reach.cut'),
  'reach.lost': () => tr('rules.reach.lost'),
  'build.failed': () => tr('rules.build.failed'),
  'order.cycle': () => tr('rules.order.cycle'),
  'order.inside': () => tr('rules.order.inside'),
  'order.parts': () => tr('rules.order.parts'),
  'warn.unreached': () => tr('rules.warn.unreached'),
  'warn.noDesk': () => tr('rules.warn.noDesk'),
  'warn.eventHidden': () => tr('rules.warn.eventHidden'),
  'warn.bears': () => tr('rules.warn.bears'),
  'warn.noBench': () => tr('rules.warn.noBench'),
  'warn.noSmoking': () => tr('rules.warn.noSmoking'),
};
const LISTS = new Set(['limit.walls', 'limit.wallEdges', 'limit.floors', 'limit.paths', 'limit.cover']);
function issue(q) {
  if (!q || typeof q !== 'object') return String(q || '');
  const f = RULE_TEXT[q.code];
  if (f) return f(q);
  if (LISTS.has(q.code)) return tr('rules.limit.list');
  if (/^limit\./.test(q.code)) return tr('rules.limit.group', { max: max(q) });
  return tr('build.refused');
}

export const EditText = { issue, event };
