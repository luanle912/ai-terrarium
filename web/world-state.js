// World mode state: the hub's list of islands and the island watched (stream protocol v1: state rows, watching, sid),
// my island and devices (/api/v1/me), removals, navigation between the list ('list') and one island ('one'). The
// address bar follows (world-render.js: openIsland, backToList, landed, followUrl on popstate).
import { tr } from './i18n.js';
import { WorldLogic } from './world-logic.js';
import { HubBrand } from './hub-brand.js';
import { ClaudeOffice } from './office.js';
import { IslandScene } from './island-scene.js';
import { SettingsSync } from './settings-sync.js';
import { SceneLayout } from './scene-layout.js';
import { createWorldLayouts } from './world-layouts.js';
import {
  DEVICE_KEY,
  HEX_ID,
  ME_PROBE_MS,
  REMOVE_WAIT_MS,
  isJson,
  okColor,
  releaseCanvas,
  saveErrText,
} from './world-ui.js';
Object.assign(ClaudeOffice.prototype, {
  startWorld(cfg) {
    if (this.building) this.buildStop(); // (canBuild waits for the boot, so never expected)
    // Always on the list first; a page opened at /i/<id> opens that island once the first list is in (world-draw.js
    // worldFrame, openPending).
    const view = 'list';
    if (this.world) this.stopWorld(this.world); // the hub now serves another account: start afresh
    this.world = {
      me: cfg.me,
      csrf: typeof cfg.csrf === 'string' ? cfg.csrf : '',
      // The stream state (WorldLogic.streamState): rows by id, the island watched, the stream's sid. islands is the
      // rows as an array, for the views; scenes holds only the watched island's IslandScene.
      ...WorldLogic.streamState(),
      watching: null,
      openedWatch: null,
      watchSeq: 0,
      islands: [],
      scenes: new Map(),
      notice: null,
      noticeClosed: new Set(), // ids of stored notices closed in this tab (marked read on the hub)
      tooMany: false,
      conn: 'connecting',
      view,
      focus: null,
      sw: 0,
      sh: 0,
      dead: false,
      link: WorldLogic.linkStart(),
      linkTimer: null,
      linkDue: 0,
      linkSeq: 0,
      mine: null,
      meErr: false,
      meSeq: 0,
      draft: null,
      confirm: null,
      probe: WorldLogic.meProbeState(),
      legend: false,
      thisDevice: this.thisDeviceId(),
    };
    this.setState({ sel: null, selIsland: null, live: 'off' });
    HubBrand.title(); // (the hub's one name in the tab, QA P-11; an island's own: web/world-render.js)
    this.hubTabName = '';
    this.hubPin(true);
    // The islands' own layouts (web/world-layouts.js), each built as its owner's with the viewer's events and known
    // to SceneLayout (its grid and draw order) without being taken as the page's (SceneLayout.island).
    if (this.worldLayouts) this.worldLayouts.clear();
    this.worldLayouts = createWorldLayouts({
      fetch: (url, init) => fetch(url, init),
      vet: SceneLayout.vetIsland,
      build: (doc, o) => SceneLayout.island(doc, o.events),
      events: () => {
        const m = this.moment;
        return SceneLayout.occasions(m && m.event ? m.event.key : null, m ? m.season : null);
      },
      later: (fn, ms) => setTimeout(fn, ms),
      cancel: t => clearTimeout(t),
    });
    this.worldLayouts.onReady(() => this.world && this.forceUpdate());
    // The pointer handlers bound at mount drive the local camera; the world has none of it (no drag, no zoom).
    // Hover and clicks go to a scroller over the canvases, which on a phone also scrolls the sky.
    const st = this.stageEl;
    if (st && !this.setWorldStage)
      for (const [ev, k] of [
        ['wheel', 'onWheel'],
        ['pointerdown', 'onDown'],
        ['pointermove', 'onDrag'],
        ['pointerup', 'onUp'],
        ['pointercancel', 'onUp'],
      ])
        st.removeEventListener(ev, this[k]);
    this.setWorldStage = el => {
      this.stageEl = el;
    };
    this.setWorldCanvas = el => {
      this.worldCanvas = el;
    };
    this.setWorldScroller = el => {
      this.worldScroller = el;
    };
    if (!this.onWorldHover) this.onWorldHover = e => this.worldHover(e);
    const w = this.world;
    this.openWorldStream(w);
    // Watchdog: a stream that stays silent PING_STALE_MS after the hub's first named ping froze (a proxy kept the
    // socket open). Reopen it the way a drop does (marked stale, so a hub that keeps answering with silence is
    // reopened less and less often); the scene stays as it is.
    w.watch = setInterval(() => {
      if (this.world !== w || w.dead || !w.es) return;
      if (!WorldLogic.streamStale({ pingSeen: w.pingSeen, lastEventAt: w.lastEventAt, now: performance.now() })) return;
      this.relink({ type: 'error', stale: true });
    }, 5000);
    // My island's panel polls /api/v1/me from the frame loop (world-draw.js worldFrame) while the tab is visible, and
    // refreshes once when it becomes visible again.
    if (!this.onWorldVisible) {
      this.onWorldVisible = () => {
        const x = this.world;
        if (x && !x.dead && this.viewingMine() && document.visibilityState === 'visible') this.loadMe();
        if (x && !x.dead && document.visibilityState === 'visible') {
          this.meProbe([], false);
          this.relink({ type: 'visible' });
        }
      };
      document.addEventListener('visibilitychange', this.onWorldVisible);
    }
    if (!this.onWorldOnline) {
      this.onWorldOnline = () => this.relink({ type: 'online' });
      window.addEventListener('online', this.onWorldOnline);
    }
    // The hub's page cannot reach the local server, so its shared settings are its own storage: a choice made in
    // another tab of the world is followed here as the local page follows the server's (SettingsSync.follow).
    if (!this.onWorldStorage) {
      this.onWorldStorage = e => this.world && SettingsSync.follow(this, e.key);
      window.addEventListener('storage', this.onWorldStorage);
    }
    // Phones (<= 480 px) fold the "Máy mới" notices into one line and use a 16 px name field (no zoom on focus).
    if (!this.phoneMq && window.matchMedia) {
      this.phoneMq = window.matchMedia('(max-width: 480px)');
      const re = () => {
        if (this.world) this.forceUpdate();
      };
      if (this.phoneMq.addEventListener) this.phoneMq.addEventListener('change', re);
      else if (this.phoneMq.addListener) this.phoneMq.addListener(re);
    }
    // Back and forward between the list and the islands opened from it.
    if (!this.onWorldPop) {
      this.onWorldPop = () => this.world && !this.world.dead && this.followUrl();
      window.addEventListener('popstate', this.onWorldPop);
    }
    // Esc: closes an open confirm first, else goes back to the list; never while typing or with settings open.
    if (!this.onWorldKey) {
      this.onWorldKey = e => {
        const x = this.world;
        if (e.key !== 'Escape' || !x || x.dead) return;
        const el = e.target,
          typing = !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);
        const act = WorldLogic.escAction({
          view: x.view,
          typing,
          settings: !!this.state.showSettings,
          confirm: !!x.confirm,
          mod: e.ctrlKey || e.metaKey || e.altKey,
          legend: !!x.legend,
        });
        if (act === 'legend') {
          this.setLegend(false);
          if (this.legendBtn) this.legendBtn.focus();
        } else if (act === 'confirm') {
          if (x.confirm.busy) return;
          clearTimeout(x.confirm.timer);
          x.confirm = null;
          this.forceUpdate();
        } else if (act === 'back') this.backToList();
      };
      window.addEventListener('keydown', this.onWorldKey);
    }
  },
  // Which of my devices is this computer: the local page's "Máy này" chip opens the hub at #this-device=<16 hex>. Read
  // once, kept for this tab in sessionStorage (so a reload still knows) and taken out of the address bar.
  thisDeviceId() {
    let id = null;
    const m = /^#this-device=([0-9a-f]{16})$/.exec(location.hash || '');
    if (m) {
      id = m[1];
      try {
        sessionStorage.setItem(DEVICE_KEY, id);
      } catch (_) {}
      try {
        history.replaceState(history.state, '', location.pathname + location.search);
      } catch (_) {}
    } else
      try {
        const v = sessionStorage.getItem(DEVICE_KEY);
        if (typeof v === 'string' && HEX_ID.test(v)) id = v;
      } catch (_) {}
    return id;
  },
  // Asks /api/v1/me when an unseen island may be mine (WorldLogic.meProbeStep), with one trailing call when throttled.
  meProbe(ids, first) {
    const w = this.world;
    if (!w || w.dead) return;
    const r = WorldLogic.meProbeStep(w.probe, ids, performance.now(), {
      first: !!first,
      visible: document.visibilityState === 'visible',
      hasMine: !!this.myIslandId(),
      every: ME_PROBE_MS,
    });
    clearTimeout(w.probeTimer);
    w.probeTimer = null;
    if (r.fire) this.loadMe();
    else if (r.retryIn != null)
      w.probeTimer = setTimeout(
        () => {
          if (this.world === w) this.meProbe([], false);
        },
        Math.ceil(r.retryIn) + 20,
      );
  },
  // Forget a selection or an owner's "Xoá đảo" question whose island is no longer in the world.
  dropGone() {
    const w = this.world,
      has = id => w.rows.has(id);
    if (w.confirm && w.confirm.kind === 'remove' && !has(w.confirm.id)) {
      clearTimeout(w.confirm.timer);
      w.confirm = null;
      this.forceUpdate();
    }
    if (this.state.selIsland != null && !has(this.state.selIsland)) this.setState({ sel: null, selIsland: null });
    // The island on screen left the list (removed, or hidden): back to the list. Only while on the list are rows kept
    // current (a watching stream gets no `world.patch`), and a gone watched island says so itself ('unavailable').
    // While clouds already run, navigate is refused: applyView lands on the list by itself (and landed() then sets the
    // address bar).
    if (w.watching == null && WorldLogic.viewGone(w.view, w.view === 'one' ? w.focus : w.shown, has))
      this.navigate({ view: 'list' });
  },
  // The stream state as WorldLogic's steps take it, and putting a step's result back.
  streamOf(w) {
    return { rows: w.rows, watching: w.watching, sid: w.sid };
  },
  setStream(w, st) {
    w.rows = st.rows;
    w.watching = st.watching;
    w.sid = st.sid;
  },
  // A `world` or `world.patch` frame changed the rows.
  rowsChanged() {
    const w = this.world;
    w.islands = [...w.rows.values()];
    // Without an island of my own, an island never seen before may be mine (granted or paired on another tab): ask
    // /api/v1/me, at most once every ME_PROBE_MS.
    this.meProbe(
      w.islands.map(i => i.id),
      !w.metaSeen,
    );
    this.dropGone();
    // My island's name or sending state changed (a rename from /me, a machine going offline...): my island's panel
    // asks /api/v1/me again rather than wait for the next poll.
    const m = this.myIsland(),
      sig = m ? JSON.stringify([m.name, m.online]) : '';
    const changed = w.metaSeen && sig !== w.mineSig;
    w.mineSig = sig;
    w.metaSeen = true;
    if (changed && this.viewingMine() && document.visibilityState === 'visible') this.loadMe();
    this.forceUpdate();
  },
  // `hello` {sid, now, retryMs, you: {islandId, role, waitlist}}: who I am now, and the hub's clock.
  helloFrom(w, d) {
    this.setStream(w, WorldLogic.applyHello(this.streamOf(w), d));
    if (d && Number.isFinite(d.now)) {
      w.hubNow = d.now;
      w.recvAt = performance.now();
    }
    const you = d && d.you;
    if (you && typeof you === 'object') {
      const islandId = WorldLogic.isIslandId(you.islandId) ? you.islandId : null,
        moved = islandId !== w.me.islandId;
      w.me = {
        ...w.me,
        islandId,
        role: you.role === 'owner' ? 'owner' : 'member',
        waitlist: you.waitlist && typeof you.waitlist === 'object' ? you.waitlist : null,
      };
      if (moved) this.loadMe();
    }
    // The island to watch changed while this stream was opening: tell the hub now that there is a sid.
    if (w.sid && w.watching !== w.openedWatch) this.postWatch(w);
    this.forceUpdate();
  },
  // Watch one island (id) or the list (null). Only the watched island keeps a scene. With no stream (or no sid yet)
  // the next stream opens with ?watch= (WorldLogic.streamUrl) or hello sends it.
  setWatch(id) {
    const w = this.world;
    if (!w || w.dead) return;
    const to = WorldLogic.isIslandId(id) ? id : null;
    if (to === w.watching) return;
    w.watching = to;
    w.islandState = null;
    for (const [k, sc] of [...w.scenes])
      if (k !== to) {
        releaseCanvas(sc);
        w.scenes.delete(k);
      }
    this.postWatch(w);
  },
  // POST /api/v1/watch {sid, island} for what w.watching is now (WorldLogic.watchAnswer): 404 back to the list (but a
  // forgotten sid, no_stream, reopens), 429 once more after a second, anything else reopens the stream with ?watch=.
  postWatch(w) {
    clearTimeout(w.watchTimer);
    if (!w.sid || !w.es || w.dead) return;
    const body = WorldLogic.watchBody(this.streamOf(w)),
      id = body.island,
      seq = ++w.watchSeq;
    w.openedWatch = id;
    this.sendJson('POST', '/api/v1/watch', body).then(({ status, data }) => {
      if (this.world !== w || w.dead || seq !== w.watchSeq) return;
      const a = WorldLogic.watchAnswer(status, data && data.error && data.error.code);
      if (a === 'ok') return;
      if (a === 'retry')
        w.watchTimer = setTimeout(() => {
          if (this.world === w && seq === w.watchSeq) this.postWatch(w);
        }, 1000);
      else if (a === 'list' && id != null) this.leaveIsland(w);
      else this.openWorldStream(w);
    });
  },
  // The island watched is not available (hidden, removed, or never there): back to the list with one line saying so.
  leaveIsland(w) {
    this.setStream(w, { ...this.streamOf(w), watching: null });
    this.postWatch(w); // island null: back on the list, and the hub sends a fresh `world` (WorldLogic.watchBody)
    for (const sc of w.scenes.values()) releaseCanvas(sc);
    w.scenes.clear();
    w.islandState = null;
    w.notice = { kind: 'unavailable' };
    this.navigate({ view: 'list' });
    this.forceUpdate();
  },
  // ---- "Của tôi": my island, its colours and machines from GET /api/v1/me ----
  loadMe() {
    const w = this.world,
      seq = ++w.meSeq;
    return fetch('/api/v1/me', {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { accept: 'application/json' },
    })
      .then(r => (r.status === 200 && isJson(r) ? r.json() : Promise.reject(r.status)))
      .then(d => {
        if (this.world !== w || seq !== w.meSeq) return; // an older answer than one already asked for
        if (!d || typeof d !== 'object' || !Array.isArray(d.devices)) throw new Error('shape');
        const island = d.island && typeof d.island === 'object' && WorldLogic.isIslandId(d.island.id) ? d.island : null;
        w.mine = {
          island,
          colors: WorldLogic.ISLAND_COLORS.filter(c => okColor(c) === c),
          devices: d.devices.filter(x => x && typeof x === 'object' && HEX_ID.test(x.id)),
          waitlist: d.waitlist && typeof d.waitlist === 'object' ? d.waitlist : null,
          notices: Array.isArray(d.notices) ? d.notices.filter(n => n && typeof n.kind === 'string') : [],
        };
        w.meErr = false;
        this.showStoredNotice(w);
        if (!w.draft || !w.draft.dirty || !island)
          w.draft = island ? { name: String(island.name || ''), color: island.color, dirty: false } : null;
        // Pairing, a grant or a removal since the page loaded moves "my island".
        const id = island ? island.id : null;
        if (id !== w.me.islandId || w.mine.waitlist !== w.me.waitlist)
          w.me = { ...w.me, islandId: id, waitlist: w.mine.waitlist };
      })
      .catch(() => {
        if (this.world === w && seq === w.meSeq) w.meErr = true;
      }) // keep what was shown
      .then(() => {
        if (this.world === w) this.forceUpdate();
      });
  },
  // A JSON write to the hub with the session's CSRF token -> {status, data} (status 0: no answer).
  sendJson(method, path, body) {
    return fetch(path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': this.world.csrf, accept: 'application/json' },
      body: JSON.stringify(body || {}),
    })
      .then(r =>
        (isJson(r) ? r.json().catch(() => null) : Promise.resolve(null)).then(data => ({ status: r.status, data })),
      )
      .catch(() => ({ status: 0, data: null }));
  },
  saveIsland() {
    const w = this.world,
      d = w.draft;
    if (!d || w.saving) return;
    w.saving = true;
    w.saveMsg = null;
    this.forceUpdate();
    const sent = { name: d.name, color: d.color };
    this.sendJson('PATCH', '/api/v1/me/island', sent).then(({ status, data }) => {
      if (this.world !== w) return;
      w.saving = false;
      const i = status === 200 && data && data.island;
      // Typing went on while the save was in flight: keep what is in the field (still unsaved).
      const same = w.draft === d && d.name === sent.name && d.color === sent.color;
      if (i) {
        if (same) w.draft = { name: String(i.name || ''), color: i.color, dirty: false };
        // the sheet's heading and the tab's title say the new name now, not after the next read (QA N-03)
        if (w.mine && w.mine.island && typeof i.name === 'string')
          w.mine = {
            ...w.mine,
            island: {
              ...w.mine.island,
              name: i.name,
              color: okColor(i.color) === i.color ? i.color : w.mine.island.color,
            },
          };
        w.saveMsg = { ok: true, text: tr('world.save.ok') };
      } else {
        // The hub's own reason (too short, banned word, held...) and, for the daily limit, when to try again.
        w.saveMsg = { ok: false, text: saveErrText(WorldLogic.saveError(status, data)) };
      }
      this.loadMe();
    });
  },
  // Revoke one of my machines, after the in-panel "Thu hồi <tên>?".
  revokeDevice(id) {
    const w = this.world,
      c = w.confirm;
    if (!c || c.busy || !HEX_ID.test(id)) return;
    c.busy = true;
    c.err = null;
    this.forceUpdate();
    this.sendJson('POST', '/api/v1/me/devices/' + id + '/revoke').then(({ status }) => {
      if (this.world !== w) return;
      if (status === 204) {
        if (w.confirm === c) w.confirm = null;
      } else {
        c.busy = false;
        c.err = tr('world.revoke.failed');
      }
      this.loadMe();
    });
  },
  // Admin: delete someone's island. Success shows up as the island leaving the list (`world.patch` rm), which closes
  // the panel.
  removeIsland(id) {
    const w = this.world,
      c = w.confirm;
    if (!c || c.busy || !WorldLogic.isIslandId(id)) return;
    c.busy = true;
    c.err = null;
    this.forceUpdate();
    this.sendJson('POST', '/api/v1/admin/islands/' + id + '/delete').then(({ status, data }) => {
      if (this.world !== w || w.confirm !== c) return;
      // Stays "Đang gửi…" until the row goes; if that is lost, the question closes after REMOVE_WAIT_MS anyway.
      if (status === 204) {
        c.timer = setTimeout(() => {
          if (this.world === w && w.confirm === c) {
            w.confirm = null;
            this.forceUpdate();
          }
        }, REMOVE_WAIT_MS);
        return;
      }
      c.busy = false;
      c.err =
        status === 403 && data && data.error && data.error.code === 'admin_target'
          ? tr('world.remove.ownerIsland')
          : tr('world.remove.failed');
      this.forceUpdate();
    });
  },
  // My island: the one /api/v1/me (or hello, or the page's config) names, listed or not (rows are not kept current
  // while watching, and a hidden island is never listed).
  myIslandId() {
    const w = this.world;
    return WorldLogic.myIslandOf(w.me, w.mine);
  },
  myIsland() {
    const id = this.myIslandId();
    return (id && this.world.rows.get(id)) || null;
  },
  // Moves between the list ('list') and one island ('one', focus = its id) through the cloud
  // transition: worldFrame swaps the view (applyView) once the clouds cover it. A second request while the clouds
  // run is dropped, not queued.
  navigate(to) {
    const w = this.world;
    if (!w || w.dead) return;
    const now = performance.now(),
      reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const t = WorldLogic.beginTrans(
      { trans: w.trans, reduced: w.transReduced, view: w.view, focus: w.focus },
      to,
      now,
      reduced,
    );
    if (!t) return;
    w.trans = t;
    w.transReduced = reduced;
    const el = this.worldScroller;
    if (el && el.style.cursor !== 'default') el.style.cursor = 'default';
  },
  // Called once per transition, behind full cover. An island removed meanwhile lands on the list. The stream then
  // watches the island landed on (or the list).
  applyView(to) {
    const w = this.world,
      { view, focus } = WorldLogic.landingView(to, id => WorldLogic.islandPresent(w, id));
    const old = w.shown && w.scenes.get(w.shown);
    if (old) releaseCanvas(old);
    w.view = view;
    w.focus = focus;
    this.setWatch(view === 'one' ? focus : null);
    w.shown = null;
    w.oneR = null;
    w.sheetOpen = null;
    if (w.confirm) clearTimeout(w.confirm.timer);
    w.confirm = null;
    this.setState({ sel: null, selIsland: focus });
  },
});
