// Task 15: the text of every server-built hub page in 7 languages (hub/strings.js), picked per request.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startDevHub, devLogin, postJson, postDeviceForm } from './hub-helpers.mjs';

const require = createRequire(import.meta.url);
const { LANGS, TABLES, pickLang, t, formatDate } = require('../hub/strings.js');
const HUB = path.join(import.meta.dirname, '..', 'hub');
const src = (f) => fs.readFileSync(path.join(HUB, f), 'utf8');
const PAGE_FILES = ['pages.js', 'auth.js', 'pairing.js', 'me.js', 'admin.js', 'server.js'];
const NS = '(?:page|welcome|device|me|admin|auth|error|privacy|terms)';
const params = (s) => [...s.matchAll(/\{([a-z]+)\}/g)].map((m) => m[1]).sort();
const VI_CHARS = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/iu;

test('every language has exactly the keys and params of vi', () => {
  assert.deepEqual(LANGS, ['vi', 'en', 'ja', 'ko', 'zh', 'es', 'th']);
  assert.deepEqual(Object.keys(TABLES).sort(), [...LANGS].sort());
  const vi = TABLES.vi;
  for (const lang of LANGS) {
    assert.deepEqual(Object.keys(TABLES[lang]).sort(), Object.keys(vi).sort(), lang);
    for (const k of Object.keys(vi)) {
      assert.equal(typeof TABLES[lang][k], 'string', `${lang} ${k}`);
      assert.ok(TABLES[lang][k].trim(), `${lang} ${k} is empty`);
      assert.deepEqual(params(TABLES[lang][k]), params(vi[k]), `${lang} ${k} params`);
    }
  }
  assert.ok(VI_CHARS.test(vi['welcome.heading']), 'Vietnamese is written with its diacritics');
  assert.equal(t('en', 'device.limit', { n: 5 }), 'Your island already has 5 machines. Revoke one on your page first.');
  assert.equal(t('xx', 'device.approve'), t('en', 'device.approve'), 'an unknown language reads English');
});

test('every t() key used in pages.js exists; every key in the tables is used', () => {
  // strings.js's own code (relTime) after its tables counts too; the tables themselves do not
  const own = src('strings.js');
  const code = [...PAGE_FILES.map(src), own.slice(own.indexOf('const TABLES ='))].join('\n');
  const literal = new Set([...code.matchAll(new RegExp(`'(${NS}\\.[A-Za-z0-9_.]+)'`, 'g'))].map((m) => m[1]));
  const prefixes = [...code.matchAll(new RegExp('`(' + NS + '\\.[A-Za-z0-9_.]*)\\$\\{', 'g'))].map((m) => m[1]);
  const keys = Object.keys(TABLES.en);
  assert.deepEqual([...literal].filter((k) => !keys.includes(k)), [], 'keys used but missing');
  assert.deepEqual(keys.filter((k) => !literal.has(k) && !prefixes.some((p) => k.startsWith(p))), [], 'keys never used');
  assert.ok(prefixes.length > 0);
});

test('no Vietnamese text is hard-coded in pages.js, pairing.js, me.js, admin.js', () => {
  for (const f of ['pages.js', 'pairing.js', 'me.js', 'admin.js', 'auth.js', 'server.js']) {
    const hits = src(f).split('\n').map((l, i) => [i + 1, l.replace(/\/\/.*$/, '')]).filter(([, l]) => VI_CHARS.test(l));
    assert.deepEqual(hits.map(([n, l]) => `${f}:${n}: ${l.trim()}`), []);
  }
});

test('pickLang reads Accept-Language with q values and falls back to en', () => {
  assert.equal(pickLang(undefined), 'en');
  assert.equal(pickLang(''), 'en');
  assert.equal(pickLang('*'), 'en');
  assert.equal(pickLang('vi-VN,vi;q=0.9,en;q=0.8'), 'vi');
  assert.equal(pickLang('de-DE, ja;q=0.5, ko;q=0.7'), 'ko');
  assert.equal(pickLang('fr;q=1, th;q=0.1'), 'th');
  assert.equal(pickLang('vi;q=0, zh-TW'), 'zh');
  assert.equal(pickLang('ES-mx'), 'es');
  assert.equal(pickLang('de, fr'), 'en');
  assert.equal(pickLang('en;q=0.2, vi;q=0.9'), 'vi');
  assert.equal(pickLang('x'.repeat(5000)), 'en');
});

