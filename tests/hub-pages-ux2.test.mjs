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

// The world page (/ signed in, /i/<id>, /build) and /assets are the shared claude-office.html / claude-assets.html.
// The hub links its icon in the copy it serves; the files on disk stay as they are, so the local page is unchanged.
test('H-19 (world page): the hub links /favicon.ico in the office and assets pages it serves, the files do not', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const file = (n) => fs.readFileSync(path.join(import.meta.dirname, '..', n), 'utf8');
  assert.doesNotMatch(file('claude-office.html'), /rel="icon"/, 'the local page links no icon, as before');
  assert.match(file('claude-assets.html'), /<link rel="icon" href="data:,">/, 'the local assets page asks for none');
  const link = '<link rel="icon" type="image/png" href="/favicon.ico">';
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const me = await (await fetch(h.url + '/api/v1/me', { headers: { cookie: an.cookie } })).json();
    const id = me.island && me.island.id;
    assert.match(String(id), /^[a-z2-7]{16}$/);
    for (const p of ['/', '/i/' + id, '/build', '/assets']) {
      const res = await page(h, p, [an.cookie], { accept: 'text/html' });
      assert.equal(res.status, 200, p);
      const body = await res.text();
      assert.equal(body.split(link).length - 1, 1, p + ': one icon link');
      assert.equal((body.match(/rel="icon"/g) || []).length, 1, p + ': no other icon');
      assert.ok(body.indexOf(link) < body.indexOf('<script'), p + ': in the head, before the scripts');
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

// Review M-2: signed out, /i/<id> and /build answer 302 to sign-in with their own tr_next cookie; the language the
// link asked for must be remembered too, so both cookies go out (an array of Set-Cookie headers).
test('review M-2: signed out, /i/<id>?lang=vi and /build?lang=vi keep both tr_next and tr_lang', async () => {
  const h = await startDevHub();
  try {
    for (const p of ['/i/abcdefghijklmnop', '/build']) {
      const r = await page(h, p + '?lang=vi');
      assert.equal(r.status, 302, p);
      assert.equal(r.headers.get('location'), '/auth/login', p);
      const got = r.headers.getSetCookie();
      assert.ok(got.some((c) => /^tr_lang=vi; Path=\/; Max-Age=31536000; SameSite=Lax$/.test(c)), `${p}: ${got}`);
      assert.ok(got.some((c) => /^tr_next=/.test(c)), `${p}: ${got}`);
    }
    // a route with no cookie of its own still sends the language one alone
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const w = await page(h, '/?lang=ja', [an.cookie]);
    assert.equal(w.status, 200);
    assert.deepEqual(w.headers.getSetCookie().map((c) => c.split(';')[0]), ['tr_lang=ja']);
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

// QA H-17: a11y on the server pages. Landmarks, named controls, errors tied to their field, visible focus, contrast.
const COLOR_KEYS = ['coral', 'orange', 'yellow', 'green', 'teal', 'blue', 'violet', 'pink'];

test('H-17: every server page has a header, one main and a footer outside it, and a visible focus on links', async () => {
  const h = await startDevHub();
  try {
    for (const [p, login] of [...await serverPages(h), ['/privacy', null], ['/terms', null]]) {
      const body = await (await page(h, p, login ? [login.cookie] : [], { accept: 'text/html' })).text();
      assert.match(body, /<body><div class="wrap[^"]*"><header><a class="brand" href="\/">/, `${p}: the brand in a header`);
      assert.equal(body.match(/<main[ >]/g)?.length, 1, `${p}: one main`);
      const main = body.indexOf('<main'), mainEnd = body.indexOf('</main>'), foot = body.indexOf('<footer>');
      assert.ok(main > 0 && mainEnd > main && foot > mainEnd, `${p}: the footer comes after main`);
      assert.ok(body.slice(foot).includes('<a href="/privacy">'), `${p}: the policy links in the footer`);
      assert.match(body, /:focus-visible\{outline:/, `${p}: a focus outline for every focusable, links too`);
      assert.doesNotMatch(body, /\.btn:focus-visible,input:focus-visible\{/, `${p}: not only buttons and inputs`);
      // every button says what it does
      for (const b of body.matchAll(/<button[^>]*>(.*?)<\/button>/g)) assert.ok(b[1].replace(/<[^>]+>/g, '').trim(), p);
    }
  } finally { await h.close(); }
});

test('H-17: the colour choices are named in the page language, not read out as hex codes', async () => {
  for (const lang of LANGS) {
    const names = COLOR_KEYS.map((k) => t(lang, `me.colorName.${k}`));
    assert.equal(new Set(names).size, names.length, `${lang}: eight different names`);
  }
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const body = await (await page(h, '/me', [an.cookie], { 'accept-language': 'vi' })).text();
    assert.doesNotMatch(body, /title="#/, 'no hex code as a name');
    const radios = [...body.matchAll(/<label[^>]*><input type="radio" name="color"[^>]*><span[^>]*><\/span><span class="sr">([^<]+)<\/span><\/label>/g)];
    assert.deepEqual(radios.map((m) => m[1]), COLOR_KEYS.map((k) => escapeHtml(t('vi', `me.colorName.${k}`))));
    assert.match(body, /\.sr\{position:absolute;width:1px;height:1px;/);
  } finally { await h.close(); }
});

// QA H-22: every member now sees the colour (the list dot, the island's sheet), and the picker says so, tied to the
// colour group, in every language.
test('H-22: the /me colour picker says where everyone sees the colour', async () => {
  for (const lang of LANGS) assert.ok(t(lang, 'me.colorHint') && t(lang, 'me.colorHint') !== 'me.colorHint', lang);
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    for (const lang of ['en', 'vi']) {
      const body = await (await page(h, '/me', [an.cookie], { 'accept-language': lang })).text();
      assert.ok(has(body, lang, 'me.colorHint'), lang);
      assert.match(body, /<fieldset[^>]*aria-describedby="color-hint"/);
      assert.match(body, /id="color-hint"/);
    }
  } finally { await h.close(); }
});

test('H-17: the delete field is named by its visible instruction; a mismatch is tied to it', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const isl = h.hub.db.getIslandByUser(an.userId ?? h.hub.db.raw.prepare('SELECT id FROM users WHERE email=?').get('an@example.com').id);
    const body = await (await page(h, '/me/delete', [an.cookie], { 'accept-language': 'en' })).text();
    const input = body.match(/<input class="plain" type="text" name="confirm"[^>]*>/)[0];
    assert.doesNotMatch(input, /aria-label/, 'the label names it, not a bare "Confirm"');
    assert.ok(body.includes(`<label class="field"><span class="ask">${escapeHtml(t('en', 'me.deleteType', { name: isl.name }))}</span>${input}`));
    assert.doesNotMatch(input, /aria-invalid/);
    const r = await form(h, an, '/me/delete', { confirm: 'not the name' });
    assert.equal(r.headers.get('location'), '/me/delete');
    const again = await (await page(h, '/me/delete', [an.cookie, ...cookiesOf(r)], { 'accept-language': 'en' })).text();
    assert.match(again, /<p class="notice bad" role="alert" id="confirm-err">/);
    assert.match(again, /name="confirm" aria-invalid="true" aria-describedby="confirm-err"/);
  } finally { await h.close(); }
});

test('H-17: an island-name, machine-name or code error sits by its field and is tied to it', async () => {
  const { pairDevice } = await import('./hub-helpers.mjs');
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    // island name
    const r = await form(h, an, '/me/island', { name: 'Кiet Isle', color: '#e76f51' });
    const me = await (await page(h, '/me', [an.cookie, ...cookiesOf(r)], { 'accept-language': 'en' })).text();
    assert.ok(me.includes(`<p class="notice bad" role="alert" id="name-err">${escapeHtml(t('en', 'me.error.name.mixed_script'))}</p>`));
    assert.match(me, /name="name" aria-invalid="true" aria-describedby="name-err"/);
    assert.ok(me.indexOf('id="name-err"') > me.indexOf(escapeHtml(t('en', 'me.island'))), 'in the island card, not at the top');
    // machine name: the error is in that machine's row
    await pairDevice(h.url, an, 'Desk');
    await pairDevice(h.url, an, 'Laptop');
    const devs = await (await fetch(h.url + '/api/v1/me', { headers: { cookie: an.cookie } })).json();
    const laptop = devs.devices.find((d) => d.name === 'Laptop');
    const r2 = await form(h, an, '/me/devices/rename', { device_id: laptop.id, name: '' });
    const me2 = await (await page(h, '/me', [an.cookie, ...cookiesOf(r2)], { 'accept-language': 'en' })).text();
    // each machine's row, whatever their order (both paired in the same millisecond)
    const row = (name) => me2.split('<div class="item').find((x) => x.includes(`>${name}</span>`));
    assert.ok(row('Laptop').includes('id="dev-err"'), 'in the Laptop row');
    assert.ok(!row('Desk').includes('dev-err'), 'not in the Desk row');
    assert.match(me2, /value="Laptop" maxlength="32" required aria-invalid="true" aria-describedby="dev-err"/);
    // the repeated Revoke / Rename are told apart by the machine they act on
    for (const d of ['Desk', 'Laptop']) {
      const id = me2.match(new RegExp(`<span class="name" id="(dev-\\d+)">${d}</span>`))[1];
      assert.match(me2, new RegExp(`aria-describedby="${id}">${escapeHtml(t('en', 'me.revoke'))}</a>`), d);
      assert.match(me2, new RegExp(`aria-describedby="${id}">${escapeHtml(t('en', 'me.rename'))}</button>`), d);
    }
    // the pairing code: a visible label, the error tied to the field
    const r3 = await form(h, an, '/device/lookup', { user_code: 'AAAA-AAAA' });
    const dev = await (await page(h, '/device', [an.cookie, ...cookiesOf(r3)], { 'accept-language': 'en' })).text();
    assert.ok(dev.includes(`<label class="field"><span class="label">${escapeHtml(t('en', 'device.codeLabel'))}</span><input type="text" name="user_code"`));
    assert.match(dev, /<p class="notice bad" role="alert" id="code-err">/);
    assert.match(dev, /name="user_code" aria-invalid="true" aria-describedby="code-err"/);
  } finally { await h.close(); }
});

// WCAG 2.x contrast of two #rrggbb colours.
function contrast(a, b) {
  const lum = (hex) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

test('H-17: text on the pages meets WCAG AA contrast (4.5:1), and no row is dimmed by opacity', async () => {
  const h = await startDevHub();
  try {
    const body = await (await page(h, '/')).text();
    const css = body.match(/<style>([\s\S]*?)<\/style>/)[1];
    const v = Object.fromEntries([...css.matchAll(/--([a-z-]+):(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
    const pairs = [['fg', 'surface'], ['muted', 'surface'], ['muted', 'raise'], ['muted', 'bg'], ['accent', 'surface'],
      ['accent', 'raise'], ['ok', 'raise'], ['warn', 'raise']];
    for (const [fg, bg] of pairs) assert.ok(contrast(v[fg], v[bg]) >= 4.5, `${fg} on ${bg}: ${contrast(v[fg], v[bg]).toFixed(2)}`);
    // white text on the green and red buttons
    for (const bg of ['ok-bg', 'danger']) assert.ok(contrast('#ffffff', v[bg]) >= 4.5, `white on ${bg}: ${contrast('#ffffff', v[bg]).toFixed(2)}`);
    assert.match(css, /\.btn\.ok\{background:var\(--ok-bg\)/);
    assert.doesNotMatch(css, /\.item\.off\{opacity/, 'an offline row keeps readable text');
  } finally { await h.close(); }
});
