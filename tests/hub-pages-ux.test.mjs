// Browser QA fixes on the server pages (QA report H-01 … H-30, P-02 … P-15): sign-out, post-redirect-get with a
// one-shot notice, confirm pages, times, the machine list and the admin page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { startDevHub, devLogin, pairDevice, pairDeviceNamed, postJson, sendAgents } from './hub-helpers.mjs';

const require = createRequire(import.meta.url);
const { t, formatDate, relTime } = require('../hub/strings.js');
const { escapeHtml } = require('../hub/pages.js');

// A browser form POST (no redirect following) -> Response.
const form = (h, login, p, fields = {}, headers = {}) => fetch(h.url + p, {
  method: 'POST', redirect: 'manual',
  headers: { cookie: login.cookie, origin: h.url, 'content-type': 'application/x-www-form-urlencoded', ...headers },
  body: new URLSearchParams({ csrf: login.csrf, ...fields }),
});
// The flash cookie a redirect set ("tr_flash=…"), or null.
const flashOf = (r) => r.headers.getSetCookie().map((c) => c.split(';')[0]).find((c) => /^tr_flash=./.test(c)) || null;
// GET a page as that browser, with the flash cookie it was handed.
const page = (h, p, cookies = [], headers = {}) =>
  fetch(h.url + p, { redirect: 'manual', headers: { cookie: cookies.filter(Boolean).join('; '), ...headers } });
const has = (body, lang, key, params) => body.includes(escapeHtml(t(lang, key, params)));

test('H-01: sign out from /me lands on the welcome page, which says you are signed out', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const out = await form(h, an, '/auth/logout');
    assert.equal(out.status, 302);
    assert.equal(out.headers.get('location'), '/', 'never on to /auth/login (form-action CSP blocks Google)');
    const flash = flashOf(out);
    assert.ok(flash, 'a one-shot notice');
    const sessGone = out.headers.getSetCookie().some((c) => /^tr_sess=;/.test(c) && /Max-Age=0/.test(c));
    assert.ok(sessGone, 'the session cookie is cleared');
    const home = await page(h, '/', [an.cookie, flash]);
    assert.equal(home.status, 200);
    const body = await home.text();
    assert.ok(has(body, 'en', 'welcome.signedOut'), 'the signed-out notice');
    assert.ok(body.includes('href="/auth/login"'), 'and the way back in');
    assert.ok(home.headers.getSetCookie().some((c) => /^tr_flash=;/.test(c)), 'the notice is shown once');
    // Without the cookie the welcome page has no notice.
    assert.ok(!has(await (await page(h, '/')).text(), 'en', 'welcome.signedOut'));
    // A forged flash with an unknown key shows nothing and does not break the page.
    const forged = 'tr_flash=' + Buffer.from(JSON.stringify({ k: '<script>' })).toString('base64url');
    const f = await page(h, '/', [forged]);
    assert.equal(f.status, 200);
    assert.ok(!(await f.text()).includes('<script>'));
  } finally { await h.close(); }
});

// Follows one redirect the way a browser does: the GET carries the session and the flash cookie it was handed.
async function follow(h, login, r, headers = {}) {
  assert.equal(r.status, 302, 'a form answers with a redirect (post-redirect-get)');
  const to = r.headers.get('location');
  const g = await page(h, to, [login.cookie, flashOf(r)], headers);
  const body = await g.text();
  return { to, status: g.status, body, cleared: g.headers.getSetCookie().some((c) => /^tr_flash=;/.test(c)) };
}

