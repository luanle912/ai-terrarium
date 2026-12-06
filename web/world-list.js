// The island list of the world page (GĐ6a): a search box, an "online only" switch and every island of the hub as a row
// (online dot, name, how many agents are busy), virtualised: rows are a fixed ROW_H tall and only the ones in view,
// plus BUFFER above and below, are built, so 1000 islands cost about twenty rows. A row opens that island (the host's
// open(id): the 'one' view and /i/<id> in the address bar). Above the list: the waitlist banner and the newcomer guide
// in three steps (build your island, pair a machine, visit others), closed for good in localStorage.
// Island names and the search text are hub or user text: they only ever reach the page as React text (textContent).
// DOM-free apart from h(), so tests/world-list.test.mjs renders it with a fake h().
import { tr } from './i18n.js';
import { h } from './office-scene.js';
import { WorldLogic } from './world-logic.js';

// The connector as its published package, pinned (docs/release.md: never @latest; tests/world-list.test.mjs keeps it
// equal to package.json): the first-run guide's command works on any computer with Node, not only in a checkout.
export const CONNECT_PKG = '@ai-terrarium/cli@2.6.0';
// The command that pairs a machine with the hub at origin: the guide's and the Mine sheet's (QA N-04).
export const connectCmd = origin => 'npx ' + CONNECT_PKG + ' connect --hub ' + origin;
export const WorldList = (() => {
  const ROW_H = 44,
    BUFFER = 6,
    GUIDE_KEY = 'ai-terrarium.guideClosed',
    ISLAND_PATH = /^\/i\/([a-z2-7]{16})$/;
  // The rows [from, to) to build for a scroll position and a view height.
  function listWindow(top, viewH, n) {
    if (!(n > 0)) return { from: 0, to: 0 };
    const from = Math.max(0, Math.floor(Math.max(0, top) / ROW_H) - BUFFER),
      to = Math.min(n, Math.ceil((Math.max(0, top) + Math.max(0, viewH)) / ROW_H) + BUFFER);
    return { from: Math.min(from, to), to };
  }
  // The island a path names (/i/<id>), else null (the list).
  const islandPath = p => {
    const m = ISLAND_PATH.exec(String(p || ''));
    return m ? m[1] : null;
  };
  // The newcomer guide, once closed, stays closed in this browser; a storage that throws just shows it again.
  function guideClosed() {
    try {
      return globalThis.localStorage.getItem(GUIDE_KEY) === '1';
    } catch (_) {
      return false;
    }
  }
  function closeGuide() {
    try {
      globalThis.localStorage.setItem(GUIDE_KEY, '1');
    } catch (_) {}
  }
  // The rows as shown (WorldLogic.filterRows), sorted again only when the rows, the search or the switch change.
  let memo = null;
  function shown(rows, q, onlineOnly, mine) {
    if (memo && memo.rows === rows && memo.q === q && memo.onlineOnly === onlineOnly && memo.mine === mine)
      return memo.out;
    const out = WorldLogic.filterRows(rows, { q, onlineOnly, mine });
    memo = { rows, q, onlineOnly, mine, out };
    return out;
  }

  function guideView(p) {
    return h(
      'section',
      { key: 'guide', className: 'wl-guide', 'aria-label': tr('world.guide.title') },
      h(
        'div',
        { className: 'wl-guide-head' },
        h('strong', null, tr('world.guide.title')),
        h(
          'button',
          {
            type: 'button',
            className: 'btn wl-guide-close',
            'data-guide': 'close',
            'aria-label': tr('world.guide.close'),
            title: tr('world.guide.close'),
            onClick: () => p.cb.closeGuide(),
          },
          '×',
        ),
      ),
      h(
        'ol',
        null,
        h(
          'li',
          null,
          h('span', null, tr('world.guide.step1')),
          h(
            'button',
            { type: 'button', className: 'btn', 'data-guide': 'mine', onClick: () => p.cb.openMine() },
            tr('world.guide.step1.open'),
          ),
        ),
        h(
          'li',
          null,
          h('span', null, tr('world.guide.step2')),
          h(
            'div',
            { className: 'wl-cmd' },
            h('code', null, connectCmd(p.origin)),
            h(
              'button',
              {
                type: 'button',
                className: 'btn',
                'data-guide': 'copy',
                onClick: () => p.cb.copyCmd(connectCmd(p.origin)),
              },
              p.copied ? tr('world.guide.copied') : tr('world.guide.copy'),
            ),
          ),
        ),
        h('li', null, h('span', null, tr('world.guide.step3'))),
      ),
    );
  }

  function rowView(r, i, n, mine, cb) {
    return h(
      'div',
      {
        key: r.id,
        role: 'listitem',
        'aria-setsize': n,
        'aria-posinset': i + 1,
        className: 'wl-item',
        style: { top: i * ROW_H, height: ROW_H },
      },
      h(
        'button',
        { type: 'button', className: 'wl-row' + (r.id === mine ? ' is-mine' : ''), onClick: () => cb.open(r.id) },
        // (online: the owner's island colour when the hub sent one, QA H-22; offline: the grey of .wl-dot)
        h('span', {
          className: 'wl-dot' + (r.online ? ' is-on' : ''),
          style: r.online && r.color ? { background: r.color } : undefined,
          'aria-hidden': true,
        }),
        h('span', { className: 'wl-name' }, r.name),
        r.id === mine && h('span', { className: 'wl-mine' }, tr('world.list.mine')),
        h(
          'span',
          { className: 'wl-busy' },
          r.online ? tr('world.list.busy', { n: String(r.busy) }) : tr('world.list.offline'),
        ),
      ),
    );
  }

  // p = {rows: Map | array, st: {q, onlineOnly, scrollTop, viewH}, cb: {set(patch), open(id), openMine(), closeGuide(),
  // scroller?(el), copyCmd(text)}, mine: my island's id | null, waitlist: {position} | null, guide: show the guide,
  // copied: the guide's command just copied, origin: the hub's
  // origin (for the join command), hidden: fade out (a transition runs), band: a strip shows across the top (a notice
  // or the lost link): the list starts below it, so it never covers the guide's title and close button}.
  function render(p) {
    const st = p.st,
      cb = p.cb,
      list = shown(p.rows, st.q, !!st.onlineOnly, p.mine == null ? null : p.mine),
      n = list.length,
      win = listWindow(st.scrollTop || 0, st.viewH || 0, n);
    const pos = p.waitlist && Number.isInteger(p.waitlist.position) ? p.waitlist.position : null;
    const rows = [];
    for (let i = win.from; i < win.to; i++) rows.push(rowView(list[i], i, n, p.mine, cb));
    const empty = n
      ? null
      : h(
          'p',
          { className: 'wl-empty' },
          st.q ? tr('world.list.noMatch', { q: String(st.q).slice(0, 40) }) : tr('world.list.empty'),
        );
    return h(
      'div',
      { className: 'wl' + (p.hidden ? ' is-hidden' : '') + (p.band ? ' has-band' : '') },
      pos != null &&
        h('div', { key: 'wait', role: 'status', className: 'wl-wait' }, tr('world.list.waitlist', { n: pos })),
      p.guide && guideView(p),
      h(
        'div',
        { key: 'tools', className: 'wl-tools' },
        h('input', {
          type: 'search',
          className: 'wl-search',
          'aria-label': tr('world.list.search'),
          // (short, so a phone's narrow box shows it whole: QA H-29; the full one is its name)
          placeholder: tr('world.list.searchShort'),
          maxLength: 40,
          value: st.q,
          onChange: e => cb.set({ q: e.target.value, scrollTop: 0 }),
        }),
        h(
          'label',
          { className: 'wl-online' },
          h('input', {
            type: 'checkbox',
            checked: !!st.onlineOnly,
            onChange: e => cb.set({ onlineOnly: !!e.target.checked, scrollTop: 0 }),
          }),
          h('span', null, tr('world.list.onlineOnly')),
        ),
      ),
      h(
        'div',
        {
          key: 'scroll',
          className: 'wl-scroll',
          ref: cb.scroller,
          onScroll: e => cb.set({ scrollTop: e.currentTarget.scrollTop, viewH: e.currentTarget.clientHeight }),
        },
        empty,
        h(
          'div',
          {
            role: 'list',
            'aria-label': tr('world.list.aria'),
            'data-list-body': true,
            className: 'wl-body',
            style: { height: n * ROW_H },
          },
          rows,
        ),
      ),
    );
  }
  return { ROW_H, BUFFER, GUIDE_KEY, listWindow, islandPath, guideClosed, closeGuide, shown, render, connectCmd };
})();
