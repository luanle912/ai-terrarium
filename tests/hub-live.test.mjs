import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createLive, OFFLINE_MS, MAX_ROOMS } = require('../hub/live.js');
const { cleanPacket } = require('../hub/packet.js');

const T0 = 1_800_000_000_000;
const hex = (n) => n.toString(16).padStart(16, '0');
const k = (n) => hex(0x1000 + n);
const room = (n) => hex(0xa0000 + n);
const ag = (n, extra = {}) => ({ key: k(n), parent: null, state: 'thinking', room: null, ...extra });
const pk = (agents, seq = 1, extra = {}) => {
  const r = cleanPacket({ v: 1, seq, vendors: ['claude'], agents, ...extra });
  assert.equal(r.ok, true);
  return r.value;
};
const ID = 'isl_one';

function mk({ load } = {}) {
  const clock = { t: T0 };
  const events = [];
  const live = createLive({ now: () => clock.t, onChange: (e) => events.push(e) });
  if (load) live.load(load);
  else live.addIsland({ id: ID, name: 'quiet-bay', rev: 0 });
  events.length = 0;
  return { live, clock, events };
}
const frameOf = (live, id = ID) => JSON.parse(live.frame(id));
const keys = (live, id = ID) => frameOf(live, id).agents.map((a) => a.key);

test('constants', () => {
  assert.equal(OFFLINE_MS, 90_000);
  assert.equal(MAX_ROOMS, 26);
});

test('two machines merge, a duplicate key is kept once, the 33rd agent is cut', () => {
  const { live } = mk();
  const a = Array.from({ length: 20 }, (_, i) => ag(i));
  const b = Array.from({ length: 20 }, (_, i) => ag(i + 15)); // 15..19 duplicate the first machine
  assert.deepEqual(live.publish(ID, 'dev_1', pk(a), {}), { accepted: true });
  assert.deepEqual(live.publish(ID, 'dev_2', pk(b), {}), { accepted: true });
  const got = keys(live);
  assert.equal(got.length, 32);
  assert.deepEqual(got, Array.from({ length: 32 }, (_, i) => k(i)));
  assert.equal(new Set(got).size, 32);
  assert.deepEqual(live.row(ID), [ID, 'quiet-bay', 1, 32, null]);
});

test('the first machine to connect comes first in the merge, even when another publishes later', () => {
  const { live } = mk();
  live.publish(ID, 'dev_1', pk([ag(1)]), {});
  live.publish(ID, 'dev_2', pk([ag(2)]), {});
  live.publish(ID, 'dev_1', pk([ag(3)], 2), {});
  assert.deepEqual(keys(live), [k(3), k(2)]);
});

test('a parent cut by the merge becomes null', () => {
  const { live } = mk();
  live.publish(ID, 'dev_1', pk(Array.from({ length: 32 }, (_, i) => ag(i))), {});
  live.publish(ID, 'dev_2', pk([ag(100), ag(101, { parent: k(100) })]), {});
  assert.equal(keys(live).length, 32);
  // a machine whose root is cut but child survives
  const { live: l2 } = mk();
  l2.publish(ID, 'dev_1', pk(Array.from({ length: 31 }, (_, i) => ag(i))), {});
  l2.publish(ID, 'dev_2', pk([ag(200, { parent: k(201) }), ag(201)]), {});
  const f = frameOf(l2);
  assert.equal(f.agents.length, 32);
  assert.deepEqual(f.agents[31], { key: k(200), parent: null, state: 'thinking', toolKind: null, zone: null });
});

