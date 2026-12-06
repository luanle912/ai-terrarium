'use strict';
// Google sign-in (OIDC, domain restricted), sessions and CSRF (spec §9.1, B7, B8, S7, S9-S11, S20).
//
// The ID token's RS256 signature is verified against Google's JWKS (ctx.jwks, see jwt.js) before its claims
// are checked by `checkClaims`.
//
// Per-hub helpers live on ctx.helpers (installed by routes(ctx)):
//   requireSession(req) -> {user, session} | null   user.subHash = members.subHash(user.google_sub). Checks the
//       expiry against ctx.touch's RAM value first, then the row; a banned account's session is deleted (null).
//       Every valid call slides the session (ctx.touch.session) and touches the user.
//   requireCsrf(req, session, formField?) -> boolean   (formField = the submitted `csrf` form value)
//   onSessionEnd(listener) -> unsubscribe fn; listener({userId, tokenHash, reason}) on logout/expiry/ban
//   endSessionsForUser(userId, reason?) -> number      (call after banning a user)
//   clearSessionCookie(res) -> void                    (queues the Set-Cookie that clears the session cookie)
//   sessionClear                                       (that Set-Cookie value, for a reply with several cookies)
//   isOwner(user) -> boolean   owner = email in config.ownerEmails AND user.email_authoritative (the last sign-in's
//                              ID token vouched for the email: @gmail.com, @googlemail.com or hd = its domain); read
//                              on every call
//   sessionExpiry(row) -> ms                           the row's expiry or ctx.touch's newer RAM value
//   nextCookie(path), revokeGoogleToken(token) -> Promise (never rejects)
// Pure exports: routes, checkClaims, sha256hex, NO_REFRESH_TTL_MS, SESSION_MAX_MS, RETURN_RE, LOGIN_REQUIRED.
// GĐ6 (FR-A1, A7, A11, A12; spec C2): users come from data.js with a sealed account secret (32 random bytes as hex,
// seal(key, hex, 'acct:' + sub), stored as a BLOB); a returning user's email (and email_authoritative) is refreshed at
// each sign-in. Bans and the post-delete wait are members.blocked(sub): the callback answers them with a plain HTML
// page (403). A new account is refused (429 page) once its IP made SIGNUPS_PER_DAY accounts in the last 24 h, counted
// in the database (users.signup_ip = helpers.ipKey, an IPv6 client's /64; created_at), so neither time nor a restart
// refills it. Every sign-in and GET /api/config run ctx.ensure.
// Open hub (!config.workspaceCheck): no access_type / prompt at Google, no consent retry, no Google token kept;
// sessions slide: expiresAt = min(lastSeen + HUB_SESSION_DAYS, createdAt + SESSION_MAX_MS).
// Domain-restricted hub (config.workspaceCheck): the Google refresh token is kept (sealed, AAD 'user:' + id) and the
// fixed 7 d / 24 h sessions stay; a user without a refresh token gets 24 h sessions, and ingest refuses their devices
// 24 h after the last sign-in (users.checked_at). A signed-out GET /i/<id>, /device or /build leaves the return path
// in the tr_next cookie (RETURN_RE only); sign-in lands there, anything else lands on '/'. Logout ends the session and
// its streams.

const crypto = require('node:crypto');
const { HttpError, send, sendJson, parseCookies, readBody } = require('./http.js');
const { seal } = require('./secret.js');
const { noticePage, PAGE_CSP } = require('./pages.js');
const { langOf, t, formatDate } = require('./strings.js');

const GOOGLE_REVOKE = 'https://oauth2.googleapis.com/revoke';
const GMAIL = new Set(['gmail.com', 'googlemail.com']); // the consumer Gmail domains
const RETURN_RE = /^\/(?:i\/[a-z2-7]{16}|device|build)$/;
const DAY_MS = 24 * 3600 * 1000;
const SIGNUPS_PER_DAY = 5; // FR-A11
const SESSION_MAX_MS = 180 * DAY_MS; // FR-A7: a session never outlives 180 days from its sign-in

// The API message a machine gets when its owner must sign in again (machine-facing, English; the pages' text is in
// strings.js).
const LOGIN_REQUIRED = 'sign in to the hub again to keep this device sending';

