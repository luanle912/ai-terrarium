'use strict';
// One-shot notices for the server pages (post-redirect-get, QA H-20/H-21). A form handler answers 302 with a
// short-lived cookie; the next page GET reads it, clears it and shows a FIXED message picked by its key. Nothing a
// user typed ever travels in a URL; the few values carried (a typed island name to put back in its field, a machine
// name, a time) come back from this browser's own cookie and pages.js escapes every one.
//   createFlash({secure}) -> {
//     cookie(data) -> Set-Cookie string (data = {k, ...params}; k: [a-z_.] 1..48, params: strings (cut at
//                     VALUE_MAX), booleans or integers within a Date's range (|v| <= TIME_MAX; the numbers are times,
//                     and Intl throws on a date past it: review M-1); any other value is dropped),
//     take(req)    -> data | null (a malformed or oversized cookie reads as none),
//     clear        -> the Set-Cookie string that ends it }
// The cookie lives MAX_AGE_S, Path=/, HttpOnly, SameSite=Lax (and __Host- + Secure on an https hub).

const { parseCookies } = require('./http.js');

const MAX_AGE_S = 60;
const VALUE_MAX = 64;
const RAW_MAX = 1024;
const KEY_RE = /^[a-z_.]{1,48}$/;
const PARAM_RE = /^[a-zA-Z]{1,16}$/;
const TIME_MAX = 8.64e15; // ms: the largest time a Date holds

function clean(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data) || typeof data.k !== 'string' || !KEY_RE.test(data.k)) {
    return null;
  }
  const out = { k: data.k };
  for (const [p, v] of Object.entries(data)) {
    if (p === 'k' || !PARAM_RE.test(p)) continue;
    if (typeof v === 'string') out[p] = [...v].slice(0, VALUE_MAX).join('');
    else if (Number.isSafeInteger(v) && Math.abs(v) <= TIME_MAX) out[p] = v;
    else if (typeof v === 'boolean') out[p] = v;
  }
  return out;
}

function createFlash({ secure = false } = {}) {
  const name = secure ? '__Host-tr_flash' : 'tr_flash';
  const attrs = `; Path=/; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
  return {
    cookie(data) {
      const c = clean(data);
      if (!c) throw new Error('flash: bad data');
      return `${name}=${Buffer.from(JSON.stringify(c), 'utf8').toString('base64url')}; Max-Age=${MAX_AGE_S}${attrs}`;
    },
    take(req) {
      const raw = parseCookies(req && req.headers ? req.headers.cookie : '')[name];
      if (!raw || raw.length > RAW_MAX || !/^[A-Za-z0-9_-]+$/.test(raw)) return null;
      try { return clean(JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'))); } catch { return null; }
    },
    clear: `${name}=; Max-Age=0${attrs}`,
  };
}

module.exports = { createFlash, MAX_AGE_S };
