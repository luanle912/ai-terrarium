// World mode React tree: header, the island list (web/world-list.js) or one island with its panel or phone sheet, and
// the world settings panel. Also moving between the two views with the address bar: / is the list, /i/<id> one island
// (history.pushState when the viewer opens one, back and forward through popstate).
import { tr } from './i18n.js';
import { WorldLogic } from './world-logic.js';
import { WorldList } from './world-list.js';
import { h, languagePicker, assetsLink } from './office-scene.js';
import { ClaudeOffice } from './office.js';
import { GOLD, MUTED, TITLE } from './world-ui.js';
import { HubBrand } from './hub-brand.js';
Object.assign(ClaudeOffice.prototype, {
  // ---- the two views and the address bar ----
  // The views are 'list' and 'one' (WorldLogic.landingView).
  viewingMine() {
    const w = this.world;
    return !!w && w.view === 'one' && w.focus != null && w.focus === this.myIslandId();
  },
  // My own island opened, on a screen wide enough for the builder (narrowMq, as the builder's own Build button,
  // web/edit-ui.js): "Build", to the owner's page with the builder open (/build#build, web/own-boot.js). Else null.
  worldBuildButton() {
    const w = this.world;
    if (!w || w.dead || !this.viewingMine() || (this.narrowMq && this.narrowMq.matches)) return null;
    return h(
      'a',
      {
        key: 'build-own',
        className: 'btn',
        href: '/build#build',
        'data-action': 'build-own',
        title: tr('build.title'),
        style: {
          position: 'absolute',
          bottom: 12,
          right: 12,
          zIndex: 4,
          height: 36,
          padding: '0 12px',
          display: 'flex',
          alignItems: 'center',
          textDecoration: 'none',
        },
      },
      '⚒ ' + tr('build.button'),
    );
  },
  // Sets the address bar to the list (id null) or one island, adding a history entry or replacing the current one.
  urlTo(id, replace, state) {
    const path = id ? '/i/' + id : '/';
    if (location.pathname === path) return;
    try {
      history[replace ? 'replaceState' : 'pushState'](state || null, '', path);
    } catch (_) {}
  },
  // A row of the list (or my island's shortcut) opens that island: the clouds, then /i/<id> in the address bar, marked
  // as opened from the list so going back is history.back(). Dropped (no history entry) while the clouds already run.
  openIsland(id) {
    const w = this.world;
    if (!w || w.dead || !WorldLogic.isIslandId(id) || (w.view === 'one' && w.focus === id)) return;
    const from = w.view;
    this.navigate({ view: 'one', focus: id });
    const t = w.trans;
    if (!t || t.swapped || t.to.view !== 'one' || t.to.focus !== id) return;
    this.forceUpdate(); // the list fades out under the clouds
    this.urlTo(id, false, { island: id, fromList: from === 'list' });
  },
  // My island, from the header or the newcomer guide. A hidden island is not in the list, but its owner may watch it.
  openMine() {
    const w = this.world,
      id = this.myIslandId();
    if (!w || !id) return;
    this.openIsland(id);
    this.watchUnlisted(id);
  },
  // My own island hidden from others has no row: once the clouds to it are accepted, watch it now, so the swap finds
  // it present (WorldLogic.islandPresent).
  watchUnlisted(id) {
    const w = this.world,
      t = w && w.trans;
    if (t && !t.swapped && t.to.view === 'one' && t.to.focus === id && !w.rows.has(id)) this.setWatch(id);
  },
  // "← Danh sách" or Esc: back to the list; the history entry the island was opened with is gone back over.
  backToList() {
    const w = this.world;
    if (!w || w.dead || w.view === 'list') return;
    this.navigate({ view: 'list' });
    if (!w.trans || w.trans.swapped) return;
    if (history.state && history.state.fromList) history.back();
    else this.urlTo(null, false);
  },
  // Right after a view swap: the address bar says where the page landed (an island gone or Esc lands on the list).
  landed(w) {
    if (w.view === 'one') this.urlTo(w.focus, true, history.state);
    else if (WorldList.islandPath(location.pathname)) {
      if (history.state && history.state.fromList) history.back();
      else this.urlTo(null, true);
    }
    if (this.viewingMine()) this.loadMe();
    w.report = null;
  },
  // The page was opened at /i/<id> and the first list is in: open it (no clouds), or say it is not available.
  openPending(w) {
    const id = w.pendingOpen,
      mine = this.myIslandId();
    w.pendingOpen = null;
    if (w.rows.has(id) || id === mine) {
      this.setWatch(id);
      this.applyView({ view: 'one', focus: id });
      this.landed(w);
      this.forceUpdate();
    } else {
      w.notice = { kind: 'unavailable' };
      this.urlTo(null, true);
      this.forceUpdate();
    }
  },
  // Back or forward (popstate), and again once the clouds are gone: go where the address bar says.
  followUrl() {
    const w = this.world;
    if (!w || w.dead || w.trans) return;
    const want = WorldList.islandPath(location.pathname),
      mine = this.myIslandId();
    if (!want) {
      if (w.view !== 'list') this.navigate({ view: 'list' });
    } else if (w.view !== 'one' || w.focus !== want) {
      if (!w.metaSeen && want !== mine) return; // the list is not in yet
      if (w.rows.has(want) || want === mine) {
        this.navigate({ view: 'one', focus: want });
        this.watchUnlisted(want);
      } else {
        w.notice = { kind: 'unavailable' };
        this.urlTo(null, true);
        if (w.view !== 'list') this.navigate({ view: 'list' });
      }
    }
    this.forceUpdate();
  },
  // The list over the sky: its state lives in w.list; rows come from the stream (w.rows).
  worldList() {
    const w = this.world;
    if (!w.list) w.list = { q: '', onlineOnly: false, scrollTop: 0, viewH: 0 };
    if (w.guideClosed === undefined) w.guideClosed = WorldList.guideClosed();
    if (!this.listCb)
      this.listCb = {
        set: p => {
          const x = this.world;
          if (!x || !x.list) return;
          if (('q' in p || 'onlineOnly' in p) && this.listEl) this.listEl.scrollTop = 0;
          Object.assign(x.list, p);
          this.forceUpdate();
        },
        open: id => this.openIsland(id),
        openMine: () => this.openMine(),
        closeGuide: () => {
          WorldList.closeGuide();
          if (this.world) this.world.guideClosed = true;
          this.forceUpdate();
        },
        scroller: el => {
          this.listEl = el;
        },
        // the guide's command to the clipboard; "Copied" for a moment (QA P-10)
        copyCmd: cmd => {
          const x = this.world,
            cb = typeof navigator !== 'undefined' && navigator.clipboard;
          if (!x || !cb || !cb.writeText) return;
          cb.writeText(cmd).then(
            () => {
              if (this.world !== x) return;
              x.guideCopied = true;
              clearTimeout(x.guideCopiedTimer);
              x.guideCopiedTimer = setTimeout(() => {
                x.guideCopied = false;
                this.forceUpdate();
              }, 2500);
              this.forceUpdate();
            },
            () => {},
          );
        },
      };
    const isl = w.mine && w.mine.island;
    return WorldList.render({
      rows: w.rows,
      st: w.list,
      cb: this.listCb,
      mine: this.myIslandId(),
      waitlist: w.me && w.me.waitlist,
      guide: !!isl && isl.paired === false && !w.guideClosed,
      origin: location.origin,
      copied: !!w.guideCopied,
      hidden: !!w.trans,
      band: this.linkBandOn(),
    });
  },
  // ---- world page ----
  renderWorld() {
    const w = this.world,
      { showSettings } = this.state,
      mine = this.myIsland(),
      myId = this.myIslandId(),
      online = w.islands.filter(i => i.online).length;
    // the tab names the island open, the list the hub alone (QA H-14, P-16); set again only when it changes
    // (my island's from /api/v1/me, fresh after a rename: QA N-03)
    const shownIsl = w.view === 'one' && w.focus ? w.islands.find(i => i.id === w.focus) : null,
      tabName = !shownIsl
        ? ''
        : shownIsl.id === myId
          ? WorldLogic.ownName(shownIsl, w.mine && w.mine.island)
          : shownIsl.name || '';
    if (this.hubTabName !== tabName) {
      this.hubTabName = tabName;
      HubBrand.title(tabName);
    }
    const pad = {
      paddingLeft: 'max(16px, env(safe-area-inset-left, 0px))',
      paddingRight: 'max(16px, env(safe-area-inset-right, 0px))',
    };
    const hdrCtl = { padding: '4px 10px', fontSize: 11 };
    const connCol = { ok: '#46a758', warn: '#f5a524', bad: '#e5484d' }[
      WorldLogic.chipTone(w.conn, w.link && w.link.phase)
    ];
    const connText =
      {
        ok: tr('world.conn.ok'),
        error: tr('world.conn.error'),
        ended: tr('world.conn.ended'),
        refused: tr('world.conn.refused'),
        busy: tr('world.conn.busy'),
        unreachable: tr('world.conn.unreachable'),
      }[w.conn] || tr('world.conn.connecting');
    // "← Danh sách" on one island.
    const back =
      w.view === 'one' &&
      !w.dead &&
      h(
        'button',
        {
          key: 'back:' + (w.focus || ''),
          type: 'button',
          className: 'sky-back',
          'aria-label': tr('world.back.aria'),
          title: tr('world.back.aria'),
          onClick: () => this.backToList(),
        },
        h('span', { className: 'tab', 'aria-hidden': true, style: { background: GOLD } }),
        h('span', { 'aria-hidden': true }, '←'),
        h('span', null, tr('world.view.list')),
        h('kbd', { 'aria-hidden': true }, 'Esc'),
      );
    // A phone (QA H-29): one row, the hub's name alone, no host, no count, the connection as its dot.
    const phone = this.phoneStage(w.sw);
    // "12 đảo · 5 online"
    const countChip =
      !phone &&
      h(
        'div',
        { className: 'chip' },
        h(
          'span',
          null,
          w.islands.length === 1
            ? tr('world.list.countOne', { n: 1, online })
            : tr('world.list.count', { n: w.islands.length, online }),
        ),
      );
    return h(
      'div',
      {
        className: 'app',
        style: {
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          paddingTop: 12,
          paddingBottom: 12,
          boxSizing: 'border-box',
          overflow: 'hidden',
          background: 'var(--bg)',
          ...pad,
        },
      },
      h(
        'header',
        {
          style: {
            display: 'flex',
            flexWrap: phone ? 'nowrap' : 'wrap',
            alignItems: 'center',
            gap: phone ? 8 : '8px 16px',
          },
        },
        h(
          'div',
          { style: { display: 'flex', alignItems: 'baseline', gap: 8, flex: 'none' } },
          h(
            'div',
            {
              style: {
                fontFamily: "'Pixelify Sans',monospace",
                fontSize: phone ? 15 : 20,
                fontWeight: 700,
                letterSpacing: '0.02em',
                color: '#ffffff',
                whiteSpace: 'nowrap',
              },
            },
            HubBrand.LOGO,
          ),
          !phone && h('span', { style: { fontSize: 11, color: 'var(--muted)' } }, location.host),
        ),
        h(
          'div',
          {
            style: {
              display: 'flex',
              flexWrap: 'wrap',
              gap: 6,
              fontSize: 11,
              alignItems: 'center',
              flex: phone ? '1 1 0' : '1 1 300px',
              minWidth: 0,
            },
          },
          countChip,
          this.worldConnChip(connCol, connText, phone),
        ),
        h(
          'div',
          { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, flex: 'none' } },
          // my island: a shortcut to open it (none while waiting for a place)
          myId &&
            h(
              'button',
              {
                type: 'button',
                className: 'btn' + (this.viewingMine() ? ' btn-active' : ''),
                'aria-pressed': this.viewingMine(),
                style: hdrCtl,
                onClick: () => this.openMine(),
              },
              tr('world.view.mine'),
            ),
          h(
            'a',
            { className: 'btn', style: { ...hdrCtl, textDecoration: 'none' }, href: '/me' },
            tr('world.header.account'),
          ),
          // Settings live in the header here: the stage is the list's or the island's, down to its bottom corners.
          h(
            'button',
            {
              className: 'btn' + (showSettings ? ' btn-active' : ''),
              'aria-label': tr('world.settings.label'),
              'aria-expanded': !!showSettings,
              title: tr('world.settings.title'),
              style: { ...hdrCtl, width: 30, padding: '4px 0' },
              onClick: () => this.setState(p => ({ showSettings: !p.showSettings })),
            },
            '⚙',
          ),
        ),
      ),
      h(
        'div',
        {
          ref: this.setWorldStage,
          style: { position: 'relative', flex: '1 1 0', minHeight: 0, border: '3px solid #232a39', overflow: 'hidden' },
        },
        h('canvas', {
          ref: this.setBack,
          style: { position: 'absolute', inset: 0, width: '100%', height: '100%', zIndex: 0, display: 'block' },
        }),
        h('canvas', {
          ref: this.setWorldCanvas,
          style: { position: 'absolute', inset: 0, width: '100%', height: '100%', zIndex: 1, display: 'block' },
        }),
        h('canvas', {
          ref: this.setFront,
          style: {
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            zIndex: 2,
            pointerEvents: 'none',
            display: 'block',
          },
        }),
        // Takes hover and clicks on the island opened.
        h('div', {
          ref: this.setWorldScroller,
          onClick: e => this.onWorldClick(e),
          onPointerMove: this.onWorldHover,
          onPointerLeave: this.onWorldHover,
          style: { position: 'absolute', inset: 0, zIndex: 3, overflow: 'hidden', touchAction: 'manipulation' },
        }),
        w.view === 'list' && !w.dead && this.worldList(),
        back,
        this.worldBuildButton(),
        // the island's own layout on its first load: the default shows meanwhile, with this line (web/world-layouts.js)
        w.view === 'one' &&
          !w.dead &&
          this.worldLayouts &&
          this.worldLayouts.state(w.focus) === 'loading' &&
          h(
            'div',
            {
              key: 'layout-loading',
              className: 'chip',
              role: 'status',
              style: {
                position: 'absolute',
                left: '50%',
                top: '50%',
                transform: 'translate(-50%, -50%)',
                zIndex: 4,
                pointerEvents: 'none',
              },
            },
            h('span', null, tr('world.island.loading')),
          ),
        this.worldLinkBand(),
        this.worldPanel(mine),
        showSettings && this.worldSettings(),
      ),
    );
  },
  // The island's panel (worldSheet): a title bar (icon, title, one line of status, a chevron, an optional close
  // button) and the body. On a wide stage it sits top right and the bar collapses it; on a phone it is a bottom sheet
  // that starts as the bar alone. Keyed by view, so it enters with the back control at each swap, not on every change.
  worldSheet(o, children) {
    const w = this.world,
      phone = this.phoneStage(w.sw),
      open = this.sheetOpen(),
      id = 'sky-sheet-body';
    const chev = phone === open ? '▾' : '▴';
    return h(
      'section',
      {
        key: 'sheet:' + w.view + ':' + (w.focus || ''),
        className: 'sky-sheet' + (phone ? ' is-phone' : ''),
        'aria-label': o.label || o.title,
      },
      h(
        'div',
        { className: 'sky-sheet-head' },
        h(
          'button',
          {
            type: 'button',
            className: 'sky-sheet-bar',
            'aria-expanded': open,
            'aria-controls': id,
            title: open ? tr('world.sheet.collapse') : tr('world.sheet.expand'),
            onClick: () => {
              w.sheetOpen = !open;
              this.forceUpdate();
            },
          },
          o.icon,
          h(
            'span',
            { className: 'sky-sheet-name' },
            h('span', { style: TITLE }, o.title),
            o.sub &&
              h(
                'span',
                { style: { ...MUTED, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
                o.sub,
              ),
          ),
          h('span', { className: 'sky-sheet-chev', 'aria-hidden': true }, chev),
        ),
        o.extra || null,
      ),
      open && h('div', { id, className: 'sky-sheet-body' }, ...children),
    );
  },
  worldSettings() {
    const st = this.state;
    return h(
      'div',
      { className: 'settings-panel', style: { top: 12, bottom: 'auto' } },
      h(
        'div',
        {
          style: {
            fontFamily: "'Pixelify Sans',monospace",
            fontSize: 14,
            fontWeight: 600,
            color: '#ffffff',
            marginBottom: 4,
          },
        },
        tr('settings.title'),
      ),
      languagePicker(),
      assetsLink(),
      h(
        'label',
        null,
        tr('settings.speed', { speed: st.speed.toFixed(2) }),
        h('input', {
          type: 'range',
          min: 0.5,
          max: 3,
          step: 0.25,
          value: st.speed,
          onChange: e => this.setState({ speed: +e.target.value }),
        }),
      ),
      h('div', { style: { borderTop: '1px solid var(--border)', margin: '2px 0' } }),
      h(
        'label',
        null,
        tr('settings.weather'),
        h(
          'select',
          {
            'aria-label': tr('settings.weather.modeAria'),
            value: st.weatherMode,
            onChange: e => this.setWeather({ weatherMode: e.target.value }),
          },
          h('option', { value: 'random' }, tr('weather.mode.random')),
          h('option', { value: 'real' }, tr('weather.mode.real')),
          h('option', { value: 'off' }, tr('weather.mode.off')),
        ),
      ),
      st.weatherMode === 'real' &&
        h(
          'div',
          { style: { display: 'flex', gap: 6 } },
          h('input', {
            type: 'text',
            'aria-label': tr('settings.city.aria'),
            placeholder: tr('settings.city.placeholder'),
            value: st.cityDraft,
            style: { flex: 1, maxWidth: 'none' },
            onChange: e => this.setState({ cityDraft: e.target.value }),
            onKeyDown: e => {
              if (e.key === 'Enter') this.setWeather({ city: st.cityDraft.trim() });
            },
          }),
          h(
            'button',
            {
              className: 'btn',
              style: { padding: '4px 8px', fontSize: 11 },
              onClick: () => this.setWeather({ city: st.cityDraft.trim() }),
            },
            tr('settings.city.update'),
          ),
        ),
      st.weatherMode === 'real' &&
        st.realStatus.text &&
        h(
          'span',
          {
            role: 'status',
            style: {
              fontSize: 11,
              lineHeight: 1.4,
              color: st.realStatus.state === 'error' ? '#ff9b9e' : 'var(--muted)',
            },
          },
          st.realStatus.text,
        ),
      this.weatherPreviews(),
      this.seasonSection(),
      this.eventSection(),
    );
  },
});
