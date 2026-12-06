// World mode link to the hub: the stream (protocol v1: hello, world, world.patch, island, notice, ping, restarting),
// reconnecting by the page's own timer (WorldLogic.linkStep), and the strip shown while the link is lost or a notice
// came. The islands stay on screen, dimmed, until KEEP_STALE_MS without a connection.
import { tr } from './i18n.js';
import { WorldLogic } from './world-logic.js';
import { h } from './office-scene.js';
import { ClaudeOffice } from './office.js';
import { IslandScene } from './island-scene.js';
import { ONE_TOP, PROBE_MS, SMALL_BTN, clip, probeConfig, releaseCanvas, retryAfterS, dateText } from './world-ui.js';

const parse = e => {
  try {
    const d = JSON.parse(e.data);
    return d && typeof d === 'object' ? d : null;
  } catch (_) {
    return null;
  }
};
// Why the hub closed the stream, when /api/config still answers: GET the stream itself and read its status
// (WorldLogic.streamAnswer). A stream that opens is cut at once.
const probeStream = () => {
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null,
    timer = ctl && setTimeout(() => ctl.abort(), PROBE_MS);
  return fetch('/api/v1/stream', {
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { accept: 'text/event-stream' },
    signal: ctl ? ctl.signal : undefined,
  })
    .then(r => {
      if (r.status !== 429) {
        if (ctl) ctl.abort();
        return WorldLogic.streamAnswer(r.status, null, 0);
      }
      const retryS = retryAfterS(r.headers.get('retry-after'));
      return r
        .json()
        .catch(() => null)
        .then(b => WorldLogic.streamAnswer(429, b && b.error && b.error.code, retryS));
    })
    .catch(() => null)
    .finally(() => clearTimeout(timer));
};
// The line a hub notice ({kind, data}) shows; null for a kind this page does not know.
const noticeText = n => {
  const d = (n && n.data) || {},
    name = typeof d.name === 'string' ? d.name.slice(0, 40) : '';
  switch (n && n.kind) {
    case 'unavailable':
      return tr('world.island.unavailable');
    case 'device_added':
      return tr('world.notice.device_added', { name });
    case 'removal_soon':
      return Number.isFinite(d.removalAt)
        ? tr('world.notice.removal_soon.at', { time: dateText(d.removalAt) })
        : tr('world.notice.removal_soon');
    case 'island_hidden':
      return typeof d.reason === 'string' && d.reason
        ? tr('world.notice.island_hidden.reason', { reason: clip(d.reason, 120) })
        : tr('world.notice.island_hidden');
    case 'island_unhidden':
      return tr('world.notice.island_unhidden');
    case 'island_renamed':
      return tr('world.notice.island_renamed', { name });
    case 'island_deleted':
      return tr('world.notice.island_deleted');
    case 'island_granted':
      return tr('world.notice.island_granted');
  }
  return null;
};