test('H-20/H-21: every /me form redirects back with a notice; a refused value comes back on the GET, not the POST', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const a = await pairDevice(h.url, an, 'May A');
    let p = await follow(h, an, await form(h, an, '/me/island', { name: 'Sunny Cove', color: '#e76f51' }));
    assert.equal(p.to, '/me');
    assert.equal(p.status, 200);
    assert.ok(has(p.body, 'en', 'me.done.saved'), 'Saved');
    assert.ok(p.cleared, 'shown once');
    p = await follow(h, an, await form(h, an, '/me/private', { on: '1' }));
    assert.ok(has(p.body, 'en', 'me.done.privateOn'));
    p = await follow(h, an, await form(h, an, '/me/private', { on: '0' }));
    assert.ok(has(p.body, 'en', 'me.done.privateOff'));
    p = await follow(h, an, await form(h, an, '/me/devices/rename', { device_id: a.deviceId, name: 'Desk' }));
    assert.ok(has(p.body, 'en', 'me.done.deviceRenamed'));
    // A refused island name: the message and the typed value (escaped) on the GET page.
    p = await follow(h, an, await form(h, an, '/me/island', { name: '<b>' }));
    assert.equal(p.to, '/me');
    assert.ok(has(p.body, 'en', 'me.error.name.bad_chars'));
    assert.ok(p.body.includes('value="&lt;b&gt;"') && !p.body.includes('<b>'));
    // A refused machine name names the machine error and leaves the island field alone.
    p = await follow(h, an, await form(h, an, '/me/devices/rename', { device_id: a.deviceId, name: 'y'.repeat(33) }));
    assert.ok(has(p.body, 'en', 'me.error.device.too_long'));
    assert.ok(p.body.includes('value="Sunny Cove" maxlength="24"'));
    // The flash cookie never carries the island name in a URL, and a reload shows the plain page.
    const again = await (await page(h, '/me', [an.cookie])).text();
    assert.ok(!has(again, 'en', 'me.error.device.too_long') && !has(again, 'en', 'me.done.saved'));
    // The delete confirm: a wrong name goes back to the confirm step with its message.
    p = await follow(h, an, await form(h, an, '/me/delete', { confirm: 'nope' }));
    assert.equal(p.to, '/me/delete');
    assert.ok(has(p.body, 'en', 'me.error.confirm_mismatch'));
    // CSRF and Origin stay exactly as strict.
    assert.equal((await form(h, an, '/me/private', { on: '1', csrf: 'bad' })).status, 403);
    assert.equal((await form(h, an, '/me/private', { on: '1' }, { origin: 'http://evil.example' })).status, 403);
  } finally { await h.close(); }
});

test('H-21: /device answers its forms with a redirect: errors back to /device, approve and deny to /me', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const dev = (fields) => form(h, an, '/device/' + fields.action, fields);
    let p = await follow(h, an, await dev({ action: 'lookup', user_code: 'BBBB-CCCC' }));
    assert.equal(p.to, '/device');
    assert.ok(has(p.body, 'en', 'device.error.wrongCode'));
    assert.ok(p.body.includes('action="/device/lookup"'), 'the code form again');
    const start = async () => (await postJson(h.url, '/api/v1/device/start', { os: 'linux', connector: '1.0.0' })).json();
    const s1 = await start();
    p = await follow(h, an, await dev({ action: 'approve', user_code: s1.user_code }));
    assert.equal(p.to, '/me');
    assert.ok(has(p.body, 'en', 'device.approved', { name: 'Linux 1' }));
    const s2 = await start();
    p = await follow(h, an, await dev({ action: 'deny', user_code: s2.user_code }));
    assert.equal(p.to, '/me');
    assert.ok(has(p.body, 'en', 'device.denied'));
    // The lookup itself changes nothing: it still shows the approval step in place.
    const s3 = await start();
    const look = await dev({ action: 'lookup', user_code: s3.user_code });
    assert.equal(look.status, 200);
    assert.ok((await look.text()).includes('action="/device/approve"'));
  } finally { await h.close(); }
});

test('H-21: the device limit and the waitlist come back on GET /device', async () => {
  const h = await startDevHub({ env: { HUB_MAX_ISLANDS: '1' } });
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    for (let i = 0; i < 5; i++) await pairDevice(h.url, an, 'M' + i);
    const s = await (await postJson(h.url, '/api/v1/device/start', { os: 'linux', connector: '1.0.0' })).json();
    let p = await follow(h, an, await form(h, an, '/device/approve', { user_code: s.user_code }));
    assert.equal(p.to, '/device');
    assert.ok(has(p.body, 'en', 'device.limit', { n: 5 }));
    const bo = await devLogin(h.url, 'bo@example.com', 'Bo');
    p = await follow(h, bo, await form(h, bo, '/device/approve', { user_code: s.user_code }));
    assert.ok(has(p.body, 'en', 'device.error.waitlist'));
  } finally { await h.close(); }
});