const GOOGLE_AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN = 'https://oauth2.googleapis.com/token';
const ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);
const SESSION_TTL_MS = 7 * 24 * 3600 * 1000; // user has a refresh token: Google can be re-checked hourly
const NO_REFRESH_TTL_MS = 24 * 3600 * 1000; // no refresh token: cannot be re-checked, so a day at most
const LOGIN_TTL_MS = 10 * 60 * 1000;
const IAT_SKEW_S = 300;

const sha256hex = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const rand = () => crypto.randomBytes(32).toString('base64url');

function safeEqual(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
}

// now is in ms; exp/iat are in seconds.
function checkClaims(claims, { clientId, domains, nonce, now, requireNonce = true }) {
  const bad = (reason) => ({ ok: false, reason });
  if (!claims || typeof claims !== 'object') return bad('no claims');
  if (!ISSUERS.has(claims.iss)) return bad('iss');
  const aud = Array.isArray(claims.aud) ? (claims.aud.length === 1 ? claims.aud[0] : null) : claims.aud;
  if (!clientId || aud !== clientId) return bad('aud');
  const nowS = Math.floor(now / 1000);
  if (typeof claims.exp !== 'number' || claims.exp <= nowS) return bad('exp');
  if (typeof claims.iat !== 'number' || claims.iat > nowS + IAT_SKEW_S) return bad('iat');
  if (requireNonce && (typeof nonce !== 'string' || !nonce || claims.nonce !== nonce)) return bad('nonce');
  if (claims.email_verified !== true) return bad('email_verified');
  const allowed = (domains || []).map((d) => String(d).toLowerCase());
  const open = allowed.includes('*');
  if (!open) {
    if (typeof claims.hd !== 'string' || !allowed.includes(claims.hd.toLowerCase())) return bad('hd');
  }
  if (typeof claims.email !== 'string' || typeof claims.sub !== 'string' || !claims.sub) return bad('email');
  const email = claims.email.toLowerCase();
  const m = /^([^@\s]+)@([^@\s]+)$/.exec(email);
  if (!m || (!open && !allowed.includes(m[2]))) return bad('email domain');
  const name = typeof claims.name === 'string' && claims.name.trim() ? claims.name.trim().slice(0, 100) : m[1];
  // Google: the email identifies the account only for @gmail.com (or its twin @googlemail.com, review N11) or when hd
  // is its domain (a Workspace account). A consumer account's other address can change, or its domain change hands,
  // so only these may carry owner rights.
  const authoritative = GMAIL.has(m[2]) || (typeof claims.hd === 'string' && claims.hd.toLowerCase() === m[2]);
  return { ok: true, sub: claims.sub, email, name, authoritative };
}

