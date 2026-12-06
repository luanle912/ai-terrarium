// Browser QA fixes on the server pages (QA report H-01 … H-30, P-02 … P-15): sign-out, post-redirect-get with a
// one-shot notice, confirm pages, times, the machine list and the admin page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startDevHub, devLogin } from './hub-helpers.mjs';

const require = createRequire(import.meta.url);
const { t } = require('../hub/strings.js');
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
