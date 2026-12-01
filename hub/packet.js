'use strict';
// The machine packet v1 (spec C5), checked and rebuilt. Nothing from the body is passed through: every value that
// comes back is built fresh from the documented fields, read as own properties only (SEC-8).
//   cleanPacket(body) -> {ok:true, value:{v:1, seq, vendors,
//                                         agents:[{key, parent, state, toolKind, waitReason, room}]}}
//                      | {ok:false, error}
//   viewerState(agent) -> the state a viewer draws ('working'|'thinking'|'talking'|'permission'|'waiting'|'idle'|...)
//   MAX_AGENTS, STATES, TOOL_KINDS, WAIT_REASONS, VENDORS
// Only a non-object body, v !== 1, a bad seq or a non-array agents is an error. Everything else is mended: unknown
// keys are ignored, agents past 32 are cut, agents without a valid key are dropped, duplicates keep the first,
// unknown enums fall back, parents that are not another agent in the packet (or sit in a cycle) become null.

const MAX_AGENTS = 32;
const MAX_VENDORS = 8;
const STATES = ['starting', 'thinking', 'tool', 'talking', 'waiting_human', 'idle', 'done', 'error'];
const TOOL_KINDS = ['read', 'edit', 'shell', 'search', 'web', 'mcp', 'subagent', 'other'];
const WAIT_REASONS = ['permission', 'question', 'input'];
// Spec C5 calls vendors "an enum" without listing it; these are the connector's vendors.
const VENDORS = ['claude', 'codex', 'opencode', 'gemini', 'antigravity'];
const HEX16 = /^[0-9a-f]{16}$/;

const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const own = (o, k) => (Object.hasOwn(o, k) ? o[k] : undefined);
const hex16 = (v) => (typeof v === 'string' && HEX16.test(v) ? v : null);
const pick = (v, list, fallback) => (typeof v === 'string' && list.includes(v) ? v : fallback);
const fail = (error) => ({ ok: false, error });

function cleanVendors(raw) {
  const out = [];
  if (!Array.isArray(raw)) return out;
  // Stop once every vendor is in: a huge array costs no more than its first known values.
  for (let i = 0; i < raw.length && out.length < Math.min(MAX_VENDORS, VENDORS.length); i++) {
    const v = raw[i];
    if (typeof v === 'string' && VENDORS.includes(v) && !out.includes(v)) out.push(v);
  }
  return out;
}

// Every agent whose parent chain loops back to itself loses its parent; agents that only lead into a loop keep theirs.
function cutCycles(agents) {
  const byKey = new Map(agents.map((a) => [a.key, a]));
  const done = new Set();
  for (const start of agents) {
    const path = [];
    const onPath = new Map();
    let a = start;
    while (a && !done.has(a.key) && !onPath.has(a.key)) {
      onPath.set(a.key, path.length);
      path.push(a);
      a = a.parent === null ? null : byKey.get(a.parent);
    }
    if (a && onPath.has(a.key)) for (const c of path.slice(onPath.get(a.key))) c.parent = null;
    for (const p of path) done.add(p.key);
  }
}

function cleanPacket(body) {
  if (!isObj(body)) return fail('body must be an object');
  if (own(body, 'v') !== 1) return fail('v must be 1');
  const seq = own(body, 'seq');
  if (!Number.isSafeInteger(seq) || seq < 0) return fail('seq must be an integer >= 0');
  const rawAgents = own(body, 'agents');
  if (!Array.isArray(rawAgents)) return fail('agents must be an array');

  const agents = [];
  const rawParents = [];
  const keys = new Set();
  const n = Math.min(rawAgents.length, MAX_AGENTS);
  for (let i = 0; i < n; i++) {
    const s = rawAgents[i];
    if (!isObj(s)) continue;
    const key = hex16(own(s, 'key'));
    if (key === null || keys.has(key)) continue;
    keys.add(key);
    const state = pick(own(s, 'state'), STATES, 'idle');
    agents.push({
      key,
      parent: null,
      state,
      toolKind: state === 'tool' ? pick(own(s, 'toolKind'), TOOL_KINDS, 'other') : null,
      waitReason: state === 'waiting_human' ? pick(own(s, 'waitReason'), WAIT_REASONS, 'input') : null,
      room: hex16(own(s, 'room')),
    });
    rawParents.push(hex16(own(s, 'parent')));
  }
  agents.forEach((a, i) => {
    const p = rawParents[i];
    a.parent = p !== null && p !== a.key && keys.has(p) ? p : null;
  });
  cutCycles(agents);
  return { ok: true, value: { v: 1, seq, vendors: cleanVendors(own(body, 'vendors')), agents } };
}

const VIEWER = { starting: 'idle', thinking: 'thinking', tool: 'working', talking: 'talking', idle: 'idle',
  done: 'done', error: 'error' };
function viewerState(agent) {
  const s = agent && agent.state;
  if (s === 'waiting_human') return agent.waitReason === 'permission' ? 'permission' : 'waiting';
  return typeof s === 'string' && Object.hasOwn(VIEWER, s) ? VIEWER[s] : 'idle';
}

module.exports = { cleanPacket, viewerState, MAX_AGENTS, STATES, TOOL_KINDS, WAIT_REASONS, VENDORS };