test('H-15d/H-15e: /admin forms redirect back with a notice and keep the search', async () => {
  const h = await startDevHub();
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const bob = await devLogin(h.url, 'bob@example.com', 'Bob');
    const act = (fields) => form(h, boss, '/admin/act', fields);
    let p = await follow(h, boss, await act({ do: 'hide', id: bob.islandId, reason: 'sign', q: 'bob' }));
    assert.equal(p.to, '/admin?q=bob', 'the search stays');
    assert.ok(has(p.body, 'en', 'admin.done.hide'));
    assert.ok(p.body.includes('value="bob"'), 'the search box keeps its text');
    p = await follow(h, boss, await act({ do: 'unhide', id: bob.islandId }));
    assert.equal(p.to, '/admin');
    assert.ok(has(p.body, 'en', 'admin.done.unhide'));
    // A refused action: back with the message, the search kept, nothing changed.
    p = await follow(h, boss, await act({ do: 'hide', id: bob.islandId, reason: '', q: 'b&o b' }));
    assert.equal(p.to, '/admin?q=b%26o%20b');
    assert.ok(has(p.body, 'en', 'admin.error.invalid'));
    assert.equal(h.hub.db.getIsland(bob.islandId).hidden_at, null);
    // Still a 403 for a bad csrf field, a foreign origin or a member.
    assert.equal((await act({ do: 'unhide', id: bob.islandId, csrf: 'x' })).status, 403);
    assert.equal((await form(h, boss, '/admin/act', { do: 'unhide', id: bob.islandId }, { origin: 'http://evil.example' })).status, 403);
    assert.equal((await form(h, bob, '/admin/act', { do: 'unhide', id: bob.islandId })).status, 403);
  } finally { await h.close(); }
});

test('H-27: after deleting the account the goodbye page says when to sign up again and offers no sign-in', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const name = h.hub.db.getIsland(an.islandId).name;
    const r = await form(h, an, '/me/delete', { confirm: name });
    assert.equal(r.status, 302, 'post-redirect-get');
    assert.equal(r.headers.get('location'), '/me/left');
    assert.ok(r.headers.getSetCookie().some((c) => /^tr_sess=;/.test(c) && /Max-Age=0/.test(c)), 'signed out');
    const g = await page(h, '/me/left', [flashOf(r)], { 'accept-language': 'vi' });
    assert.equal(g.status, 200);
    const body = await g.text();
    const until = formatDate('vi', h.clock.t + 7 * 24 * 3600 * 1000);
    assert.ok(has(body, 'vi', 'me.left', { date: until }), 'the date of the end of the wait');
    assert.ok(!body.includes('href="/auth/login"'), 'no sign-in that would be refused');
    assert.ok(body.includes('href="/"') && has(body, 'vi', 'me.toStart'));
    // Without the notice (a reload, a bookmark) the page is the start page.
    const again = await page(h, '/me/left');
    assert.equal(again.status, 302);
    assert.equal(again.headers.get('location'), '/');
  } finally { await h.close(); }
});

test('H-13/P-09: relTime reads "just now", minutes, hours, days, then a date, in each language', () => {
  const now = Date.UTC(2026, 11, 6, 5, 45);
  const MIN = 60_000;
  assert.equal(relTime('en', now - 20_000, now), t('en', 'page.justNow'));
  assert.equal(relTime('en', now + 5000, now), t('en', 'page.justNow'), 'a clock a little ahead reads as now');
  assert.equal(relTime('en', now - 3 * MIN, now), '3 minutes ago');
  assert.equal(relTime('en', now - 1 * MIN - 59_000, now), '1 minute ago');
  assert.equal(relTime('vi', now - 2 * 60 * MIN, now), '2 giờ trước');
  assert.equal(relTime('en', now - 30 * 60 * MIN, now), 'yesterday');
  assert.equal(relTime('es', now - 3 * 24 * 60 * MIN, now), 'hace 3 días');
  assert.equal(relTime('en', now - 40 * 24 * 60 * MIN, now), formatDate('en', now - 40 * 24 * 60 * MIN));
  // the future: rounded up, so "in 5 hours" is never too early
  assert.equal(relTime('en', now + 4 * 60 * MIN + 1, now), 'in 5 hours');
  assert.equal(relTime('en', now + 42 * MIN, now), 'in 42 minutes');
  assert.equal(relTime('vi', now + 42 * MIN, now), 'sau 42 phút nữa');
  for (const lang of ['vi', 'en', 'ja', 'ko', 'zh', 'es', 'th']) assert.ok(relTime(lang, now - 3 * MIN, now).trim(), lang);
});

