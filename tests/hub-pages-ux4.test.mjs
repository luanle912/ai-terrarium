// Browser re-check after the UI/UX waves (qa2 report): the hub's server pages. N-01 the approval warning names the
// connect command, P-10 /device says where the code comes from, N-02 an approved machine that has not connected yet,
// N-05 /admin on a phone, N-06 readable report and hide reasons, N-07 a blank ban reason stays on the confirm page,
// P-12 hiding or deleting an island closes its reports, and the hub-side polish items.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startDevHub, devLogin, postJson, postDeviceForm } from './hub-helpers.mjs';

const require = createRequire(import.meta.url);
const { t, LANGS } = require('../hub/strings.js');
const { escapeHtml, devicePage } = require('../hub/pages.js');

const form = (h, login, p, fields = {}, headers = {}) => fetch(h.url + p, {
  method: 'POST', redirect: 'manual',
  headers: { cookie: login.cookie, origin: h.url, 'content-type': 'application/x-www-form-urlencoded', ...headers },
  body: new URLSearchParams({ csrf: login.csrf, ...fields }),
});
const cookiesOf = (r) => r.headers.getSetCookie().map((c) => c.split(';')[0]);
const page = (h, p, cookies = [], headers = {}) =>
  fetch(h.url + p, { redirect: 'manual', headers: { cookie: cookies.filter(Boolean).join('; '), ...headers } });
const has = (body, lang, key, params) => body.includes(escapeHtml(t(lang, key, params)));
const json = (h, login, p, body) => fetch(h.url + p, {
  method: 'POST', headers: { 'content-type': 'application/json', cookie: login.cookie, 'x-csrf-token': login.csrf, origin: h.url },
  body: JSON.stringify(body),
});
const reportIsland = (h, login, islandId, reason = 'name') => json(h, login, `/api/v1/islands/${islandId}/report`, { reason });
const userIdOf = (h, islandId) => h.hub.db.getIsland(islandId).user_id;
const startCode = async (h, os = 'macos') =>
  (await postJson(h.url, '/api/v1/device/start', { os, connector: '2.6.0' })).json();

test('N-01: the approval warning names the connect --hub command, not "join", in every language', async () => {
  for (const lang of LANGS) {
    const warn = t(lang, 'device.warn');
    assert.match(warn, /connect --hub/, lang);
    assert.doesNotMatch(warn, /"join"|「join」/, lang); // the old command; the local app's "Join the world" button stays
  }
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const start = await startCode(h);
    const r = await postDeviceForm(h.url, an, { user_code: start.user_code, action: 'lookup' }, { 'accept-language': 'vi' });
    assert.equal(r.status, 200);
    assert.ok(has(await r.text(), 'vi', 'device.warn'));
  } finally { await h.close(); }
});

test('P-10: /device says the connector prints the code, with the command that runs it', async () => {
  const PKG = require('../package.json');
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    for (const lang of ['en', 'vi', 'th']) {
      const body = await (await page(h, '/device', [an.cookie], { 'accept-language': lang })).text();
      assert.ok(has(body, lang, 'device.formHint'), lang);
      assert.ok(body.includes(`npx ${PKG.name}@${PKG.version} connect --hub ${h.url}`), lang);
    }
    for (const lang of LANGS) assert.match(t(lang, 'device.formHint'), /connector|bộ kết nối|コネクター|커넥터|连接器|conector|ตัวเชื่อมต่อ/i, lang);
  } finally { await h.close(); }
});

