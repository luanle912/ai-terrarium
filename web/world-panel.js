// World mode: the island panel beside the island opened: mine (name, colour, machines), or another one (what it
// shows, Báo cáo, and for owners Xoá đảo), or one agent of it.
import { tr } from './i18n.js';
import { h } from './office-scene.js';
import { ST } from './office-util.js';
import { ClaudeOffice } from './office.js';
import { WorldLogic } from './world-logic.js';
import {
  ERR,
  GOLD,
  INPUT,
  KIND_LABEL,
  LINK,
  MUTED,
  PANEL,
  SEND_LABEL,
  SMALL_BTN,
  TITLE,
  clip,
  confirmRow,
  field,
  statusText,
  swatch,
  tally,
  when,
} from './world-ui.js';
Object.assign(ClaudeOffice.prototype, {
  worldPanel(mine) {
    const w = this.world,
      { sel, selIsland } = this.state;
    // The hub answers but will not stream (refused) or asks to wait (busy): say why and when the page tries again.
    const p = w.link.phase;
    if (p === 'refused' || p === 'busy') {
      const [title, text] =
        p === 'refused'
          ? [tr('world.dead.refused.title'), tr('world.dead.refused.text')]
          : [tr('world.conn.busy'), tr('world.dead.busy.text')];
      const waitS = this.linkWaitS(),
        hold = p === 'busy' && waitS > 0;
      return h(
        'div',
        { style: PANEL },
        h('div', { style: TITLE }, title),
        h('span', { role: 'alert', style: { lineHeight: 1.5 } }, text),
        h('span', { style: MUTED }, tr('world.link.autoRetry', { s: waitS })),
        h(
          'button',
          { className: 'btn btn-accent', disabled: hold, onClick: () => this.relink({ type: 'online' }) },
          hold ? tr('world.dead.retryIn', { s: waitS }) : tr('world.dead.retry'),
        ),
      );
    }
    if (w.dead) return null;
    const close = h(
      'button',
      {
        className: 'btn',
        'aria-label': tr('world.panel.close'),
        onClick: () => {
          if (sel != null) return this.setState({ sel: null });
          if (w.view === 'one') return this.backToList();
          w.confirm = null;
          this.setState({ sel: null, selIsland: null });
        },
        style: { width: 28, height: 28, padding: 0, flex: 'none' },
      },
      '×',
    );
    const sc = selIsland && w.scenes.get(selIsland),
      meta = selIsland && w.islands.find(i => i.id === selIsland);
    const a = sc && sel != null && sc.byId(sel);
    if (a) {
      // Hub data has no names, prompts or folders: status, kind of work, room, and tool / model on "Cơ bản".
      const raw = sc.raw.get(a.sid) || {},
        Dp = sc.depts.get(a.dept),
        stx = ST[a.status] || ST.working,
        par = a.parent && sc.byId(a.parent);
      return this.worldSheet(
        {
          label: tr('world.sheet.agentAria', { dept: clip(a.dept, 40) }),
          icon: h(
            'div',
            {
              style: {
                width: 34,
                height: 34,
                background: Dp ? Dp.color : '#8b8fa3',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: "'Pixelify Sans',monospace",
                fontSize: 13,
                fontWeight: 700,
                flex: 'none',
              },
            },
            clip(a.short, 4),
          ),
          title: clip(a.dept, 40),
          sub: (meta ? clip(meta.name, 40) + ' · ' : '') + stx[0],
          extra: close,
        },
        [
          h(
            'div',
            {
              style: {
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
                padding: 10,
                background: 'var(--bg)',
                borderLeft: '4px solid ' + stx[1],
              },
            },
            h('span', { style: { fontWeight: 600, color: stx[1] } }, stx[0]),
          ),
          h(
            'div',
            { style: { display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: '10px 14px' } },
            field(tr('world.agent.field.kind'), KIND_LABEL.get(raw.kind) || '—'),
            field(tr('world.field.dept'), clip(a.dept, 40)),
            raw.tool ? field(tr('world.agent.field.tool'), clip(raw.tool, 32)) : null,
            raw.model ? field(tr('world.agent.field.model'), clip(raw.model, 48)) : null,
            field(
              tr('world.agent.field.role'),
              par ? tr('world.agent.role.sub', { parent: par.short }) : tr('world.agent.role.main'),
            ),
          ),
        ],
      );
    }
    if (w.view !== 'one' || w.dead) return null;
    if (w.focus !== this.myIslandId() && meta) {
      // Hub rows carry no colour and no private flag, and are not kept current while watching: the island frame's
      // state says private, online, offline or waking ("waiting for its machine", after a hub restart).
      const tl = tally(sc),
        priv = w.islandState === 'private',
        status = WorldLogic.islandStatus(meta, w.watching === meta.id ? w.islandState : null),
        statusLine = statusText(status),
        bar = {
          label: tr('world.sheet.islandAria', { name: meta.name || '' }),
          icon: swatch(GOLD),
          title: meta.name || tr('world.island.fallbackName'),
          extra: close,
          sub:
            statusLine +
            ' · ' +
            (priv ? tr('world.label.private') : tr('world.label.busy', { n: sc ? tl.busy : meta.busy })),
        };
      // Owners may remove anyone's island but their own (the hub also refuses another owner's).
      const canRemove = w.me.role === 'owner' && meta.id !== this.myIslandId() && meta.id !== w.me.islandId;
      const ask = canRemove && w.confirm && w.confirm.kind === 'remove' && w.confirm.id === meta.id ? w.confirm : null;
      if (w.report && w.report.id === meta.id) return this.worldSheet(bar, [this.reportForm(meta.id)]);
      if (ask)
        return this.worldSheet(bar, [
          confirmRow(
            tr('world.island.remove.confirm'),
            tr('world.island.remove.ok'),
            ask,
            () => this.removeIsland(meta.id),
            () => {
              w.confirm = null;
              this.forceUpdate();
            },
          ),
        ]);
      const counts = new Map();
      if (sc) for (const x of sc.agents) if (!x.leaving) counts.set(x.dept, (counts.get(x.dept) || 0) + 1);
      return this.worldSheet(bar, [
        h(
          'div',
          { style: { display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: '10px 14px' } },
          field(tr('world.field.status'), statusLine),
          field(tr('world.field.sessions'), String(sc ? sc.raw.size : 0)),
        ),
        priv
          ? h('span', { style: { color: 'var(--muted)' } }, tr('world.island.privateNote'))
          : h(
              'div',
              { style: { display: 'flex', flexDirection: 'column', gap: 6 } },
              h('span', { style: MUTED }, tr('world.field.dept')),
              counts.size
                ? [...counts].map(([dk, n], i) => {
                    const Dp = sc && sc.depts.get(dk);
                    return h(
                      'div',
                      { key: i, style: { display: 'flex', alignItems: 'center', gap: 8 } },
                      h('span', {
                        style: {
                          width: 8,
                          height: 8,
                          background: Dp ? Dp.color : '#8b8fa3',
                          display: 'inline-block',
                          flex: 'none',
                        },
                      }),
                      h(
                        'span',
                        {
                          style: {
                            flex: 1,
                            minWidth: 0,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          },
                        },
                        dk,
                      ),
                      h('strong', { style: { color: '#ffffff' } }, n),
                    );
                  })
                : h('span', { style: { color: 'var(--muted)' } }, tr('world.island.noSessions')),
            ),
        w.reportSent === meta.id && h('span', { role: 'status', style: { color: '#46a758' } }, tr('world.report.sent')),
        w.reportSent !== meta.id &&
          h(
            'button',
            {
              className: 'btn',
              onClick: () => {
                w.report = { id: meta.id, reason: 'name', note: '', busy: false, err: null };
                this.forceUpdate();
              },
              style: { ...SMALL_BTN, alignSelf: 'flex-start' },
            },
            tr('world.report.button'),
          ),
        canRemove &&
          h(
            'button',
            {
              className: 'btn',
              onClick: () => {
                w.confirm = { kind: 'remove', id: meta.id };
                this.forceUpdate();
              },
              style: { ...SMALL_BTN, alignSelf: 'flex-start', borderColor: '#e5484d', color: '#ff9b9e' },
            },
            tr('world.island.remove.button'),
          ),
      ]);
    }
    if (w.focus !== this.myIslandId()) return null;
    const fullLink = h(
      'a',
      { href: 'http://localhost:4317', target: '_blank', rel: 'noopener noreferrer', style: LINK },
      tr('world.mine.link.full'),
    );
    const meLink = h('a', { href: '/me', style: LINK }, tr('world.mine.link.manage'));
    const leaveLink = h('a', { href: '/me/leave', style: LINK }, tr('world.mine.link.leave'));
    const isl = w.mine ? w.mine.island : null;
    // This computer ("Máy này", from the hub link's #this-device) leads the list.
    const devs = w.mine ? [...w.mine.devices].sort((a, b) => (b.id === w.thisDevice) - (a.id === w.thisDevice)) : [],
      colors = w.mine ? w.mine.colors : [],
      d = w.draft;
    // My machines: the island frame first (my island hidden by an admin has no row; rows are frozen while watching).
    const send = WorldLogic.mineSend(mine, w.watching === w.focus ? w.islandState : null, isl ? isl.paired : undefined),
      sendText =
        send === 'sending'
          ? tr('world.mine.sending')
          : send === 'waking'
            ? tr('world.island.waking')
            : tr('world.mine.disconnected');
    const asking = (x, where) => {
      const c = w.confirm;
      return c && c.kind === 'revoke' && c.id === x.id && c.where === where ? c : null;
    };
    const phone = !!(this.phoneMq && this.phoneMq.matches),
      fresh = devs.filter(x => x.isNew === true);
    // On a phone several "Máy mới" notices fold into one "N máy mới" line (open while one of them is being revoked).
    const fold = phone && fresh.length > 1 && !w.newOpen && !fresh.some(x => asking(x, 'new'));
    const askRevoke = (x, where) =>
      h(
        'button',
        {
          className: 'btn',
          style: SMALL_BTN,
          onClick: () => {
            w.confirm = { kind: 'revoke', id: x.id, where };
            this.forceUpdate();
          },
        },
        tr('world.mine.revoke.button'),
      );
    const revokeAsk = (x, c) =>
      confirmRow(
        tr('world.mine.revoke.confirm', { name: clip(x.name, 40) || tr('world.mine.revoke.thisDevice') }),
        tr('world.mine.revoke.button'),
        c,
        () => this.revokeDevice(x.id),
        () => {
          w.confirm = null;
          this.forceUpdate();
        },
      );
    const edit = patch => {
      const dr = w.draft;
      if (!dr) return;
      Object.assign(dr, patch, { dirty: true });
      w.saveMsg = null;
      this.forceUpdate();
    };
    const mt = tally(w.scenes.get(w.focus));
    return this.worldSheet(
      {
        label: tr('world.view.mine'),
        icon: swatch(isl ? isl.color : GOLD),
        title: (mine ? mine.name : isl && isl.name) || tr('world.mine.fallbackName'),
        sub:
          send === 'none'
            ? tr('world.sheet.noDevice')
            : sendText +
              ' · ' +
              (isl && isl.private ? tr('world.label.private') : tr('world.label.busy', { n: mt.busy })),
      },
      [
        // The hub's warnings for my island: when it will be removed (unused), and that an admin hid it (and why).
        isl &&
          Number.isFinite(isl.removalAt) &&
          h(
            'span',
            { key: 'removal', role: 'alert', style: ERR },
            tr('world.mine.removalAt', { time: when(isl.removalAt) }),
          ),
        isl &&
          isl.hidden &&
          h(
            'span',
            { key: 'hidden', style: { ...ERR, overflowWrap: 'anywhere' } },
            typeof isl.hiddenReason === 'string' && isl.hiddenReason
              ? tr('world.mine.hiddenReason', { reason: clip(isl.hiddenReason, 120) })
              : tr('world.mine.hidden'),
          ),
        // A device paired in the last day (the hub's isNew): say so, in case it was not this person.
        fold
          ? h(
              'div',
              {
                key: 'new-fold',
                style: {
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: 8,
                  background: 'var(--bg)',
                  borderLeft: '4px solid #ffd166',
                },
              },
              h(
                'span',
                { style: { flex: 1, minWidth: 0, lineHeight: 1.4 } },
                tr('world.mine.newDevices', { n: fresh.length }),
              ),
              h(
                'button',
                {
                  className: 'btn',
                  style: SMALL_BTN,
                  'aria-expanded': false,
                  onClick: () => {
                    w.newOpen = true;
                    this.forceUpdate();
                  },
                },
                tr('world.mine.newDevices.show'),
              ),
            )
          : fresh.map(x => {
              const c = asking(x, 'new');
              return h(
                'div',
                {
                  key: 'new-' + x.id,
                  style: {
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    padding: 8,
                    background: 'var(--bg)',
                    borderLeft: '4px solid #ffd166',
                  },
                },
                h(
                  'div',
                  { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                  h(
                    'span',
                    { style: { flex: 1, minWidth: 0, lineHeight: 1.4, overflowWrap: 'anywhere' } },
                    tr('world.mine.newDevice', { name: clip(x.name, 40) || '—', time: when(x.createdAt) }),
                  ),
                  !c && askRevoke(x, 'new'),
                ),
                c && revokeAsk(x, c),
              );
            }),
        phone &&
          fresh.length > 1 &&
          !fold &&
          h(
            'button',
            {
              key: 'new-less',
              className: 'btn',
              style: { ...SMALL_BTN, alignSelf: 'flex-start' },
              'aria-expanded': true,
              onClick: () => {
                w.newOpen = false;
                this.forceUpdate();
              },
            },
            tr('world.mine.newDevices.collapse'),
          ),
        d &&
          h(
            'div',
            { style: { display: 'flex', flexDirection: 'column', gap: 6 } },
            h('span', { style: MUTED }, tr('world.mine.edit.heading')),
            h(
              'div',
              { style: { display: 'flex', gap: 6 } },
              h('input', {
                type: 'text',
                'aria-label': tr('world.mine.edit.nameAria'),
                maxLength: 24,
                value: d.name,
                style: phone ? { ...INPUT, fontSize: 16 } : INPUT,
                onChange: e => edit({ name: e.target.value }),
                onKeyDown: e => {
                  if (e.key === 'Enter') this.saveIsland();
                },
              }),
              h(
                'button',
                { className: 'btn', disabled: !!w.saving, style: SMALL_BTN, onClick: () => this.saveIsland() },
                w.saving ? tr('world.mine.edit.saving') : tr('world.mine.edit.save'),
              ),
            ),
            colors.length > 0 &&
              h(
                'div',
                {
                  role: 'group',
                  'aria-label': tr('world.mine.edit.colorsAria'),
                  style: { display: 'flex', flexWrap: 'wrap', gap: 6 },
                },
                colors.map(c =>
                  h('button', {
                    key: c,
                    type: 'button',
                    title: c,
                    'aria-label': tr('world.mine.edit.colorAria', { color: c }),
                    'aria-pressed': d.color === c,
                    onClick: () => edit({ color: c }),
                    style: {
                      width: 24,
                      height: 24,
                      padding: 0,
                      cursor: 'pointer',
                      boxSizing: 'border-box',
                      background: c,
                      border: d.color === c ? '3px solid #ffffff' : '2px solid var(--border)',
                    },
                  }),
                ),
              ),
            w.saveMsg &&
              h(
                'span',
                w.saveMsg.ok ? { role: 'status', style: { color: '#46a758' } } : { role: 'alert', style: ERR },
                w.saveMsg.text,
              ),
          ),
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: 8 } },
          h('span', { style: MUTED }, tr('world.mine.devices.heading')),
          !w.mine
            ? !w.meErr && h('span', { style: { color: 'var(--muted)' } }, tr('world.mine.devices.loading'))
            : devs.length
              ? devs.map(x => {
                  const [lab, col] = SEND_LABEL.get(x.send) || ['—', '#8b8fa3'],
                    revoked = x.send === 'revoked',
                    c = asking(x, 'list'),
                    here = x.id === w.thisDevice,
                    sent = x.lastUsedAt;
                  return h(
                    'div',
                    { key: x.id, style: { display: 'flex', flexDirection: 'column', gap: 6 } },
                    h(
                      'div',
                      { style: { display: 'flex', alignItems: 'center', gap: 8, opacity: revoked ? 0.6 : 1 } },
                      h('span', { style: { width: 8, height: 8, borderRadius: '50%', background: col, flex: 'none' } }),
                      h(
                        'div',
                        { style: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 } },
                        h(
                          'span',
                          { style: { display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 } },
                          h(
                            'span',
                            {
                              style: {
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                                color: '#ffffff',
                              },
                            },
                            clip(x.name, 40) || '—',
                          ),
                          here && h('span', { className: 'sky-here' }, tr('world.mine.thisDevice')),
                        ),
                        h('span', { style: MUTED }, lab),
                        Number.isFinite(sent) &&
                          h('span', { style: MUTED }, tr('world.mine.lastSent', { time: when(sent) })),
                      ),
                      !revoked && !c && askRevoke(x, 'list'),
                    ),
                    c && revokeAsk(x, c),
                  );
                })
              : h('span', { style: { color: 'var(--muted)' } }, tr('world.mine.devices.empty')),
          w.meErr && h('span', { role: 'alert', style: ERR }, tr('world.mine.devicesError')),
        ),
        send === 'none' &&
          h('span', { style: { color: 'var(--muted)', lineHeight: 1.5 } }, tr('world.mine.notSending')),
        send !== 'none' &&
          h(
            'div',
            { style: { display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: '10px 14px' } },
            field(tr('world.mine.field.private'), isl && isl.private ? tr('world.mine.yes') : tr('world.mine.no')),
            field(tr('world.mine.field.sendStatus'), sendText),
            field(tr('world.field.sessions'), String((w.scenes.get(w.focus) || { raw: new Map() }).raw.size)),
          ),
        h('span', { style: { color: 'var(--muted)', lineHeight: 1.5 } }, tr('world.mine.filteredNote')),
        fullLink,
        meLink,
        leaveLink,
      ],
    );
  },
  // "Báo cáo" on another island (POST /api/v1/islands/:id/report, hub/reports.js): a reason, an optional note of at
  // most 280 characters, send or cancel. Sent: one line saying so in the island's panel.
  reportForm(id) {
    const w = this.world,
      r = w.report,
      phone = !!(this.phoneMq && this.phoneMq.matches);
    const set = p => {
      Object.assign(r, p, { err: null });
      this.forceUpdate();
    };
    const reasons = [
      ['name', tr('world.report.reason.name')],
      ['sign', tr('world.report.reason.sign')],
      ['abuse', tr('world.report.reason.abuse')],
      ['other', tr('world.report.reason.other')],
    ];
    return h(
      'div',
      { key: 'report', style: { display: 'flex', flexDirection: 'column', gap: 8 } },
      h('strong', { style: { color: '#ffffff' } }, tr('world.report.title')),
      h(
        'label',
        { style: { display: 'flex', flexDirection: 'column', gap: 4 } },
        h('span', { style: MUTED }, tr('world.report.reason')),
        h(
          'select',
          { value: r.reason, disabled: r.busy, onChange: e => set({ reason: e.target.value }) },
          reasons.map(([v, label]) => h('option', { key: v, value: v }, label)),
        ),
      ),
      h(
        'label',
        { style: { display: 'flex', flexDirection: 'column', gap: 4 } },
        h('span', { style: MUTED }, tr('world.report.note')),
        h('textarea', {
          rows: 3,
          maxLength: 280,
          value: r.note,
          disabled: r.busy,
          style: { ...INPUT, resize: 'vertical', fontSize: phone ? 16 : 12 },
          onChange: e => set({ note: e.target.value.slice(0, 280) }),
        }),
      ),
      h(
        'div',
        { style: { display: 'flex', gap: 6 } },
        h(
          'button',
          { className: 'btn btn-accent', disabled: r.busy, style: SMALL_BTN, onClick: () => this.sendReport(id) },
          r.busy ? tr('world.confirm.busy') : tr('world.report.send'),
        ),
        h(
          'button',
          {
            className: 'btn',
            disabled: r.busy,
            style: SMALL_BTN,
            onClick: () => {
              w.report = null;
              this.forceUpdate();
            },
          },
          tr('world.confirm.cancel'),
        ),
      ),
      r.err && h('span', { role: 'alert', style: ERR }, r.err),
    );
  },
  sendReport(id) {
    const w = this.world,
      r = w.report;
    if (!r || r.busy || r.id !== id) return;
    r.busy = true;
    r.err = null;
    this.forceUpdate();
    const body = { reason: r.reason };
    if (r.note.trim()) body.note = r.note.trim().slice(0, 280);
    this.sendJson('POST', '/api/v1/islands/' + id + '/report', body).then(({ status }) => {
      if (this.world !== w || w.report !== r) return;
      r.busy = false;
      if (status === 204) {
        w.report = null;
        w.reportSent = id;
      } else r.err = status === 429 ? tr('world.report.tooMany') : tr('world.report.failed');
      this.forceUpdate();
    });
  },
});
