'use strict';
// Live island state, in RAM only (spec A3.1): islands -> devices -> agents. Never written to disk, logs or audit.
//   createLive({now, onChange}) -> live; onChange gets {type:'row', id} | {type:'island', id} | {type:'gone', id}
//   load(rows[{id, name, hidden, private, rev, color?}])   at start; those islands are 'waking' for OFFLINE_MS
//   addIsland({id, name, rev, hidden?, private?, color?}) (flags only for a new one), removeIsland(id),
//   setName(id, name), setColor(id, color), setHidden(id, bool), setPrivate(id, bool), setRev(id, rev)
//     color: one of members.js ISLAND_COLORS, anything else is kept as null (QA H-22: the row shows it to everyone)
//   publish(islandId, deviceId, packet, {instance}) -> {accepted: true} | {accepted: false, reason: 'stale_seq', seq}
//     | {accepted: false, reason: 'other_instance'} | {accepted: false, reason: 'no_island'}
//     packet is already rebuilt by packet.js. One publishing instance holds each device (`instance || 'legacy'`);
//     another takes over only with seq 0 or once the holder has been silent OFFLINE_MS (as the phase 1-3 hub did).
//   dropDevice(deviceId), dropDevices(ids)
//   row(id) -> [id, name, online 0|1, busy, color|null] | null (hidden or unknown), rows() -> visible rows by name
//   frame(id) -> JSON string of the island frame {id, rev, state, agents[{key, parent, state, toolKind, zone}]},
//     the same string object until the island changes; hidden or unknown -> state 'unavailable'
//   ownerFrame(id) -> the frame the island's owner sees: as frame() but a hidden island keeps its real frame (the owner
//     still opens it); the same object as frame() while visible; unknown -> 'unavailable'
//   has(id) (known island, hidden included), isPrivate(id) -> bool (ingest replies with it),
//   deviceOnline(deviceId) -> bool (it sent within OFFLINE_MS; /api/v1/me's device list),
//   stats() -> {islands, online, agents} (visible only), tick()
// Merge: agents of the online devices, first-connected device first, duplicate keys dropped, cut at MAX_AGENTS;
// a parent left outside the merged set becomes null. Zones: each island maps at most MAX_ROOMS rooms to letters;
// a new room takes the smallest free letter, else the letter of the unused room seen longest ago, else null.
// Events fire only when the row or a frame string (frame or ownerFrame) really changed. No timers here: the server
// calls tick().

const { viewerState, MAX_AGENTS } = require('./packet.js');
const { ISLAND_COLORS } = require('./members.js');

const OFFLINE_MS = 90_000;
const MAX_ROOMS = 26;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const BUSY = new Set(['working', 'thinking', 'talking']);

const paletteColor = (c) => (typeof c === 'string' && ISLAND_COLORS.includes(c) ? c : null);
const unavailable = (id) => JSON.stringify({ id, rev: 0, state: 'unavailable', agents: [] });