test('H-05: the 4th rename of the day says when to try again; /me says it before the try', async () => {
  const h = await startDevHub();
  try {
    h.clock.t = Date.UTC(2026, 11, 6, 19, 30); // 4 h 30 min before the next UTC day
    const an = await devLogin(h.url, 'an@example.com', 'An');
    for (const n of ['Cove One', 'Cove Two', 'Cove Three']) {
      assert.equal((await form(h, an, '/me/island', { name: n })).status, 302);
    }
    const p = await follow(h, an, await form(h, an, '/me/island', { name: 'Cove Four' }));
    const at = Date.UTC(2026, 11, 7);
    const msg = t('en', 'me.error.rate_limited', { wait: 'in 5 hours', time: formatDate('en', at, { time: true }) });
    assert.ok(p.body.includes(escapeHtml(msg)), msg);
    const vi = await (await page(h, '/me', [an.cookie], { 'accept-language': 'vi' })).text();
    assert.ok(has(vi, 'vi', 'me.renamesNone', { wait: 'sau 5 giờ nữa' }), 'the renames line says when');
  } finally { await h.close(); }
});

test('H-13: /me and /admin show relative times with the exact UTC time on hover', async () => {
  const h = await startDevHub();
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const an = await devLogin(h.url, 'an@example.com', 'An');
    await pairDevice(h.url, an, 'Desk');
    h.clock.advance(3 * 60_000);
    const me = await (await page(h, '/me', [an.cookie])).text();
    const paired = h.clock.t - 3 * 60_000;
    assert.ok(me.includes(`<time datetime="${new Date(paired).toISOString()}" title="${escapeHtml(formatDate('en', paired, { time: true }))}">3 minutes ago</time>`));
    const adm = await (await page(h, '/admin', [boss.cookie])).text();
    assert.ok(adm.includes('>3 minutes ago</time>'), 'island created / audit times');
  } finally { await h.close(); }
});

test('H-28: a fresh pairing code was asked "just now"; /me without machines says how to pair one', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    let me = await (await page(h, '/me', [an.cookie])).text();
    assert.ok(has(me, 'en', 'me.noMachines') && has(me, 'en', 'me.noMachinesHow'));
    // review M-5: the world guide's pinned command (web/world-list.js CONNECT_PKG), one version from package.json
    const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    const cmd = `npx ${pkg.name}@${pkg.version} connect --hub ${h.url}`;
    assert.ok(me.includes(`<code>${cmd}</code>`), 'the command to run');
    assert.ok(!me.includes('terrarium join'));
    const web = fs.readFileSync(new URL('../web/world-list.js', import.meta.url), 'utf8');
    assert.match(web, new RegExp(`CONNECT_PKG = '${pkg.name}@${pkg.version}'`), 'the world guide pins the same');
    assert.match(web, /'npx ' \+ CONNECT_PKG \+ ' connect --hub ' \+ origin/);
    const s = await (await postJson(h.url, '/api/v1/device/start', { os: 'linux', connector: '1.0.0' })).json();
    const look = await (await form(h, an, '/device/lookup', { user_code: s.user_code })).text();
    assert.ok(has(look, 'en', 'device.agoNow'));
    assert.ok(!look.includes('0 minutes ago'));
    // Every machine revoked: the page says so, not "No machines yet".
    const d = await pairDevice(h.url, an, 'Desk');
    assert.equal((await sendAgents(h.url, d.token, { v: 1, seq: 1, agents: [] })).status, 200);
    await form(h, an, '/me/devices/revoke', { device_id: d.deviceId });
    me = await (await page(h, '/me', [an.cookie])).text();
    assert.ok(has(me, 'en', 'me.noMachinesAgain'));
    assert.ok(!has(me, 'en', 'me.noMachines'));
    assert.ok(me.includes(`<code>${cmd}</code>`));
  } finally { await h.close(); }
});

