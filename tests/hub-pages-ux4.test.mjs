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
