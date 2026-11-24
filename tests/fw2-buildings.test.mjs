// GĐ5 fix wave FW2 (.superpowers/sdd/2026-11-24-island-builder-gd5-plan/po-fixwave.md, "FW2: buildings, stairs,
// floors"): the building panel pinned by a click or by the keyboard (R3a, B9), the stairs' refusal on a flat floor,
// stairs through a door (B2), the stairs' ghost facing the hovered edge (B6), a floor stroke over the shore margin
// (B7), a new floor at night (B10), the Build grid's bake key (M4) and the wall pieces' status line (B15).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWeb } from './web.mjs';
import { SHAPES, doc as shape } from './fixtures/shell-shapes.mjs';

const { LayoutRules } = loadWeb('layout-rules');
const { LayoutBuild } = loadWeb('layout-build');
const { LayoutOps } = loadWeb('layout-ops');

const OWN = { own: true };
const build = doc => LayoutBuild.build(doc, OWN);
const check = doc => LayoutRules.check(doc, build(doc), { before: null });
const codes = list => list.map(i => i.code);

// L raised, walled round, a plain door on its south wall at (1, 8): the flight below it goes through the door
const Ldoor = () => LayoutOps.addDoor(shape(SHAPES.L), { d: 'door.plain', at: '1,8,n' }).doc;

test('B2: a flight fits under a door (its outer cell is the flight top), and the door then has its stairs', () => {
  const D = Ldoor();
  assert.ok(codes(check(D)).includes('door.step'), 'no flight yet: the door warns');
  const ghost = LayoutRules.fits(build(D), { d: 'stairs', x: 1, y: 8, f: 1 });
  assert.deepEqual(
    ghost.filter(i => i.cls === 'reject').map(i => i.code),
    [],
  );
  const after = LayoutOps.addItem(D, { d: 'stairs', x: 1, y: 8, f: 1 }).doc,
    out = check(after);
  assert.deepEqual(
    out.filter(i => i.code === 'door.step' || i.code.startsWith('stairs.') || i.code === 'fit.overlap'),
    [],
  );
  // the door's other cell (inside) is still kept: nothing stands on it
  const inside = LayoutRules.fits(build(after), { d: 'stairs', x: 1, y: 7, f: 1 });
  assert.ok(codes(inside).includes('fit.overlap'));
  // a flight beside the door, not meeting it, still may not stand on its outer cell: a pot there is refused
  const pot = LayoutRules.fits(build(D), { d: 'pot', x: 1, y: 8 });
  assert.ok(codes(pot).includes('fit.overlap'), codes(pot).join());
});

const { EditState } = loadWeb('edit-state');
const { EditText } = loadWeb('edit-text');
const { loadI18n } = await import('./load-i18n.mjs');
const LANGS = ['en', 'vi', 'es', 'ja', 'ko', 'th', 'zh'];
// a state on doc with the real rebuild (the page's: build, then check against the state before)
const rebuild = (doc, prev) => {
  const built = build(doc);
  return { built, issues: LayoutRules.check(doc, built, { before: prev ? prev.built : null }) };
};
const start = doc => EditState.init({ base: doc, baseRev: 1, draft: null, events: [], rebuild });
const run = (s, ...actions) => actions.reduce(EditState.reduce, s);
const T = (x, y) => ({ x, y, z: 0 });

test('stairs on a flat floor: the refusal says how to raise it, in every language', () => {
  const flat = shape(SHAPES.flat2),
    ghost = LayoutRules.fits(build(flat), { d: 'stairs', x: 4, y: 0 }),
    q = ghost.find(i => i.code === 'stairs.edge');
  assert.equal(q && q.args && q.args.why, 'flat');
  // a raised floor's edge behind a wall still says the old line (no why)
  const shut = LayoutRules.fits(build(shape(SHAPES.L)), { d: 'stairs', x: 1, y: 8, f: 1 }).find(
    i => i.code === 'stairs.edge',
  );
  assert.equal(shut.args && shut.args.why, undefined);
  for (const lang of LANGS) {
    const tr = loadI18n(lang);
    const flatLine = EditText.issue(q),
      other = EditText.issue(shut);
    assert.notEqual(flatLine, other, lang);
    assert.notEqual(flatLine, 'build.stairs.flat', lang + ': the key has its line');
    void tr;
  }
  loadI18n('en');
  assert.match(EditText.issue(q), /Select/);
  assert.match(EditText.issue(q), /Raised floor/);
});