test('H-06/P-02: /me shows each machine\'s OS, a live state and when it last sent, packets not yet flushed included', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const d = await pairDevice(h.url, an, 'Desk');
    const pill = (body, state) => body.includes(`<span class="pill ${state}">${escapeHtml(t('en', `me.state.${state}`))}</span>`);
    let me = await (await page(h, '/me', [an.cookie])).text();
    assert.ok(pill(me, 'waiting'), 'paired, nothing sent yet');
    assert.ok(me.includes(escapeHtml(t('en', 'device.os.macos'))), 'the OS');
    assert.ok(me.includes('1.0.0'), 'the connector version');
    assert.ok(!has(me, 'en', 'me.neverSent'), 'the waiting pill says it already (QA Q-08)');
    h.clock.advance(20_000);
    assert.equal((await sendAgents(h.url, d.token, { v: 1, seq: 1, agents: [] })).status, 200);
    h.clock.advance(30_000);
    // The touch batch has not been written yet (60 s flush, 10 min gap): the page still knows.
    assert.equal(h.hub.db.listDevices(an.islandId)[0].last_used_at, null);
    me = await (await page(h, '/me', [an.cookie])).text();
    assert.ok(pill(me, 'sending'));
    assert.ok(!has(me, 'en', 'me.neverSent'), 'not "never sent" while it sends');
    assert.ok(me.includes(`${escapeHtml(t('en', 'me.lastSent'))} <time`) && me.includes('>just now</time>'));
    const api = await (await fetch(h.url + '/api/v1/me', { headers: { cookie: an.cookie } })).json();
    assert.equal(api.devices[0].lastUsedAt, h.clock.t - 30_000, 'the API (Mine sheet) agrees');
    // Private: online but hidden from others.
    assert.equal((await form(h, an, '/me/private', { on: '1' })).status, 302);
    assert.ok(pill(await (await page(h, '/me', [an.cookie])).text(), 'private'));
    // Silent for longer than the offline window.
    h.clock.advance(5 * 60_000);
    me = await (await page(h, '/me', [an.cookie])).text();
    assert.ok(pill(me, 'offline'));
    assert.ok(me.includes('>5 minutes ago</time>'));
  } finally { await h.close(); }
});

test('H-30: at the machine limit "Pair a machine" is disabled and says why', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    for (let i = 0; i < 4; i++) await pairDevice(h.url, an, 'M' + i);
    let me = await (await page(h, '/me', [an.cookie])).text();
    assert.ok(me.includes('<a class="btn ghost sm" href="/device">'), 'room for one more');
    await pairDevice(h.url, an, 'M4');
    me = await (await page(h, '/me', [an.cookie])).text();
    assert.ok(!me.includes('href="/device"'), 'no way into a pairing that will be refused');
    assert.ok(me.includes(`<a class="btn ghost sm" role="link" aria-disabled="true">${escapeHtml(t('en', 'me.pairNew'))}</a>`));
    assert.ok(has(me, 'en', 'me.devicesFull', { n: 5 }));
  } finally { await h.close(); }
});

test('H-10/P-06: Revoke on /me opens a confirm page that names the consequence; only its POST revokes', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const bo = await devLogin(h.url, 'bo@example.com', 'Bo');
    const d = await pairDeviceNamed(h, an, 'Desk <1>');
    const me = await (await page(h, '/me', [an.cookie])).text();
    const link = `href="/me/devices/revoke?device_id=${d.deviceId}"`;
    assert.ok(me.includes(link), 'Revoke is a link to the confirm step');
    assert.ok(!me.includes('action="/me/devices/revoke"'), 'no one-click revoke form');
    const c = await page(h, `/me/devices/revoke?device_id=${d.deviceId}`, [an.cookie]);
    assert.equal(c.status, 200);
    assert.match(c.headers.get('content-security-policy'), /default-src 'none'/);
    const body = await c.text();
    assert.ok(has(body, 'en', 'me.revokeTitle', { name: 'Desk <1>' }) && !body.includes('Desk <1>'));
    assert.ok(has(body, 'en', 'me.revokeWarn'));
    assert.ok(body.includes('action="/me/devices/revoke"') && body.includes(`name="csrf" value="${an.csrf}"`));
    assert.ok(body.includes('href="/me"'), 'a way back');
    assert.equal(h.hub.db.listDevices(an.islandId).length, 1, 'opening the page changes nothing');
    // another user's machine, an unknown id, signed out: no confirm page
    const other = await page(h, `/me/devices/revoke?device_id=${d.deviceId}`, [bo.cookie]);
    assert.equal(other.status, 302);
    assert.equal(other.headers.get('location'), '/me');
    assert.equal((await page(h, '/me/devices/revoke?device_id=zz', [an.cookie])).status, 302);
    assert.equal((await page(h, `/me/devices/revoke?device_id=${d.deviceId}`)).headers.get('location'), '/auth/login');
    // the confirm form's POST: CSRF and Origin as before, then the revoke and its notice
    assert.equal((await form(h, an, '/me/devices/revoke', { device_id: d.deviceId, csrf: 'x' })).status, 403);
    const p = await follow(h, an, await form(h, an, '/me/devices/revoke', { device_id: d.deviceId }));
    assert.ok(has(p.body, 'en', 'me.done.deviceRevoked'));
    assert.equal(h.hub.db.listDevices(an.islandId).length, 0);
  } finally { await h.close(); }
});

