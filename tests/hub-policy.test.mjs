// FR-L2 / QA H-04 / launch plan Task 1: /privacy and /terms, open without sign-in, in 7 languages, linked from the
// footer of every server page. The Vietnamese text in docs/policy/ is the source; strings.js holds every language.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startDevHub, devLogin } from './hub-helpers.mjs';

const require = createRequire(import.meta.url);
const { t, LANGS, TABLES, formatDate } = require('../hub/strings.js');
const { escapeHtml } = require('../hub/pages.js');
const { loadConfig } = require('../hub/config.js');

const ROOT = path.join(import.meta.dirname, '..');
const get = (h, p, headers = {}) => fetch(h.url + p, { redirect: 'manual', headers });
const has = (body, lang, key, params) => body.includes(escapeHtml(t(lang, key, params)));

// The sections the plan requires of /privacy (Task 1, items 1-9), by their heading keys, and the terms' sections.
const PRIVACY = {
  stores: 'privacy.s1.title', leaves: 'privacy.s2.title', never: 'privacy.s3.title', aliases: 'privacy.s4.title',
  whoSees: 'privacy.s5.title', retention: 'privacy.s6.title', deleteAndPrivate: 'privacy.s7.title',
  thirdParties: 'privacy.s8.title', cookies: 'privacy.s9.title', contact: 'privacy.s10.title',
};
const TERMS = Array.from({ length: 9 }, (_, i) => `terms.s${i + 1}.title`);

test('/privacy and /terms open signed out, no-cache, with every section, in all 7 languages', async () => {
  const h = await startDevHub();
  try {
    for (const [p, titleKey, sections] of [['/privacy', 'privacy.title', Object.values(PRIVACY)], ['/terms', 'terms.title', TERMS]]) {
      for (const lang of LANGS) {
        const r = await get(h, p, { 'accept-language': lang });
        assert.equal(r.status, 200, `${p} ${lang}`);
        assert.equal(r.headers.get('cache-control'), 'no-cache', p);
        assert.match(r.headers.get('content-type'), /^text\/html/);
        assert.ok(r.headers.get('content-security-policy').includes("default-src 'none'"), 'the pages CSP');
        const body = await r.text();
        assert.ok(body.includes(`<html lang="${lang}">`), `${p} ${lang}`);
        assert.ok(!/<script/i.test(body), 'no script');
        assert.ok(has(body, lang, titleKey), `${p} ${lang} title`);
        for (const k of sections) assert.ok(has(body, lang, k), `${p} ${lang} ${k}`);
        assert.ok(body.includes(escapeHtml(formatDate(lang, Date.UTC(2026, 11, 6)))), `${p} ${lang}: the date`);
        // every language says the Vietnamese text is the original that prevails
        assert.equal(has(body, lang, 'page.translation'), true, `${p} ${lang}: the translation note`);
      }
    }
    // a signed-in member gets them too
    const an = await devLogin(h.url, 'an@example.com', 'An');
    assert.equal((await get(h, '/privacy', { cookie: an.cookie })).status, 200);
    assert.equal((await get(h, '/terms', { cookie: an.cookie })).status, 200);
  } finally { await h.close(); }
});

test('the policy texts exist in every language, Vietnamese first, and the vi source files match strings.js', () => {
  const keys = Object.keys(TABLES.vi).filter((k) => /^(privacy|terms)\./.test(k));
  assert.ok(keys.length >= 30, `${keys.length} policy keys`);
  for (const lang of LANGS) for (const k of keys) assert.ok(TABLES[lang][k] && TABLES[lang][k].trim(), `${lang} ${k}`);
  // the Vietnamese source for review (plan Task 1 step 1) holds every Vietnamese heading
  const privacy = fs.readFileSync(path.join(ROOT, 'docs', 'policy', 'privacy-vi.md'), 'utf8');
  const terms = fs.readFileSync(path.join(ROOT, 'docs', 'policy', 'terms-vi.md'), 'utf8');
  for (const k of Object.values(PRIVACY)) assert.ok(privacy.includes(t('vi', k)), `privacy-vi.md: ${t('vi', k)}`);
  for (const k of TERMS) assert.ok(terms.includes(t('vi', k)), `terms-vi.md: ${t('vi', k)}`);
});

