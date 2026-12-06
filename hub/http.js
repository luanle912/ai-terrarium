'use strict';
const net = require('node:net');
// HTTP helpers for the hub: body reader with a hard limit (S15), cookie parser, response sender with
// baseline security headers, client IP (S16), router + one-line request log (S17).
// The router marks every /api/ and /auth/ response Cache-Control: no-store, and errors under /api/v1/ are JSON
// {error: {code, message}} (spec C1); sendApiError(res, status, code, message, headers?) sends one from a handler.

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin', // no other site may embed a hub response (script, image, frame)
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()', // the hub needs none of them
  'Content-Security-Policy': "frame-ancestors 'none'",
};

// headers: extra response headers the router sends with the error (e.g. Retry-After).
class HttpError extends Error {
  constructor(status, message, headers = {}) { super(message || String(status)); this.status = status; this.headers = headers; }
}

// Reads the body but never more than `limit` bytes. Rejects with a 413 HttpError the moment the limit is
// crossed (or up front when Content-Length already exceeds it); the rest of the body is never buffered.
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length']);
    if (Number.isFinite(declared) && declared > limit) {
      req._tooLarge = true;
      return reject(new HttpError(413, 'payload too large'));
    }
    const chunks = [];
    let size = 0;
    let done = false;
    const finish = (fn, v) => { if (done) return; done = true; cleanup(); fn(v); };
    const onData = (c) => {
      size += c.length;
      if (size > limit) { req._tooLarge = true; return finish(reject, new HttpError(413, 'payload too large')); }
      chunks.push(c);
    };
    const onEnd = () => finish(resolve, Buffer.concat(chunks));
    const onErr = (e) => finish(reject, e);
    const cleanup = () => { req.off('data', onData); req.off('end', onEnd); req.off('error', onErr); req.off('aborted', onErr); };
    req.on('data', onData); req.on('end', onEnd); req.on('error', onErr); req.on('aborted', () => onErr(new HttpError(400, 'aborted')));
  });
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of String(header).split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (!k || k in out) continue;
    let v = part.slice(i + 1).trim();
    try { v = decodeURIComponent(v); } catch { /* keep raw */ }
    out[k] = v;
  }
  return out;
}

// A Set-Cookie already put on res (server.js withLang's tr_lang) is kept beside the route's own: writeHead's value
// would replace it (review M-2).
function send(res, status, body, headers = {}) {
  if (res.headersSent) return;
  const buf = body == null ? Buffer.alloc(0) : Buffer.isBuffer(body) ? body : Buffer.from(String(body));
  const prior = typeof res.getHeader === 'function' ? res.getHeader('Set-Cookie') : undefined;
  if (prior !== undefined && headers['Set-Cookie'] !== undefined) {
    headers = { ...headers, 'Set-Cookie': [].concat(prior, headers['Set-Cookie']) };
  }
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Length': buf.length, ...headers });
  res.end(buf);
}

const sendJson = (res, status, obj, headers = {}) =>
  send(res, status, JSON.stringify(obj), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });

// mode: false = socket address only; true | 'xff' = the LAST X-Forwarded-For entry (the one our own proxy
// appended); 'cloudflare' = CF-Connecting-IP when it is a valid IP, otherwise as 'xff'.
function clientIp(req, mode) {
  if (mode === 'cloudflare') {
    const cf = String(req.headers['cf-connecting-ip'] || '').trim();
    if (net.isIP(cf) !== 0) return cf;
  }
  if (mode) {
    const xff = req.headers['x-forwarded-for'];
    if (xff) {
      const parts = String(xff).split(',').map((s) => s.trim()).filter(Boolean);
      if (parts.length) return parts[parts.length - 1];
    }
  }
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}

