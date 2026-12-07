import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const P = require('../hub/packet.js');
const { cleanPacket, viewerState, MAX_AGENTS, STATES, TOOL_KINDS, WAIT_REASONS, VENDORS } = P;

const K = (n) => n.toString(16).padStart(16, '0');
const A = K(0xa);
const B = K(0xb);
const C = K(0xc);
const ROOM = '5d0e9c3311aa42f0';
const IDLE_A = { key: A, parent: null, state: 'idle', toolKind: null, waitReason: null, room: null };
const pk = (agents, extra = {}) => ({ v: 1, seq: 7, vendors: [], agents, ...extra });
const ok = (body) => {
  const r = cleanPacket(body);
  assert.equal(r.ok, true, r.error);
  return r.value;
};
const bad = (body) => {
  const r = cleanPacket(body);
  assert.equal(r.ok, false);
  assert.equal(typeof r.error, 'string');
};

test('constants', () => {
  assert.equal(MAX_AGENTS, 32);
  assert.deepEqual(STATES, ['starting', 'thinking', 'tool', 'talking', 'waiting_human', 'idle', 'done', 'error']);
  assert.deepEqual(TOOL_KINDS, ['read', 'edit', 'shell', 'search', 'web', 'mcp', 'subagent', 'other']);
  assert.deepEqual(WAIT_REASONS, ['permission', 'question', 'input']);
  assert.deepEqual(VENDORS, ['claude', 'codex', 'opencode', 'gemini', 'antigravity']);
});

test('a body that is not an object is an error', () => {
  for (const b of [null, undefined, 1, 'x', [], true]) bad(b);
});

test('v other than 1 is an error', () => {
  for (const v of [undefined, 0, 2, '1', 1.5]) bad({ v, seq: 0, agents: [] });
});

test('seq that is not a safe integer >= 0 is an error', () => {
  for (const seq of [undefined, -1, 1.5, '3', 2 ** 53, NaN, Infinity, null]) bad({ v: 1, seq, agents: [] });
  assert.equal(ok({ v: 1, seq: 0, agents: [] }).seq, 0);
  assert.equal(ok({ v: 1, seq: Number.MAX_SAFE_INTEGER, agents: [] }).seq, Number.MAX_SAFE_INTEGER);
});

test('agents that is not an array is an error', () => {
  for (const agents of [undefined, null, {}, 'a', 3]) bad({ v: 1, seq: 0, agents });
});

test('the value has exactly the documented keys, in every agent', () => {
  const v = ok(pk([
    { key: A, parent: null, state: 'tool', toolKind: 'edit', room: ROOM, source: 'hook' },
    { key: B, parent: A, state: 'waiting_human', waitReason: 'permission', room: ROOM },
    { key: C },
  ], { vendors: ['claude'] }));
  assert.deepEqual(Object.keys(v), ['v', 'seq', 'vendors', 'agents']);
  for (const a of v.agents) {
    assert.deepEqual(Object.keys(a), ['key', 'parent', 'state', 'toolKind', 'waitReason', 'room']);
    assert.equal(Object.getPrototypeOf(a), Object.prototype);
  }
  const ag = (key, parent, state, toolKind, waitReason, room) => ({ key, parent, state, toolKind, waitReason, room });
  assert.deepEqual(v.agents[0], ag(A, null, 'tool', 'edit', null, ROOM));
  assert.deepEqual(v.agents[1], ag(B, A, 'waiting_human', null, 'permission', ROOM));
  assert.deepEqual(v.agents[2], ag(C, null, 'idle', null, null, null));
});

test('unknown top-level and agent keys are ignored, not an error', () => {
  const agents = [{ key: A, state: 'idle', model: 'x', cwd: '/home' }];
  const v = ok({ v: 1, seq: 1, agents, share: 'x', private: 1 });
  assert.deepEqual(v, { v: 1, seq: 1, vendors: [], agents: [IDLE_A] });
});

