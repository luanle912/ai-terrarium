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