test('H-03/P-06: admin Delete, Rename from pool and Ban open a confirm page; the action runs only from it', async () => {
  const h = await startDevHub();
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const bob = await devLogin(h.url, 'bob@example.com', 'Bob');
    const bobId = h.hub.db.getIsland(bob.islandId).user_id;
    const name = h.hub.db.getIsland(bob.islandId).name;
    const adm = await (await page(h, '/admin?q=bob', [boss.cookie])).text();
    for (const what of ['delete', 'rename']) {
      assert.ok(adm.includes(`href="/admin/confirm?do=${what}&amp;id=${bob.islandId}&amp;q=bob"`), what);
      assert.ok(!adm.includes(`name="do" value="${what}"`), `no one-click ${what}`);
    }
    assert.ok(adm.includes(`href="/admin/confirm?do=ban&amp;id=${bobId}&amp;q=bob"`));
    assert.ok(!adm.includes('name="do" value="ban"'));
    const confirm = async (what, id) => {
      const r = await page(h, `/admin/confirm?do=${what}&id=${id}&q=bob`, [boss.cookie]);
      assert.equal(r.status, 200, what);
      return r.text();
    };
    let c = await confirm('delete', bob.islandId);
    assert.ok(has(c, 'en', 'admin.confirm.deleteTitle', { name }));
    assert.ok(has(c, 'en', 'admin.confirm.delete', { email: 'bob@example.com' }));
    assert.ok(c.includes('name="do" value="delete"') && c.includes('name="q" value="bob"'));
    assert.ok(c.includes('href="/admin?q=bob"'), 'cancel goes back to the same list');
    c = await confirm('rename', bob.islandId);
    assert.ok(has(c, 'en', 'admin.confirm.renameTitle', { name }));
    c = await confirm('ban', bobId);
    assert.ok(has(c, 'en', 'admin.confirm.banTitle', { email: 'bob@example.com' }));
    assert.ok(c.includes('name="reason"') && c.includes('required'), 'a ban asks its reason here');
    assert.ok(h.hub.db.getIsland(bob.islandId), 'opening the pages changes nothing');
    // unknown target, unknown action, an admin's own island, a member: no confirm page
    const back = await page(h, '/admin/confirm?do=delete&id=' + 'a'.repeat(16), [boss.cookie]);
    assert.equal(back.status, 302);
    assert.equal(back.headers.get('location'), '/admin');
    assert.equal((await page(h, `/admin/confirm?do=hide&id=${bob.islandId}`, [boss.cookie])).status, 302);
    assert.equal((await page(h, `/admin/confirm?do=delete&id=${boss.islandId}`, [boss.cookie])).status, 302);
    assert.equal((await page(h, `/admin/confirm?do=delete&id=${bob.islandId}`, [bob.cookie])).status, 403);
    // the confirm form posts the action as before
    const p = await follow(h, boss, await form(h, boss, '/admin/act', { do: 'delete', id: bob.islandId, q: 'bob' }));
    assert.ok(has(p.body, 'en', 'admin.done.delete'));
    assert.equal(h.hub.db.getIsland(bob.islandId), undefined);
  } finally { await h.close(); }
});

