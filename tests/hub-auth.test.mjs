import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadConfig } = require('../hub/config.js');
const { createHub } = require('../hub/server.js');
const { checkClaims, sha256hex } = require('../hub/auth.js');
const { open } = require('../hub/secret.js');
const { formatDate } = require('../hub/strings.js');
import { makeGoogle, startDevHub, devLogin, pairDevice, sendAgents, openStream, googleLogin } from './hub-helpers.mjs';

const NOW = 1_800_000_000_000;
const CID = 'test-client'; // the audience makeGoogle() puts in its default claims
const BASE = {
  HUB_PUBLIC_URL: 'https://terrarium.example.com', HUB_ALLOWED_DOMAINS: 'example.com',
  HUB_OWNER_EMAILS: 'boss@example.com', GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'sekret', HUB_DB: ':memory:',
  HUB_SECRET_KEY: crypto.randomBytes(32).toString('base64'),
};
const good = (over = {}) => ({
  iss: 'https://accounts.google.com', aud: CID, sub: 's1', email: 'a@example.com', email_verified: true, hd: 'example.com',
  name: 'Ann', iat: NOW / 1000 - 10, exp: NOW / 1000 + 3600, nonce: 'n1', ...over,
});
const chk = (over) => checkClaims(good(over), { clientId: CID, domains: ['example.com'], nonce: 'n1', now: NOW });

test('checkClaims accepts good claims and lowercases the email', () => {
  const r = chk({ email: 'A@EXAMPLE.COM' });
  assert.deepEqual(r, { ok: true, sub: 's1', email: 'a@example.com', name: 'Ann', authoritative: true });
});

// Review M2 / Google's guidance: the email claim identifies the account only for @gmail.com, or when the hd claim
// is the email's domain (a Workspace account). A consumer account's non-Gmail address can change hands.
test('checkClaims marks the email authoritative only for @gmail.com or a matching hd', () => {
  const open = (over) => checkClaims(good(over), { clientId: CID, domains: ['*'], nonce: 'n1', now: NOW }).authoritative;
  assert.equal(open({ hd: undefined, email: 'me@gmail.com' }), true);
  assert.equal(open({ hd: 'example.com', email: 'a@example.com' }), true);
  assert.equal(open({ hd: 'Example.COM', email: 'A@example.com' }), true);
  assert.equal(open({ hd: undefined, email: 'a@example.com' }), false, 'a consumer account on another domain');
  assert.equal(open({ hd: 'other.org', email: 'a@example.com' }), false);
  assert.equal(open({ hd: 'example.com', email: 'a@sub.example.com' }), false);
  assert.equal(open({ hd: '', email: 'a@example.com' }), false);
  assert.equal(open({ hd: undefined, email: 'me@notgmail.com' }), false);
  // review N11: googlemail.com is the same consumer Gmail domain
  assert.equal(open({ hd: undefined, email: 'Me@GoogleMail.com' }), true);
  assert.equal(open({ hd: undefined, email: 'me@notgooglemail.com' }), false);
  assert.equal(open({ hd: undefined, email: 'me@googlemail.com.evil.org' }), false);
});

test('checkClaims requireNonce:false skips only the nonce check', () => {
  const o = { clientId: CID, domains: ['example.com'], nonce: null, now: NOW, requireNonce: false };
  assert.equal(checkClaims(good({ nonce: undefined }), o).ok, true);
  assert.equal(checkClaims(good({ nonce: undefined, hd: 'gmail.com' }), o).ok, false);
  assert.equal(checkClaims(good({ nonce: undefined }), { ...o, requireNonce: true }).ok, false);
});

test('checkClaims rejects each bad case', () => {
  const cases = {
    aud: { aud: 'other' }, iss: { iss: 'https://evil.com' }, exp: { exp: NOW / 1000 - 1 },
    iat: { iat: NOW / 1000 + 301 }, nonce: { nonce: 'zz' }, verified: { email_verified: false },
    nohd: { hd: undefined }, gmail: { hd: 'gmail.com', email: 'a@gmail.com' },
    suffix: { email: 'a@example.com.evil.com' }, sub: { email: 'a@sub.example.com' },
    verifiedStr: { email_verified: 'true' }, nosub: { sub: undefined }, twoAt: { email: 'a@b@example.com' },
  };
  for (const [k, over] of Object.entries(cases)) assert.equal(chk(over).ok, false, k);
  assert.equal(chk({ iat: NOW / 1000 + 299 }).ok, true);
  assert.equal(chk({ iss: 'accounts.google.com' }).ok, true);
});

test('checkClaims with domains ["*"] accepts any verified Google account', () => {
  const open = (over) => checkClaims(good(over), { clientId: CID, domains: ['*'], nonce: 'n1', now: NOW });
  assert.deepEqual(open({ hd: undefined, email: 'Me@Gmail.com' }),
    { ok: true, sub: 's1', email: 'me@gmail.com', name: 'Ann', authoritative: true });
  assert.equal(open({ hd: 'other.org', email: 'x@other.org' }).ok, true);
  assert.equal(open({ hd: undefined, email: 'me@gmail.com', email_verified: false }).ok, false);
  assert.equal(open({ hd: undefined, email: 'a@b@gmail.com' }).ok, false);
  assert.equal(open({ hd: undefined, email: 'me@gmail.com', aud: 'other' }).ok, false);
});

// ---- hub harness ----
function setup(env = {}, fetchImpl, deps = {}) {
  const clock = { t: NOW };
  const logs = [];
  const google = makeGoogle({ now: () => clock.t });
  const hub = createHub(loadConfig({ ...BASE, ...env }), {
    now: () => clock.t, log: (l) => logs.push(l), fetch: fetchImpl || google.fetch, ...deps,
  });
  return { hub, clock, logs, google };
}
const call = (hub, method, url, headers = {}, ip = '1.2.3.4') => new Promise((resolve, reject) => {
  const r = { method, url, headers, socket: { remoteAddress: ip } };
  const req = Object.assign(new (require('node:stream').Readable)({ read() { this.push(null); } }), r);
  const chunks = [];
  const res = new (require('node:stream').Writable)({ write(c, e, cb) { chunks.push(c); cb(); } });
  res.headersSent = false;
  res.writeHead = (s, h) => { res.statusCode = s; res.hdrs = h; res.headersSent = true; };
  const done = res.end.bind(res);
  res.end = (b) => { if (b) chunks.push(Buffer.from(b)); done(); };
  res.on('finish', () => resolve({ status: res.statusCode, headers: res.hdrs, text: Buffer.concat(chunks).toString() }));
  res.on('error', reject);
  hub.server.emit('request', req, res);
});
const cookiesOf = (r) => [].concat(r.headers['Set-Cookie'] || []);
const pair = (c) => c.split(';')[0];