test('the privacy page states the hub\'s real numbers: session, machine and island days come from its config', async () => {
  const h = await startDevHub({ env: { HUB_SESSION_DAYS: '21', HUB_DEVICE_IDLE_DAYS: '45', HUB_ISLAND_IDLE_DAYS: '90' } });
  try {
    const body = await (await get(h, '/privacy', { 'accept-language': 'en' })).text();
    // a domain-restricted hub (example.com): fixed 7-day sessions and the kept refresh token
    assert.ok(has(body, 'en', 'privacy.s6.sessionRestricted'));
    assert.ok(has(body, 'en', 'privacy.restricted'));
    assert.ok(body.includes('45 days') && body.includes('90 days'), 'device and island idle days');
    const terms = await (await get(h, '/terms', { 'accept-language': 'en' })).text();
    assert.ok(terms.includes('45 days') && terms.includes('90 days'));
  } finally { await h.close(); }
  const open = await startDevHub({ env: { HUB_ALLOWED_DOMAINS: '*', HUB_SESSION_DAYS: '21' } });
  try {
    const body = await (await get(open, '/privacy', { 'accept-language': 'en' })).text();
    assert.ok(has(body, 'en', 'privacy.s6.session', { session: 21 }), 'an open hub: sliding sessions of HUB_SESSION_DAYS');
    assert.ok(!has(body, 'en', 'privacy.restricted'), 'no Google token kept on an open hub');
  } finally { await open.close(); }
});

test('contact: HUB_CONTACT_EMAIL as a mailto link; unset, the project\'s GitHub issues', async () => {
  const h = await startDevHub({ env: { HUB_CONTACT_EMAIL: 'privacy@example.org' } });
  try {
    for (const p of ['/privacy', '/terms']) {
      const body = await (await get(h, p, { 'accept-language': 'vi' })).text();
      assert.ok(body.includes('<a href="mailto:privacy@example.org">privacy@example.org</a>'), p);
      // Cloudflare's Email Obfuscation would swap the address for a link that needs a script (CSP: none); email_off keeps it.
      assert.ok(body.includes('<!--email_off--><a href="mailto:privacy@example.org">privacy@example.org</a><!--/email_off-->'), p);
      assert.ok(has(body, 'vi', 'privacy.contactEmail'), p);
      assert.ok(!body.includes('github.com'), p);
    }
  } finally { await h.close(); }
  const bare = await startDevHub();
  try {
    const body = await (await get(bare, '/privacy', { 'accept-language': 'en' })).text();
    assert.ok(has(body, 'en', 'privacy.contactIssues'));
    assert.ok(body.includes('href="https://github.com/luanle912/ai-terrarium/issues"'));
    assert.ok(!body.includes('mailto:'));
  } finally { await bare.close(); }
});

test('HUB_CONTACT_EMAIL is optional and must be a plain address', () => {
  const base = { HUB_PUBLIC_URL: 'http://127.0.0.1:1', HUB_ALLOWED_DOMAINS: '*', HUB_OWNER_EMAILS: 'a@b.c',
    HUB_SECRET_KEY: Buffer.alloc(32, 1).toString('base64'), HUB_DEV_LOGIN: '1' };
  assert.equal(loadConfig(base).contactEmail, null);
  assert.equal(loadConfig({ ...base, HUB_CONTACT_EMAIL: ' ops@example.com ' }).contactEmail, 'ops@example.com');
  for (const bad of ['nope', 'a@b', '<a@b.c>', 'a b@c.d', 'a@b.c?subject=x', 'a@b.c"onmouseover=x', `${'a'.repeat(250)}@b.cd`]) {
    assert.throws(() => loadConfig({ ...base, HUB_CONTACT_EMAIL: bad }), /HUB_CONTACT_EMAIL/, bad);
  }
});

test('every server page links /privacy and /terms in its footer', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const pages = [['/', null], ['/me', an], ['/me/delete', an], ['/device', an], ['/admin', boss], ['/privacy', null],
      ['/terms', null], ['/nope', null], [`/me/devices/revoke?device_id=x`, an]];
    for (const [p, login] of pages) {
      const r = await get(h, p, { accept: 'text/html', 'accept-language': 'ko', ...(login ? { cookie: login.cookie } : {}) });
      if (r.status === 302) continue; // the revoke confirm of an unknown machine goes back to /me
      const body = await r.text();
      assert.ok(body.includes(`<a href="/privacy">${escapeHtml(t('ko', 'page.privacy'))}</a>`), p);
      assert.ok(body.includes(`<a href="/terms">${escapeHtml(t('ko', 'page.terms'))}</a>`), p);
    }
  } finally { await h.close(); }
});

