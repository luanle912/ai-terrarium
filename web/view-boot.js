// View-only port boot (GĐ6c Task 5): replays the user's island from the daemon's view relay (/view/events and
// /view/layout) for the desktop wallpaper (?wallpaper=1) or a read-only browser view.
//   startView(host, cfg, env)  sets host.localBoot and host.viewMode, disables usage board and Build mode (LayoutSync
//                     with readOnly + island transport, no cache), opens /view/events and translates agents via
//                     ownSessions. A disconnect or malformed frame keeps the last scene.
import { adopt, h } from './office-scene.js';
import { ClaudeOffice } from './office.js';
import { LayoutSync } from './layout-sync.js';
import { SettingsSync } from './settings-sync.js';
import { WorldLogic } from './world-logic.js';
import { ownSessions } from './own-boot.js';
import { HubBrand } from './hub-brand.js';

export const VIEW_EVENTS = '/view/events';
export const VIEW_LAYOUT = '/view/layout';
const str = v => (typeof v === 'string' ? v : '');

export function startView(host, cfg = null, env = {}) {
  host.localBoot = true;
  host.viewMode = true;
  host.noUsage = true;
  host.view = {
    islandName: str(cfg && cfg.islandName).slice(0, 64),
    attempt: 0,
    timer: null,
    env: {
      EventSource: env.EventSource || globalThis.EventSource,
      setTimeout: env.setTimeout || ((fn, ms) => setTimeout(fn, ms)),
      rand: env.rand || Math.random,
    },
  };
  HubBrand.title(host.view.islandName); // (the hub's island: its name and the hub's one name in the tab, QA P-11, P-16)
  const was = host.layoutSync;
  if (was) {
    clearTimeout(was.holdTimer);
    was.held = false;
    if (was.channel && was.channel.close) was.channel.close();
  }
  const transport = { url: VIEW_LAYOUT, readOnly: true, island: true };
  LayoutSync.start(host, {
    ...(host.syncOpts || { adopt }),
    onDraft: null,
    channel: null,
    cache: null,
    transport,
  });
  if (!host.onWorldStorage && typeof window !== 'undefined' && window.addEventListener) {
    host.onWorldStorage = e => host.viewMode && SettingsSync.follow(host, e.key);
    window.addEventListener('storage', host.onWorldStorage);
  }
  host.viewSource();
}

Object.assign(ClaudeOffice.prototype, {
  startView(cfg, env) {
    startView(this, cfg, env);
  },
  viewSource() {
    const v = this.view;
    clearTimeout(v.timer);
    v.timer = null;
    v.attempt = 0;
    this.es && this.es.close();
    this.es = null;
    this.agents = [];
    this.goneSids = new Map();
    this.depts = new Map();
    this.firstSnap = true;
    this.setState({ live: 'connecting', sel: null });
    this.viewOpen();
  },
  viewOpen() {
    const v = this.view,
      Source = v.env.EventSource;
    if (!Source) return void this.setState({ live: 'error' });
    let es;
    try {
      es = new Source(VIEW_EVENTS);
    } catch (e) {
      return void this.viewLost();
    }
    this.es = es;
    es.onopen = () => {
      if (this.es !== es) return;
      v.attempt = 0;
      this.setState({ live: 'ok' });
    };
    es.onerror = () => this.es === es && this.viewLost();
    es.addEventListener('island', e => {
      if (this.es !== es) return;
      let d = null;
      try {
        d = JSON.parse(e.data);
      } catch (err) {}
      this.viewFrame(d);
    });
  },
  viewLost() {
    const v = this.view;
    if (this.es) this.es.close();
    this.es = null;
    this.setState({ live: 'error' });
    clearTimeout(v.timer);
    v.timer = v.env.setTimeout(
      () => {
        v.timer = null;
        if (this.viewMode && this.isLive && !this.es) this.viewOpen();
      },
      WorldLogic.reconnectDelay(v.attempt++, v.env.rand()),
    );
  },
  viewFrame(d) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return;
    const nextName = str(d.name).slice(0, 64);
    if (nextName && this.view && nextName !== this.view.islandName) {
      this.view.islandName = nextName;
      HubBrand.title(nextName); // (the island's name in the tab, QA P-16)
      if (this.forceUpdate) this.forceUpdate();
    }
    if (typeof d.rev === 'number') LayoutSync.receive(this, { layoutRev: d.rev });
    if (!Array.isArray(d.agents)) return;
    const snap = { sessions: ownSessions(d.agents) };
    if (this.layoutSync && this.layoutSync.held) return void (this.heldSnap = snap);
    this.syncLive(snap);
    this.state.live !== 'ok' && this.setState({ live: 'ok' });
  },
  viewChip() {
    const name = this.view && this.view.islandName;
    if (!name) return null;
    return h('div', { className: 'chip', 'data-section': 'view-island' }, name);
  },
});
