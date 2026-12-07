'use strict';
// Viewer streams (spec A3.2): one SSE stream per browser tab, either on the island list or watching one island.
//   createStreams({live, now, random, limits, pingMs, check, setInterval, clearInterval}) -> streams
//   open(res, who, watch) -> {ok: true, sid}
//     | {ok: false, reason: 'user_cap' | 'device_cap' | 'ip_cap' | 'hub_cap' | 'closed'}
//     'closed': res was already destroyed/ended or a first write failed; the stream is in no set and holds no slot.
//     who = {userId, tokenHash, ip, islandId, role, waitlist, deviceId?, own?}. A stream with `own` is view-only: it
//     watches that island for good and gets only `island` frames of it, `ping` and, at shutdown, `restarting`; its
//     userId is the island owner's (view.js), so endUser closes it too.
//     perIp counts by http.js limitKey(who.ip): an IPv6 client's whole /64 is one IP.
//     perUser (5) counts an account's browser streams; perAccount (8) its browser AND view-only streams together
//     (review H2: 3 tabs plus one view stream from each of its 5 machines); either refuses with 'user_cap'.
//     View-only streams also count toward perIp and total; at most VIEW_ONLY_PER_DEVICE per deviceId (the next one, or
//     one without a deviceId, is refused with 'device_cap').
//     A normal stream gets `hello` {sid, now, retryMs, you: {islandId, role, waitlist}}, then `world` {islands} on
//     the list, or the `island` frame of `watch`. Watching a hidden island sends its 'unavailable' frame then `world`
//     and leaves the stream on the list; an unknown one does the same (open never fails for it).
//     Owner path: a stream whose who.islandId (normal) or who.own (view-only) is the island gets live.ownerFrame, so
//     the owner of a hidden island keeps watching its real frame; everyone else gets live.frame ('unavailable').
//   watch(sid, tokenHash, islandId | null) -> 'ok' | 'not_yours' (another session's sid, or a view-only stream)
//     | 'no_stream' (unknown sid: closed, or cut by the buffer valve) | 'not_found' (live.has(islandId) false). null
//     goes back to the list and sends `world`.
//   onLive(event)     wire to live's onChange ({type: 'row'|'gone'|'island', id})
//   endUser(userId), endSession(tokenHash), endDevice(deviceId)   close those streams now
//   notice(userId, payload)   a `notice` to that user's normal streams
//   count() -> open streams; stats() -> {streams, watched: islands with at least one watcher}
//   kinds() -> {list, island, view}: normal streams on the list, normal streams watching an island, view-only streams
//   closeAll() -> `restarting` with `retry:` RESTART_MIN_MS..+RESTART_SPREAD_MS, ends all
// Valves: list changes are collected and sent as one `world.patch` {up: rows, rm: ids} every PATCH_EVERY_MS, only to
// streams on the list; more than PATCH_MAX_ROWS ids in one window send `world` instead. Each id resolves to its final
// state at send time (a row -> up, hidden or removed -> rm). `island` frames go at most once per ISLAND_EVERY_MS per
// island: the first at once, later ones folded into one trailing send of the newest frame. Every frame is built once
// and the same string is written to every stream that gets it; `world` is rebuilt lazily after a change.
// A 'gone' island sends its 'unavailable' frame to its non-owner watchers and puts them back on the list (a `world`
// follows); a removed island does that to every watcher (view-only streams stay attached to their island).
// Rights: every ping calls check(who) per stream (false or a throw closes it); a stream with more than MAX_BUFFERED
// bytes unsent is closed at its next write. No frame carries a viewer count.
// Timers only through the injected setInterval / clearInterval (a one-shot clears itself), so tests drive a fake clock.

const crypto = require('node:crypto');
const { limitKey } = require('./http.js');

const LIMITS = Object.freeze({ perUser: 5, perAccount: 8, perIp: 20, total: 5000 });
const VIEW_ONLY_PER_DEVICE = 2;
const PATCH_EVERY_MS = 5000;
const ISLAND_EVERY_MS = 1000;
const MAX_BUFFERED = 256 * 1024;
const PATCH_MAX_ROWS = 200;
const PING_MS = 25_000;
const RETRY_MS = 3000;
const RESTART_MIN_MS = 5000;
const RESTART_SPREAD_MS = 15000;

const frame = (event, json) => `event: ${event}\ndata: ${json}\n\n`;

