// The header of the local page. Called from ClaudeOffice#render (office-render.js).
import { tr } from './i18n.js';
import { h } from './office-scene.js';
import { ClaudeOffice, mixin } from './office.js';
import { HubBrand } from './hub-brand.js';

// B17 (GĐ5 FW4, fix M6): whether the wide header's counts show as their squares and numbers alone (level 1), by the
// chips row's measured overflow: on a resize, or when what it says changed (its labels, the season, the world chip:
// `key`), never per frame. { key, level, need (the row's full width when it overflowed), again (measure once more) }.
// Back to full labels only with room for them and a little more (the counts' digits move it by a few px).
const SLACK = 24;
function next(fit, key, scrollW, clientW) {
  // what it says changed: collapsed, shown in full and measured again; in full already, measured now
  if (fit && fit.key !== key && fit.level) return { key, level: 0, need: 0, again: true };
  if (!fit || fit.key !== key) fit = { key, level: 0, need: 0, again: false };
  if (fit.level === 0) return scrollW > clientW + 0.5 ? { key, level: 1, need: scrollW, again: false } : fit;
  // (shown in full again: measured once more, its counts' digits may have grown meanwhile: re-review R2)
  return clientW >= fit.need + SLACK ? { key, level: 0, need: 0, again: true } : fit;
}
export const HeaderFit = { next, SLACK };
// The header's chips row measured after the next render (the fonts landed, its own box changed)
function hdrAsk(host) {
  host.hdrMeasureDue = true;
  host.setState(p => ({ hdrTick: (p.hdrTick || 0) + 1 }));
}
// the chips row's ref, one function made once per page: observed while it is on the page (re-review R2)
const hdrRef = host =>
  (host.hdrRefFn ||= el => {
    if (!el) return void (host.hdrRo && host.hdrRo.disconnect());
    if (typeof ResizeObserver === 'undefined') return;
    (host.hdrRo ||= new ResizeObserver(() => hdrAsk(host))).observe(el);
  });