Object.assign(ClaudeOffice.prototype, {
  // Opens /api/v1/stream for world w (closing one still open), watching w.watching when set. Every event (and the open
  // itself) counts as a sign of life for the watchdog; a named one also clears the watchdog's count of silent reopens.
  openWorldStream(w) {
    const alive = () => {
        w.lastEventAt = performance.now();
        w.lastEventWall = Date.now(); // the wall clock keeps running through a sleep
      },
      heard = () => {
        alive();
        if (w.link.stale && w.es === es) this.relink({ type: 'heard' });
      };
    alive();
    if (w.es) w.es.close();
    clearTimeout(w.watchTimer);
    w.sid = null; // a new stream, a new sid (hello)
    w.openedWatch = w.watching;
    const es = new EventSource(WorldLogic.streamUrl(w.watching));
    w.es = es;
    const on = (name, fn) =>
      es.addEventListener(name, e => {
        heard();
        if (w.dead || w.es !== es) return;
        fn(parse(e));
      });
    es.onopen = () => {
      if (w.dead || w.es !== es) return;
      alive();
      this.relink({ type: 'open' });
    };
    // The page reconnects by itself (relink), so the browser's own retry is cut short: CLOSED means the hub
    // answered with an error (401, 429 stream_cap, a proxy's 502), else the connection dropped.
    es.onerror = () => {
      if (w.dead || w.es !== es) return;
      this.relink({ type: es.readyState === EventSource.CLOSED ? 'closed' : 'error' });
    };
    // The hub is about to restart and says when to come back (jittered per viewer, so not all at once).
    es.addEventListener('restarting', e => {
      if (w.dead || w.es !== es) return;
      const d = parse(e);
      this.relink({ type: 'restarting', retryMs: d && d.retryMs });
    });
    es.addEventListener('ping', () => {
      w.pingSeen = true;
      heard();
    });
    on('hello', d => this.helloFrom(w, d));
    on('world', d => {
      this.setStream(w, WorldLogic.applyWorld(this.streamOf(w), d));
      this.rowsChanged();
    });
    on('world.patch', d => {
      this.setStream(w, WorldLogic.applyPatch(this.streamOf(w), d));
      this.rowsChanged();
    });
    // Only the island watched gets a scene; its frame 'unavailable' (hidden, removed) goes back to the list.
    on('island', d => {
      const r = WorldLogic.islandStep(this.streamOf(w), d);
      if (r.act === 'ignore') return;
      this.setStream(w, r.state);
      if (r.act === 'leave') return this.leaveIsland(w);
      w.islandState = d.state;
      let sc = w.scenes.get(d.id);
      if (!sc) {
        sc = new IslandScene(this, d.id);
        w.scenes.set(d.id, sc);
      }
      // the frame's rev is the island's layout's: fetched and built when new (web/world-layouts.js), asked first so
      // that a Built already known seats the frame's people at its desks (IslandScene.sync)
      if (this.worldLayouts) this.worldLayouts.want(d.id, d.rev);
      sc.sync(WorldLogic.clientAgents(d.agents));
      this.forceUpdate();
    });
    // A notice for me ({id, kind, data, at}): one line on the stage; my account may have changed with it.
    on('notice', d => {
      if (!d || !noticeText(d)) return;
      w.notice = d;
      this.loadMe();
      this.forceUpdate();
    });
  },
  // A notice stored while this tab was away (GET /api/v1/me, unread): the newest one not closed here shows on the
  // stage when no other notice does.
  showStoredNotice(w) {
    if (w.notice || !w.mine) return;
    const n = WorldLogic.storedNotice(w.mine.notices, w.noticeClosed, x => !!noticeText(x));
    if (n) w.notice = n;
  },
  // Closing a notice marks it read on the hub (POST /api/v1/me/notices/read), then the next stored one shows.
  closeNotice(w) {
    const n = w.notice;
    w.notice = null;
    if (n && Number.isSafeInteger(n.id)) {
      w.noticeClosed.add(n.id);
      this.sendJson('POST', '/api/v1/me/notices/read', { ids: [n.id] });
    }
    this.showStoredNotice(w);
    this.forceUpdate();
  },
  // Every timer and the stream of a world being replaced.
  stopWorld(w) {
    w.dead = true;
    w.es && w.es.close();
    w.es = null;
    clearInterval(w.watch);
    clearTimeout(w.probeTimer);
    clearTimeout(w.linkTimer);
    clearTimeout(w.watchTimer);
    this.legendListen(false);
    this.hubPin(false);
    // (the islands' layouts and their retries go with the world: a new one fetches its own)
    if (this.worldLayouts) this.worldLayouts.clear();
  },
  // One step of the link to the hub (WorldLogic.linkStep), then what it asks for: close the stream that failed, one
  // planned connect (w.linkTimer), ask /api/config why (probe), reload, or wipe a scene kept too long. A probe saying
  // another account is signed in now starts the world afresh.
  relink(ev) {
    const w = this.world;
    if (!w || w.dead) return;
    const before = w.link.phase,
      r = WorldLogic.linkStep(w.link, ev, Date.now(), Math.random()),
      a = r.act;
    w.link = r.link;
    if (a.reload) {
      this.stopWorld(w);
      return location.reload();
    }
    if (a.close || ev.type === 'error' || ev.type === 'closed' || ev.type === 'restarting') {
      if (w.es) w.es.close();
      w.es = null;
      w.sid = null;
    }
    if (ev.type === 'open') w.tooMany = false;
    if (a.wipe && (w.scenes.size || w.islands.length)) this.wipeWorld(w);
    if (a.connectIn != null) {
      clearTimeout(w.linkTimer);
      w.linkDue = performance.now() + a.connectIn;
      w.linkTimer = setTimeout(() => {
        if (this.world !== w || w.dead) return;
        w.linkTimer = null;
        w.linkDue = 0;
        this.openWorldStream(w);
        this.forceUpdate();
      }, a.connectIn);
    }
    if (ev.type === 'open') {
      clearTimeout(w.linkTimer);
      w.linkTimer = null;
      w.linkDue = 0;
    }
    if (a.probe) {
      // The hub closing the stream while /api/config answers may be 429 stream_cap (too many tabs): ask the stream.
      const seq = ++w.linkSeq,
        closed = ev.type === 'closed';
      probeConfig()
        .then(x => (x.kind === 'world' && closed ? probeStream().then(y => y || x) : x))
        .then(x => {
          if (this.world !== w || w.dead || seq !== w.linkSeq) return;
          // Another session (signed out and in again, maybe as someone else) has its own CSRF token: start afresh.
          if (x.kind === 'world' && x.cfg.csrf !== w.csrf) return this.startWorld(x.cfg);
          w.tooMany = !!x.tooMany;
          this.relink({ type: 'probe', kind: x.kind, retryS: x.retryS });
        });
    }
    const p = w.link.phase,
      conn =
        p === 'live'
          ? ev.type === 'open' || w.conn !== 'connecting'
            ? 'ok'
            : 'connecting'
          : p === 'reconnecting'
            ? 'error'
            : p === 'down'
              ? 'unreachable'
              : p;
    if (conn !== w.conn || p !== before || a.connectIn != null) {
      w.conn = conn;
      this.forceUpdate();
    }
  },
  // No connection for KEEP_STALE_MS: what is shown is too old to keep. The next 'world' or 'island' frame fills it
  // again.
  wipeWorld(w) {
    for (const sc of w.scenes.values()) releaseCanvas(sc);
    w.scenes.clear();
    w.rows = new Map();
    w.islands = [];
    if (w.confirm) clearTimeout(w.confirm.timer);
    w.confirm = null;
    this.setState({ sel: null, selIsland: null });
  },
  // Whole seconds until the planned reconnect.
  linkWaitS() {
    const w = this.world;
    return w.linkDue ? Math.max(0, Math.ceil((w.linkDue - performance.now()) / 1000)) : 0;
  },
  // A strip across the top of the stage: while the link is lost, yellow while reconnecting, red with a countdown and
  // "Thử lại ngay" while the hub does not answer; one line while the hub refuses for too many tabs (it is tried again
  // after Retry-After, never sooner); else the last notice, with a close button. Refused has its panel instead.
  // Whether that strip shows now (the list leaves it room: world-list.js `band`).
  linkBandOn() {
    const w = this.world,
      p = w.link.phase;
    return !w.dead && (p === 'reconnecting' || p === 'down' || (p === 'busy' && w.tooMany) || !!noticeText(w.notice));
  },
  worldLinkBand() {
    const w = this.world,
      p = w.link.phase;
    if (!this.linkBandOn()) return null;
    const lost = p === 'reconnecting' || p === 'down',
      many = p === 'busy' && w.tooMany,
      note = !lost && !many && w.notice ? noticeText(w.notice) : null;
    const down = p === 'down',
      col = down ? '#e5484d' : note ? '#4a90d9' : '#f5a524',
      text = many
        ? tr('world.link.tooManyTabs', { s: this.linkWaitS() })
        : note || (down ? tr('world.link.down', { s: this.linkWaitS() }) : tr('world.link.reconnecting'));
    const btn = (label, onClick) =>
      h(
        'button',
        { type: 'button', className: 'btn', style: { ...SMALL_BTN, pointerEvents: 'auto', borderColor: col }, onClick },
        label,
      );
    // On one island, below the "← Danh sách" plaque (a two-line strip on a phone is never covered by it); on the list,
    // at the top of the stage.
    return h(
      'div',
      {
        role: 'status',
        style: {
          position: 'absolute',
          zIndex: 9,
          top: w.view === 'one' ? ONE_TOP : 0,
          left: 0,
          right: 0,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '4px 10px',
          padding: '5px 12px',
          background: down ? 'rgba(64,16,20,0.92)' : note ? 'rgba(14,30,52,0.92)' : 'rgba(56,42,8,0.92)',
          borderBottom: '2px solid ' + col,
          color: '#ffffff',
          fontSize: 12,
          lineHeight: 1.4,
          textAlign: 'center',
          pointerEvents: 'none',
        },
      },
      h('span', { style: { width: 8, height: 8, background: col, display: 'inline-block', flex: 'none' } }),
      h('span', null, text),
      down && btn(tr('world.link.retryNow'), () => this.relink({ type: 'online' })),
      note && btn(tr('world.panel.close'), () => this.closeNotice(w)),
    );
  },
});