async function startLogin(h, p = '/auth/login', headers = {}) {
  const r = await call(h.hub, 'GET', p, headers);
  const loc = new URL(r.headers.Location);
  return { r, state: loc.searchParams.get('state'), nonce: loc.searchParams.get('nonce'), loc, cookie: pair(cookiesOf(r)[0]) };
}
// opts.cookie = an existing session cookie sent along (as a browser that is already signed in would).
async function signIn(h, claims = {}, opts = {}) {
  const l = await startLogin(h, opts.path);
  const t = Math.floor(h.clock.t / 1000);
  h.google.claims = good({ nonce: l.nonce, iat: t - 10, exp: t + 3600, ...claims });
  const jar = [opts.cookie, l.cookie].filter(Boolean).join('; ');
  const cb = await call(h.hub, 'GET', `/auth/callback?code=c&state=${l.state}`, { cookie: jar }, opts.ip);
  const sess = cookiesOf(cb).map(pair).find((c) => c.startsWith('__Host-tr_sess=') && !c.endsWith('='));
  return { l, cb, cookie: sess || null };
}
const noRefresh = (h) => { h.google.onToken = (params) => ({ status: 200, body: { id_token: h.google.sign({ sub: 's1', email: 'a@example.com', iat: NOW / 1000 - 10, exp: NOW / 1000 + 3600, ...h.google.claims }) } }); };
const sessionRow = (h, cookie) => h.hub.db.getSession(sha256hex(cookie.split('=')[1]));