test('the frame has the documented shape and viewer states', () => {
  const { live } = mk();
  live.setRev(ID, 4);
  live.publish(ID, 'dev_1', pk([
    ag(1, { state: 'tool', toolKind: 'edit', room: room(1) }),
    ag(2, { state: 'waiting_human', waitReason: 'permission', parent: k(1) }),
    ag(3, { state: 'waiting_human', waitReason: 'question' }),
    ag(4, { state: 'starting' }),
  ]), {});
  assert.deepEqual(frameOf(live), {
    id: ID, rev: 4, state: 'online',
    agents: [
      { key: k(1), parent: null, state: 'working', toolKind: 'edit', zone: 'A' },
      { key: k(2), parent: k(1), state: 'permission', toolKind: null, zone: null },
      { key: k(3), parent: null, state: 'waiting', toolKind: null, zone: null },
      { key: k(4), parent: null, state: 'idle', toolKind: null, zone: null },
    ],
  });
  assert.deepEqual(live.row(ID), [ID, 'quiet-bay', 1, 1, null]); // only the working one is busy
});

test('the frame has no room, vendors, source or device id anywhere', () => {
  const { live } = mk();
  const ROOM = room(7);
  live.publish(ID, 'dev_1', pk([ag(1, { room: ROOM }), ag(2, { room: ROOM, state: 'talking' })], 1,
    { source: 'x', project: 'secret' }), { instance: '5d0e9c3311aa42f0' });
  assert.doesNotMatch(live.frame(ID), /room|vendor|source|dev_|[0-9a-f]{16}".*"[0-9a-f]{16}".*5d0e9c3311aa42f0/);
  assert.ok(!live.frame(ID).includes(ROOM));
  assert.ok(!live.frame(ID).includes('5d0e9c3311aa42f0'));
  assert.ok(!live.frame(ID).includes('claude'));
  assert.ok(!JSON.stringify(live.rows()).includes('dev_1'));
});

test('rooms get A, B, C in first-seen order and keep them while in use', () => {
  const { live } = mk();
  live.publish(ID, 'dev_1', pk([ag(1, { room: room(1) }), ag(2, { room: room(2) }), ag(3, { room: room(1) })]), {});
  live.publish(ID, 'dev_2', pk([ag(4, { room: room(3) })]), {});
  assert.deepEqual(frameOf(live).agents.map((a) => a.zone), ['A', 'B', 'A', 'C']);
  // room 2 stops being used, room 1 still is; a new room takes D (the map is not full yet)
  live.publish(ID, 'dev_1', pk([ag(1, { room: room(4) }), ag(3, { room: room(1) })], 2), {});
  assert.deepEqual(frameOf(live).agents.map((a) => a.zone), ['D', 'A', 'C']);
  // room 2 comes back: it still has B
  live.publish(ID, 'dev_1', pk([ag(1, { room: room(2) })], 3), {});
  assert.deepEqual(frameOf(live).agents.map((a) => a.zone), ['B', 'C']);
});

test('the 27th room reuses the letter of the room unused longest; with 26 in use it gets null', () => {
  const { live, clock } = mk();
  // 26 rooms, seen at increasing times; room 0 is seen first, room 1 second, ...
  for (let i = 0; i < 26; i++) {
    clock.t += 1000;
    live.publish(ID, 'dev_1', pk([ag(i, { room: room(i) })], i + 1), {});
  }
  // 27th room while only room 25 is in use: takes the letter of room 0 (unused longest)
  clock.t += 1000;
  live.publish(ID, 'dev_1', pk([ag(30, { room: room(26) })], 100), {});
  assert.equal(frameOf(live).agents[0].zone, 'A');
  // room 1 is refreshed by use, so the next new room takes room 2's letter (C), not room 1's (B)
  clock.t += 1000;
  live.publish(ID, 'dev_1', pk([ag(1, { room: room(1) })], 101), {});
  clock.t += 1000;
  live.publish(ID, 'dev_1', pk([ag(31, { room: room(27) })], 102), {});
  assert.equal(frameOf(live).agents[0].zone, 'C');

  // 26 rooms all in use at once (two machines), plus agents with new rooms: those get null
  const { live: l2 } = mk();
  l2.publish(ID, 'dev_1', pk(Array.from({ length: 20 }, (_, i) => ag(i, { room: room(i) }))), {});
  l2.publish(ID, 'dev_2', pk(Array.from({ length: 12 }, (_, i) => ag(40 + i, { room: room(20 + i) }))), {});
  const zones = frameOf(l2).agents.map((a) => a.zone);
  assert.deepEqual(zones.slice(0, 26), [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']);
  assert.deepEqual(zones.slice(26), [null, null, null, null, null, null]);
});

test('a device sending a new random room in every packet never grows the map past 26', () => {
  const { live, clock } = mk();
  let n = 0;
  for (let seq = 1; seq <= 300; seq++) {
    clock.t += 100;
    live.publish(ID, 'dev_1', pk(Array.from({ length: 32 }, (_, i) => ag(i, { room: room(n++) })), seq), {});
    assert.ok(live._roomCount(ID) <= MAX_ROOMS);
  }
  assert.equal(live._roomCount(ID), 26);
  const zones = frameOf(live).agents.map((a) => a.zone);
  assert.equal(zones.filter((z) => z !== null).length, 26);
  assert.equal(new Set(zones.filter((z) => z !== null)).size, 26);
});

test('private hides agents of every machine and busy is 0', () => {
  const { live, events } = mk();
  live.publish(ID, 'dev_1', pk([ag(1)]), {});
  live.publish(ID, 'dev_2', pk([ag(2)]), {});
  assert.deepEqual(live.row(ID), [ID, 'quiet-bay', 1, 2, null]);
  events.length = 0;
  live.setPrivate(ID, true);
  assert.deepEqual(frameOf(live), { id: ID, rev: 0, state: 'private', agents: [] });
  assert.deepEqual(live.row(ID), [ID, 'quiet-bay', 1, 0, null]);
  assert.deepEqual(events, [{ type: 'row', id: ID }, { type: 'island', id: ID }]);
  assert.deepEqual(live.stats(), { islands: 1, online: 1, agents: 0 });
  // still accepted while private, agents not kept
  assert.deepEqual(live.publish(ID, 'dev_1', pk([ag(1), ag(5)], 2), {}), { accepted: true });
  assert.deepEqual(frameOf(live).agents, []);
  live.setPrivate(ID, false);
  // nothing was kept while private: agents come back with each machine's next packet, in connection order
  assert.deepEqual(keys(live), []);
  live.publish(ID, 'dev_2', pk([ag(2)], 2), {});
  live.publish(ID, 'dev_1', pk([ag(1)], 3), {});
  assert.deepEqual(keys(live), [k(1), k(2)]);
});

test('a private publish still keeps the device online', () => {
  const { live, clock } = mk();
  live.setPrivate(ID, true);
  live.publish(ID, 'dev_1', pk([ag(1)]), {});
  clock.t += 60_000;
  live.publish(ID, 'dev_1', pk([ag(1)], 2), {});
  clock.t += 60_000;
  live.tick();
  assert.equal(live.row(ID)[2], 1);
});

test('a hidden island has no row, an unavailable frame, and emits gone', () => {
  const { live, events } = mk();
  live.addIsland({ id: 'isl_two', name: 'amber-cove', rev: 0 });
  live.publish(ID, 'dev_1', pk([ag(1)]), {});
  events.length = 0;
  live.setHidden(ID, true);
  assert.equal(live.row(ID), null);
  assert.deepEqual(live.rows().map((r) => r[0]), ['isl_two']);
  assert.deepEqual(frameOf(live), { id: ID, rev: 0, state: 'unavailable', agents: [] });
  assert.deepEqual(events, [{ type: 'gone', id: ID }, { type: 'island', id: ID }]);
  assert.deepEqual(live.stats(), { islands: 1, online: 0, agents: 0 });
  assert.equal(live.has(ID), true);
  // publishing to a hidden island is accepted; it emits only island (for the owner's frame), never a row
  events.length = 0;
  assert.deepEqual(live.publish(ID, 'dev_1', pk([ag(1), ag(2)], 2), {}), { accepted: true });
  assert.deepEqual(events, [{ type: 'island', id: ID }]);
  assert.equal(frameOf(live).state, 'unavailable');
  events.length = 0;
  // un-hiding emits row and island again
  live.setHidden(ID, false);
  assert.deepEqual(events, [{ type: 'row', id: ID }, { type: 'island', id: ID }]);
  assert.deepEqual(keys(live), [k(1), k(2)]);
});

test('removeIsland emits gone; an unknown island has an unavailable frame and no row', () => {
  const { live, events } = mk();
  live.publish(ID, 'dev_1', pk([ag(1)]), {});
  events.length = 0;
  live.removeIsland(ID);
  assert.deepEqual(events, [{ type: 'gone', id: ID }, { type: 'island', id: ID }]);
  assert.equal(live.has(ID), false);
  assert.equal(live.row(ID), null);
  assert.deepEqual(frameOf(live), { id: ID, rev: 0, state: 'unavailable', agents: [] });
  assert.deepEqual(live.publish(ID, 'dev_1', pk([ag(1)], 2), {}), { accepted: false, reason: 'no_island' });
  assert.deepEqual(frameOf(live, 'nope'), { id: 'nope', rev: 0, state: 'unavailable', agents: [] });
  events.length = 0;
  live.removeIsland('nope');
  assert.deepEqual(events, []);
});

test('rows are sorted by name; setName and addIsland emit row', () => {
  const { live, events } = mk();
  live.addIsland({ id: 'isl_two', name: 'amber-cove', rev: 0 });
  assert.deepEqual(events, [{ type: 'row', id: 'isl_two' }, { type: 'island', id: 'isl_two' }]);
  assert.deepEqual(live.rows(), [['isl_two', 'amber-cove', 0, 0, null], [ID, 'quiet-bay', 0, 0, null]]);
  events.length = 0;
  live.setName(ID, 'aaa-bay');
  assert.deepEqual(events, [{ type: 'row', id: ID }]);
  assert.deepEqual(live.rows().map((r) => r[0]), [ID, 'isl_two']);
  events.length = 0;
  live.setRev(ID, 2);
  assert.deepEqual(events, [{ type: 'island', id: ID }]);
  assert.equal(frameOf(live).rev, 2);
});

// The seq/instance cases of tests/hub-world.test.mjs, on the new packet.
test('stale_seq and other_instance follow the rules of the old world', () => {
  {
    const { live } = mk();
    assert.deepEqual(live.publish(ID, 'd1', pk([ag(1)], 10), {}), { accepted: true });
    assert.deepEqual(live.publish(ID, 'd1', pk([ag(2)], 5), {}), { accepted: false, reason: 'stale_seq', seq: 10 });
    assert.deepEqual(keys(live), [k(1)]);
    assert.deepEqual(live.publish(ID, 'd1', pk([ag(3)], 0), {}), { accepted: true });
    assert.deepEqual(keys(live), [k(3)]);
    assert.deepEqual(live.publish(ID, 'd1', pk([ag(3)], 0), {}), { accepted: true });
  }
  {
    const { live, clock } = mk();
    const A = { instance: 'aaaaaaaaaaaaaaaa' };
    const B = { instance: 'bbbbbbbbbbbbbbbb' };
    for (let seq = 0; seq <= 3; seq++) {
      assert.deepEqual(live.publish(ID, 'd1', pk([ag(1)], seq), A), { accepted: true });
    }
    assert.deepEqual(live.publish(ID, 'd1', pk([ag(2)], 7), B), { accepted: false, reason: 'other_instance' });
    assert.deepEqual(keys(live), [k(1)]);
    assert.deepEqual(live.publish(ID, 'd1', pk([ag(2)], 0), B), { accepted: true });
    assert.deepEqual(keys(live), [k(2)]);
    assert.deepEqual(live.publish(ID, 'd1', pk([ag(1)], 4), A), { accepted: false, reason: 'other_instance' });
    assert.deepEqual(keys(live), [k(2)]);
    clock.t += 90_000;
    assert.deepEqual(live.publish(ID, 'd1', pk([ag(1)], 5), A), { accepted: true });
    assert.deepEqual(keys(live), [k(1)]);
  }
  {
    const { live } = mk();
    assert.deepEqual(live.publish(ID, 'd1', pk([ag(1)], 1)), { accepted: true });
    assert.deepEqual(live.publish(ID, 'd1', pk([ag(1)], 2), {}), { accepted: true });
    assert.deepEqual(live.publish(ID, 'd1', pk([ag(1)], 9), { instance: 'cccccccccccccccc' }),
      { accepted: false, reason: 'other_instance' });
  }
});

test('a device that publishes to another island leaves the first one', () => {
  const { live } = mk();
  live.addIsland({ id: 'isl_two', name: 'amber-cove', rev: 0 });
  live.publish(ID, 'd1', pk([ag(1)]), {});
  live.publish('isl_two', 'd1', pk([ag(2)], 2), {});
  assert.deepEqual(keys(live), []);
  assert.equal(live.row(ID)[2], 0);
  assert.deepEqual(keys(live, 'isl_two'), [k(2)]);
});

test('a machine silent for 90 s loses its agents on tick', () => {
  const { live, clock, events } = mk();
  live.publish(ID, 'dev_1', pk([ag(1)]), {});
  clock.t += 30_000;
  live.publish(ID, 'dev_2', pk([ag(2)]), {});
  clock.t += 60_000; // dev_1 silent exactly 90 s: still online
  events.length = 0;
  live.tick();
  assert.deepEqual(events, []);
  assert.deepEqual(keys(live), [k(1), k(2)]);
  clock.t += 1;
  live.tick();
  assert.deepEqual(keys(live), [k(2)]);
  assert.deepEqual(events, [{ type: 'row', id: ID }, { type: 'island', id: ID }]);
  clock.t += 30_000;
  live.tick();
  assert.deepEqual(live.row(ID), [ID, 'quiet-bay', 0, 0, null]);
  assert.equal(frameOf(live).state, 'offline');
  assert.deepEqual(live.stats(), { islands: 1, online: 0, agents: 0 });
});

test('dropDevice and dropDevices remove agents at once', () => {
  const { live, events } = mk();
  live.addIsland({ id: 'isl_two', name: 'amber-cove', rev: 0 });
  live.publish(ID, 'dev_1', pk([ag(1)]), {});
  live.publish(ID, 'dev_2', pk([ag(2)]), {});
  live.publish('isl_two', 'dev_3', pk([ag(3)]), {});
  events.length = 0;
  live.dropDevice('dev_1');
  assert.deepEqual(keys(live), [k(2)]);
  assert.deepEqual(events, [{ type: 'row', id: ID }, { type: 'island', id: ID }]);
  live.dropDevices(['dev_2', 'dev_3', 'dev_unknown']);
  assert.deepEqual(keys(live), []);
  assert.deepEqual(keys(live, 'isl_two'), []);
  assert.deepEqual(live.stats(), { islands: 2, online: 0, agents: 0 });
  // a dropped device starts over: any seq is accepted
  assert.deepEqual(live.publish(ID, 'dev_1', pk([ag(1)], 1), {}), { accepted: true });
});

test('an island loaded at start is waking for 90 s, then offline', () => {
  const rows = [
    { id: ID, name: 'quiet-bay', hidden: false, private: false, rev: 3 },
    { id: 'isl_p', name: 'pine-cove', hidden: false, private: true, rev: 0 },
    { id: 'isl_h', name: 'hush-cove', hidden: true, private: false, rev: 0 },
    { id: 'isl_w', name: 'wren-cove', hidden: false, private: false, rev: 0 },
  ];
  const { live, clock, events } = mk({ load: rows });
  assert.deepEqual(frameOf(live), { id: ID, rev: 3, state: 'waking', agents: [] });
  assert.equal(frameOf(live, 'isl_p').state, 'private');
  assert.equal(frameOf(live, 'isl_h').state, 'unavailable');
  assert.deepEqual(live.rows().map((r) => r[0]), ['isl_p', ID, 'isl_w']); // by name
  // isl_w gets its machine back
  live.publish('isl_w', 'dev_1', pk([ag(1)]), {});
  assert.equal(frameOf(live, 'isl_w').state, 'online');
  clock.t += 90_000;
  live.publish('isl_w', 'dev_1', pk([ag(1)], 2), {});
  live.tick();
  assert.equal(frameOf(live).state, 'waking');
  events.length = 0;
  clock.t += 1;
  live.tick();
  assert.equal(frameOf(live).state, 'offline');
  // the row (offline, 0 busy) did not change; the hidden island's owner frame went from waking to offline too
  assert.deepEqual(events, [{ type: 'island', id: ID }, { type: 'island', id: 'isl_h' }]);
  assert.equal(JSON.parse(live.ownerFrame('isl_h')).state, 'offline');
  assert.equal(frameOf(live, 'isl_w').state, 'online');
  // an island added later is never waking
  live.addIsland({ id: 'isl_new', name: 'new-cove', rev: 0 });
  assert.equal(frameOf(live, 'isl_new').state, 'offline');
});

test('nothing is emitted when a packet changes nothing', () => {
  const { live, clock, events } = mk();
  live.publish(ID, 'dev_1', pk([ag(1, { room: room(1) })]), {});
  assert.deepEqual(events, [{ type: 'row', id: ID }, { type: 'island', id: ID }]);
  events.length = 0;
  for (let seq = 2; seq < 10; seq++) {
    clock.t += 5000;
    live.publish(ID, 'dev_1', pk([ag(1, { room: room(1) })], seq), {});
    live.tick();
  }
  live.setName(ID, 'quiet-bay');
  live.setRev(ID, 0);
  live.setPrivate(ID, false);
  live.setHidden(ID, false);
  assert.deepEqual(events, []);
  // a change that only touches the frame emits only island
  live.publish(ID, 'dev_1', pk([ag(1, { state: 'talking', room: room(1) })], 20), {});
  assert.deepEqual(events, [{ type: 'island', id: ID }]);
});

test('frame() returns the same string object until the island changes', () => {
  const { live } = mk();
  live.publish(ID, 'dev_1', pk([ag(1)]), {});
  const f1 = live.frame(ID);
  live.publish(ID, 'dev_1', pk([ag(1)], 2), {});
  live.tick();
  assert.ok(Object.is(live.frame(ID), f1));
  assert.ok(Object.is(live.frame(ID), f1));
  live.publish(ID, 'dev_1', pk([ag(1), ag(2)], 3), {});
  const f2 = live.frame(ID);
  assert.notEqual(f2, f1);
  assert.ok(Object.is(live.frame(ID), f2));
});

test('stats count visible islands, online islands and merged agents', () => {
  const { live } = mk();
  live.addIsland({ id: 'isl_two', name: 'amber-cove', rev: 0 });
  live.addIsland({ id: 'isl_three', name: 'cedar-cove', rev: 0 });
  live.publish(ID, 'dev_1', pk([ag(1), ag(2)]), {});
  live.publish(ID, 'dev_2', pk([ag(2), ag(3)]), {});
  live.publish('isl_two', 'dev_3', pk([ag(1)]), {});
  live.publish('isl_three', 'dev_4', pk([ag(9)]), {});
  live.setHidden('isl_three', true);
  assert.deepEqual(live.stats(), { islands: 2, online: 2, agents: 4 });
});

test('an onChange listener that throws does not break live', () => {
  const live = createLive({ now: () => T0, onChange: () => { throw new Error('boom'); } });
  live.addIsland({ id: ID, name: 'quiet-bay', rev: 0 });
  assert.deepEqual(live.publish(ID, 'dev_1', pk([ag(1)]), {}), { accepted: true });
  assert.deepEqual(keys(live), [k(1)]);
});

test('ownerFrame is the real frame of a hidden island; frame() stays unavailable for everyone else', () => {
  const { live, events } = mk();
  live.publish(ID, 'dev_1', pk([ag(1)]), {});
  const visible = live.frame(ID);
  assert.ok(Object.is(live.ownerFrame(ID), visible)); // visible: one string for owner and others
  events.length = 0;
  live.setHidden(ID, true);
  assert.equal(frameOf(live).state, 'unavailable');
  assert.ok(Object.is(live.ownerFrame(ID), visible)); // hiding changes nothing for the owner
  assert.deepEqual(events, [{ type: 'gone', id: ID }, { type: 'island', id: ID }]);
  const hiddenPub = live.frame(ID);
  live.publish(ID, 'dev_1', pk([ag(1), ag(2)], 2), {});
  assert.ok(Object.is(live.frame(ID), hiddenPub)); // others' string object does not move
  const own = JSON.parse(live.ownerFrame(ID));
  assert.equal(own.state, 'online');
  assert.deepEqual(own.agents.map((a) => a.key), [k(1), k(2)]);
  live.setHidden(ID, false);
  assert.ok(Object.is(live.frame(ID), live.ownerFrame(ID)));
  assert.deepEqual(JSON.parse(live.ownerFrame('nope')), { id: 'nope', rev: 0, state: 'unavailable', agents: [] });
  live.removeIsland(ID);
  assert.equal(JSON.parse(live.ownerFrame(ID)).state, 'unavailable');
});

// QA H-22: the owner's island colour is part of the row, so every member sees it in the list and on the island's
// sheet. Only one of the 8 palette colours (members.js ISLAND_COLORS) is ever sent; anything else is null.
test('rows carry the island colour, palette values only; setColor emits row', () => {
  const { ISLAND_COLORS } = require('../hub/members.js');
  const { live, events } = mk({ load: [
    { id: ID, name: 'quiet-bay', color: '#4a90d9' },
    { id: 'isl_two', name: 'amber-cove', color: 'red;background:url(x)' },
    { id: 'isl_3', name: 'cold-cape' },
  ] });
  assert.deepEqual(live.rows(), [['isl_two', 'amber-cove', 0, 0, null], ['isl_3', 'cold-cape', 0, 0, null],
    [ID, 'quiet-bay', 0, 0, '#4a90d9']]);
  live.setColor(ID, '#d96ca8');
  assert.deepEqual(events, [{ type: 'row', id: ID }]);
  assert.equal(live.row(ID)[4], '#d96ca8');
  events.length = 0;
  live.setColor(ID, '#d96ca8');
  assert.deepEqual(events, [], 'the same colour again changes nothing');
  for (const bad of ['#D96CA8', '#123456', 'javascript:1', 42, null, undefined]) {
    live.setColor(ID, bad);
    assert.equal(live.row(ID)[4], null, String(bad));
  }
  live.addIsland({ id: 'isl_4', name: 'dune-end', rev: 0, color: ISLAND_COLORS[2] });
  assert.equal(live.row('isl_4')[4], ISLAND_COLORS[2]);
  // the island frame stays as it was (the colour rides in the row only)
  assert.deepEqual(Object.keys(frameOf(live, 'isl_4')), ['id', 'rev', 'state', 'agents']);
  // a hidden island still has no row
  live.setHidden('isl_4', true);
  assert.equal(live.row('isl_4'), null);
});
