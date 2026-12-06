// The local page and the hub: choosing local or world mode at start, and the World section of ⚙ Settings
// (join, leave, status chip).
import { I18n, tr } from './i18n.js';
import { h, switchLanguage } from './office-scene.js';
import { ClaudeOffice } from './office.js';
import { WorldLogic } from './world-logic.js';
// The local server's answer to join / leave: {res} for a 2xx JSON object, else {fail}. A non-2xx answer keeps its
// status and the first 120 characters of its body for the error line; no answer at all carries no status.
const LOCAL_ERR = { phase: 'error', error: 'local' };
const JOIN_FAILS_MAX = 3;
const localReply = req =>
  req
    .then(r =>
      r.ok
        ? r.json().then(res => (res && typeof res === 'object' ? { res } : { fail: LOCAL_ERR }))
        : r
            .text()
            .catch(() => '')
            .then(t => ({ fail: { ...LOCAL_ERR, status: r.status, text: String(t).trim().slice(0, 120) } })),
    )
    .catch(() => ({ fail: LOCAL_ERR }));
Object.assign(ClaudeOffice.prototype, {
  // Decide the mode once, before any data source opens: world only on a 200 JSON answer saying so (the local
  // server answers 404, a file:// page cannot fetch). ?server= is never read in world mode (B9). On the hub's /build
  // the page asks ?page=build, and own mode (web/own-boot.js) comes only on an answer saying so.
  boot() {
    let done = false;
    const local = () => {
      if (done) return;
      done = true;
      this.localBoot = true; // the local page: Build mode may open now (web/office-build.js canBuild)
      this.startSource();
      this.pollPreview();
    };
    const build = location.pathname === '/build' ? '?page=build' : '';
    // (only the hub serves /build: a slow answer there is waited for, never taken as the local page's 3 s; a failed
    // ask is asked again, 1, 2, 4 ... at most 30 s apart)
    const timer = build ? null : setTimeout(local, 3000);
    const ask = { credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' } };
    let tries = 0;
    const go = () =>
      fetch('/api/config' + build, ask)
        .then(r =>
          r.status === 200 && /^application\/json\b/i.test(r.headers.get('content-type') || '') ? r.json() : null,
        )
        .then(cfg => {
          if (done) return;
          clearTimeout(timer);
          if (cfg && cfg.mode === 'world' && cfg.me && typeof cfg.me === 'object') {
            done = true;
            if (!this.hubLang()) this.startWorld(cfg);
          } else if (build && cfg && cfg.mode === 'own' && cfg.me && typeof cfg.me === 'object') {
            done = true;
            if (!this.hubLang()) this.startOwn(cfg);
          } else if (cfg && cfg.mode === 'view') {
            done = true;
            this.startView(cfg);
          } else local();
        })
        .catch(() => {
          if (build && !done) return void setTimeout(go, Math.min(30000, 1000 * 2 ** tries++));
          clearTimeout(timer);
          local();
        });
    go();
  },
  // The hub's pages only (world, own): the language rides in the tr_lang cookie too, as on the server pages. A choice
  // made there since is taken (the page reloads in it: true, nothing started); else the page's language is written.
  hubLang() {
    const want = I18n.useCookie(document, { secure: location.protocol === 'https:', search: location.search });
    if (!want) return false;
    switchLanguage(want);
    return true;
  },
  // Local page: the "Thế giới" chip follows the publisher (/api/publisher) every 5 s; hidden while it is off. The
  // whole answer is kept in state.preview for the "Máy này" row. When the local server stops answering (two failed
  // polls in a row) a chip already shown turns grey ("localDown") instead of vanishing.
  pollPreview() {
    this.previewFails = 0;
    const tick = () =>
      fetch('/api/publisher', { cache: 'no-store' })
        .then(r => (r.ok ? r.json() : null))
        .catch(() => null)
        .then(d => {
          const c = this.state.worldChip || null;
          if (!d || typeof d !== 'object') {
            this.previewFails++;
            if (this.previewFails >= 2 && c && c.state !== 'localDown')
              this.setState({ worldChip: { ...c, state: 'localDown' } });
            return;
          }
          // Back after an outage: the server may have restarted as another version, so ask about /api/log again.
          if (this.previewFails >= 2) this.setState({ hasLog: undefined });
          this.previewFails = 0;
          const hub = typeof d.hub === 'string' && /^https?:\/\//.test(d.hub) ? d.hub : '';
          const deviceId = typeof d.deviceId === 'string' ? d.deviceId : null;
          const v = typeof d.state === 'string' && d.state !== 'off' ? { state: d.state, hub, deviceId } : null;
          const joinable = d.state === 'off';
          if (joinable !== !!this.state.joinable) this.setState({ joinable });
          if (!v !== !c || (v && (v.state !== c.state || v.hub !== c.hub || v.deviceId !== c.deviceId)))
            this.setState({ worldChip: v });
          this.setState({ preview: d });
          if (v && v.state !== 'revoked') this.machineTick();
          const jp = this.state.join && this.state.join.phase;
          if (v && (v.state === 'sending' || v.state === 'private') && (jp === 'pending' || jp === 'starting'))
            this.setState({ join: null });
        });
    // No polling while the tab is hidden; on return, one poll at once and the 5 s interval starts over.
    const start = () => {
      clearInterval(this.previewTimer);
      this.previewTimer = null;
      if (document.visibilityState === 'hidden') return;
      tick();
      this.previewTimer = setInterval(tick, 5000);
    };
    this.previewTick = tick;
    start();
    this.onPreviewVis = start;
    document.addEventListener('visibilitychange', start);
  },
  // "Tham gia thế giới": the local server pairs with the hub and opens its approval page in the browser.
  joinWorld() {
    const j = this.state.join;
    if (j && j.phase === 'starting') return;
    this.setState({ join: { phase: 'starting' } });
    localReply(fetch('/api/join', { method: 'POST', headers: { 'X-Terrarium': 'join' }, cache: 'no-store' })).then(
      ({ res, fail }) => {
        if (fail || typeof res.phase !== 'string') {
          this.setState({ join: fail || LOCAL_ERR });
          return;
        }
        this.setState({ join: res.phase === 'joined' ? null : res });
        if (res.phase === 'pending') this.watchJoin();
        else if (this.previewTick) this.previewTick();
      },
    );
  },
  // Follows a pending pairing every 3 s; gives up with a 'local' error after JOIN_FAILS_MAX failed asks in a row.
  watchJoin(fails = 0) {
    clearTimeout(this.joinTimer);
    this.joinTimer = setTimeout(
      () =>
        localReply(fetch('/api/join', { cache: 'no-store' })).then(({ res, fail }) => {
          if (fail || typeof res.phase !== 'string') {
            if (fails + 1 >= JOIN_FAILS_MAX) this.setState({ join: fail || LOCAL_ERR });
            else this.watchJoin(fails + 1);
            return;
          }
          if (res.phase === 'pending' || res.phase === 'starting') {
            this.watchJoin();
            return;
          }
          this.setState({ join: res.phase === 'error' ? res : null });
          if (this.previewTick) this.previewTick();
        }),
      3000,
    );
  },
  leaveWorld() {
    if (!this.state.leaveArmed) {
      this.setState({ leaveArmed: true });
      clearTimeout(this.armTimer);
      this.armTimer = setTimeout(() => this.setState({ leaveArmed: false }), 4000);
      return;
    }
    clearTimeout(this.armTimer);
    clearTimeout(this.joinTimer);
    this.setState({ leaveArmed: false, join: { phase: 'leaving' } });
    localReply(fetch('/api/leave', { method: 'POST', headers: { 'X-Terrarium': 'leave' }, cache: 'no-store' })).then(
      ({ res, fail }) => {
        if (fail) {
          this.setState({ join: fail });
          return;
        }
        this.setState({
          join: res.phase === 'error' || res.warn ? { phase: 'error', error: res.warn || res.error } : null,
          worldChip: null,
        });
        if (this.previewTick) this.previewTick();
      },
    );
  },
  // Header: status only. The actions live in the settings panel (worldJoinSection).
  worldChip() {
    if (this.ownMode) return this.ownBack(); // (the owner's page on the hub: its way back to the island)
    if (this.viewMode) return this.viewChip();
    const c = this.state.worldChip,
      j = this.state.join;
    const dot = col =>
      h('span', { style: { width: 8, height: 8, borderRadius: '50%', background: col, display: 'inline-block' } });
    if (!c && j && j.phase === 'pending')
      return h(
        'div',
        { className: 'chip', title: tr('world.chip.pendingTitle'), style: { borderColor: '#f5a524' } },
        dot('#f5a524'),
        h('span', null, tr('world.chip.pending', { code: String(j.code || '') })),
      );
    if (!c) return null;
    const [text, col] = {
      sending: [tr('world.chip.sending'), '#46a758'],
      private: [tr('world.chip.private'), '#8b8fa3'],
      offline: [tr('world.chip.offline'), '#e5484d'],
      revoked: [tr('world.chip.revoked'), '#e5484d'],
      paused: [tr('world.chip.paused'), '#f5a524'],
      standby: [tr('world.chip.standby'), '#8b8fa3'],
      connecting: [tr('world.chip.connecting'), '#f5a524'],
      rejected: [tr('world.chip.rejected'), '#e5484d'],
      localDown: [tr('world.chip.localDown'), '#8b8fa3'],
    }[c.state] || ['…', '#8b8fa3'];
    const kids = [dot(col), h('span', null, tr('world.chip.label', { status: text }))];
    if (!c.hub)
      return h('div', { className: 'chip', title: tr('world.chip.title'), style: { borderColor: col } }, ...kids);
    return h(
      'a',
      {
        className: 'chip',
        href: WorldLogic.deviceLink(c.hub, c.deviceId),
        target: '_blank',
        rel: 'noopener noreferrer',
        title: tr('world.chip.openTitle'),
        style: { borderColor: col, textDecoration: 'none' },
      },
      ...kids,
    );
  },
  worldJoinError(e, status) {
    if (e === 'local' && Number.isInteger(status)) return tr('world.join.errLocalStatus', { status: String(status) });
    if (e === 'local') return tr('world.join.errLocal');
    if (e === 'hub_unreachable') return tr('world.join.warnUnreachable');
    if (e === 'local_config') return tr('world.join.errConfig');
    if (/hub_full|hub is full/.test(e)) return tr('world.join.errFull');
    if (/denied/.test(e)) return tr('world.join.errDenied');
    if (/expired/.test(e)) return tr('world.join.errExpired');
    return tr('world.join.errFailed', { msg: String(e || '') });
  },
  worldJoinSection() {
    if (this.ownMode || this.viewMode) return null; // (hub/view pages have no local server to join with)
    const c = this.state.worldChip,
      j = this.state.join || {};
    if (!c && !this.state.joinable && !this.state.join) return null;
    const joined = !!c && c.state !== 'revoked';
    const busy = j.phase === 'starting' || j.phase === 'leaving';
    const url = typeof j.url === 'string' && /^https?:\/\//.test(j.url) ? j.url : '';
    const sm = { padding: '5px 10px', fontSize: 11 };
    let line = tr('world.join.idle');
    if (j.phase === 'starting') line = tr('world.join.starting');
    else if (j.phase === 'leaving') line = tr('world.join.leaving');
    else if (j.phase === 'pending') line = tr('world.join.pending', { code: String(j.code || '') });
    else if (c && c.state === 'revoked') line = tr('world.join.revoked');
    else if (joined) line = tr('world.join.joined');
    const btns = [];
    if (joined) {
      if (c.hub)
        btns.push(
          h(
            'a',
            {
              key: 'open',
              className: 'btn',
              href: c.hub,
              target: '_blank',
              rel: 'noopener noreferrer',
              style: { ...sm, textDecoration: 'none' },
            },
            tr('world.join.open'),
          ),
        );
      btns.push(
        h(
          'button',
          {
            key: 'leave',
            type: 'button',
            className: 'btn',
            disabled: busy,
            onClick: () => this.leaveWorld(),
            style: {
              ...sm,
              borderColor: '#e5484d',
              color: this.state.leaveArmed ? '#ffffff' : '#ff8a8d',
              background: this.state.leaveArmed ? '#e5484d' : undefined,
            },
          },
          this.state.leaveArmed ? tr('world.join.leaveConfirm') : tr('world.join.leave'),
        ),
      );
    } else if (j.phase === 'pending') {
      if (url)
        btns.push(
          h(
            'a',
            {
              key: 'open',
              className: 'btn',
              href: url,
              target: '_blank',
              rel: 'noopener noreferrer',
              style: { ...sm, textDecoration: 'none' },
            },
            tr('world.join.openApproval'),
          ),
        );
      btns.push(
        h(
          'button',
          {
            key: 'cancel',
            type: 'button',
            className: 'btn',
            onClick: () => this.setState({ leaveArmed: true }, () => this.leaveWorld()),
            style: sm,
          },
          tr('world.join.cancel'),
        ),
      );
    } else {
      btns.push(
        h(
          'button',
          {
            key: 'join',
            type: 'button',
            className: 'btn btn-accent',
            disabled: busy,
            onClick: () => this.joinWorld(),
            style: sm,
          },
          busy ? tr('world.join.busy') : c ? tr('world.join.rejoin') : tr('world.join.join'),
        ),
      );
    }
    return h(
      'div',
      { style: { display: 'flex', flexDirection: 'column', gap: 6 } },
      h('div', { style: { borderTop: '1px solid var(--border)', margin: '2px 0' } }),
      h('div', { style: { color: '#ffffff', fontWeight: 600 } }, tr('world.join.heading')),
      h('div', { style: { color: 'var(--muted)', lineHeight: 1.45 } }, line),
      joined && this.machineRow(),
      // the page's Join installs no hooks (lib/mode.js): other vendors' agents need them, from a terminal
      joined &&
        h('div', { style: { color: 'var(--muted)', fontSize: 11, lineHeight: 1.45 } }, tr('world.join.hooksHint')),
      j.phase === 'error' &&
        j.error &&
        h(
          'div',
          { role: 'alert', style: { color: '#ff8a8d', display: 'flex', flexDirection: 'column', gap: 2 } },
          h('span', null, this.worldJoinError(j.error, j.status)),
          typeof j.text === 'string' &&
            j.text &&
            h('span', { style: { fontSize: 10, color: 'var(--muted)', wordBreak: 'break-word' } }, j.text),
        ),
      h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6 } }, ...btns),
      h('div', { style: { borderTop: '1px solid var(--border)', margin: '4px 0 0' } }),
    );
  },
});