test('H-15: an Admin link for owners, emails and readable details in Recent actions, table headers, fresh "seen"', async () => {
  const h = await startDevHub();
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const bob = await devLogin(h.url, 'bob@example.com', 'Bob');
    const bossMe = await (await page(h, '/me', [boss.cookie])).text();
    assert.ok(bossMe.includes(`<a class="btn ghost" href="/admin">${escapeHtml(t('en', 'me.adminLink'))}</a>`));
    assert.ok(!(await (await page(h, '/me', [bob.cookie])).text()).includes('href="/admin"'), 'members see no link');
    const from = h.hub.db.getIsland(bob.islandId).name;
    await form(h, bob, '/me/island', { name: 'Bob Bay Three' });
    await form(h, boss, '/admin/act', { do: 'hide', id: bob.islandId, reason: 'sign <x>' });
    h.clock.advance(2 * 60_000);
    const adm = await (await page(h, '/admin', [boss.cookie])).text();
    const log = adm.slice(adm.indexOf(escapeHtml(t('en', 'admin.audit'))));
    assert.ok(/<td[^>]*>boss@example\.com<\/td>/.test(log) && /<td[^>]*>bob@example\.com<\/td>/.test(log), 'actors by email');
    assert.ok(log.includes(`${escapeHtml(from)} → Bob Bay Three`), 'a rename reads from → to');
    assert.ok(!log.includes('{&quot;from&quot;'), 'no raw JSON');
    assert.ok(log.includes(escapeHtml(t('en', 'admin.action.island_renamed'))));
    assert.ok(log.includes('sign &lt;x&gt;'));
    for (const col of ['island', 'owner', 'person', 'when', 'who', 'action', 'detail']) {
      assert.ok(adm.includes(`<th scope="col">${escapeHtml(t('en', `admin.col.${col}`))}</th>`), col);
    }
    // "seen" reads the session touch not yet written (batched like last_used_at)
    h.clock.advance(60_000);
    await page(h, '/me', [bob.cookie]);
    const fresh = await (await page(h, '/admin', [boss.cookie])).text();
    const bobRow = fresh.slice(fresh.indexOf('>bob@example.com<br><span class="muted small">#'));
    assert.match(bobRow.slice(0, 400), /seen <time[^>]*>just now<\/time>/);
  } finally { await h.close(); }
});

test('H-26/P-15: a second report of the same island the same day answers "already reported", not a fake success', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const bo = await devLogin(h.url, 'bo@example.com', 'Bo');
    const report = (body) => fetch(`${h.url}/api/v1/islands/${bo.islandId}/report`, {
      method: 'POST', body: JSON.stringify(body),
      headers: { 'content-type': 'application/json', cookie: an.cookie, origin: h.url, 'x-csrf-token': an.csrf },
    });
    assert.equal((await report({ reason: 'name' })).status, 204);
    const again = await report({ reason: 'sign', note: 'and the sign' });
    assert.equal(again.status, 409);
    assert.equal((await again.json()).error.code, 'already_reported');
    assert.equal(h.hub.db.raw.prepare('SELECT COUNT(*) AS n FROM reports').get().n, 1, 'still one report');
  } finally { await h.close(); }
});

// Review M-1: a flash carries times (until, retryAt) that pages.js formats with Intl, which throws on a date out of
// range. A forged cookie with such a number reads as no number at all: the page answers as without it, never 500.
test('review M-1: a forged flash with a huge number never makes /me or /me/left answer 500', async () => {
  const { createFlash } = require('../hub/flash.js');
  const fl = createFlash();
  const read = (data) => fl.take({ headers: { cookie: fl.cookie(data).split(';')[0] } });
  for (const bad of [1e300, -1e300, 8.64e15 + 1, 2 ** 53, 1.5]) {
    assert.equal(read({ k: 'error', retryAt: bad }).retryAt, undefined, String(bad));
  }
  for (const ok of [0, 1_800_000_000_000, -5, 8.64e15]) assert.equal(read({ k: 'error', retryAt: ok }).retryAt, ok);
  const forge = (data) => 'tr_flash=' + Buffer.from(JSON.stringify(data)).toString('base64url');
  const h = await startDevHub();
  try {
    const left = await page(h, '/me/left', [forge({ k: 'account_deleted', until: 1e300 })]);
    assert.notEqual(left.status, 500);
    assert.equal(left.status, 302, 'no usable date: back to the start, as without the notice');
    const an = await devLogin(h.url, 'an@example.com', 'An');
    for (const retryAt of [1e300, 9e15]) {
      const me = await page(h, '/me', [an.cookie, forge({ k: 'error', code: 'rate_limited', retryAt })]);
      assert.equal(me.status, 200, String(retryAt));
    }
  } finally { await h.close(); }
});