function routes(ctx) {
  const { config, db, deps } = ctx;
  const sessName = config.secure ? '__Host-tr_sess' : 'tr_sess';
  const loginName = config.secure ? '__Host-tr_login' : 'tr_login';
  const consentName = config.secure ? '__Host-tr_consent' : 'tr_consent';
  // Where sign-in lands after a signed-out GET /i/<id>, /device or /build (RETURN_RE only; never a query string).
  const nextName = config.secure ? '__Host-tr_next' : 'tr_next';
  // One-shot tickets for the internal consent hop: the callback hands one out with its redirect to
  // /auth/login?consent=1, and that request spends it instead of taking from the login limiter. Memory only.
  const consentTickets = new Map(); // sha256hex(ticket) -> expires at (ms)
  const MAX_TICKETS = 2000;
  function issueConsentTicket(now) {
    for (const [k, exp] of consentTickets) if (exp <= now) consentTickets.delete(k);
    if (consentTickets.size >= MAX_TICKETS) return null; // flooded: the hop is simply charged
    const t = rand();
    consentTickets.set(sha256hex(t), now + LOGIN_TTL_MS);
    return t;
  }
  function spendConsentTicket(req, now) {
    const t = parseCookies(req.headers.cookie)[consentName];
    if (!t) return false;
    const k = sha256hex(t);
    const exp = consentTickets.get(k);
    if (exp === undefined) return false;
    consentTickets.delete(k);
    return exp > now;
  }
  const listeners = new Set();

  const cookie = (name, value, maxAgeS) =>
    `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeS}${config.secure ? '; Secure' : ''}`;
  const noStore = { 'Cache-Control': 'no-store' };

  function notify(info) { for (const l of listeners) { try { l(info); } catch { /* a listener must not break auth */ } } }
  const onSessionEnd = (listener) => { listeners.add(listener); return () => listeners.delete(listener); };

  function endSession(tokenHash, userId, reason) {
    db.deleteSession(tokenHash);
    notify({ userId, tokenHash, reason });
  }
  function endSessionsForUser(userId, reason = 'ended') {
    const tokens = db.sessionTokensForUser(userId);
    db.deleteSessionsForUser(userId);
    for (const tokenHash of tokens) notify({ userId, tokenHash, reason });
    return tokens.length;
  }

  // The stored expiry may lag a use still waiting in ctx.touch (written in batches): the RAM value wins when later.
  function sessionExpiry(row) {
    const ram = ctx.touch.sessionExpiry(row.token_hash);
    return ram !== undefined && ram > row.expires_at ? ram : row.expires_at;
  }

  // members.ban deletes the user's sessions; a ban mark set any other way ends the session on its next request.
  function requireSession(req) {
    const token = parseCookies(req.headers.cookie)[sessName];
    if (!token) return null;
    const tokenHash = sha256hex(token);
    const session = db.getSession(tokenHash);
    if (!session) return null;
    const now = deps.now();
    if (sessionExpiry(session) <= now) { endSession(tokenHash, session.user_id, 'expired'); return null; }
    const user = db.getUserById(session.user_id);
    if (!user) { endSession(tokenHash, session.user_id, 'gone'); return null; }
    if (ctx.members.blocked(user.google_sub, now)?.kind === 'banned') {
      endSession(tokenHash, user.id, 'banned');
      return null;
    }
    // No refresh token (dropped on key rotation or leave) means Google can no longer be asked: B12 caps such a
    // session at a day, whatever its stored expiry says. Only a domain-restricted hub asks Google at all.
    if (config.workspaceCheck && !user.refresh_enc && deps.now() - session.created_at > NO_REFRESH_TTL_MS) {
      endSession(tokenHash, user.id, 'login_required');
      return null;
    }
    // Open hub: slide. Domain-restricted hub: the expiry set at sign-in stands (Google re-checks bound it).
    const expiresAt = config.workspaceCheck ? session.expires_at
      : Math.min(now + config.sessionDays * DAY_MS, session.created_at + SESSION_MAX_MS);
    ctx.touch.user(user.id);
    ctx.touch.session(tokenHash, expiresAt);
    user.subHash = ctx.members.subHash(user.google_sub);
    return { user, session: { ...session, expires_at: expiresAt } };
  }

  function requireCsrf(req, session, formField) {
    if (!session || req.headers.origin !== config.origin) return false;
    const given = req.headers['x-csrf-token'] || formField;
    return safeEqual(given, session.csrf);
  }

  // Queues a Set-Cookie that ends this browser's session cookie; call before send() (writeHead merges it).
  const clearSessionCookie = (res) => res.setHeader('Set-Cookie', cookie(sessName, '', 0));
  ctx.helpers.requireSession = requireSession;
  ctx.helpers.sessionExpiry = sessionExpiry;
  ctx.helpers.requireCsrf = requireCsrf;
  ctx.helpers.clearSessionCookie = clearSessionCookie;
  ctx.helpers.sessionClear = cookie(sessName, '', 0); // the same Set-Cookie value, for a reply that sets several
  // Queues the return-path cookie of a signed-out GET /i/<id> or /device (anything not matching RETURN_RE is never
  // set).
  ctx.helpers.nextCookie = (p) => cookie(nextName, RETURN_RE.test(p) ? encodeURIComponent(p) : '', RETURN_RE.test(p) ? LOGIN_TTL_MS / 1000 : 0);
  ctx.helpers.onSessionEnd = onSessionEnd;
  ctx.helpers.endSessionsForUser = endSessionsForUser;
  // No role column: ownership follows env. config.ownerEmails is read each time, never copied. An owner email that
  // Google does not vouch for (email_authoritative 0) grants nothing (security review M2).
  const isOwner = (user) => !!user && user.email_authoritative === 1 &&
    config.ownerEmails.includes(String(user.email).toLowerCase());
  ctx.helpers.isOwner = isOwner;

  // Best effort POST to Google's revoke endpoint (10 s timeout); never rejects.
  async function revokeToken(token) {
    try {
      const r = await deps.fetch(GOOGLE_REVOKE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token }).toString(),
        signal: AbortSignal.timeout(10000),
      });
      if (r && r.body && typeof r.body.cancel === 'function') await r.body.cancel().catch(() => {});
    } catch { /* Google being unreachable must not change the answer */ }
  }
  ctx.helpers.revokeGoogleToken = revokeToken;

  // A ban set because Google revoked access is lifted by a successful Google sign-in; any other ban stays.
  const bannedFor = (sub) => {
    const mark = db.getMark(ctx.members.subHash(sub));
    return mark && mark.kind === 'banned' ? (mark.reason ?? '') : null;
  };
  // A refusal page in the browser's language.
  const pageReply = (req, res, status, title, text) => send(res, status, noticePage(langOf(req), title, text), {
    'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': PAGE_CSP, ...noStore,
  });

  // Finds or creates the user, refuses banned ones and those inside the rejoin wait, starts a session, runs ensure
  // and redirects (tr_next > '/'). who.refreshToken (optional, domain-restricted hubs only) is sealed
  // into the user's row. A fresh login also ends this browser's old session.
  function finishLogin(req, res, who) {
    const now = deps.now();
    const ip = ctx.helpers.clientIp(req);
    const blocked = ctx.members.blocked(who.sub, now);
    if (blocked && blocked.kind === 'deleted') {
      const lang = langOf(req);
      return pageReply(req, res, 403, t(lang, 'auth.deletedTitle'),
        t(lang, 'auth.deleted', { date: formatDate(lang, blocked.until) }));
    }
    if (blocked && blocked.kind === 'banned') {
      if (bannedFor(who.sub) !== 'google_revoked') {
        // Google just granted a refresh token for a blocked account: hand it back instead of dropping it silently.
        if (who.refreshToken) void revokeToken(who.refreshToken); // not awaited, never rejects
        const lang = langOf(req);
        return pageReply(req, res, 403, t(lang, 'auth.bannedTitle'), t(lang, 'auth.banned'));
      }
      ctx.unbanUser(who.sub, { ip }); // also shows the island the ban had hidden
    }
    let user = db.getUserBySub(who.sub);
    if (!user) {
      // FR-A11: at most 5 new accounts per IP in any 24 h. Signing in to an existing account never counts. The IP is
      // its limit key (an IPv6 client's /64), both stored in signup_ip and counted against it.
      if (db.signupsFromIp(ctx.helpers.ipKey(req), now - DAY_MS + 1) >= SIGNUPS_PER_DAY) {
        if (who.refreshToken) void revokeToken(who.refreshToken);
        const lang = langOf(req);
        return pageReply(req, res, 429, t(lang, 'auth.signupTitle'), t(lang, 'auth.signup'));
      }
      const secretHex = crypto.randomBytes(32).toString('hex');
      const enc = Buffer.from(seal(config.secretKey, secretHex, 'acct:' + who.sub), 'utf8');
      user = db.createUser({ googleSub: who.sub, email: who.email, accountSecretEnc: enc, ip: ctx.helpers.ipKey(req), now,
        authoritative: who.authoritative });
      ctx.stats.signups = (ctx.stats.signups || 0) + 1; // /metrics terrarium_signups_total (review H2)
    } else if (user.email !== who.email || user.email_authoritative !== (who.authoritative ? 1 : 0)) {
      db.setEmail(user.id, who.email, who.authoritative); // isOwner reads the stored email and flag
      user = db.getUserById(user.id);
    }
    if (config.workspaceCheck) {
      if (who.refreshToken) db.setRefresh(user.id, seal(config.secretKey, who.refreshToken, 'user:' + user.id));
      db.markChecked(user.id, now); // also the sign-in time ingest's 24 h rule counts from
      user = db.getUserById(user.id);
      // Cached device entries carry the old sign-in time: drop them so a device refused for it sends again at once.
      const isl = db.getIslandByUser(user.id);
      if (isl) for (const d of db.listDevices(isl.id)) ctx.tokens.forgetDevice(d.id);
    }
    ctx.ensure(user);

    const oldToken = parseCookies(req.headers.cookie)[sessName];
    if (oldToken) {
      const oldHash = sha256hex(oldToken);
      const old = db.getSession(oldHash);
      if (old) endSession(oldHash, old.user_id, 'relogin');
    }

    const ttl = !config.workspaceCheck ? Math.min(config.sessionDays * DAY_MS, SESSION_MAX_MS)
      : user.refresh_enc ? SESSION_TTL_MS : NO_REFRESH_TTL_MS;
    // An open hub's session slides, so its cookie lives as long as the cap; the row's expiry is what counts.
    const cookieTtl = config.workspaceCheck ? ttl : SESSION_MAX_MS;
    const token = rand();
    db.createSession({ tokenHash: sha256hex(token), userId: user.id, csrf: rand(), now, expiresAt: now + ttl });
    const jar = parseCookies(req.headers.cookie);
    const next = jar[nextName];
    const back = RETURN_RE.test(next || '') ? next : '/';
    send(res, 302, '', {
      Location: back, ...noStore,
      'Set-Cookie': [cookie(sessName, token, cookieTtl / 1000), cookie(loginName, '', 0), cookie(nextName, '', 0)],
    });
  }

  const list = [];

  list.push({
    method: 'GET', path: '/auth/login', ownLimit: true,
    handler(req, res, rc) {
      const consent = rc.query.get('consent') === '1';
      const free = consent && spendConsentTicket(req, deps.now()); // the callback's own redirect, not a new attempt
      if (!free && !ctx.helpers.takeOpen('login', req, deps.now())) throw new HttpError(429, 'too many requests');
      const state = rand(), nonce = rand(), verifier = rand();
      db.createLoginState({ state, nonce, verifier, consent: consent ? 1 : 0, now: deps.now() });
      const q = new URLSearchParams({
        client_id: config.googleClientId,
        redirect_uri: config.origin + '/auth/callback',
        response_type: 'code',
        scope: 'openid email profile',
        state, nonce,
        code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'),
        code_challenge_method: 'S256',
        access_type: 'offline', // asks Google for a refresh token
        prompt: consent ? 'consent' : 'select_account',
      });
      // An open hub keeps no Google token (SEC-14): no offline access, no prompt, no consent retry.
      if (!config.workspaceCheck) { q.delete('access_type'); q.delete('prompt'); }
      // hd=* would hide personal Gmail accounts from Google's account chooser.
      if (!config.allowedDomains.includes('*')) q.set('hd', config.allowedDomains[0]);
      send(res, 302, '', {
        Location: `${GOOGLE_AUTH}?${q}`, ...noStore,
        'Set-Cookie': [cookie(loginName, sha256hex(state), LOGIN_TTL_MS / 1000), cookie(consentName, '', 0)],
      });
    },
  });

  list.push({
    method: 'GET', path: '/auth/callback',
    async handler(req, res, rc) {
      const code = rc.query.get('code');
      const state = rc.query.get('state');
      if (!code || !state) throw new HttpError(400, 'bad request');
      // B7: the browser finishing the login must be the one that started it. Checked BEFORE consuming the state.
      const bound = parseCookies(req.headers.cookie)[loginName];
      if (!safeEqual(bound, sha256hex(state))) throw new HttpError(400, 'login not started in this browser');
      const row = db.takeLoginState(state);
      if (!row || deps.now() - row.created_at > LOGIN_TTL_MS) throw new HttpError(400, 'login expired, try again');

      let tokenRes;
      try {
        tokenRes = await deps.fetch(GOOGLE_TOKEN, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            code, client_id: config.googleClientId, client_secret: config.googleClientSecret,
            redirect_uri: config.origin + '/auth/callback', grant_type: 'authorization_code', code_verifier: row.verifier,
          }).toString(),
          signal: AbortSignal.timeout(10000),
        });
      } catch { throw new HttpError(502, 'could not reach Google'); }
      if (!tokenRes || !tokenRes.ok) throw new HttpError(400, 'sign-in failed');
      let idToken, refreshToken;
      try { const body = await tokenRes.json(); idToken = body.id_token; refreshToken = body.refresh_token; } catch { throw new HttpError(400, 'sign-in failed'); }
      let claims;
      try { claims = await ctx.jwks.verify(idToken); } catch (e) {
        // The reason only (never the token), so operators can tell a JWKS outage from a rejected token.
        deps.log('id token rejected: ' + ((e && e.message) || 'error'));
        throw new HttpError(403, 'this account is not allowed to sign in');
      }
      const r = checkClaims(claims, { clientId: config.googleClientId, domains: config.allowedDomains, nonce: row.nonce, now: deps.now() });
      if (!r.ok) throw new HttpError(403, 'this account is not allowed to sign in');
      // An open hub keeps no Google token, so it never asks for one again either.
      if (!config.workspaceCheck) refreshToken = null;
      if (typeof refreshToken === 'string' && refreshToken) r.refreshToken = refreshToken;
      else if (config.workspaceCheck) {
        // Google only sends a refresh token on first consent. A user who has none stored gets exactly one retry
        // with prompt=consent (row.consent marks that retry); after that they get a 24 h session.
        const known = db.getUserBySub(r.sub);
        // A user who is banned for a reason other than google_revoked is refused anyway: no consent round trip.
        const ban = bannedFor(r.sub);
        const refused = ban !== null && ban !== 'google_revoked';
        if (!(known && known.refresh_enc) && !refused && row.consent === 0) {
          const ticket = issueConsentTicket(deps.now());
          const cookies = [cookie(loginName, '', 0)];
          if (ticket) cookies.push(cookie(consentName, ticket, LOGIN_TTL_MS / 1000));
          return send(res, 302, '', { Location: '/auth/login?consent=1', ...noStore, 'Set-Cookie': cookies });
        }
      }
      finishLogin(req, res, r);
    },
  });

  list.push({
    method: 'POST', path: '/auth/logout',
    async handler(req, res) {
      const s = requireSession(req);
      if (!s) throw new HttpError(401, 'not signed in');
      // The /me page posts a plain form (csrf field, redirect back); scripts send X-CSRF-Token and get JSON.
      const isForm = /^application\/x-www-form-urlencoded/i.test(req.headers['content-type'] || '');
      let field = '';
      if (isForm) field = new URLSearchParams((await readBody(req, 4096)).toString('utf8')).get('csrf') || '';
      if (!requireCsrf(req, s.session, field)) throw new HttpError(403, 'forbidden');
      endSession(s.session.token_hash, s.user.id, 'logout'); // the hub's listener closes this session's streams
      const clear = cookie(sessName, '', 0);
      // The form lands on the welcome page with a "signed out" notice. Never on to /auth/login: that goes on to Google,
      // and the page's CSP (form-action 'self') covers the whole redirect chain, so the browser would stop it there.
      if (isForm) {
        return send(res, 302, '', { Location: '/', ...noStore,
          'Set-Cookie': [clear, ctx.helpers.flash.cookie({ k: 'signed_out' })] });
      }
      sendJson(res, 200, { ok: true }, { 'Set-Cookie': clear });
    },
  });

  // The page starts here, so this runs ensure: someone just granted a place, or whose island was removed, has an
  // island on this page load. Browser route: a bearer token is refused.
  list.push({
    method: 'GET', path: '/api/config',
    handler(req, res, rc) {
      if (req.headers.authorization) throw new HttpError(401, 'not signed in');
      const s = requireSession(req);
      if (!s) throw new HttpError(401, 'not signed in');
      const r = ctx.ensure(s.user);
      if (!r) throw new HttpError(401, 'not signed in'); // the account went away under this request
      const role = isOwner(s.user) ? 'owner' : 'member';
      // The owner's page (/build, GĐ6b): own mode only with an island of one's own; anyone else gets world mode.
      if (rc.query.get('page') === 'build' && r.island) {
        return sendJson(res, 200, { mode: 'own', v: 1, csrf: s.session.csrf, me: { islandId: r.island.id, role } });
      }
      sendJson(res, 200, {
        mode: 'world', v: 1, csrf: s.session.csrf,
        me: { islandId: r.island ? r.island.id : null, role, waitlist: r.waitlist || null },
      });
    },
  });

  if (config.devLogin) {
    // S20: no Google, but the same claim checks (hd comes from the email's domain).
    list.push({
      method: 'GET', path: '/auth/dev',
      handler(req, res, rc) {
        const email = String(rc.query.get('email') || '').toLowerCase();
        const name = rc.query.get('name') || '';
        const nowS = Math.floor(deps.now() / 1000);
        const nonce = 'dev';
        const claims = {
          iss: 'https://accounts.google.com', aud: config.googleClientId || 'dev', sub: 'dev:' + email,
          email, email_verified: true, hd: email.split('@')[1] || '', name, iat: nowS, exp: nowS + 300, nonce,
        };
        const r = checkClaims(claims, { clientId: claims.aud, domains: config.allowedDomains, nonce, now: deps.now() });
        if (!r.ok) throw new HttpError(403, 'this account is not allowed to sign in');
        finishLogin(req, res, r);
      },
    });
  }

  return list;
}

module.exports = { routes, checkClaims, sha256hex, NO_REFRESH_TTL_MS, SESSION_MAX_MS, RETURN_RE, LOGIN_REQUIRED, LOGIN_TTL_MS };