mixin(
  ClaudeOffice,
  class {
    // The header's chips row measured again once the web fonts land, wider than the fallback's (at mount), and when
    // its own box changes (Pause <-> Resume, the source's label: a ResizeObserver of its own, re-review R2; collapsing
    // its counts leaves its box as it is, so no loop). hdrUnwatch at unmount lets go of both (R3).
    hdrWatch() {
      this.hdrFonts = () => hdrAsk(this);
      if (typeof document !== 'undefined' && document.fonts && document.fonts.addEventListener)
        document.fonts.addEventListener('loadingdone', this.hdrFonts);
    }
    hdrUnwatch() {
      if (this.ro) this.ro.disconnect(); // (the stage's, office.js: one line there)
      if (this.hdrFonts && typeof document !== 'undefined' && document.fonts && document.fonts.removeEventListener)
        document.fonts.removeEventListener('loadingdone', this.hdrFonts);
      this.hdrFonts = null;
      if (this.hdrRo) this.hdrRo.disconnect();
    }
    // The header's chips row measured (after a render that asked it: a resize, a change of what it says): its counts
    // collapsed or shown again (HeaderFit), rendered again when that changed. Never per frame.
    hdrMeasure() {
      this.hdrMeasureDue = false;
      const row = typeof document !== 'undefined' ? document.querySelector('.hdr-chips') : null;
      if (!row) return;
      const f = HeaderFit.next(this.hdrFit, this.hdrKey, row.scrollWidth, row.clientWidth);
      if (f === this.hdrFit) return;
      this.hdrFit = f;
      if (f.again) this.hdrMeasureDue = true; // (shown in full again: measured once it is)
      this.setState(p => ({ hdrTick: (p.hdrTick || 0) + 1 }));
    }
    // The header of the local page: logo, season, status and department chips, data source, pause and add.
    renderHeader({ deptList, hdrCtl, isLive, isSim, ls, narrow, paused, seasonInfo, srcColor, srcLabel, summary }) {
      const logo = h(
        'div',
        {
          style: {
            fontFamily: "'Pixelify Sans',monospace",
            fontSize: 20,
            fontWeight: 700,
            letterSpacing: '0.02em',
            color: '#ffffff',
          },
        },
        // (the hub's own name on its /build and view pages, QA H-14: web/hub-brand.js; the local page's as before)
        HubBrand.logo(!!(this.ownMode || this.viewMode)),
      );
      // B17 (GĐ5 FW4): on a wide screen the chips' row never wraps. Short of room the season's label gives way (an
      // ellipsis, down to its dot); a row that still overflows (measured: HeaderFit, hdrMeasure) shows the counts as
      // their squares and numbers alone (a count's label never cut: an ellipsis there reads worse than none). The
      // whole label in each chip's title. On a phone the strip scrolls sideways instead, as before.
      const fit = !narrow,
        CHIP = fit ? { flex: '0 0 auto' } : null,
        KEEP = fit ? { flex: 'none' } : null,
        LABEL = fit ? { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } : null;
      const seasonChip =
        seasonInfo &&
        h(
          'div',
          {
            className: 'chip',
            role: 'button',
            tabIndex: 0,
            title: fit ? seasonInfo.label + ' · ' + tr('settings.season') : tr('settings.season'),
            style: {
              borderColor: seasonInfo.accent,
              gap: 6,
              cursor: 'pointer',
              ...(fit && { flex: '0 1 auto', minWidth: 34, overflow: 'hidden' }),
            },
            onClick: () => this.openSeasonSettings(),
            onKeyDown: e => {
              if (e.key === 'Enter' || e.key === ' ') this.openSeasonSettings();
            },
          },
          h('span', {
            style: {
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: seasonInfo.accent,
              display: 'inline-block',
              boxShadow: '0 0 4px ' + seasonInfo.accent,
              ...KEEP,
            },
          }),
          h(
            'span',
            { 'data-chip-label': 'season', style: { color: seasonInfo.accent, fontWeight: 600, ...LABEL } },
            seasonInfo.label,
          ),
        );
      const summaryChips = summary.map((c, i) =>
        h(
          'div',
          { key: i, className: 'chip', title: fit ? c.label + ' ' + c.n : undefined, style: CHIP },
          h('span', { style: { width: 8, height: 8, background: c.color, display: 'inline-block', ...KEEP } }),
          h('span', { 'data-chip-label': 'count', style: LABEL }, c.label),
          h('strong', { style: { color: '#ffffff', ...KEEP } }, c.n),
        ),
      );
      const deptLabel = h('span', { style: { fontSize: 10, color: '#5d6578' } }, tr('header.depts'));
      const deptChips = deptList.map((d, i) =>
        h(
          'div',
          {
            key: i,
            style: {
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '2px 8px 2px 2px',
              background: 'var(--surface)',
              border: '1px solid #232a39',
            },
          },
          h(
            'span',
            {
              style: {
                padding: '1px 5px',
                background: d.color,
                color: '#ffffff',
                fontFamily: "'Pixelify Sans',monospace",
                fontWeight: 600,
                fontSize: 11,
              },
            },
            d.short,
          ),
          h('span', { style: { color: '#c9cfdc', whiteSpace: 'nowrap' } }, d.label),
          h('strong', { style: { color: '#ffffff' } }, d.n),
        ),
      );
      const srcPill = label =>
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              border: '2px solid var(--border)',
              background: 'var(--surface)',
              ...hdrCtl,
            },
          },
          h('span', { style: { width: 8, height: 8, background: srcColor, display: 'inline-block' } }),
          h(
            'span',
            { style: { color: 'var(--fg)', fontWeight: 600, whiteSpace: narrow ? 'nowrap' : undefined } },
            label,
          ),
        );
      const pauseBtn = label =>
        h(
          'button',
          {
            className: 'btn',
            title: narrow ? (paused ? tr('header.resume') : tr('header.pause')) : undefined,
            style: hdrCtl,
            onClick: () => this.setState(p => ({ paused: !p.paused })),
          },
          label,
        );
      const addBtn = label =>
        isSim &&
        h(
          'button',
          {
            className: 'btn btn-accent',
            title: narrow ? tr('header.addSession') : undefined,
            style: hdrCtl,
            onClick: () => {
              const a = this.addAgent({});
              if (a) this.setState({ sel: a.id });
            },
          },
          label,
        );

      // Phone: one fixed-height row (logo, source, pause, add) and one strip of status and department chips that
      // scrolls sideways instead of wrapping, so the header never pushes the island down. A phone on its side is wide
      // but short, so there the strip sits inside the row between the logo and the controls.
      const strip = flex =>
        h(
          'div',
          {
            key: 'strip',
            className: 'hscroll',
            style: {
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 11,
              flex,
              overflowX: 'auto',
              whiteSpace: 'nowrap',
              minWidth: 0,
            },
          },
          seasonChip,
          wc,
          summaryChips,
          deptList.length > 0 && h('span', { style: { width: 4, flex: 'none' } }),
          deptList.length > 0 && deptLabel,
          deptChips,
        );
      // what the chips row says (a change: measured again; its counts' digits: measured, the level kept)
      const wc = this.worldChip ? this.worldChip() : null;
      if (fit) {
        const key =
            (seasonInfo ? seasonInfo.label : '') +
            '|' +
            (wc ? (this.own && this.own.signedOut ? 'wo' : 'w') : '') + // (own mode's signed-out line: web/own-boot.js)
            summary.map(c => '|' + c.label).join(''),
          digits = summary.reduce((n, c) => n + String(c.n).length, 0);
        if (!this.hdrFit || this.hdrFit.key !== key || this.hdrDigits !== digits) this.hdrMeasureDue = true;
        this.hdrKey = key;
        this.hdrDigits = digits;
      }
      const oneRow = narrow && window.innerWidth > 640;
      const top = narrow
        ? [
            h(
              'header',
              {
                key: 'hdr',
                style: { display: 'flex', alignItems: 'center', gap: 8, height: 30, flex: 'none', minWidth: 0 },
              },
              h(
                'div',
                {
                  title: this.ownMode || this.viewMode ? tr('header.logoTitleHub') : tr('header.logoTitle'),
                  style: { flex: 'none' },
                },
                logo,
              ),
              oneRow ? strip('1 1 0') : h('div', { style: { flex: '1 1 0', minWidth: 0 } }),
              srcPill(
                isLive
                  ? ls === 'ok'
                    ? 'LIVE'
                    : ls === 'error'
                      ? tr('source.short.lost')
                      : tr('source.short.connecting')
                  : tr('source.sim'),
              ),
              pauseBtn(paused ? '▶' : '❚❚'),
              addBtn('+'),
            ),
            !oneRow && strip('none'),
            this.ownMode && this.ownSignedOutRow(),
          ]
        : [
            h(
              'header',
              { key: 'hdr', style: { display: 'flex', flexWrap: 'nowrap', alignItems: 'center', gap: '8px 16px' } },
              h(
                'div',
                {
                  title: this.ownMode || this.viewMode ? tr('header.logoTitleHub') : tr('header.logoTitle'),
                  style: { display: 'flex', alignItems: 'baseline', gap: 8, flex: 'none' },
                },
                logo,
                this.serverVersion &&
                  h(
                    'span',
                    {
                      style: {
                        fontSize: 10,
                        color: 'var(--muted)',
                        fontFamily: "'JetBrains Mono',monospace",
                        opacity: 0.6,
                      },
                    },
                    'v' + this.serverVersion,
                  ),
              ),
              h(
                'div',
                {
                  className: 'hdr-chips',
                  ref: hdrRef(this),
                  'data-compact': this.hdrFit && this.hdrFit.level ? '1' : '0',
                  style: {
                    display: 'flex',
                    flexWrap: 'nowrap',
                    overflow: 'hidden',
                    gap: 6,
                    fontSize: 11,
                    alignItems: 'center',
                    flex: '1 1 360px',
                    minWidth: 0,
                  },
                },
                seasonChip,
                wc,
                summaryChips,
              ),
              h(
                'div',
                { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, flex: 'none' } },
                // (signed out on the hub's /build: the row under the header says so; the pill would push the
                // counts out of their labels at 1440 px, QA H-24)
                !(this.ownMode && this.own && this.own.signedOut) && srcPill(srcLabel),
                pauseBtn(paused ? '▶ ' + tr('header.resume') : '❚❚ ' + tr('header.pause')),
                addBtn(tr('header.addSessionBtn')),
              ),
            ),
            this.ownMode && this.ownSignedOutRow(),
            deptList.length > 0 &&
              h(
                'div',
                {
                  key: 'depts',
                  style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, fontSize: 11 },
                },
                deptLabel,
                deptChips,
              ),
          ];
      return top;
    }
  },
);