test('more than 32 agents keeps the first 32', () => {
  const agents = Array.from({ length: 40 }, (_, i) => ({ key: K(i + 1), state: 'idle' }));
  const v = ok(pk(agents));
  assert.equal(v.agents.length, 32);
  assert.deepEqual(v.agents.map((a) => a.key), agents.slice(0, 32).map((a) => a.key));
});

test('1000 agents become 32', () => {
  const agents = Array.from({ length: 1000 }, (_, i) => ({ key: K(i + 1), state: 'thinking', room: K(i + 5000) }));
  assert.equal(ok(pk(agents)).agents.length, 32);
});

test('an agent without a valid key is dropped', () => {
  const v = ok(pk([
    null, 'x', 3, [], {}, { key: 5 }, { key: 'ABCDEF0123456789' }, { key: 'abc' },
    { key: A + '0' }, { key: ' ' + A.slice(1) },
    { key: A },
  ]));
  assert.deepEqual(v.agents.map((a) => a.key), [A]);
});

test('the first 32 entries are taken before invalid ones are dropped', () => {
  const agents = [...Array.from({ length: 32 }, () => ({ key: 'nope' })), { key: A }];
  assert.equal(ok(pk(agents)).agents.length, 0);
});

test('a duplicate key keeps the first', () => {
  const v = ok(pk([{ key: A, state: 'thinking' }, { key: A, state: 'error' }, { key: B }]));
  assert.deepEqual(v.agents.map((a) => [a.key, a.state]), [[A, 'thinking'], [B, 'idle']]);
});

test('an unknown state becomes idle', () => {
  for (const state of [undefined, 'working', 'IDLE', 3, null, 'constructor', '__proto__', 'toString']) {
    assert.equal(ok(pk([{ key: A, state }])).agents[0].state, 'idle');
  }
  for (const state of STATES) assert.equal(ok(pk([{ key: A, state }])).agents[0].state, state);
});

test('toolKind is kept only when state is tool; unknown becomes other', () => {
  assert.equal(ok(pk([{ key: A, state: 'tool', toolKind: 'shell' }])).agents[0].toolKind, 'shell');
  for (const toolKind of [undefined, null, 'bash', 7, 'constructor']) {
    assert.equal(ok(pk([{ key: A, state: 'tool', toolKind }])).agents[0].toolKind, 'other');
  }
  for (const state of STATES.filter((s) => s !== 'tool')) {
    assert.equal(ok(pk([{ key: A, state, toolKind: 'edit' }])).agents[0].toolKind, null);
  }
});

test('waitReason is kept only when state is waiting_human; unknown becomes input', () => {
  assert.equal(ok(pk([{ key: A, state: 'waiting_human', waitReason: 'question' }])).agents[0].waitReason, 'question');
  for (const waitReason of [undefined, null, 'perm', 1, 'hasOwnProperty']) {
    assert.equal(ok(pk([{ key: A, state: 'waiting_human', waitReason }])).agents[0].waitReason, 'input');
  }
  for (const state of STATES.filter((s) => s !== 'waiting_human')) {
    assert.equal(ok(pk([{ key: A, state, waitReason: 'permission' }])).agents[0].waitReason, null);
  }
});

test('a parent that is not the key of another agent in the packet becomes null', () => {
  const v = ok(pk([
    { key: A, parent: C }, // C not in packet
    { key: B, parent: B }, // itself
    { key: K(1), parent: 'zz' },
    { key: K(2), parent: 42 },
    { key: K(3), parent: A }, // good
    { key: K(4), parent: K(9) }, // K(9) is later dropped (invalid) — absent
  ]));
  assert.deepEqual(v.agents.map((a) => a.parent), [null, null, null, null, A, null]);
});

test('a parent naming a dropped duplicate or an agent past 32 becomes null', () => {
  const agents = Array.from({ length: 33 }, (_, i) => ({ key: K(i + 1) }));
  agents[0].parent = K(33); // 33rd is cut
  assert.equal(ok(pk(agents)).agents[0].parent, null);
});

test('a parent cycle (a→b→a) is cut', () => {
  const v = ok(pk([{ key: A, parent: B }, { key: B, parent: A }, { key: C, parent: A }]));
  assert.deepEqual(v.agents.map((a) => a.parent), [null, null, A]);
});

