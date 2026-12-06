// Browser QA fixes on the server pages, second wave (QA report H-08, H-09, H-14, H-17, H-19, P-07, P-16): name
// reasons, the language cookie and switch, a11y, the favicon and the brand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startDevHub, devLogin } from './hub-helpers.mjs';

const require = createRequire(import.meta.url);
const { t, LANGS } = require('../hub/strings.js');
const { escapeHtml } = require('../hub/pages.js');

// A browser form POST (no redirect following) -> Response.
const form = (h, login, p, fields = {}, headers = {}) => fetch(h.url + p, {
  method: 'POST', redirect: 'manual',
  headers: { cookie: login.cookie, origin: h.url, 'content-type': 'application/x-www-form-urlencoded', ...headers },
  body: new URLSearchParams({ csrf: login.csrf, ...fields }),
});
const cookiesOf = (r) => r.headers.getSetCookie().map((c) => c.split(';')[0]);
const page = (h, p, cookies = [], headers = {}) =>
  fetch(h.url + p, { redirect: 'manual', headers: { cookie: cookies.filter(Boolean).join('; '), ...headers } });
const has = (body, lang, key, params) => body.includes(escapeHtml(t(lang, key, params)));

test('H-08: a name that mixes alphabets says so, in every language, not "not allowed"', async () => {
  for (const lang of LANGS) {
    assert.notEqual(t(lang, 'me.error.name.mixed_script'), t(lang, 'me.error.name.banned_word'), lang);
  }
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const r = await form(h, an, '/me/island', { name: 'Кiet Isle', color: '#e76f51' });
    assert.equal(r.status, 302);
    const me = await page(h, '/me', [an.cookie, ...cookiesOf(r)], { 'accept-language': 'vi' });
    const body = await me.text();
    assert.ok(has(body, 'vi', 'me.error.name.mixed_script'), 'the mixed-script reason');
    assert.ok(!has(body, 'vi', 'me.error.name.banned_word'));
  } finally { await h.close(); }
});
