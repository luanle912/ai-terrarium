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

// QA H-09 / P-07: the server pages read a language cookie first (tr_lang, one of the 7 codes), then Accept-Language.
// The pages' language links (`?lang=xx`) set it through a redirect; anything else in ?lang is ignored, never shown.
test('H-09: a tr_lang cookie wins over Accept-Language; a bad value is ignored', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const me = (cookie, al = 'en') => page(h, '/me', [an.cookie, cookie], { 'accept-language': al }).then((r) => r.text());
    assert.ok((await me('tr_lang=vi')).includes('<html lang="vi">'));
    assert.ok((await me('tr_lang=th', 'ja')).includes('<html lang="th">'));
    for (const bad of ['tr_lang=xx', 'tr_lang=VI', 'tr_lang=vi-VN', 'tr_lang=%3Cb%3E', 'tr_lang=']) {
      assert.ok((await me(bad, 'ko')).includes('<html lang="ko">'), bad);
    }
    const home = await page(h, '/', ['tr_lang=es'], { 'accept-language': 'vi' });
    assert.ok((await home.text()).includes('<html lang="es">'));
    const nf = await page(h, '/nope', ['tr_lang=zh'], { accept: 'text/html' });
    assert.ok((await nf.text()).includes(escapeHtml(t('zh', 'error.title.notFound'))));
  } finally { await h.close(); }
});

test('H-09: ?lang=xx on a server page sets the cookie and redirects to the bare path; a bad one is ignored', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    for (const [p, login] of [['/', null], ['/me', an], ['/me/delete', an], ['/device', an], ['/admin', boss]]) {
      const r = await page(h, `${p}?lang=ja`, login ? [login.cookie] : []);
      assert.equal(r.status, 302, p);
      assert.equal(r.headers.get('location'), p, `${p}: back to the page, no query`);
      const c = r.headers.getSetCookie().find((x) => x.startsWith('tr_lang='));
      assert.ok(c, p);
      assert.match(c, /^tr_lang=ja; Path=\/; Max-Age=\d+; SameSite=Lax$/, 'readable by the world page, http: no Secure');
      assert.equal(r.headers.get('cache-control'), 'no-store');
    }
    // the admin search is not carried into the redirect (no user text from the URL goes back out)
    const adm = await page(h, '/admin?q=%3Cscript%3E&lang=vi', [boss.cookie]);
    assert.equal(adm.headers.get('location'), '/admin');
    for (const bad of ['xx', 'EN', '<script>', 'vi;Path=/x', '']) {
      const r = await page(h, `/me?lang=${encodeURIComponent(bad)}`, [an.cookie]);
      assert.equal(r.status, 200, bad);
      assert.ok(!r.headers.getSetCookie().some((x) => x.startsWith('tr_lang=')), bad);
      const body = await r.text();
      assert.ok(!body.includes('<script'), bad);
    }
  } finally { await h.close(); }
});

test('H-09: signed in, /?lang=xx still opens the world page (it reads ?lang itself) and remembers the choice', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    for (const p of ['/', `/i/${an.islandId}`, '/build']) {
      const r = await page(h, `${p}?lang=ko`, [an.cookie]);
      assert.equal(r.status, 200, p);
      assert.ok(r.headers.getSetCookie().some((x) => x.startsWith('tr_lang=ko;')), p);
      await r.arrayBuffer();
    }
  } finally { await h.close(); }
});

test('H-09 / P-07: a no-script language switch on the server pages, the current language marked', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    for (const [p, cookies] of [['/', []], ['/me', [an.cookie]], ['/device', [an.cookie]]]) {
      const body = await (await page(h, p, [...cookies, 'tr_lang=vi'])).text();
      assert.ok(body.includes(`aria-label="${escapeHtml(t('vi', 'page.language'))}"`), p);
      for (const l of LANGS.filter((x) => x !== 'vi')) {
        assert.ok(body.includes(`href="${p}?lang=${l}" hreflang="${l}" lang="${l}"`), `${p} ${l}`);
      }
      assert.ok(body.includes('aria-current="true" lang="vi">Tiếng Việt<'), `${p}: vi is the current one`);
      assert.ok(!body.includes(`href="${p}?lang=vi"`), `${p}: the current one is not a link`);
    }
  } finally { await h.close(); }
});