// Review L3: behind Cloudflare (HUB_TRUST_PROXY=cloudflare) every request should carry a valid CF-Connecting-IP. True
// when this one does not, unless its path is /healthz, /version or /metrics (review N9): the container's healthcheck,
// the deploy's checks and the scrapes come from loopback or the Docker bridge gateway and never have it, and /metrics
// needs its token anyway. server.js counts these for /metrics; nothing is refused.
const PROBES = new Set(['/healthz', '/version', '/metrics']);
function withoutClientIp(req) {
  if (net.isIP(String(req.headers['cf-connecting-ip'] || '').trim()) !== 0) return false;
  return !PROBES.has(String(req.url || '').split('?')[0]);
}

// The key of every per-IP limit and cap (SEC-16, review H1). An IPv6 client counts as its /64 in canonical form
// ('2001:db8:1:2::/64'): one subscriber usually holds a whole /64, so a per-address key would give it 2^64 buckets.
// An IPv4-mapped IPv6 address ('::ffff:1.2.3.4') counts as its IPv4; an IPv4 address (or anything that is not an IP)
// is its own key. Logs and the audit table keep the full address from clientIp.
function limitKey(ip) { return prefixKey(ip, 4); }
// Review N4: the same, but an IPv6 client counts as its /48 ('2001:db8:1::/48'): the second, wider bucket of the
// unauthenticated routes that write a row on every call, since one tunnel or VPS can hold a /48 (65,536 /64s).
function limitKey48(ip) { return prefixKey(ip, 3); }
// The key with the first `keep` groups of an IPv6 address kept (4 = /64, 3 = /48).
function prefixKey(ip, keep) {
  const s = String(ip ?? '').split('%')[0]; // drop an IPv6 zone id
  if (!net.isIPv6(s)) return String(ip ?? '');
  const h = hextets(s);
  if (h.slice(0, 5).every((x) => x === 0) && h[5] === 0xffff) {
    return [h[6] >> 8, h[6] & 255, h[7] >> 8, h[7] & 255].join('.');
  }
  return compressV6([...h.slice(0, keep), ...new Array(8 - keep).fill(0)]) + '/' + keep * 16;
}
// A valid IPv6 address as its 8 hextets (numbers); a trailing dotted IPv4 counts as the last two.
function hextets(s) {
  const v4 = /(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(s);
  if (v4) {
    const b = v4.slice(1).map(Number);
    s = s.slice(0, v4.index) + ((b[0] << 8) | b[1]).toString(16) + ':' + ((b[2] << 8) | b[3]).toString(16);
  }
  const part = (x) => (x ? x.split(':').map((g) => parseInt(g, 16)) : []);
  const [a, b] = s.split('::');
  if (b === undefined) return part(a);
  const head = part(a), tail = part(b);
  return [...head, ...new Array(8 - head.length - tail.length).fill(0), ...tail];
}
// RFC 5952: lowercase, no leading zeros, the longest run (first on a tie) of two or more zero groups as '::'.
function compressV6(h) {
  let at = -1, len = 0;
  for (let i = 0; i < 8;) {
    let j = i;
    while (j < 8 && h[j] === 0) j++;
    if (j - i >= 2 && j - i > len) { at = i; len = j - i; }
    i = j > i ? j : i + 1;
  }
  const hex = h.map((x) => x.toString(16));
  return at < 0 ? hex.join(':') : hex.slice(0, at).join(':') + '::' + hex.slice(at + len).join(':');
}

const CODES = { 400: 'invalid', 401: 'unauthenticated', 403: 'forbidden', 404: 'not_found', 405: 'method_not_allowed',
  409: 'conflict', 413: 'too_large', 422: 'invalid', 429: 'rate_limited', 503: 'overloaded' };
const errorCode = (status) => CODES[status] || (status >= 500 ? 'internal' : 'invalid');

// Spec C1 error body: {error: {code, message}}.
const sendApiError = (res, status, code, message, headers = {}) =>
  sendJson(res, status, { error: { code, message } }, headers);

// routes: [{method, path: string | RegExp, handler(req, res, rc), head?}]; rc = {url, path, query, match}.
// HEAD with no route of its own uses the GET route of the same path (Node drops the body), unless that route has
// head: false (405, Allow: GET). No match -> 404. A handler error with .status maps to that status, anything else is a
// bare 500 (details are never sent to the client or logged). htmlError(status, message, req) -> {body, headers}
// renders a page for browsers that navigate into an error (Accept: text/html, outside /api/); everyone else keeps plain
// text. client(req) -> a short tag of the client (server.js: a salted hash of its limit key, review L7), appended to
// the request line as ` c=<tag>`; never the IP itself.
function createRouter(routes, { log = () => {}, now = Date.now, hsts = false, htmlError = null, onStatus = null,
  client = null } = {}) {
  return function handle(req, res) {
    const t0 = now();
    if (hsts && typeof res.setHeader === 'function') res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    let pathname = '/';
    let url = null;
    try { url = new URL(req.url, 'http://hub.invalid'); pathname = url.pathname; } catch { /* keep '/' */ }
    // Spec C1: nothing under /api or /auth is cached, errors included (a handler may still set its own value).
    const api = pathname.startsWith('/api/');
    if ((api || pathname.startsWith('/auth/')) && typeof res.setHeader === 'function') res.setHeader('Cache-Control', 'no-store');
    res.on('finish', () => {
      if (onStatus) { try { onStatus(res.statusCode); } catch { /* ignore */ } }
      // S17: time, method, path WITHOUT query, status, duration, the client's tag. Never body/headers/cookies/IP.
      try {
        const c = client ? ` c=${client(req)}` : '';
        log(`${new Date(t0).toISOString()} ${req.method} ${pathname} ${res.statusCode} ${now() - t0}ms${c}`);
      } catch { /* ignore */ }
      if (req._tooLarge) req.destroy();
    });
    const sendError = (status, message, headers = {}) => {
      // The v1 API answers {error: {code, message}} (spec C1); older paths keep plain text.
      if (pathname.startsWith('/api/v1/')) {
        return sendJson(res, status, { error: { code: errorCode(status), message: String(message || '') } }, headers);
      }
      if (htmlError && !pathname.startsWith('/api/') && /\btext\/html\b/i.test(String(req.headers.accept || ''))) {
        const p = htmlError(status, message, req);
        return send(res, status, p.body, { ...p.headers, ...headers });
      }
      send(res, status, message, { 'Content-Type': 'text/plain; charset=utf-8', ...headers });
    };
    const fail = (e) => {
      try {
        // Only our own HttpError (status 400-599) may choose status/message; anything else is a bare 500.
        const ok = e instanceof HttpError && Number.isInteger(e.status) && e.status >= 400 && e.status <= 599;
        const status = ok ? e.status : 500;
        if (status === 500) { try { log(`handler error ${(e && e.name) || 'Error'} ${pathname}`); } catch { /* ignore */ } }
        const headers = { ...(ok && e.headers ? e.headers : {}), ...(status === 413 ? { Connection: 'close' } : {}) };
        sendError(status, status === 500 ? 'internal error' : (e.message || ''), headers);
      } catch { try { res.destroy(); } catch { /* ignore */ } }
    };
    if (!url) return fail(new HttpError(400, 'bad request'));
    let route = null;
    let match = null;
    const find = (method) => {
      for (const r of routes) {
        if (r.method !== method) continue;
        if (typeof r.path === 'string') { if (r.path === pathname) { route = r; match = null; return; } }
        else { const m = r.path.exec(pathname); if (m) { route = r; match = m; return; } }
      }
    };
    find(req.method);
    if (!route && req.method === 'HEAD') {
      find('GET');
      if (route && route.head === false) return sendError(405, 'method not allowed', { Allow: 'GET' });
    }
    if (!route) return sendError(404, 'not found');
    try {
      const out = route.handler(req, res, { url, path: pathname, query: url.searchParams, match });
      if (out && typeof out.then === 'function') out.catch(fail);
    } catch (e) { fail(e); }
  };
}

module.exports = { readBody, parseCookies, send, sendJson, sendApiError, clientIp, limitKey, limitKey48, withoutClientIp, createRouter,
  HttpError,
  SECURITY_HEADERS };