function createLive({ now = Date.now, onChange = () => {} } = {}) {
  // id -> {id, name, hidden, private, rev, loadedAt, devices: Map(deviceId -> dev), rooms: Map(room -> {letter, seen}),
  //        view: {online, busy, count}, rowStr, frameStr, ownStr}
  const islands = new Map();
  const deviceIsland = new Map(); // deviceId -> island id
  const emit = (e) => {
    try {
      onChange(e);
    } catch {
      /* a listener must not break live state */
    }
  };
  const isOnline = (d) => now() - d.lastAt <= OFFLINE_MS;

  // Gives every merged agent its zone letter. Rooms in use are refreshed first so they are never taken back.
  function zones(isl, agents) {
    const t = now();
    for (const a of agents) {
      const r = a.room !== null && isl.rooms.get(a.room);
      if (r) r.seen = t;
    }
    const inUse = new Set();
    for (const a of agents) if (a.room !== null) inUse.add(a.room);
    return agents.map((a) => {
      if (a.room === null) return null;
      let r = isl.rooms.get(a.room);
      if (!r) {
        let letter = null;
        if (isl.rooms.size < MAX_ROOMS) {
          const used = new Set([...isl.rooms.values()].map((x) => x.letter));
          letter = [...LETTERS].find((l) => !used.has(l));
        } else {
          let oldest = null;
          for (const [room, x] of isl.rooms) {
            if (!inUse.has(room) && (oldest === null || x.seen < isl.rooms.get(oldest).seen)) oldest = room;
          }
          if (oldest === null) return null; // all 26 in use: this room gets no letter and is not remembered
          letter = isl.rooms.get(oldest).letter;
          isl.rooms.delete(oldest);
        }
        r = { letter, seen: t };
        isl.rooms.set(a.room, r);
      }
      return r.letter;
    });
  }

  // Parents always point inside their own packet (packet.js), so the first-device-wins merge cannot form a cycle.
  function merge(isl) {
    const out = [];
    const keys = new Set();
    for (const d of isl.devices.values()) {
      if (!isOnline(d)) continue;
      for (const a of d.agents) {
        if (out.length >= MAX_AGENTS) break;
        if (keys.has(a.key)) continue;
        keys.add(a.key);
        out.push(a);
      }
    }
    const letters = zones(isl, out);
    return out.map((a, i) => ({
      key: a.key,
      parent: a.parent !== null && keys.has(a.parent) ? a.parent : null,
      state: viewerState(a),
      toolKind: a.toolKind,
      zone: letters[i],
    }));
  }

  // The state as the owner sees it (hidden does not count; frame() replaces a hidden island's whole frame).
  function stateOf(isl, online) {
    if (isl.private) return 'private';
    if (online) return 'online';
    if (isl.loadedAt !== null && isl.devices.size === 0 && now() - isl.loadedAt <= OFFLINE_MS) return 'waking';
    return 'offline';
  }

  // Rebuilds the view, row and frame; emits only what changed (string compare).
  function refresh(isl) {
    for (const d of isl.devices.values()) if (!isOnline(d)) d.agents = []; // a silent machine keeps nothing
    const online = [...isl.devices.values()].some(isOnline);
    const agents = isl.private ? [] : merge(isl);
    const busy = agents.reduce((n, a) => n + (BUSY.has(a.state) ? 1 : 0), 0);
    isl.view = { online, busy, count: agents.length };
    const state = stateOf(isl, online);
    if (state !== 'waking') isl.loadedAt = null; // waking never comes back once over
    const rowStr = isl.hidden ? null : JSON.stringify([isl.id, isl.name, online ? 1 : 0, busy, isl.color]);
    const ownStr = JSON.stringify({ id: isl.id, rev: isl.rev, state, agents: state === 'online' ? agents : [] });
    const ownChanged = ownStr !== isl.ownStr;
    if (ownChanged) isl.ownStr = ownStr; // otherwise keep the cached string object
    const frameStr = isl.hidden ? unavailable(isl.id) : isl.ownStr;
    const rowChanged = rowStr !== isl.rowStr;
    const frameChanged = frameStr !== isl.frameStr;
    isl.rowStr = rowStr;
    if (frameChanged) isl.frameStr = frameStr; // visible: the very object ownerFrame() returns
    if (rowChanged) emit({ type: rowStr === null ? 'gone' : 'row', id: isl.id });
    if (frameChanged || ownChanged) emit({ type: 'island', id: isl.id });
  }

  function create({ id, name, hidden = false, private: priv = false, rev = 0, color = null }, loadedAt) {
    const isl = {
      id, name, color: paletteColor(color), hidden: !!hidden, private: !!priv, rev: Number.isSafeInteger(rev) ? rev : 0, loadedAt,
      devices: new Map(), rooms: new Map(), view: { online: false, busy: 0, count: 0 }, rowStr: null, frameStr: null,
      ownStr: null,
    };
    islands.set(id, isl);
    return isl;
  }

  function detach(deviceId) {
    const id = deviceIsland.get(deviceId);
    deviceIsland.delete(deviceId);
    const isl = id !== undefined && islands.get(id);
    if (!isl) return null;
    isl.devices.delete(deviceId);
    return isl;
  }

  function set(id, fn) {
    const isl = islands.get(id);
    if (!isl) return;
    fn(isl);
    refresh(isl);
  }

  return {
    load(rows) {
      const t = now();
      for (const r of rows) refresh(create(r, t));
    },
    addIsland({ id, name, rev = 0, hidden = false, private: priv = false, color }) {
      const isl = islands.get(id);
      if (isl) {
        return set(id, (x) => {
          x.name = name;
          x.rev = rev;
          if (color !== undefined) x.color = paletteColor(color);
        });
      }
      refresh(create({ id, name, rev, hidden, private: priv, color }, null));
    },
    removeIsland(id) {
      const isl = islands.get(id);
      if (!isl) return;
      for (const d of isl.devices.keys()) deviceIsland.delete(d);
      islands.delete(id);
      emit({ type: 'gone', id });
      if (isl.frameStr !== unavailable(id)) emit({ type: 'island', id });
    },
    setName(id, name) { set(id, (x) => { x.name = name; }); },
    setColor(id, color) { set(id, (x) => { x.color = paletteColor(color); }); },
    setHidden(id, hidden) { set(id, (x) => { x.hidden = !!hidden; }); },
    setPrivate(id, priv) {
      set(id, (x) => {
        x.private = !!priv;
        if (x.private) for (const d of x.devices.values()) d.agents = []; // nothing is kept while private
      });
    },
    setRev(id, rev) { set(id, (x) => { x.rev = Number.isSafeInteger(rev) ? rev : 0; }); },

    publish(islandId, deviceId, packet, { instance = null } = {}) {
      const isl = islands.get(islandId);
      if (!isl) return { accepted: false, reason: 'no_island' };
      const key = instance || 'legacy';
      const dev = isl.devices.get(deviceId);
      if (dev && dev.instance !== key) {
        if (packet.seq !== 0 && now() - dev.lastAt < OFFLINE_MS) return { accepted: false, reason: 'other_instance' };
      } else if (dev && packet.seq < dev.seq && packet.seq !== 0) {
        return { accepted: false, reason: 'stale_seq', seq: dev.seq };
      }
      const from = deviceIsland.get(deviceId);
      if (from !== undefined && from !== islandId) {
        const old = detach(deviceId);
        if (old) refresh(old);
      }
      const agents = isl.private ? [] : packet.agents.map((a) => ({
        key: a.key, parent: a.parent, state: a.state, toolKind: a.toolKind, waitReason: a.waitReason, room: a.room,
      }));
      if (dev) Object.assign(dev, { lastAt: now(), instance: key, seq: packet.seq, agents }); // keeps its place
      else isl.devices.set(deviceId, { lastAt: now(), instance: key, seq: packet.seq, agents });
      deviceIsland.set(deviceId, islandId);
      refresh(isl);
      return { accepted: true };
    },
    dropDevice(deviceId) {
      const isl = detach(deviceId);
      if (isl) refresh(isl);
    },
    dropDevices(ids) {
      const touched = new Set();
      for (const d of ids) {
        const isl = detach(d);
        if (isl) touched.add(isl);
      }
      for (const isl of touched) refresh(isl);
    },

    row(id) {
      const isl = islands.get(id);
      return isl && isl.rowStr !== null ? JSON.parse(isl.rowStr) : null;
    },
    rows() {
      const out = [];
      for (const isl of islands.values()) if (!isl.hidden) out.push(isl);
      out.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
      return out.map((isl) => [isl.id, isl.name, isl.view.online ? 1 : 0, isl.view.busy, isl.color]);
    },
    frame(id) {
      const isl = islands.get(id);
      return isl ? isl.frameStr : unavailable(id);
    },
    ownerFrame(id) {
      const isl = islands.get(id);
      return isl ? isl.ownStr : unavailable(id);
    },
    has(id) { return islands.has(id); },
    isPrivate(id) { return islands.get(id)?.private === true; },
    deviceOnline(deviceId) {
      const d = islands.get(deviceIsland.get(deviceId))?.devices.get(deviceId);
      return !!d && isOnline(d);
    },
    stats() {
      let n = 0;
      let online = 0;
      let agents = 0;
      for (const isl of islands.values()) {
        if (isl.hidden) continue;
        n++;
        if (isl.view.online) online++;
        agents += isl.view.count;
      }
      return { islands: n, online, agents };
    },
    // Only islands whose state can move with time: a device known, or still waking.
    tick() {
      for (const isl of islands.values()) if (isl.devices.size > 0 || isl.loadedAt !== null) refresh(isl);
    },
    _roomCount(id) {
      const isl = islands.get(id);
      return isl ? isl.rooms.size : 0;
    },
  };
}

module.exports = { createLive, OFFLINE_MS, MAX_ROOMS };