test('longer parent cycles are cut; chains into a cycle keep their link', () => {
  const k = [1, 2, 3, 4, 5].map(K);
  const v = ok(pk([
    { key: k[0], parent: k[1] }, { key: k[1], parent: k[2] }, { key: k[2], parent: k[0] }, // cycle of 3
    { key: k[3], parent: k[0] }, { key: k[4], parent: k[3] }, // tail into the cycle
  ]));
  assert.deepEqual(v.agents.map((a) => a.parent), [null, null, null, k[0], k[3]]);
  const long = Array.from({ length: 32 }, (_, i) => ({ key: K(i + 1), parent: K(((i + 1) % 32) + 1) }));
  assert.ok(ok(pk(long)).agents.every((a) => a.parent === null));
});

test('a room of the wrong shape becomes null', () => {
  for (const room of [undefined, null, 'x', ROOM.toUpperCase(), ROOM + '0', 12, {}]) {
    assert.equal(ok(pk([{ key: A, room }])).agents[0].room, null);
  }
  assert.equal(ok(pk([{ key: A, room: ROOM }])).agents[0].room, ROOM);
});

test('vendors keeps only known values, at most 8', () => {
  const mixed = ['claude', 'evil', 3, null, 'codex', 'claude'];
  assert.deepEqual(ok(pk([], { vendors: mixed })).vendors, ['claude', 'codex']);
  for (const vendors of [undefined, null, 'claude', { 0: 'claude' }]) {
    assert.deepEqual(ok(pk([], { vendors })).vendors, []);
  }
  const many = Array.from({ length: 20 }, (_, i) => VENDORS[i % VENDORS.length]);
  const v = ok(pk([], { vendors: many })).vendors;
  assert.ok(v.length <= 8);
  assert.ok(v.every((x) => VENDORS.includes(x)));
});

test('a huge vendors array is not scanned past what is needed', () => {
  const vendors = new Array(1e6).fill('nope');
  vendors.unshift('claude');
  assert.deepEqual(ok(pk([], { vendors })).vendors, ['claude']);
});

test('__proto__ and constructor keys cannot pollute the value', () => {
  const body = JSON.parse(`{"v":1,"seq":1,"__proto__":{"polluted":1},"constructor":{"x":1},
    "vendors":["__proto__","constructor"],
    "agents":[{"key":"${A}","__proto__":{"state":"error","isAdmin":true},"constructor":1,"parent":"__proto__",
      "state":"__proto__","room":"constructor"}]}`);
  const v = ok(body);
  assert.deepEqual(v, { v: 1, seq: 1, vendors: [], agents: [IDLE_A] });
  assert.equal(v.polluted, undefined);
  assert.equal(v.agents[0].isAdmin, undefined);
  assert.equal({}.polluted, undefined);
  assert.equal(Object.getPrototypeOf(v), Object.prototype);
});

test('inherited fields on an agent are not read', () => {
  const proto = { key: A, state: 'error' };
  const agent = Object.create(proto);
  assert.equal(ok(pk([agent])).agents.length, 0);
});

test('viewerState maps packet state to the viewer state', () => {
  const vs = (state, extra = {}) => viewerState({ state, toolKind: null, waitReason: null, ...extra });
  assert.equal(vs('starting'), 'idle');
  assert.equal(vs('thinking'), 'thinking');
  assert.equal(vs('tool', { toolKind: 'edit' }), 'working');
  assert.equal(vs('talking'), 'talking');
  assert.equal(vs('waiting_human', { waitReason: 'permission' }), 'permission');
  assert.equal(vs('waiting_human', { waitReason: 'question' }), 'waiting');
  assert.equal(vs('waiting_human', { waitReason: 'input' }), 'waiting');
  assert.equal(vs('idle'), 'idle');
  assert.equal(vs('done'), 'done');
  assert.equal(vs('error'), 'error');
  assert.equal(vs('bogus'), 'idle');
});
