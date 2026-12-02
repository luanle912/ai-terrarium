'use strict';
// Token-bucket rate limiter. rate = tokens per second, burst = bucket size.
// take(key, now = Date.now()) returns true when the request may proceed.
// peek(key, now = Date.now()) returns whether take would: nothing is taken, stored or moved.
// Memory is bounded by maxKeys. The Map keeps insertion order and every take()
// re-inserts its key, so the head is always the least recently used key. When
// full, a new key first drops buckets that have refilled (nothing is lost by
// forgetting them), looking only at the oldest SWEEP entries so a flood of new
// keys stays O(1) each; if still full the head (LRU) goes. Never clear(). maxKeys must be a whole number >= 1.

const SWEEP = 32;

function createLimiter({ rate, burst, maxKeys = 50000 }) {
  // makeRoom could never make room without space for one key: refuse such a limiter outright.
  if (!Number.isSafeInteger(maxKeys) || maxKeys < 1) throw new RangeError('maxKeys must be a whole number >= 1');
  const buckets = new Map();
  const refilled = (v, now) => v.tokens + Math.max(0, now - v.at) / 1000 * rate >= burst;
  function makeRoom(now) {
    let looked = 0;
    for (const [k, v] of buckets) {
      if (looked++ >= SWEEP) break;
      if (refilled(v, now)) buckets.delete(k);
    }
    while (buckets.size >= maxKeys) buckets.delete(buckets.keys().next().value);
  }
  return {
    take(key, now = Date.now()) {
      let b = buckets.get(key);
      if (b) buckets.delete(key); // re-inserted below: moves it to the fresh end
      else {
        if (buckets.size >= maxKeys) makeRoom(now);
        b = { tokens: burst, at: now };
      }
      buckets.set(key, b);
      b.tokens = Math.min(burst, b.tokens + Math.max(0, now - b.at) / 1000 * rate);
      b.at = now;
      if (b.tokens >= 1) { b.tokens -= 1; return true; }
      return false;
    },
    peek(key, now = Date.now()) {
      const b = buckets.get(key);
      return !b || Math.min(burst, b.tokens + Math.max(0, now - b.at) / 1000 * rate) >= 1;
    },
    size: () => buckets.size,
  };
}

module.exports = { createLimiter };