test('dates follow the language', () => {
  const at = Date.UTC(2026, 11, 24, 15, 30);
  assert.notEqual(formatDate('vi', at), formatDate('en', at));
  assert.match(formatDate('en', at), /2026/);
  assert.match(formatDate('en', at, { time: true }), /UTC$/);
  // Vietnamese in plain numbers, not "24 thg 12, 2026"
  assert.equal(formatDate('vi', at), '24/12/2026');
  assert.match(formatDate('vi', at, { time: true }), /^15:30,? 24\/12\/2026 UTC$/);
  assert.equal(t('vi', 'admin.resolve'), 'Đánh dấu đã xử lý');
});

test('the pages answer in the browser language, English by default', async () => {
  const h = await startDevHub();
  try {
    const home = (lang) => fetch(h.url + '/', { headers: lang ? { 'accept-language': lang } : {} }).then((r) => r.text());
    for (const lang of LANGS) {
      const body = await home(lang);
      assert.ok(body.includes(`<html lang="${lang}">`), lang);
      assert.ok(body.includes(t(lang, 'welcome.heading').replace(/'/g, '&#39;')), lang);
    }
    assert.ok((await home()).includes('<html lang="en">'));
    const login = await devLogin(h.url, 'an@example.com', 'An');
    const me = await fetch(h.url + '/me', { headers: { cookie: login.cookie, 'accept-language': 'ja' } });
    assert.ok((await me.text()).includes(t('ja', 'me.title')));
    const nf = await fetch(h.url + '/nope', { headers: { accept: 'text/html', 'accept-language': 'ko' } });
    assert.equal(nf.status, 404);
    assert.ok((await nf.text()).includes(t('ko', 'error.title.notFound')));
  } finally { await h.close(); }
});

test('a missing island is not called a missing machine', async () => {
  const h = await startDevHub();
  try {
    assert.notEqual(t('en', 'me.error.no_island'), t('en', 'me.error.no_device'));
    assert.doesNotMatch(t('en', 'me.error.no_island'), /machine/i);
  } finally { await h.close(); }
});

test('an island name with <script> and "onerror= is shown as text on /me, /admin and /device', async () => {
  const h = await startDevHub();
  const evil = '<script>x</script>"onerror=y';
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const an = await devLogin(h.url, 'an@example.com', 'An');
    assert.equal(h.hub.db.setIslandName({ id: an.islandId, name: evil, nameKey: 'evil-key' }), 'ok');
    const start = await (await postJson(h.url, '/api/v1/device/start', { name: evil, os: 'linux', connector: '1.0.0' }))
      .json();
    // a name pairing no longer takes (pairing.js cleanName), written as if stored by any other path
    h.hub.db.raw.prepare('UPDATE device_codes SET name=? WHERE user_code=?').run(evil, start.user_code);
    const pages = [
      await fetch(h.url + '/me', { headers: { cookie: an.cookie, 'accept-language': 'vi' } }),
      await fetch(h.url + '/me/delete', { headers: { cookie: an.cookie, 'accept-language': 'th' } }),
      await fetch(h.url + '/admin', { headers: { cookie: boss.cookie, 'accept-language': 'zh' } }),
      await postDeviceForm(h.url, an, { user_code: start.user_code, action: 'lookup' }, { 'accept-language': 'es' }),
      await postDeviceForm(h.url, an, { user_code: start.user_code, action: 'approve' }, { 'accept-language': 'ja' }),
    ];
    for (const r of pages) {
      assert.equal(r.status, 200, r.url);
      const html = await r.text();
      assert.ok(!html.includes('<script'), r.url);
      assert.ok(!html.includes('"onerror'), r.url);
      assert.ok(html.includes('&lt;script&gt;x&lt;/script&gt;&quot;onerror=y'), r.url);
    }
  } finally { await h.close(); }
});
