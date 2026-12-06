// The watched island's own state and "Của tôi" (my island, my machines, my notices), DOM-free so
// tests/world-mine.test.mjs can run it; WorldLogic (world-logic.js) re-exports all of it.
//   islandStatus(row, islandState) -> 'online' | 'waking' | 'offline'   the island frame's state wins over the list
//     row (rows are not kept current while watching); 'private' counts as online (its machines send).
//   lookAlpha(rowAlpha, islandState, offAlpha) -> the alpha to draw the watched island with: from its frame when
//     known (offline or waking -> offAlpha, else 1), else the row's freshness alpha.
//   mineSend(row, islandState, paired) -> 'sending' | 'waking' | 'off' | 'none'   my island's machines, for its panel:
//     the frame first, then the row; 'none' (no machine yet) only when /api/v1/me says never paired, or when nothing
//     at all is known.
//   storedNotice(notices, closed, known) -> the newest unread notice of /api/v1/me whose id is not in `closed` and
//     that known(n) accepts, or null.
//   saveError(status, data) -> {code, retryAt?}   why an island save (PATCH /api/v1/me/island) was refused: 422 the
//     hub's reason (too_short | too_long | bad_chars | mixed_script | banned_word, else 'name'), 409 taken | held,
//     429 tooManyAt (with the hub's retryAt) | tooMany, 404 noIsland, else failed. world-ui.js saveErrText says it.
//   relTime(ms, now, locale, justNow) -> how long ago (or how soon) ms is, as the hub's pages say it (hub/strings.js
//     relTime, QA H-13): justNow under a minute ago (or up to 5 s ahead), "3 minutes ago", "2 hours ago",
//     "yesterday", "4 days ago", then the date (30 days and more); the future rounds up ("in 5 hours" for 4 h 1 min).
//     '—' for no time.
//   ownName(row, island) -> my island's name to show (the sheet's heading, the tab's title): /api/v1/me's island
//     when it is the row's (fresh after a rename, QA N-03), else the list row's (not kept current while watching).
//   dayText(ms, locale) -> the date alone, with the month in words and the year ("6 December 2026"), or '—'.
export const WorldMine = (() => {
  const NAME_REASONS = new Set(['too_short', 'too_long', 'bad_chars', 'mixed_script', 'banned_word']);
  const known = s => typeof s === 'string' && s !== '';
  function islandStatus(row, islandState) {
    if (known(islandState)) {
      if (islandState === 'online' || islandState === 'private') return 'online';
      return islandState === 'waking' ? 'waking' : 'offline';
    }
    return row && row.online ? 'online' : 'offline';
  }
  function lookAlpha(rowAlpha, islandState, offAlpha) {
    if (!known(islandState)) return rowAlpha;
    return islandState === 'offline' || islandState === 'waking' ? offAlpha : 1;
  }
  function mineSend(row, islandState, paired) {
    if (known(islandState)) {
      if (islandState === 'online' || islandState === 'private') return 'sending';
      if (paired === false) return 'none';
      return islandState === 'waking' ? 'waking' : 'off';
    }
    if (row && row.online) return 'sending';
    if (paired === false) return 'none';
    return row || paired === true ? 'off' : 'none';
  }
  function storedNotice(notices, closed, ok) {
    let best = null;
    for (const n of Array.isArray(notices) ? notices : []) {
      if (!n || !Number.isSafeInteger(n.id) || (closed && closed.has(n.id)) || !ok(n)) continue;
      if (!best || n.id > best.id) best = n;
    }
    return best;
  }
  function saveError(status, data) {
    const e = (data && data.error) || {};
    if (status === 422) return { code: NAME_REASONS.has(e.reason) ? e.reason : 'name' };
    if (status === 409) return { code: e.code === 'name_held' ? 'held' : 'taken' };
    if (status === 429)
      return Number.isFinite(e.retryAt) ? { code: 'tooManyAt', retryAt: e.retryAt } : { code: 'tooMany' };
    return { code: status === 404 ? 'noIsland' : 'failed' };
  }
  const MIN_MS = 60000,
    HOUR_MS = 60 * MIN_MS,
    DAY_MS = 24 * HOUR_MS;
  // Intl formatters, made once per locale and kind (a sheet's render, never a frame)
  const fmts = new Map();
  const fmt = (id, make) => {
    if (!fmts.has(id)) fmts.set(id, make());
    return fmts.get(id);
  };
  function dayText(ms, locale) {
    if (!Number.isFinite(ms)) return '—';
    return fmt('d:' + locale, () => new Intl.DateTimeFormat(locale, { dateStyle: 'long' })).format(new Date(ms));
  }
  function relTime(ms, now, locale, justNow) {
    if (!Number.isFinite(ms)) return '—';
    const d = ms - now;
    if (d > -MIN_MS && d <= 5000) return justNow;
    const words = (n, unit) => {
      const numeric = unit === 'day' ? 'auto' : 'always';
      return fmt('r:' + locale + ':' + numeric, () => new Intl.RelativeTimeFormat(locale, { numeric })).format(n, unit);
    };
    if (d < 0) {
      const a = -d;
      if (a < HOUR_MS) return words(-Math.floor(a / MIN_MS), 'minute');
      if (a < DAY_MS) return words(-Math.floor(a / HOUR_MS), 'hour');
      if (a < 30 * DAY_MS) return words(-Math.floor(a / DAY_MS), 'day');
      return dayText(ms, locale);
    }
    const m = Math.ceil(d / MIN_MS);
    if (m < 60) return words(m, 'minute');
    const hr = Math.ceil(d / HOUR_MS);
    if (hr < 24) return words(hr, 'hour');
    const days = Math.ceil(d / DAY_MS);
    if (days < 30) return words(days, 'day');
    return dayText(ms, locale);
  }
  function ownName(row, island) {
    if (island && known(island.name) && (!row || row.id === island.id)) return island.name;
    return row && known(row.name) ? row.name : '';
  }
  return { islandStatus, lookAlpha, mineSend, storedNotice, saveError, relTime, dayText, ownName };
})();