test('N-02: right after Approve, /me lists the machine as waiting to connect, not "No machines yet"', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const bo = await devLogin(h.url, 'bo@example.com', 'Bo');
    const start = await startCode(h);
    const ap = await form(h, an, '/device/approve', { user_code: start.user_code });
    assert.equal(ap.status, 302);
    assert.equal(ap.headers.get('location'), '/me');
    for (const lang of ['en', 'vi']) {
      const body = await (await page(h, '/me', [an.cookie, ...cookiesOf(ap)], { 'accept-language': lang })).text();
      assert.ok(has(body, lang, 'me.state.connecting'), `${lang}: the pending pill`);
      assert.ok(body.includes('Mac 1'), `${lang}: the name the approval gave`);
      assert.ok(!has(body, lang, 'me.noMachines'), `${lang}: no "No machines yet"`);
      assert.ok(has(body, lang, 'me.devicesLeft', { n: 4 }), `${lang}: the pending machine counts against the limit`);
    }
    // Someone else's approval never shows.
    const other = await (await page(h, '/me', [bo.cookie])).text();
    assert.ok(!has(other, 'en', 'me.state.connecting'));
    // Once the machine collects its token, the row is the real one.
    const tok = await postJson(h.url, '/api/v1/device/token', { device_code: start.device_code });
    assert.equal(tok.status, 200);
    const after = await (await page(h, '/me', [an.cookie])).text();
    assert.ok(!has(after, 'en', 'me.state.connecting'));
    assert.ok(has(after, 'en', 'me.revoke'));
    // An approval the machine never collects lapses with its code.
    const late = await startCode(h, 'linux');
    await form(h, an, '/device/approve', { user_code: late.user_code });
    assert.ok(has(await (await page(h, '/me', [an.cookie])).text(), 'en', 'me.state.connecting'));
    h.clock.advance(11 * 60_000);
    assert.ok(!has(await (await page(h, '/me', [an.cookie])).text(), 'en', 'me.state.connecting'));
  } finally { await h.close(); }
});

test('N-06: /admin shows report reasons and a ban\'s hide in words, in every language', async () => {
  for (const lang of LANGS) {
    for (const r of ['name', 'sign', 'abuse', 'other']) {
      const text = t(lang, `admin.reason.${r}`);
      assert.ok([...text].length >= 4 && text !== r, `${lang} ${r}: "${text}" is a phrase, not a code`);
    }
    if (lang !== 'en') assert.doesNotMatch(t(lang, 'admin.hiddenBanned'), /banned/i, `${lang}: translated`);
  }
  assert.equal(t('en', 'admin.reason.name'), 'Inappropriate island name');
  const h = await startDevHub();
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const bo = await devLogin(h.url, 'bo@example.com', 'Bo');
    assert.equal((await reportIsland(h, bo, an.islandId, 'name')).status, 204);
    const ban = await form(h, boss, '/admin/act', { do: 'ban', id: String(userIdOf(h, bo.islandId)), reason: 'spam' });
    assert.equal(ban.status, 302);
    for (const lang of ['en', 'th', 'vi']) {
      const body = await (await page(h, '/admin', [boss.cookie], { 'accept-language': lang })).text();
      assert.ok(has(body, lang, 'admin.reason.name'), `${lang}: the report reason in words`);
      assert.ok(has(body, lang, 'admin.hiddenBanned'), `${lang}: the ban's hide in words`);
      assert.ok(!body.includes(escapeHtml(t(lang, 'admin.hiddenFor', { reason: 'banned' }))), `${lang}: not the stored code`);
    }
  } finally { await h.close(); }
});

test('N-07: a blank ban reason keeps the admin on the confirm page, the error by the field', async () => {
  const h = await startDevHub();
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const bo = await devLogin(h.url, 'bo@example.com', 'Bo');
    const id = String(userIdOf(h, bo.islandId));
    const r = await form(h, boss, '/admin/act', { do: 'ban', id, reason: '   ', q: 'bo' });
    assert.equal(r.status, 302);
    const loc = r.headers.get('location');
    assert.equal(loc, `/admin/confirm?do=ban&id=${id}&q=bo`);
    const res = await page(h, loc, [boss.cookie, ...cookiesOf(r)], { 'accept-language': 'vi' });
    assert.equal(res.status, 200);
    const body = await res.text();
    assert.ok(has(body, 'vi', 'admin.error.reason'), 'the error');
    assert.match(body, /name="reason"[^>]*aria-invalid="true" aria-describedby="reason-err"/);
    assert.match(body, /id="reason-err"/);
    assert.ok(res.headers.getSetCookie().some((c) => /^tr_flash=;/.test(c)), 'the notice is used up');
    assert.ok(body.includes(escapeHtml(t('vi', 'admin.confirm.banTitle', { email: 'bo@example.com' }))));
    // Shown once: a reload is the plain confirm page.
    const again = await (await page(h, loc, [boss.cookie])).text();
    assert.ok(!has(again, 'vi', 'admin.error.reason') && !again.includes('aria-invalid'));
    // The user is not banned.
    assert.equal((await page(h, '/me', [bo.cookie])).status, 200);
  } finally { await h.close(); }
});
