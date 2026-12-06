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
  return { islandStatus, lookAlpha, mineSend, storedNotice, saveError };
})();
