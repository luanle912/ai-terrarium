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

// The server pages a signed-out and a signed-in browser can land on, as [path, cookie?] per page.
async function serverPages(h) {
  const an = await devLogin(h.url, 'an@example.com', 'An');
  const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
  return [['/', null], ['/me', an], ['/me/delete', an], ['/device', an], ['/admin', boss],
    ['/no-such-page', null]];
}

test('H-19 / P-16: the hub serves its logo as /favicon.ico and every server page links it', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const logo = fs.readFileSync(path.join(import.meta.dirname, '..', 'assets', 'logo.png'));
  const h = await startDevHub();
  try {
    const r = await fetch(h.url + '/favicon.ico');
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('content-type'), 'image/png');
    assert.ok(Buffer.from(await r.arrayBuffer()).equals(logo));
    assert.match(r.headers.get('cache-control'), /max-age=\d+/);
    assert.equal((await fetch(h.url + '/favicon.ico', { method: 'HEAD' })).status, 200);
    for (const [p, login] of await serverPages(h)) {
      const res = await page(h, p, login ? [login.cookie] : [], { accept: 'text/html' });
      const body = await res.text();
      assert.ok(body.includes('<link rel="icon" type="image/png" href="/favicon.ico">'), p);
      assert.match(res.headers.get('content-security-policy'), /img-src 'self' data:/, p);
    }
  } finally { await h.close(); }
});

test('H-14 (server pages): one brand, "AI Terrarium", and vendor-neutral copy in every language', async () => {
  for (const lang of LANGS) {
    for (const key of ['page.foot', 'welcome.text']) assert.doesNotMatch(t(lang, key), /Claude/, `${lang} ${key}`);
  }
  const h = await startDevHub();
  try {
    for (const [p, login] of await serverPages(h)) {
      for (const lang of ['en', 'vi']) {
        const res = await page(h, p, login ? [login.cookie] : [], { accept: 'text/html', 'accept-language': lang });
        const body = await res.text();
        assert.doesNotMatch(body, /Claude/, `${p} ${lang}`);
        assert.match(body, /<title>[^<]* · AI Terrarium<\/title>/, p);
        assert.ok(body.includes('AI Terrarium</a>'), `${p}: the brand link`);
      }
    }
  } finally { await h.close(); }
});