function createStreams({
  live, now = Date.now, random = Math.random, limits = {}, pingMs = PING_MS, check = () => true,
  setInterval: setIv = setInterval, clearInterval: clearIv = clearInterval,
} = {}) {
  const lim = { ...LIMITS, ...limits };
  const streams = new Map(); // sid -> {sid, res, who, viewOnly, watching: islandId | null}
  const watchers = new Map(); // islandId -> Set(stream)
  const perUser = new Map(); // browser streams
  const perAccount = new Map(); // browser and view-only streams, by userId
  const perIp = new Map();
  const perDevice = new Map();
  const changed = new Set(); // row ids changed in this patch window
  const lastSent = new Map(); // islandId -> ms of the last island send (valve)
  const lastData = new Map(); // islandId -> frame data every non-owner watcher holds (skip an unchanged send)
  const lastOwn = new Map(); // islandId -> frame data every owner watcher holds
  const pending = new Map(); // islandId -> one-shot timer of the trailing send
  let worldText = null;
  let closed = false;

  const bump = (m, k, d) => {
    if (k === undefined || k === null) return;
    const n = (m.get(k) || 0) + d;
    if (n > 0) m.set(k, n);
    else m.delete(k);
  };
  const once = (fn, ms) => {
    const t = setIv(() => {
      clearIv(t);
      fn();
    }, ms);
    return t;
  };
  const ownerOf = (s, id) => (s.viewOnly ? s.who.own === id : s.who.islandId != null && s.who.islandId === id);
  const worldFrame = () => (worldText ??= frame('world', JSON.stringify({ islands: live.rows() })));

  function write(s, text) {
    if (!streams.has(s.sid)) return false;
    if (s.res.destroyed || s.res.writableEnded || s.res.writableLength > MAX_BUFFERED) {
      close(s);
      return false;
    }
    try {
      s.res.write(text);
      return true;
    } catch {
      close(s);
      return false;
    }
  }

  function unwatch(s) {
    const id = s.watching;
    if (id === null) return;
    s.watching = null;
    const set = watchers.get(id);
    if (!set) return;
    set.delete(s);
    if (set.size === 0) {
      watchers.delete(id);
      lastData.delete(id);
      lastOwn.delete(id);
      lastSent.delete(id);
      const t = pending.get(id);
      if (t !== undefined) clearIv(t);
      pending.delete(id);
    }
  }

  // Subscribes s to id and sends it the current frame, alone.
  function attach(s, id) {
    if (!streams.has(s.sid)) return false; // closed meanwhile: never left in watchers
    const owner = ownerOf(s, id) && live.has(id);
    const data = owner ? live.ownerFrame(id) : live.frame(id);
    if (!s.viewOnly && !owner && live.row(id) === null) {
      // Stays on the list, and gets the list with it: the page needs no second request for it.
      return write(s, frame('island', data)) && write(s, worldFrame());
    }
    s.watching = id;
    let set = watchers.get(id);
    if (!set) watchers.set(id, (set = new Set()));
    set.add(s);
    const last = owner ? lastOwn : lastData;
    if (last.get(id) !== data) last.delete(id); // watchers disagree: the next send must go out
    write(s, frame('island', data));
  }

  function close(s) {
    if (!streams.delete(s.sid)) return;
    unwatch(s);
    const w = s.who;
    if (s.viewOnly) bump(perDevice, w.deviceId, -1);
    else bump(perUser, w.userId, -1);
    bump(perAccount, w.userId, -1);
    bump(perIp, limitKey(w.ip), -1);
    try {
      s.res.end();
    } catch {
      /* already gone */
    }
  }

  function sendIsland(id) {
    const set = watchers.get(id);
    if (!set) return;
    const data = live.frame(id);
    const own = live.ownerFrame(id);
    const sendPub = lastData.get(id) !== data;
    const sendOwn = lastOwn.get(id) !== own;
    if (!sendPub && !sendOwn) return;
    lastSent.set(id, now());
    // One string per audience; while the island is visible both are the same object.
    const text = sendPub ? frame('island', data) : null;
    const ownText = !sendOwn ? null : own === data && text !== null ? text : frame('island', own);
    if (sendPub) lastData.set(id, data);
    if (sendOwn) lastOwn.set(id, own);
    for (const s of [...set]) {
      const t = ownerOf(s, id) ? ownText : text;
      if (t !== null) write(s, t);
    }
  }

  function queueIsland(id) {
    if (!watchers.has(id) || pending.has(id)) return; // a pending trailing send carries the newest frame
    const wait = ISLAND_EVERY_MS - (now() - (lastSent.get(id) ?? -Infinity));
    if (wait <= 0) return sendIsland(id);
    pending.set(
      id,
      once(() => {
        pending.delete(id);
        sendIsland(id);
      }, wait),
    );
  }

  function gone(id) {
    const set = watchers.get(id);
    if (!set) return;
    const known = live.has(id); // hidden (the owner keeps watching) or removed (nobody does)
    const data = live.frame(id);
    const text = frame('island', data);
    for (const s of [...set]) {
      if (known && ownerOf(s, id)) continue; // an 'island' event follows with any change of the owner frame
      if (s.viewOnly) {
        write(s, text);
        continue;
      }
      unwatch(s); // back on the list: 'unavailable', then the list as it is now (without this island)
      if (write(s, text)) write(s, worldFrame());
    }
    if (watchers.has(id)) {
      lastData.set(id, data);
      if (!known) lastOwn.set(id, data);
      lastSent.set(id, now());
    }
  }

  function flushPatch() {
    if (changed.size === 0) return;
    let text;
    if (changed.size > PATCH_MAX_ROWS) text = worldFrame();
    else {
      const up = [];
      const rm = [];
      for (const id of changed) {
        const row = live.row(id);
        if (row) up.push(row);
        else rm.push(id);
      }
      text = frame('world.patch', JSON.stringify({ up, rm }));
    }
    changed.clear();
    for (const s of [...streams.values()]) if (!s.viewOnly && s.watching === null) write(s, text);
  }

  function ping() {
    const text = frame('ping', JSON.stringify({ t: now() }));
    for (const s of [...streams.values()]) {
      let ok = false;
      try {
        ok = check(s.who) === true;
      } catch {
        ok = false;
      }
      if (!ok) close(s);
      else write(s, text);
    }
  }

  const timers = [setIv(flushPatch, PATCH_EVERY_MS), setIv(ping, pingMs)];

  const endWhere = (pred) => {
    for (const s of [...streams.values()]) if (pred(s)) close(s);
  };

  return {
    open(res, who, watch) {
      const viewOnly = who.own !== undefined && who.own !== null;
      if (closed || streams.size >= lim.total) return { ok: false, reason: 'hub_cap' };
      if (viewOnly) {
        // Counted per device: one without a device id could not be, so it is refused.
        if (who.deviceId == null || (perDevice.get(who.deviceId) || 0) >= VIEW_ONLY_PER_DEVICE) {
          return { ok: false, reason: 'device_cap' };
        }
      } else if ((perUser.get(who.userId) || 0) >= lim.perUser) return { ok: false, reason: 'user_cap' };
      if ((perAccount.get(who.userId) || 0) >= lim.perAccount) return { ok: false, reason: 'user_cap' };
      if ((perIp.get(limitKey(who.ip)) || 0) >= lim.perIp) return { ok: false, reason: 'ip_cap' };
      const sid = crypto.randomBytes(12).toString('base64url');
      const s = { sid, res, who, viewOnly, watching: null };
      streams.set(sid, s);
      if (viewOnly) bump(perDevice, who.deviceId, 1);
      else bump(perUser, who.userId, 1);
      bump(perAccount, who.userId, 1);
      bump(perIp, limitKey(who.ip), 1);
      if (typeof res.on === 'function') res.on('close', () => close(s));
      const dead = { ok: false, reason: 'closed' };
      if (!write(s, `retry: ${RETRY_MS}\n\n`)) return dead;
      if (viewOnly) {
        attach(s, who.own);
        return streams.has(sid) ? { ok: true, sid } : dead;
      }
      const you = { islandId: who.islandId ?? null, role: who.role, waitlist: who.waitlist };
      if (!write(s, frame('hello', JSON.stringify({ sid, now: now(), retryMs: RETRY_MS, you })))) return dead;
      if (watch === undefined || watch === null) write(s, worldFrame());
      else attach(s, watch);
      return streams.has(sid) ? { ok: true, sid } : dead;
    },
    watch(sid, tokenHash, islandId) {
      const s = streams.get(sid);
      if (!s) return 'no_stream';
      if (s.who.tokenHash !== tokenHash || s.viewOnly) return 'not_yours';
      if (islandId === null || islandId === undefined) {
        unwatch(s);
        write(s, worldFrame());
        return 'ok';
      }
      if (!live.has(islandId)) return 'not_found';
      unwatch(s);
      attach(s, islandId);
      return 'ok';
    },
    onLive(e) {
      if (closed || !e) return;
      if (e.type === 'row' || e.type === 'gone') {
        worldText = null;
        changed.add(e.id);
        if (e.type === 'gone') gone(e.id);
      } else if (e.type === 'island') queueIsland(e.id);
    },
    endUser(userId) {
      endWhere((s) => s.who.userId === userId);
    },
    endSession(tokenHash) {
      endWhere((s) => s.who.tokenHash === tokenHash);
    },
    endDevice(deviceId) {
      endWhere((s) => s.who.deviceId === deviceId);
    },
    notice(userId, payload) {
      const text = frame('notice', JSON.stringify(payload));
      for (const s of [...streams.values()]) if (!s.viewOnly && s.who.userId === userId) write(s, text);
    },
    count() {
      return streams.size;
    },
    stats() {
      return { streams: streams.size, watched: watchers.size };
    },
    kinds() {
      const k = { list: 0, island: 0, view: 0 };
      for (const s of streams.values()) k[s.viewOnly ? 'view' : s.watching === null ? 'list' : 'island']++;
      return k;
    },
    closeAll() {
      closed = true;
      timers.forEach(clearIv);
      for (const t of pending.values()) clearIv(t);
      pending.clear();
      for (const s of [...streams.values()]) {
        const r = RESTART_MIN_MS + Math.floor(random() * RESTART_SPREAD_MS);
        write(s, `event: restarting\ndata: ${JSON.stringify({ retryMs: r })}\nretry: ${r}\n\n`);
        close(s);
      }
      changed.clear();
    },
  };
}

module.exports = {
  createStreams, LIMITS, VIEW_ONLY_PER_DEVICE, PATCH_EVERY_MS, ISLAND_EVERY_MS, MAX_BUFFERED, PATCH_MAX_ROWS, PING_MS,
  RETRY_MS, RESTART_MIN_MS, RESTART_SPREAD_MS,
};