test('the policy documents the optional HUB_CONTACT_EMAIL for operators, and it is not a required name', () => {
  assert.match(fs.readFileSync(path.join(ROOT, 'deploy', 'env.example'), 'utf8'), /^HUB_CONTACT_EMAIL=$/m);
  assert.match(fs.readFileSync(path.join(ROOT, 'deploy', 'README.md'), 'utf8'), /HUB_CONTACT_EMAIL/);
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'deploy', 'app.conf'), 'utf8'), /REQUIRED_ENV="[^"]*HUB_CONTACT_EMAIL/);
});

// Review M-7: deploy/kham/terrarium-backup.service keeps the newest 48 copies by count (`tail -n +49`), pruned when a
// new copy is made; it does not delete by age. The privacy text says that, in every language and in the vi source.
test('privacy s6: the database copies are the 48 most recent ones, not "at most 48 hours"', () => {
  const unit = fs.readFileSync(path.join(ROOT, 'deploy', 'kham', 'terrarium-backup.service'), 'utf8');
  assert.match(unit, /ls -1t hub-\*\.sqlite[^\n]*\| tail -n \+49 \|/, 'the unit keeps the newest 48 by count');
  const said = {
    en: '48 most recent copies', vi: '48 bản sao mới nhất', ja: '最新の 48 個のコピー', ko: '가장 최근 사본 48개',
    zh: '最近的 48 份副本', es: 'las 48 copias más recientes', th: 'สำเนาล่าสุด 48 ชุด',
  };
  const hours = { en: /48 hours/, vi: /48 giờ/, ja: /48 時間/, ko: /48시간/, zh: /48 小时/, es: /48 horas/, th: /48 ชั่วโมง/ };
  for (const lang of LANGS) {
    const body = TABLES[lang]['privacy.s6.body'];
    assert.ok(body.includes(said[lang]), lang);
    assert.doesNotMatch(body, hours[lang], lang);
  }
  const md = fs.readFileSync(path.join(ROOT, 'docs', 'policy', 'privacy-vi.md'), 'utf8');
  assert.ok(md.includes(said.vi));
});

// Google's OAuth branding review (ported from main's f24a0f5, whose single English /privacy page this branch's
// 7-language pages replace): the policy names the Google scopes, says Google data keeps to the Limited Use
// requirements, and links that policy and the place to remove the hub's access.
test('privacy s8 says what Google data the hub takes and links the Limited Use policy, in every language', async () => {
  const h = await startDevHub();
  try {
    for (const lang of LANGS) {
      const body = await (await get(h, '/privacy', { 'accept-language': lang })).text();
      assert.ok(has(body, lang, 'privacy.google'), lang);
      for (const w of ['openid', 'Limited Use', 'Google API Services User Data Policy'])
        assert.ok(TABLES[lang]['privacy.google'].includes(w), `${lang}: ${w}`);
      assert.ok(body.includes('href="https://developers.google.com/terms/api-services-user-data-policy"'), lang);
      assert.ok(body.includes('href="https://myaccount.google.com/permissions"'), lang);
      // in section 8, before section 9
      const s8 = body.indexOf('id="privacy-8"'), s9 = body.indexOf('id="privacy-9"'),
        at = body.indexOf(escapeHtml(t(lang, 'privacy.google')));
      assert.ok(s8 < at && at < s9, `${lang}: in section 8`);
    }
    assert.ok(/<a href="\/privacy">/.test(await (await get(h, '/', { 'accept-language': 'en' })).text()), 'linked from /');
  } finally { await h.close(); }
  const privacy = fs.readFileSync(path.join(ROOT, 'docs', 'policy', 'privacy-vi.md'), 'utf8');
  assert.ok(privacy.includes(t('vi', 'privacy.google')), 'privacy-vi.md holds the Vietnamese text');
});