test('login sets state cookie and redirects to google with hd and pkce', async () => {
  const h = setup();
  const { r, loc, state } = await startLogin(h);
  assert.equal(r.status, 302);
  assert.equal(loc.origin + loc.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  const s = loc.search;
  assert.match(s, /code_challenge_method=S256/);
  assert.match(s, /hd=example\.com/);
  assert.match(s, /prompt=select_account/);
  assert.doesNotMatch(r.headers.Location, /client_secret|sekret/);
  const c = cookiesOf(r)[0];
  assert.match(c, /^__Host-tr_login=/);
  assert.match(c, /HttpOnly/); assert.match(c, /SameSite=Lax/); assert.match(c, /Secure/); assert.match(c, /Path=\//);
  assert.ok(c.includes(sha256hex(state)));
  assert.equal(r.headers['X-Content-Type-Options'], 'nosniff');
  await h.hub.close();
});

test('login with HUB_ALLOWED_DOMAINS=* sends no hd, so personal Gmail accounts can be chosen', async () => {
  const h = setup({ HUB_ALLOWED_DOMAINS: '*' });
  const { r, loc } = await startLogin(h);
  assert.equal(r.status, 302);
  assert.equal(loc.searchParams.has('hd'), false);
  assert.match(loc.search, /code_challenge_method=S256/);
});

test('callback rejects a state that is not bound to this browser', async () => {
  const h = setup();
  const l = await startLogin(h);
  const noCookie = await call(h.hub, 'GET', `/auth/callback?code=c&state=${l.state}`);
  assert.equal(noCookie.status, 400);
  const other = await call(h.hub, 'GET', `/auth/callback?code=c&state=${l.state}`, { cookie: '__Host-tr_login=' + sha256hex('x') });
  assert.equal(other.status, 400);
  assert.equal(h.google.calls.length, 0);
  // the failed attempts did not burn the real state
  h.google.claims = good({ nonce: l.nonce });
  const ok = await call(h.hub, 'GET', `/auth/callback?code=c&state=${l.state}`, { cookie: l.cookie });
  assert.equal(ok.status, 302);
  await h.hub.close();
});

test('callback with a valid code creates a session', async () => {
  const h = setup();
  const { cb, l } = await signIn(h);
  assert.equal(cb.status, 302);
  assert.equal(cb.headers.Location, '/');
  const cs = cookiesOf(cb);
  const sess = cs.find((c) => c.startsWith('__Host-tr_sess='));
  assert.match(sess, /HttpOnly/); assert.match(sess, /SameSite=Lax/); assert.match(sess, /Secure/);
  assert.ok(cs.find((c) => c.startsWith('__Host-tr_login=;') && /Max-Age=0/.test(c)), 'login cookie cleared');
  assert.equal(h.hub.db.getUserBySub('s1').email, 'a@example.com');
  // token exchange carried the secret and verifier to Google only
  const { url, params } = h.google.calls[0];
  assert.equal(url, 'https://oauth2.googleapis.com/token');
  assert.equal(params.client_secret, 'sekret'); assert.ok(params.code_verifier);
  // DB stores only the hash of the token
  const tok = pair(sess).split('=')[1];
  assert.ok(h.hub.db.getSession(sha256hex(tok)));
  assert.equal(h.hub.db.getSession(tok), undefined);
  assert.ok(!h.logs.join('\n').includes(tok) && !h.logs.join('\n').includes(l.state));
  await h.hub.close();
});

test('state is single use', async () => {
  const h = setup();
  const { l } = await signIn(h);
  const again = await call(h.hub, 'GET', `/auth/callback?code=c&state=${l.state}`, { cookie: l.cookie });
  assert.equal(again.status, 400);
  await h.hub.close();
});

test('login state expires after 10 minutes', async () => {
  const h = setup();
  const l = await startLogin(h);
  h.clock.t += 10 * 60 * 1000 + 1;
  const r = await call(h.hub, 'GET', `/auth/callback?code=c&state=${l.state}`, { cookie: l.cookie });
  assert.equal(r.status, 400);
  await h.hub.close();
});

test('callback refuses wrong domain, wrong nonce, failed exchange', async () => {
  let h = setup();
  assert.equal((await signIn(h, { hd: 'gmail.com', email: 'a@gmail.com' })).cb.status, 403);
  assert.equal((await signIn(h, { nonce: 'bad' })).cb.status, 403);
  assert.equal(h.hub.db.getUserBySub('s1'), undefined);
  await h.hub.close();
  h = setup({}, async () => ({ ok: false, json: async () => ({}) }));
  const l = await startLogin(h);
  assert.equal((await call(h.hub, 'GET', `/auth/callback?code=c&state=${l.state}`, { cookie: l.cookie })).status, 400);
  await h.hub.close();
});

test('callback refuses a token with a bad signature', async () => {
  const h = setup();
  const l = await startLogin(h);
  const claims = good({ nonce: l.nonce });
  const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  h.google.onToken = () => ({ status: 200, body: { id_token: h.google.sign(claims, { key: other.privateKey }) } });
  const cb = await call(h.hub, 'GET', `/auth/callback?code=c&state=${l.state}`, { cookie: l.cookie });
  assert.equal(cb.status, 403);
  assert.ok(!cookiesOf(cb).some((c) => c.startsWith('__Host-tr_sess=')), 'no session cookie');
  assert.equal(h.hub.db.getUserBySub('s1'), undefined);
  assert.equal(h.hub.db.raw.prepare('SELECT count(*) c FROM sessions').get().c, 0);
  const logged = h.logs.filter((x) => /jwt: bad signature/.test(x));
  assert.equal(logged.length, 1);
  assert.ok(!logged[0].includes(claims.nonce) && !logged[0].includes('eyJ'), 'the token is not logged');
  // and a token with no signature at all
  const l2 = await startLogin(h);
  h.google.onToken = () => ({ status: 200, body: { id_token: h.google.sign(good({ nonce: l2.nonce })).split('.').slice(0, 2).join('.') + '.' } });
  assert.equal((await call(h.hub, 'GET', `/auth/callback?code=c&state=${l2.state}`, { cookie: l2.cookie })).status, 403);
  await h.hub.close();
});

test('banned user gets no session', async () => {
  const h = setup();
  await signIn(h);
  h.hub.ctx.banUser(h.hub.db.getUserBySub('s1').id, 'abuse');
  assert.equal(h.hub.db.raw.prepare('SELECT count(*) c FROM sessions').get().c, 0, 'a ban ends every session');
  const { cb } = await signIn(h);
  assert.equal(cb.status, 403);
  assert.equal(h.hub.db.raw.prepare('SELECT count(*) c FROM sessions').get().c, 0);
  await h.hub.close();
});

test('api config needs a session and returns csrf', async () => {
  const h = setup();
  assert.equal((await call(h.hub, 'GET', '/api/config')).status, 401);
  const { cookie } = await signIn(h);
  const r = await call(h.hub, 'GET', '/api/config', { cookie });
  assert.equal(r.status, 200);
  const j = JSON.parse(r.text);
  assert.equal(j.mode, 'world');
  assert.equal(j.v, 1);
  const island = h.hub.db.getIslandByUser(h.hub.db.getUserBySub('s1').id);
  assert.deepEqual(j.me, { islandId: island.id, role: 'member', waitlist: null });
  assert.ok(j.csrf.length >= 40);
  assert.ok(!r.text.includes('a@example.com'), 'no email in the page config');
  assert.equal(r.headers['Cache-Control'], 'no-store');
  await h.hub.close();
});

test('session expires after 7 days and listeners hear about it', async () => {
  const h = setup();
  const ended = [];
  h.hub.ctx.helpers.onSessionEnd((e) => ended.push(e.reason));
  const { cookie } = await signIn(h);
  h.clock.t += 7 * 24 * 3600 * 1000 - 1;
  assert.equal((await call(h.hub, 'GET', '/api/config', { cookie })).status, 200);
  h.clock.t += 2;
  assert.equal((await call(h.hub, 'GET', '/api/config', { cookie })).status, 401);
  assert.deepEqual(ended, ['expired']);
  await h.hub.close();
});

test('banning a user ends the session', async () => {
  const h = setup();
  const { cookie } = await signIn(h);
  assert.equal((await call(h.hub, 'GET', '/api/config', { cookie })).status, 200);
  h.hub.ctx.banUser(1, 'abuse');
  assert.equal((await call(h.hub, 'GET', '/api/config', { cookie })).status, 401);
  await h.hub.close();
});

test('logout needs csrf and matching origin', async () => {
  const h = setup();
  const { cookie } = await signIn(h);
  const csrf = JSON.parse((await call(h.hub, 'GET', '/api/config', { cookie })).text).csrf;
  const origin = 'https://terrarium.example.com';
  assert.equal((await call(h.hub, 'POST', '/auth/logout', { cookie })).status, 403);
  assert.equal((await call(h.hub, 'POST', '/auth/logout', { cookie, origin })).status, 403);
  assert.equal((await call(h.hub, 'POST', '/auth/logout', { cookie, origin: 'https://evil.com', 'x-csrf-token': csrf })).status, 403);
  assert.equal((await call(h.hub, 'POST', '/auth/logout', { cookie, 'x-csrf-token': csrf })).status, 403);
  assert.equal((await call(h.hub, 'POST', '/auth/logout', { cookie, origin, 'x-csrf-token': 'wrong' })).status, 403);
  assert.equal((await call(h.hub, 'POST', '/auth/logout', { origin, 'x-csrf-token': csrf })).status, 401);
  const ended = [];
  h.hub.ctx.helpers.onSessionEnd((e) => ended.push(e.reason));
  const ok = await call(h.hub, 'POST', '/auth/logout', { cookie, origin, 'x-csrf-token': csrf });
  assert.equal(ok.status, 200);
  assert.match(cookiesOf(ok)[0], /Max-Age=0/);
  assert.deepEqual(ended, ['logout']);
  assert.equal((await call(h.hub, 'GET', '/api/config', { cookie })).status, 401);
  await h.hub.close();
});

test('requireCsrf accepts the form field and rejects others', async () => {
  const h = setup();
  const { cookie } = await signIn(h);
  const { requireSession, requireCsrf } = h.hub.ctx.helpers;
  const s = requireSession({ headers: { cookie } });
  const origin = 'https://terrarium.example.com';
  assert.equal(requireCsrf({ headers: { origin } }, s.session, s.session.csrf), true);
  assert.equal(requireCsrf({ headers: { origin } }, s.session, 'nope'), false);
  assert.equal(requireCsrf({ headers: { origin } }, s.session), false);
  assert.equal(requireSession({ headers: {} }), null);
  await h.hub.close();
});

test('login is limited to 60 per hour per ip (spec C8)', async () => {
  const h = setup();
  for (let i = 0; i < 60; i++) assert.equal((await call(h.hub, 'GET', '/auth/login')).status, 302);
  assert.equal((await call(h.hub, 'GET', '/auth/login')).status, 429);
  await h.hub.close();
});

test('dev login: off by default, on for localhost, still domain checked, no Secure', async () => {
  let h = setup();
  assert.equal((await call(h.hub, 'GET', '/auth/dev?email=a@example.com')).status, 404);
  await h.hub.close();
  const dev = { HUB_DEV_LOGIN: '1', HUB_PUBLIC_URL: 'http://localhost:4318', GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' };
  h = setup(dev);
  const ok = await call(h.hub, 'GET', '/auth/dev?email=Dev@example.com&name=Dev');
  assert.equal(ok.status, 302);
  const c = cookiesOf(ok)[0];
  assert.match(c, /^tr_sess=/); assert.doesNotMatch(c, /Secure/); assert.match(c, /HttpOnly/);
  const me = JSON.parse((await call(h.hub, 'GET', '/api/config', { cookie: pair(c) })).text);
  assert.match(me.me.islandId, /^[a-z2-7]{16}$/);
  assert.equal(h.hub.db.getUserBySub('dev:dev@example.com').email, 'dev@example.com');
  for (const e of ['a@gmail.com', 'a@sub.example.com', 'a@example.com.evil.com', '']) {
    assert.equal((await call(h.hub, 'GET', '/auth/dev?email=' + e)).status, 403, e);
  }
  await h.hub.close();
});

test('google token fetch carries a timeout signal and an abort is a clean login failure', async () => {
  let seen;
  const h = setup({}, async (url, opts) => { seen = opts; throw Object.assign(new Error('aborted'), { name: 'TimeoutError' }); });
  const l = await startLogin(h);
  const cb = await call(h.hub, 'GET', `/auth/callback?code=c&state=${l.state}`, { cookie: l.cookie });
  assert.ok(seen.signal && typeof seen.signal.aborted === 'boolean', 'AbortSignal passed to fetch');
  assert.equal(cb.status, 502);
  assert.ok(!cookiesOf(cb).some((c) => c.startsWith('__Host-tr_sess=') && !/Max-Age=0/.test(c)), 'no session created');
  // the hub is still alive afterwards
  assert.equal((await call(h.hub, 'GET', '/auth/login')).status, 302);
  await h.hub.close();
});

// ---- refresh token, session length, role ----
test('login asks for offline access', async () => {
  const h = setup();
  const { loc } = await startLogin(h);
  assert.equal(loc.searchParams.get('access_type'), 'offline');
  assert.equal(loc.searchParams.get('prompt'), 'select_account');
  assert.match(loc.href, /access_type=offline/);
  await h.hub.close();
});

test('callback stores the refresh token encrypted', async () => {
  const h = setup();
  const { cb } = await signIn(h);
  assert.equal(cb.status, 302);
  const u = h.hub.db.getUserBySub('s1');
  assert.ok(u.refresh_enc);
  assert.ok(!u.refresh_enc.includes('rt-1'));
  assert.equal(open(h.hub.ctx.config.secretKey, u.refresh_enc, 'user:' + u.id), 'rt-1');
  assert.throws(() => open(h.hub.ctx.config.secretKey, u.refresh_enc, 'user:' + (u.id + 1)));
  // never in the request log
  assert.ok(!h.logs.some((l) => l.includes('rt-1') || l.includes(u.refresh_enc) || l.includes(h.hub.ctx.config.secretKey.toString('base64'))));
  await h.hub.close();
});

test('no refresh token: one consent retry, then a 24 h session', async () => {
  const h = setup();
  noRefresh(h);
  const first = await signIn(h);
  assert.equal(first.cb.status, 302);
  assert.equal(first.cb.headers.Location, '/auth/login?consent=1');
  assert.equal(first.cookie, null);
  assert.equal(h.hub.db.raw.prepare('SELECT COUNT(*) n FROM sessions').get().n, 0);
  const retry = await startLogin(h, '/auth/login?consent=1');
  assert.equal(retry.loc.searchParams.get('prompt'), 'consent');
  assert.equal(retry.loc.searchParams.get('access_type'), 'offline');
  const second = await signIn(h, {}, { path: '/auth/login?consent=1' });
  assert.equal(second.cb.status, 302);
  assert.equal(second.cb.headers.Location, '/');
  const row = sessionRow(h, second.cookie);
  assert.equal(row.expires_at - row.created_at, 86400000);
  assert.equal(h.hub.db.getUserBySub('s1').refresh_enc, null);
  await h.hub.close();
});

test('the internal consent hop is not charged to the login limiter, but only with the cookie the callback set', async () => {
  const h = setup();
  noRefresh(h);
  for (let i = 0; i < 20; i++) {
    const first = await signIn(h);
    assert.equal(first.cb.headers.Location, '/auth/login?consent=1', 'login ' + i);
    const consentCookie = cookiesOf(first.cb).map(pair).find((c) => /tr_consent=./.test(c));
    assert.ok(consentCookie, 'callback sets a consent cookie');
    const retry = await startLogin(h, '/auth/login?consent=1', { cookie: consentCookie });
    assert.equal(retry.r.status, 302, 'consent hop ' + i);
    h.google.claims = good({ nonce: retry.nonce });
    const cb = await call(h.hub, 'GET', `/auth/callback?code=c&state=${retry.state}`, { cookie: retry.cookie });
    assert.equal(cb.headers.Location, '/', 'login ' + i + ' finishes');
  }
  // 20 real starts so far (consent hops free); a plain ?consent=1 and a forged cookie are charged: 40 left, then 429
  for (let i = 0; i < 40; i++) assert.equal((await call(h.hub, 'GET', '/auth/login?consent=1')).status, 302);
  assert.equal((await call(h.hub, 'GET', '/auth/login?consent=1')).status, 429);
  assert.equal((await call(h.hub, 'GET', '/auth/login?consent=1', { cookie: '__Host-tr_consent=forged' })).status, 429);
  await h.hub.close();
});

test('a consent cookie is single use', async () => {
  const h = setup();
  noRefresh(h);
  const first = await signIn(h);
  const consentCookie = cookiesOf(first.cb).map(pair).find((c) => /tr_consent=./.test(c));
  for (let i = 0; i < 59; i++) await call(h.hub, 'GET', '/auth/login');
  assert.equal((await call(h.hub, 'GET', '/auth/login?consent=1', { cookie: consentCookie })).status, 302, 'free once');
  assert.equal((await call(h.hub, 'GET', '/auth/login?consent=1', { cookie: consentCookie })).status, 429, 'then charged');
  await h.hub.close();
});

test('a refused login of a banned user costs no consent round trip', async () => {
  const h = setup();
  noRefresh(h);
  await signIn(h, {}, { path: '/auth/login?consent=1' });
  const u = h.hub.db.getUserBySub('s1');
  h.hub.ctx.banUser(u.id, 'abuse');
  const { cb, cookie } = await signIn(h);
  assert.equal(cb.status, 403);
  assert.equal(cookie, null);
  // a google_revoked ban still takes the consent route (the user can be re-admitted)
  h.hub.ctx.members.unban(h.hub.ctx.members.subHash('s1'));
  h.hub.ctx.banUser(u.id, 'google_revoked');
  assert.equal((await signIn(h)).cb.headers.Location, '/auth/login?consent=1');
  await h.hub.close();
});

test('a session with a refresh token lasts 7 days', async () => {
  const h = setup();
  const { cookie } = await signIn(h);
  const row = sessionRow(h, cookie);
  assert.equal(row.expires_at - row.created_at, 7 * 86400000);
  assert.equal(h.hub.db.getUserBySub('s1').checked_at, NOW);
  await h.hub.close();
});

test('a returning user without a new refresh token keeps the stored one and gets 7 days', async () => {
  const h = setup();
  await signIn(h);
  noRefresh(h);
  const { cb, cookie } = await signIn(h);
  assert.equal(cb.headers.Location, '/');
  const row = sessionRow(h, cookie);
  assert.equal(row.expires_at - row.created_at, 7 * 86400000);
  await h.hub.close();
});

test('logging in again ends the previous session of this browser', async () => {
  const h = setup();
  const ended = [];
  h.hub.ctx.helpers.onSessionEnd((e) => ended.push(e));
  const a = await signIn(h);
  const b = await signIn(h, {}, { cookie: a.cookie });
  assert.notEqual(a.cookie, b.cookie);
  assert.equal(sessionRow(h, a.cookie), undefined);
  assert.ok(sessionRow(h, b.cookie));
  assert.deepEqual(ended.map((e) => e.reason), ['relogin']);
  assert.equal(ended[0].tokenHash, sha256hex(a.cookie.split('=')[1]));
  await h.hub.close();
});

test('a google_revoked ban is lifted by a fresh login', async () => {
  const h = setup();
  await signIn(h);
  const u = h.hub.db.getUserBySub('s1');
  const island = h.hub.db.getIslandByUser(u.id);
  h.hub.ctx.banUser(u.id, 'google_revoked');
  assert.equal(h.hub.live.row(island.id), null, 'hidden while banned');
  const { cb, cookie } = await signIn(h);
  assert.equal(cb.status, 302);
  assert.ok(cookie);
  assert.equal(h.hub.ctx.members.blocked('s1'), null);
  assert.equal(h.hub.db.getIsland(island.id).hidden_at, null, 'the island the ban hid is shown again');
  assert.ok(h.hub.live.row(island.id));
  assert.ok(h.hub.db.listAudit().some((a) => a.action === 'user_unbanned'));
  await h.hub.close();
});

test('a ban without reason stays', async () => {
  const h = setup();
  await signIn(h);
  const u = h.hub.db.getUserBySub('s1');
  h.hub.ctx.banUser(u.id, null);
  const { cb } = await signIn(h);
  assert.equal(cb.status, 403);
  assert.equal(h.hub.ctx.members.blocked('s1').kind, 'banned');
  assert.ok(!h.hub.db.listAudit().some((a) => a.action === 'user_unbanned'));
  await h.hub.close();
});

test('a refused login for a banned user revokes the refresh token Google just granted', async () => {
  const h = setup();
  await signIn(h);
  const u = h.hub.db.getUserBySub('s1');
  h.hub.ctx.banUser(u.id, 'abuse');
  assert.equal(h.hub.db.getUserBySub('s1').refresh_enc, null, 'a ban drops the stored token');
  h.google.calls.length = 0;
  const { cb, cookie } = await signIn(h);
  assert.equal(cb.status, 403);
  assert.equal(cookie, null);
  const revokes = h.google.calls.filter((c) => c.url === 'https://oauth2.googleapis.com/revoke');
  assert.equal(revokes.length, 1);
  assert.match(revokes[0].params.token, /^rt-/);
  assert.equal(h.hub.db.getUserBySub('s1').refresh_enc, null, 'nothing stored for a banned user');
  // the revoke endpoint being down must not change the answer
  h.hub.ctx.deps.fetch = async (url, o) => { if (String(url).endsWith('/revoke')) throw new Error('offline'); return h.google.fetch(url, o); };
  assert.equal((await signIn(h)).cb.status, 403);
  await h.hub.close();
});

test('api config role follows env', async () => {
  const h = setup();
  const boss = await signIn(h, { sub: 'b', email: 'boss@example.com' });
  const ann = await signIn(h, { sub: 'a', email: 'ann@example.com' });
  const role = async (c) => JSON.parse((await call(h.hub, 'GET', '/api/config', { cookie: c })).text).me.role;
  assert.equal(await role(boss.cookie), 'owner');
  assert.equal(await role(ann.cookie), 'member');
  h.hub.ctx.config.ownerEmails = ['ann@example.com'];
  assert.equal(await role(boss.cookie), 'member');
  assert.equal(await role(ann.cookie), 'owner');
  assert.equal(h.hub.ctx.helpers.isOwner({ email: 'ANN@example.com', email_authoritative: 1 }), true);
  assert.equal(h.hub.ctx.helpers.isOwner({ email: 'ann@example.com', email_authoritative: 0 }), false);
  assert.equal(h.hub.ctx.helpers.isOwner({ email: 'ann@example.com' }), false);
  assert.equal(h.hub.ctx.helpers.isOwner({ email: null }), false);
  await h.hub.close();
});

// ---- Task 9: public sign-in, sliding sessions, blocks, sign-up limit, return path, account secret ----
const DAY = 86400000;
const PUBLIC = { HUB_ALLOWED_DOMAINS: '*' };
const gmail = (n = 1) => ({ sub: 'p' + n, email: `p${n}@gmail.com`, hd: undefined });
const hourTimers = () => {
  const made = [];
  return { made, deps: { setInterval: (fn, ms) => { const t = setInterval(fn, ms); made.push(ms); return t; } } };
};
const usersCount = (h) => h.hub.db.raw.prepare('SELECT COUNT(*) n FROM users').get().n;

test('a public hub asks Google for no offline access and stores no refresh token', async () => {
  const t = hourTimers();
  const h = setup(PUBLIC, undefined, t.deps);
  assert.equal(h.hub.ctx.config.workspaceCheck, false);
  for (const p of ['/auth/login', '/auth/login?consent=1']) {
    const { loc } = await startLogin(h, p);
    assert.equal(loc.searchParams.has('access_type'), false, p);
    assert.equal(loc.searchParams.has('prompt'), false, p);
    assert.equal(loc.searchParams.has('hd'), false, p);
  }
  // Google may still hand back a refresh token: it is never kept, and no consent round trip is asked for.
  const { cb, cookie } = await signIn(h, gmail(1));
  assert.equal(cb.headers.Location, '/');
  const u = h.hub.db.getUserBySub('p1');
  assert.equal(u.refresh_enc, null);
  assert.equal(u.checked_at, null);
  const row = sessionRow(h, cookie);
  assert.equal(row.expires_at - row.created_at, 30 * DAY, 'HUB_SESSION_DAYS default');
  const sess = cookiesOf(cb).find((c) => c.startsWith('__Host-tr_sess='));
  assert.match(sess, new RegExp(`Max-Age=${180 * 86400}`), 'the cookie lives as long as the cap');
  noRefresh(h);
  assert.equal((await signIn(h, gmail(2))).cb.headers.Location, '/', 'no prompt=consent retry');
  // No Google check timer, and the check itself does nothing here even with a token planted in the row.
  assert.equal(t.made.filter((ms) => ms === 3600000).length, 1, 'only the hourly cleanup');
  h.hub.db.setRefresh(u.id, 'junk');
  h.google.calls.length = 0;
  assert.deepEqual(await h.hub.ctx.googleCheck.runOnce(), { checked: 0, banned: 0, failed: 0 });
  assert.equal(h.google.calls.length, 0);
  await h.hub.close();
  const h2 = setup({ ...PUBLIC, HUB_SESSION_DAYS: '10' });
  const s2 = await signIn(h2, gmail(1));
  const r2 = sessionRow(h2, s2.cookie);
  assert.equal(r2.expires_at - r2.created_at, 10 * DAY);
  await h2.hub.close();
});

test('a domain-restricted hub still asks for offline access and runs the check', async () => {
  const t = hourTimers();
  const h = setup({}, undefined, t.deps);
  assert.equal(h.hub.ctx.config.workspaceCheck, true);
  const { loc } = await startLogin(h);
  assert.equal(loc.searchParams.get('access_type'), 'offline');
  assert.equal(loc.searchParams.get('prompt'), 'select_account');
  const { cookie } = await signIn(h);
  const u = h.hub.db.getUserBySub('s1');
  assert.ok(u.refresh_enc);
  assert.equal(sessionRow(h, cookie).expires_at - NOW, 7 * DAY);
  assert.equal(t.made.filter((ms) => ms === 3600000).length, 2, 'cleanup and the Google check');
  h.clock.t += 25 * 3600 * 1000;
  h.google.calls.length = 0;
  assert.equal((await h.hub.ctx.googleCheck.runOnce()).checked, 1);
  assert.ok(h.google.calls.some((c) => c.params && c.params.grant_type === 'refresh_token'));
  await h.hub.close();
});

test('a session unused for 30 days is gone; used daily it lasts until day 180, not longer', async () => {
  const h = setup(PUBLIC);
  const idle = await signIn(h, gmail(1));
  const daily = await signIn(h, gmail(2));
  const cfg = (c) => call(h.hub, 'GET', '/api/config', { cookie: c });
  h.clock.t = NOW + 30 * DAY - 1;
  assert.equal((await cfg(idle.cookie)).status, 200, 'one ms before 30 idle days');
  h.clock.t = NOW + 60 * DAY - 2;
  assert.equal((await cfg(idle.cookie)).status, 200, 'the use above slid it 30 days on');
  h.clock.t = NOW + 90 * DAY - 2;
  assert.equal((await cfg(idle.cookie)).status, 401, 'unused for 30 days');
  assert.equal(sessionRow(h, idle.cookie), undefined);
  for (let day = 1; day < 180; day++) {
    h.clock.t = NOW + day * DAY;
    assert.equal((await cfg(daily.cookie)).status, 200, 'day ' + day);
    if (day % 40 === 0) h.hub.ctx.touch.flush(true); // the DB path, not only the RAM one
  }
  h.hub.ctx.touch.flush(true);
  const row = sessionRow(h, daily.cookie);
  assert.equal(row.expires_at, NOW + 180 * DAY, 'the cap, not last use + 30 days');
  h.clock.t = NOW + 180 * DAY;
  assert.equal((await cfg(daily.cookie)).status, 401, 'day 180');
  await h.hub.close();
});

test('a banned account is refused at the callback and loses its live session on the next request', async () => {
  const h = setup(PUBLIC);
  const { cookie } = await signIn(h, gmail(1));
  // A mark alone (the sessions are still there): the next request ends the session.
  h.hub.db.setMark(h.hub.ctx.members.subHash('p1'), 'banned', { reason: 'abuse', at: NOW });
  assert.ok(sessionRow(h, cookie));
  const r = await call(h.hub, 'GET', '/api/config', { cookie });
  assert.equal(r.status, 401);
  assert.equal(sessionRow(h, cookie), undefined, 'session deleted');
  const again = await signIn(h, gmail(1));
  assert.equal(again.cb.status, 403);
  assert.equal(again.cookie, null);
  assert.match(again.cb.headers['Content-Type'], /^text\/html/);
  assert.match(again.cb.text, /blocked/i);
  assert.equal(again.cb.headers['Cache-Control'], 'no-store');
  await h.hub.close();
});

test('an account deleted yesterday cannot sign up again; after 7 days it can', async () => {
  const h = setup(PUBLIC);
  await signIn(h, gmail(1));
  const id = h.hub.db.getUserBySub('p1').id;
  assert.equal(h.hub.ctx.members.removeAccount(id, { why: 'self' }), true);
  h.clock.t = NOW + DAY;
  const r = await signIn(h, gmail(1));
  assert.equal(r.cb.status, 403);
  assert.equal(r.cookie, null);
  assert.match(r.cb.headers['Content-Type'], /^text\/html/);
  assert.match(r.cb.text, /sign up again after/i);
  assert.ok(r.cb.text.includes(formatDate('en', NOW + 7 * DAY)), 'shows the date');
  assert.equal(h.hub.db.getUserBySub('p1'), undefined);
  h.clock.t = NOW + 7 * DAY;
  const ok = await signIn(h, gmail(1));
  assert.equal(ok.cb.status, 302);
  assert.ok(ok.cookie);
  assert.notEqual(h.hub.db.getUserBySub('p1').id, id, 'a new account');
  await h.hub.close();
});

test('the 6th new account from one IP in a day is refused; existing accounts still sign in', async () => {
  const h = setup(PUBLIC);
  for (let n = 1; n <= 5; n++) assert.equal((await signIn(h, gmail(n))).cb.status, 302, 'account ' + n);
  const sixth = await signIn(h, gmail(6));
  assert.equal(sixth.cb.status, 429);
  assert.equal(sixth.cookie, null);
  assert.match(sixth.cb.headers['Content-Type'], /^text\/html/);
  assert.match(sixth.cb.text, /tomorrow/i);
  assert.equal(usersCount(h), 5);
  assert.equal((await signIn(h, gmail(1))).cb.status, 302, 'an existing account is not a sign-up');
  assert.equal((await signIn(h, gmail(6), { ip: '5.6.7.8' })).cb.status, 302, 'another IP');
  h.clock.t = NOW + DAY;
  assert.equal((await signIn(h, gmail(7))).cb.status, 302, 'the next day');
  await h.hub.close();
});

test('the sign-up limit is 5 in any 24 h, counted in the database, and survives a restart', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-auth-'));
  const env = { ...PUBLIC, HUB_DB: path.join(dir, 'hub.sqlite') };
  try {
    let h = setup(env);
    for (let n = 1; n <= 5; n++) {
      h.clock.t = NOW + (n - 1) * 3600000; // one an hour: the last one at NOW + 4 h
      assert.equal((await signIn(h, gmail(n))).cb.status, 302, 'account ' + n);
    }
    h.clock.t = NOW + 9 * 3600000; // a token bucket would have refilled by now
    assert.equal((await signIn(h, gmail(6))).cb.status, 429, '5 h after the 5th');
    await h.hub.close();
    h = setup(env);
    h.clock.t = NOW + 10 * 3600000;
    assert.equal((await signIn(h, gmail(6))).cb.status, 429, 'after a restart');
    h.clock.t = NOW + DAY; // the first one is 24 h old: one place is free again
    assert.equal((await signIn(h, gmail(6))).cb.status, 302, 'a day after the first');
    assert.equal((await signIn(h, gmail(7))).cb.status, 429, 'but only one');
    await h.hub.close();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('tr_next accepts /i/<id> and nothing else (//evil, /i/../me, https://x)', async () => {
  const h = setup(PUBLIC);
  const id = 'abcdefghijklmn23';
  const out = await call(h.hub, 'GET', '/i/' + id);
  assert.equal(out.status, 302);
  const next = cookiesOf(out).map(pair).find((c) => c.startsWith('__Host-tr_next='));
  assert.ok(next && !next.endsWith('='));
  const ok = await signIn(h, gmail(1), { cookie: next });
  assert.equal(ok.cb.headers.Location, '/i/' + id);
  assert.ok(cookiesOf(ok.cb).some((c) => /^__Host-tr_next=;/.test(c) && /Max-Age=0/.test(c)), 'spent');
  const bad = ['//evil.example', '/i/../me', 'https://x.example', '/i/ABCDEFGHIJKLMN23', '/i/' + id + '/x', '/me',
    '/i/' + id + '?a=1', '\\\\evil.example', '/i/abcdefghijklmn2'];
  for (const v of bad) {
    assert.match(h.hub.ctx.helpers.nextCookie(v), /^__Host-tr_next=; .*Max-Age=0/, 'never set: ' + v);
    const r = await signIn(h, gmail(1), { cookie: '__Host-tr_next=' + encodeURIComponent(v) });
    assert.equal(r.cb.headers.Location, '/', v);
  }
  await h.hub.close();
});

test('a signed-out GET /device comes back to /device after sign-in, never with a query', async () => {
  const h = setup(PUBLIC);
  for (const p of ['/device', '/device?code=ABCD-EFGH']) {
    const out = await call(h.hub, 'GET', p);
    assert.equal(out.status, 302);
    assert.equal(out.headers.Location, '/auth/login');
    const next = cookiesOf(out).map(pair).find((c) => c.startsWith('__Host-tr_next='));
    assert.equal(next, '__Host-tr_next=' + encodeURIComponent('/device'), p);
    assert.ok(!cookiesOf(out).some((c) => /tr_pair/.test(c)));
    const ok = await signIn(h, gmail(1), { cookie: next });
    assert.equal(ok.cb.headers.Location, '/device');
  }
  for (const v of ['/device?code=ABCD-EFGH', '/devicex', '/device/', '//device', '/device/approve']) {
    assert.match(h.hub.ctx.helpers.nextCookie(v), /^__Host-tr_next=; .*Max-Age=0/, 'never set: ' + v);
    const r = await signIn(h, gmail(1), { cookie: '__Host-tr_next=' + encodeURIComponent(v) });
    assert.equal(r.cb.headers.Location, '/', v);
  }
  const old = await signIn(h, gmail(1), { cookie: '__Host-tr_pair=ABCD-EFGH' });
  assert.equal(old.cb.headers.Location, '/', 'the old pairing cookie is not read');
  await h.hub.close();
});

const fastStreams = { streamTimers: { setInterval: (fn, ms) => setInterval(fn, Math.max(1, ms / 50)), clearInterval } };

test('logout closes that session’s streams within one ping', async () => {
  const h = await startDevHub({ env: PUBLIC, deps: { ...fastStreams, pingMs: 25_000 } });
  try {
    const a = await devLogin(h.url, 'an@example.com');
    const b = await devLogin(h.url, 'bo@example.com');
    const sa1 = await openStream(h.url, a.cookie);
    const sa2 = await openStream(h.url, a.cookie);
    const sb = await openStream(h.url, b.cookie);
    await Promise.all([sa1, sa2, sb].map((s) => s.until((e) => e.event === 'world')));
    const out = await fetch(h.url + '/auth/logout', {
      method: 'POST', headers: { cookie: a.cookie, origin: h.url, 'x-csrf-token': a.csrf },
    });
    assert.equal(out.status, 200);
    const t0 = Date.now();
    await Promise.all([sa1.done, sa2.done]);
    assert.ok(Date.now() - t0 < 500, 'within one ping (500 ms here)');
    await sb.until((e) => e.event === 'ping');
    assert.ok(!sb.events.some((e) => e.event === 'restarting'), 'another session keeps its stream');
    // A session deleted behind the hub's back (no end event) is caught by the next ping.
    const sb2Done = sb.done;
    h.hub.db.deleteSession(sha256hex(b.cookie.split('=')[1]));
    await sb2Done;
    sb.close();
  } finally { await h.close(); }
});

test('the account secret is sealed, differs per user and opens with the sub as AAD', async () => {
  const h = setup(PUBLIC);
  await signIn(h, gmail(1));
  await signIn(h, gmail(2));
  const key = h.hub.ctx.config.secretKey;
  const enc = (sub) => Buffer.from(h.hub.db.getUserBySub(sub).account_secret_enc).toString('utf8');
  const a = open(key, enc('p1'), 'acct:p1');
  const b = open(key, enc('p2'), 'acct:p2');
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.match(b, /^[0-9a-f]{64}$/);
  assert.notEqual(a, b);
  assert.ok(!enc('p1').includes(a), 'not stored in clear');
  assert.throws(() => open(key, enc('p1'), 'acct:p2'));
  assert.throws(() => open(key, enc('p1'), 'user:' + h.hub.db.getUserBySub('p1').id));
  // A returning user keeps the same secret.
  await signIn(h, gmail(1));
  assert.equal(open(key, enc('p1'), 'acct:p1'), a);
  await h.hub.close();
});

test('requireSession adds user.subHash', async () => {
  const h = setup(PUBLIC);
  const { cookie } = await signIn(h, gmail(1));
  const s = h.hub.ctx.helpers.requireSession({ headers: { cookie } });
  assert.equal(s.user.subHash, h.hub.ctx.members.subHash('p1'));
  await h.hub.close();
});

test('a returning user’s email is updated at each login and ownership follows it', async () => {
  const h = setup(PUBLIC);
  const role = async (c) => JSON.parse((await call(h.hub, 'GET', '/api/config', { cookie: c })).text).me.role;
  const a = await signIn(h, { sub: 'p1', email: 'old@gmail.com', hd: undefined });
  assert.equal(await role(a.cookie), 'member');
  const b = await signIn(h, { sub: 'p1', email: 'Boss@Example.com', hd: 'example.com' });
  assert.equal(h.hub.db.getUserBySub('p1').email, 'boss@example.com');
  assert.equal(await role(b.cookie), 'owner');
  await h.hub.close();
});

// Review M2: owner rights follow HUB_OWNER_EMAILS only for an email Google vouches for (@gmail.com or hd = domain).
// Otherwise whoever later controls that address (an expired domain, a consumer account's changed email) is admin.
test('an owner email that Google does not vouch for grants nothing', async () => {
  const h = setup({ ...PUBLIC, HUB_OWNER_EMAILS: 'boss@example.com,chief@gmail.com' });
  const role = async (c) => JSON.parse((await call(h.hub, 'GET', '/api/config', { cookie: c })).text).me.role;
  const admin = async (c) => (await call(h.hub, 'GET', '/api/v1/admin/islands', { cookie: c })).status;
  // a consumer Google account whose address is boss@example.com (no hd): a member
  const fake = await signIn(h, { sub: 'p1', email: 'boss@example.com', hd: undefined });
  assert.equal(h.hub.db.getUserBySub('p1').email_authoritative, 0);
  assert.equal(await role(fake.cookie), 'member');
  assert.equal(await admin(fake.cookie), 403);
  // the same account once Google says boss@example.com is a Workspace address of example.com: the owner
  const real = await signIn(h, { sub: 'p1', email: 'boss@example.com', hd: 'example.com' });
  assert.equal(h.hub.db.getUserBySub('p1').email_authoritative, 1);
  assert.equal(await role(real.cookie), 'owner');
  assert.equal(await admin(real.cookie), 200);
  // ... and back: the flag is the last sign-in's, read on every request (the old session loses it too)
  await signIn(h, { sub: 'p1', email: 'boss@example.com', hd: undefined });
  assert.equal(await role(real.cookie), 'member');
  // a new account with a Gmail address is vouched for without hd
  const g = await signIn(h, { sub: 'p2', email: 'chief@gmail.com', hd: undefined });
  assert.equal(await role(g.cookie), 'owner');
  await h.hub.close();
});

test('leaving a domain-restricted hub revokes the Google refresh token, best effort', async () => {
  const h = setup();
  await signIn(h);
  const u = h.hub.db.getUserBySub('s1');
  h.google.calls.length = 0;
  assert.equal(h.hub.ctx.removeAccount(u.id, { why: 'self' }), true);
  await new Promise((r) => setImmediate(r));
  const revokes = h.google.calls.filter((c) => c.url === 'https://oauth2.googleapis.com/revoke');
  assert.equal(revokes.length, 1);
  assert.match(revokes[0].params.token, /^rt-/);
  // Google down: the account still goes.
  await signIn(h, { sub: 's2', email: 'b@example.com' });
  h.hub.ctx.deps.fetch = async () => { throw new Error('offline'); };
  assert.equal(h.hub.ctx.removeAccount(h.hub.db.getUserBySub('s2').id, { why: 'self' }), true);
  assert.equal(h.hub.db.getUserBySub('s2'), undefined);
  await h.hub.close();
});

test('POST /me/delete goes through the revoking removal', async () => {
  const h = setup();
  const { cookie } = await signIn(h);
  const csrf = JSON.parse((await call(h.hub, 'GET', '/api/config', { cookie })).text).csrf;
  h.google.calls.length = 0;
  const islandName = h.hub.db.getIslandByUser(h.hub.db.getUserBySub('s1').id).name;
  const req = { method: 'POST', url: '/me/delete', headers: {
    cookie, origin: 'https://terrarium.example.com', 'content-type': 'application/x-www-form-urlencoded' },
  socket: { remoteAddress: '1.2.3.4' } };
  const { Readable, Writable } = require('node:stream');
  const r = await new Promise((resolve) => {
    const body = Buffer.from('csrf=' + encodeURIComponent(csrf) + '&confirm=' + encodeURIComponent(islandName));
    const rq = Object.assign(new Readable({ read() { this.push(body); this.push(null); } }), req);
    const res = new Writable({ write(c, e, cb) { cb(); } });
    res.headersSent = false;
    res.setHeader = () => {};
    res.writeHead = (s) => { res.statusCode = s; res.headersSent = true; };
    const done = res.end.bind(res);
    res.end = () => done();
    res.on('finish', () => resolve(res.statusCode));
    h.hub.server.emit('request', rq, res);
  });
  assert.equal(r, 302, 'on to the goodbye page (post-redirect-get)');
  await new Promise((x) => setImmediate(x));
  assert.equal(h.hub.db.getUserBySub('s1'), undefined);
  assert.equal(h.google.calls.filter((c) => c.url === 'https://oauth2.googleapis.com/revoke').length, 1);
  await h.hub.close();
});

// ---- the domain-restricted hub's 24 h rule for devices of users without a refresh token ----
test('device of a user without refresh token gets 403 login_required after 24 h', async () => {
  const h = await startDevHub();
  try {
    assert.equal(h.config.workspaceCheck, true);
    const pkt = { v: 1, seq: 0, agents: [] };
    const login = await devLogin(h.url, 'an@example.com', 'An');
    const dev = await pairDevice(h.url, login, 'Laptop');
    assert.equal((await sendAgents(h.url, dev.token, pkt)).status, 200);
    h.clock.advance(24 * 3600 * 1000);
    assert.equal((await sendAgents(h.url, dev.token, pkt)).status, 200, 'exactly 24 h is still fine');
    h.clock.advance(1);
    const late = await sendAgents(h.url, dev.token, pkt);
    assert.equal(late.status, 403);
    assert.equal(late.body.error.code, 'login_required');
    assert.equal(typeof late.body.error.message, 'string');
    // a fresh login brings it back at once
    await devLogin(h.url, 'an@example.com', 'An');
    assert.equal((await sendAgents(h.url, dev.token, pkt)).status, 200);
    // a revoked device is still a plain 401, even when stale
    h.clock.advance(25 * 3600 * 1000);
    h.hub.ctx.members.revokeDevice(dev.deviceId, dev.islandId);
    assert.equal((await sendAgents(h.url, dev.token, pkt)).status, 401);
  } finally { await h.close(); }
});

test('a user with a refresh token never gets login_required', async () => {
  const google = makeGoogle({ now: () => NOW });
  const h = await startDevHub({ google });
  try {
    const login = await googleLogin(h.url, google, 'an@example.com', { name: 'An' });
    const dev = await pairDevice(h.url, login, 'Laptop');
    h.clock.advance(30 * DAY);
    assert.equal((await sendAgents(h.url, dev.token, { v: 1, seq: 0, agents: [] })).status, 200);
  } finally { await h.close(); }
});

test('a public hub never asks a device to sign in again', async () => {
  const h = await startDevHub({ env: PUBLIC });
  try {
    const login = await devLogin(h.url, 'an@gmail.com', 'An');
    const dev = await pairDevice(h.url, login, 'Laptop');
    h.clock.advance(50 * DAY);
    assert.equal((await sendAgents(h.url, dev.token, { v: 1, seq: 0, agents: [] })).status, 200);
  } finally { await h.close(); }
});
