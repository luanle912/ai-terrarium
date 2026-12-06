// The world view's maths and the page's side of the stream protocol v1, DOM-free so tests/world-logic.test.mjs and
// tests/world-stream.test.mjs can run it.
// Stream state (state = {rows: Map<id, {id, name, online, busy}>, watching: id | null, sid}): every step returns a new
// state and never changes the one it was given. `hello` keeps the sid, `world` replaces every row, `world.patch` takes
// out `rm` then puts in `up` (an id never seen is added), and an `island` frame counts only for the island watched.
// Moving between views is covered by two cloud bands: close in 350 ms, hold 100 ms, open in 400 ms. With reduced
// motion it is a 200 ms cross-fade instead.
import { WorldLink } from './world-link.js';
import { WorldPill } from './world-pill.js';
import { WorldFresh } from './world-fresh.js';
import { WorldMine } from './world-mine.js';

export const WorldLogic = (() => {
  const PHONE_MAX_W = 520,
    HOVER_LIFT = 6;
  const CLOUD_IN_MS = 350,
    CLOUD_HOLD_MS = 100,
    CLOUD_OUT_MS = 400,
    CLOUD_MS = 850,
    FADE_MS = 200;
  const easeInOut = x => {
    const t = Math.max(0, Math.min(1, x));
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  };
  function cloudPhase(elapsedMs, reduced) {
    const e = Math.max(0, elapsedMs);
    if (reduced)
      return { cover: 0, fade: Math.max(0, 1 - Math.abs(e - 100) / 100), swap: e >= 100, done: e >= FADE_MS };
    const cover =
      e < CLOUD_IN_MS
        ? easeInOut(e / CLOUD_IN_MS)
        : e < CLOUD_IN_MS + CLOUD_HOLD_MS
          ? 1
          : e < CLOUD_MS
            ? 1 - easeInOut((e - CLOUD_IN_MS - CLOUD_HOLD_MS) / CLOUD_OUT_MS)
            : 0;
    return { cover, fade: 0, swap: e >= CLOUD_IN_MS, done: e >= CLOUD_MS };
  }
  // Inner edges of the left and right cloud bands; at cover 1 they overlap by 0.36 * stageW.
  function cloudBands(cover, stageW) {
    const left = -0.1 * stageW + cover * 0.68 * stageW;
    return { left, right: stageW - left };
  }
  const canNavigate = (trans, nowMs, reduced) => !trans || cloudPhase(nowMs - trans.start, reduced).done;
  // The transition a navigation starts, or null: refused while one runs (dropped, not queued) and when already there.
  // cur = {trans, reduced (of the running one), view, focus}.
  function beginTrans(cur, to, nowMs, reduced) {
    if (!canNavigate(cur.trans, nowMs, cur.reduced)) return null;
    if (cur.view === to.view && (to.view !== 'one' || cur.focus === to.focus)) return null;
    return { start: nowMs, to, swapped: false };
  }
  // The part of the stage the one-island view fits the island into. A phone keeps it between the back control (top)
  // and the collapsed bottom sheet (bottom). A wide stage with the panel open gives up the panel's column (panelW)
  // when the island keeps at least 70 % of its size that way; else the island stays full size under the panel.
  // lw / fh: the scene's width and fitted height (the local page's LW / FH).
  function oneArea(sw, sh, o) {
    if (o.phone) return { x: 0, y: o.top, w: sw, h: Math.max(0, sh - o.top - o.bottom) };
    const full = { x: 0, y: 0, w: sw, h: sh };
    if (!o.panelOpen) return full;
    const side = { x: 0, y: 0, w: Math.max(0, sw - o.panelW), h: sh },
      z = a => Math.min(a.w, (a.h * o.lw) / o.fh);
    return z(side) >= 0.7 * z(full) ? side : full;
  }
  // The island in an area: as wide as fits with its top (fh) inside, centred; lh is the full scene height.
  function fitOne(area, lw, fh, lh) {
    const z = Math.max(0, Math.min(area.w, (area.h * lw) / fh)),
      s = z / lw;
    return { x: area.x + (area.w - z) / 2, y: area.y + (area.h - fh * s) / 2, w: z, h: lh * s, fh: fh * s };
  }
  // One frame of a running transition ({start, swapped}): the phase to draw, whether this frame swaps the view (only
  // the first one past the swap point) and whether the clouds are gone.
  function transStep(trans, nowMs, reduced) {
    if (!trans) return { phase: null, swapNow: false, done: true };
    const phase = cloudPhase(nowMs - trans.start, reduced);
    return { phase, swapNow: phase.swap && !trans.swapped, done: phase.done };
  }
  // The two views: the island list ('list') and one island ('one', focus = its id). Where a transition lands: one
  // island only while it is still in the world (has(id)), else the list.
  function landingView(to, has) {
    return to && to.view === 'one' && to.focus != null && has(to.focus)
      ? { view: 'one', focus: to.focus }
      : { view: 'list', focus: null };
  }
  // The island on screen was removed from the world.
  const viewGone = (view, shownId, has) => view === 'one' && shownId != null && !has(shownId);
  // Esc: nothing while typing or with Ctrl, Meta or Alt held (mod); else close the connection legend when open (on any
  // view); else nothing on the list or with the settings open; else close an open confirm, else back to the list.
  const escAction = ({ view, typing, settings, confirm, mod, legend }) =>
    typing || mod ? 'none' : legend ? 'legend' : view === 'list' || settings ? 'none' : confirm ? 'confirm' : 'back';
  // Without an island of my own, an island never seen before may be mine (paired on another tab), so /api/v1/me is
  // asked again: at most once per `every` ms, only while the tab is visible. A new island inside the window is not
  // lost: the probe stays pending and retryIn says when to call again. The first world list is only remembered.
  const meProbeState = () => ({ seen: new Set(), pending: false, lastAt: -Infinity });
  function meProbeStep(st, ids, nowMs, o) {
    for (const id of ids)
      if (!st.seen.has(id)) {
        st.seen.add(id);
        if (!o.first) st.pending = true;
      }
    if (o.hasMine) st.pending = false;
    if (!st.pending || !o.visible) return { fire: false, retryIn: null };
    const wait = st.lastAt + o.every - nowMs;
    if (wait > 0) return { fire: false, retryIn: wait };
    st.pending = false;
    st.lastAt = nowMs;
    return { fire: true, retryIn: null };
  }

  const ISLAND_ASPECT = 0.62; // island height / width
  // The colours an island may take, as the hub's (hub/members.js ISLAND_COLORS; /api/v1/me sends none).
  const ISLAND_COLORS = Object.freeze([
    '#e76f51',
    '#f4a261',
    '#e9c46a',
    '#8ab17d',
    '#2a9d8f',
    '#4a90d9',
    '#7b6cd9',
    '#d96ca8',
  ]);
  // What each is called (hub/pages.js COLOR_NAMES, QA H-17): world.colour.<name>, the words of /me's me.colorName.*.
  const ISLAND_COLOR_NAMES = Object.freeze(['coral', 'orange', 'yellow', 'green', 'teal', 'blue', 'violet', 'pink']);

  // ---- stream protocol v1 ----
  const ISLAND_ID = /^[a-z2-7]{16}$/,
    AGENT_KEY = /^[0-9a-f]{16}$/,
    MAX_SID = 64;
  const VIEW_STATES = new Set(['working', 'thinking', 'talking', 'permission', 'waiting', 'idle', 'error', 'done']);
  const isIslandId = id => typeof id === 'string' && ISLAND_ID.test(id);
  const streamState = () => ({ rows: new Map(), watching: null, sid: null });
  // A list row [id, name, online 0|1, busy, color] -> {id, name, online, busy, color}, or null when it is not one.
  // color: the owner's island colour (hub/live.js, QA H-22), kept only as #rrggbb, else null.
  function toRow(r) {
    if (!Array.isArray(r) || !isIslandId(r[0]) || typeof r[1] !== 'string') return null;
    const busy = r[3],
      color = typeof r[4] === 'string' && /^#[0-9a-f]{6}$/i.test(r[4]) ? r[4] : null;
    return { id: r[0], name: r[1], online: r[2] === 1, busy: Number.isInteger(busy) && busy > 0 ? busy : 0, color };
  }
  const applyHello = (state, d) => ({
    ...state,
    sid: d && typeof d.sid === 'string' && d.sid.length <= MAX_SID ? d.sid : null,
  });
  function applyWorld(state, frame) {
    const rows = new Map();
    for (const r of frame && Array.isArray(frame.islands) ? frame.islands : []) {
      const x = toRow(r);
      if (x) rows.set(x.id, x);
    }
    return { ...state, rows };
  }
  function applyPatch(state, patch) {
    const rows = new Map(state.rows);
    if (patch && Array.isArray(patch.rm)) for (const id of patch.rm) if (typeof id === 'string') rows.delete(id);
    if (patch && Array.isArray(patch.up))
      for (const r of patch.up) {
        const x = toRow(r);
        if (x) rows.set(x.id, x);
      }
    return { ...state, rows };
  }
  // An `island` frame: 'ignore' unless it is the island watched; 'leave' (back to the list, watching nothing) when it
  // is 'unavailable'; else 'sync' its agents into the island's scene.
  function islandStep(state, d) {
    if (!d || typeof d !== 'object' || !isIslandId(d.id) || d.id !== state.watching) return { state, act: 'ignore' };
    if (d.state === 'unavailable') return { state: { ...state, watching: null }, act: 'leave' };
    return { state, act: 'sync' };
  }
  const streamUrl = watching => '/api/v1/stream' + (isIslandId(watching) ? '?watch=' + watching : '');
  // The hub's island names compare by this key (hub/names.js nameKey, same steps): NFKC, lower case, accents off,
  // đ -> d, whitespace runs to one space, trimmed.
  const rowKey = s =>
    String(s ?? '')
      .normalize('NFKC')
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .replace(/\u0111/g, 'd')
      .replace(/\s+/g, ' ')
      .trim();
  // The list as shown: rows (a Map or an array) whose name key holds q's key, only online ones with onlineOnly; my
  // island (mine) first when it is left, then online before offline, then by name key, then id.
  function filterRows(rows, o = {}) {
    const q = rowKey(o.q),
      out = [];
    for (const r of rows instanceof Map ? rows.values() : rows || []) {
      if (o.onlineOnly && !r.online) continue;
      const key = rowKey(r.name);
      if (q && !key.includes(q)) continue;
      out.push({ r, key });
    }
    const mine = o.mine == null ? null : o.mine;
    out.sort(
      (a, b) =>
        (b.r.id === mine) - (a.r.id === mine) ||
        b.r.online - a.r.online ||
        (a.key < b.key ? -1 : a.key > b.key ? 1 : 0) ||
        (a.r.id < b.r.id ? -1 : a.r.id > b.r.id ? 1 : 0),
    );
    return out.map(x => x.r);
  }
  // The island frame's agents -> the shape the island renderer takes (a zone letter stands where a project did).
  const clientAgents = agents => {
    const out = [];
    for (const a of Array.isArray(agents) ? agents : []) {
      if (!a || typeof a.key !== 'string' || !AGENT_KEY.test(a.key) || !VIEW_STATES.has(a.state)) continue;
      const c = {
        id: a.key,
        parentId: typeof a.parent === 'string' && AGENT_KEY.test(a.parent) ? a.parent : null,
        status: a.state,
        waitingOn: null,
        talkingTo: null,
        project: typeof a.zone === 'string' && /^[A-Z]$/.test(a.zone) ? a.zone : null,
        kind: typeof a.toolKind === 'string' ? a.toolKind : null,
      };
      if (typeof a.toolKind === 'string') c.tool = a.toolKind;
      if (a.state === 'waiting') c.waitHuman = true; // (a wait for the human: web/own-boot.js ownSessions)
      out.push(c);
    }
    return out;
  };
  return {
    PHONE_MAX_W,
    HOVER_LIFT,
    CLOUD_IN_MS,
    CLOUD_HOLD_MS,
    CLOUD_OUT_MS,
    CLOUD_MS,
    FADE_MS,
    easeInOut,
    cloudPhase,
    cloudBands,
    canNavigate,
    beginTrans,
    oneArea,
    fitOne,
    transStep,
    landingView,
    viewGone,
    escAction,
    meProbeState,
    meProbeStep,
    ISLAND_ASPECT,
    ISLAND_COLORS,
    ISLAND_COLOR_NAMES,
    isIslandId,
    streamState,
    applyHello,
    applyWorld,
    applyPatch,
    islandStep,
    streamUrl,
    rowKey,
    filterRows,
    clientAgents,
    ...WorldLink,
    ...WorldPill,
    ...WorldFresh,
    ...WorldMine,
  };
})();
