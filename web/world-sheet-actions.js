// World mode (the hub only): the island sheets' actions.
//   copyLinkButton(id)  "Copy link" (US-07, QA P-03): the island's address (/i/<id>, the same after a rename) to the
//                       clipboard; "Link copied" for COPIED_MS, or the address shown to copy by hand when the browser
//                       refuses
//   reportControls(meta)  "Report" on another island, or "Reported today" (disabled) once this browser sent one for it
//                       this UTC day, or the hub said this account already did (409 already_reported, from another
//                       browser: "Already reported today"; hub/reports.js keeps one a day; QA P-15)
//   reportForm(id), sendReport(id)  the report's reason and note, sent (POST /api/v1/islands/:id/report)
//   mineLinks()         the Mine sheet's foot (QA H-11, H-12): Copy link, Manage account, how a machine goes back to
//                       Local (`terrarium disconnect`, US-14), and Delete account, named as what it is (/me/delete)
// SheetMarks.reportedToday(storage, me, id, now) / markReported(storage, me, id, now): the browser's note of today's
// reports, localStorage REPORTS_KEY {"<my island>|<island>": UTC day}, other days dropped on each write; any access may
// throw (blocked site data), then nothing is remembered.
import { tr } from './i18n.js';
import { h } from './office-scene.js';
import { ClaudeOffice } from './office.js';
import { ERR, INPUT, LINK, MUTED, SMALL_BTN } from './world-ui.js';

const COPIED_MS = 2500,
  DAY_MS = 86400000,
  REPORTS_KEY = 'terrarium.reported';
const dayOf = now => Math.floor(now / DAY_MS);
function readMarks(storage) {
  try {
    const j = JSON.parse((storage && storage.getItem(REPORTS_KEY)) || 'null');
    return j && typeof j === 'object' && !Array.isArray(j) ? j : {};
  } catch (e) {
    return {};
  }
}
const reportedToday = (storage, me, id, now = Date.now()) => readMarks(storage)[(me || '') + '|' + id] === dayOf(now);
function markReported(storage, me, id, now = Date.now()) {
  const day = dayOf(now),
    out = {};
  for (const [k, v] of Object.entries(readMarks(storage))) if (v === day) out[k] = v;
  out[(me || '') + '|' + id] = day;
  try {
    if (storage) storage.setItem(REPORTS_KEY, JSON.stringify(out));
  } catch (e) {}
}
export const SheetMarks = { REPORTS_KEY, COPIED_MS, reportedToday, markReported };

const COL = { display: 'flex', flexDirection: 'column', gap: 6 };
// (a link that leaves the hub's account: red, as /me's own delete link)
const DANGER = { color: '#ff9b9e' };

Object.assign(ClaudeOffice.prototype, {
  islandUrl(id) {
    return location.origin + '/i/' + id;
  },
  copyLinkButton(id) {
    const w = this.world,
      c = w.copied && w.copied.id === id ? w.copied : null,
      url = this.islandUrl(id);
    const say = ok => {
      if (this.world !== w) return;
      const mark = (w.copied = { id, ok });
      clearTimeout(w.copiedTimer);
      if (ok)
        w.copiedTimer = setTimeout(() => {
          if (w.copied === mark) (w.copied = null), this.forceUpdate();
        }, COPIED_MS);
      this.forceUpdate();
    };
    const copy = () => {
      const cb = typeof navigator !== 'undefined' && navigator.clipboard;
      if (!cb || !cb.writeText) return say(false);
      cb.writeText(url).then(
        () => say(true),
        () => say(false),
      );
    };
    return h(
      'div',
      { key: 'copy-link', style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
      h(
        'button',
        { className: 'btn', 'data-action': 'copy-link', style: SMALL_BTN, onClick: copy },
        tr('world.share.copy'),
      ),
      c &&
        (c.ok
          ? h('span', { role: 'status', style: { color: '#46a758' } }, tr('world.share.copied'))
          : h(
              'span',
              { role: 'status', style: { ...MUTED, overflowWrap: 'anywhere', userSelect: 'all' } },
              tr('world.share.manual', { url }),
            )),
    );
  },
  reportControls(meta) {
    const w = this.world,
      sent = w.reportSent === meta.id,
      dup = sent && w.reportDup === meta.id,
      done = sent || reportedToday(this.storage, w.me.islandId, meta.id);
    return [
      sent &&
        h(
          'span',
          { key: 'sent', role: 'status', style: { color: '#46a758' } },
          dup ? tr('world.report.already') : tr('world.report.sent'),
        ),
      h(
        'button',
        {
          key: 'report',
          className: 'btn',
          disabled: done,
          'data-action': 'report',
          onClick: () => {
            w.report = { id: meta.id, reason: 'name', note: '', busy: false, err: null };
            this.forceUpdate();
          },
          style: { ...SMALL_BTN, alignSelf: 'flex-start', opacity: done ? 0.6 : 1 },
        },
        done ? tr('world.report.done') : tr('world.report.button'),
      ),
    ];
  },
  mineLinks() {
    const id = this.myIslandId();
    return h(
      'div',
      { key: 'mine-links', style: { ...COL, gap: 8 } },
      id && this.copyLinkButton(id),
      h('a', { href: '/me', style: LINK }, tr('world.mine.link.manage')),
      h(
        'span',
        { style: { color: 'var(--muted)', lineHeight: 1.5 } },
        tr('world.mine.backLocal.before'),
        h('code', { style: { color: 'var(--fg)', userSelect: 'all', whiteSpace: 'nowrap' } }, 'terrarium disconnect'),
        tr('world.mine.backLocal.after'),
      ),
      h('a', { href: '/me/delete', 'data-action': 'delete-account', style: DANGER }, tr('world.mine.link.delete')),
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
    this.sendJson('POST', '/api/v1/islands/' + id + '/report', body).then(({ status, data }) => {
      if (this.world !== w || w.report !== r) return;
      r.busy = false;
      const dup = status === 409 && !!data && !!data.error && data.error.code === 'already_reported';
      if (status === 204 || dup) {
        w.report = null;
        w.reportSent = id;
        w.reportDup = dup ? id : null;
        markReported(this.storage, w.me.islandId, id);
      } else r.err = status === 429 ? tr('world.report.tooMany') : tr('world.report.failed');
      this.forceUpdate();
    });
  },
});
