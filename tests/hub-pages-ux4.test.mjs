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

// P-12, the choice: the admin's action on the island IS the answer to its reports, so hiding, deleting or banning
// closes them (an audit line each, by that admin, saying which action closed it); a report on another island stays.
test('P-12: hiding, deleting or banning closes the island\'s open reports, each with an audit line', async () => {
  const h = await startDevHub();
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const [an, bo, cy, di] = await Promise.all(['an', 'bo', 'cy', 'di']
      .map((n) => devLogin(h.url, `${n}@example.com`, n)));
    const bossId = userIdOf(h, boss.islandId);
    for (const [who, target, reason] of [[bo, an, 'name'], [cy, an, 'sign'], [an, cy, 'abuse'], [bo, cy, 'other'],
      [an, bo, 'other'], [an, di, 'name']]) {
      assert.equal((await reportIsland(h, who, target.islandId, reason)).status, 204);
    }
    const open = () => h.hub.db.listReports({ open: true, limit: 200 });
    const openOn = (login) => open().filter((r) => r.island_id === login.islandId).length;
    assert.equal(openOn(an), 2);
    const resolvedLines = () => h.hub.db.listAudit({ limit: 1000 }).filter((a) => a.action === 'report_resolved');

    // Hide
    const hide = await form(h, boss, '/admin/act', { do: 'hide', id: an.islandId, reason: 'rude name' });
    assert.equal(hide.status, 302);
    assert.equal(openOn(an), 0);
    let lines = resolvedLines();
    assert.equal(lines.length, 2);
    for (const a of lines) {
      assert.equal(a.actor_id, bossId);
      assert.equal(a.detail, 'by_hide');
      assert.match(a.target, /^report:\d+$/);
    }
    assert.equal(openOn(cy), 2, 'the reports on other islands stay open');

    // Delete (the island's reports go with it; the audit says they were closed by the delete)
    const del = await form(h, boss, '/admin/act', { do: 'delete', id: bo.islandId });
    assert.equal(del.status, 302);
    assert.equal(openOn(bo), 0);
    lines = resolvedLines();
    assert.equal(lines.filter((a) => a.detail === 'by_delete').length, 1);

    // Ban (it hides the owner's island)
    const ban = await form(h, boss, '/admin/act', { do: 'ban', id: String(userIdOf(h, di.islandId)), reason: 'spam' });
    assert.equal(ban.status, 302);
    assert.equal(openOn(di), 0);
    assert.equal(resolvedLines().filter((a) => a.detail === 'by_ban').length, 1);
    assert.equal(openOn(cy), 2);

    // The audit says it in words.
    const body = await (await page(h, '/admin', [boss.cookie], { 'accept-language': 'vi' })).text();
    for (const k of ['admin.detail.by_hide', 'admin.detail.by_delete', 'admin.detail.by_ban']) assert.ok(has(body, 'vi', k), k);
  } finally { await h.close(); }
});

test('N-05: /admin tables stack into labelled rows on a phone and never break words mid-way on a desktop', async () => {
  const h = await startDevHub();
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const bo = await devLogin(h.url, 'bo@example.com', 'Bo');
    assert.equal((await reportIsland(h, bo, an.islandId, 'name')).status, 204);
    assert.equal((await form(h, boss, '/admin/act', { do: 'rename', id: bo.islandId })).status, 302); // an audit line
    const body = await (await page(h, '/admin', [boss.cookie], { 'accept-language': 'th' })).text();
    const css = body.slice(body.indexOf('<style>'), body.lastIndexOf('</style>'));
    assert.match(css, /@media \(max-width:640px\)\{[^@]*\.tbl,\.tbl tbody,\.tbl tr,\.tbl td\{display:block/);
    assert.match(css, /\.tbl td::before\{content:attr\(data-label\)/);
    assert.doesNotMatch(css, /\.tbl td\{[^}]*overflow-wrap:anywhere/, 'anywhere shrinks columns to one letter');
    const tables = [...body.matchAll(/<table class="tbl">([\s\S]*?)<\/table>/g)].map((m) => m[1]);
    assert.equal(tables.length, 4, 'reports, islands, people, audit');
    for (const tb of tables) {
      const heads = [...tb.match(/<thead>([\s\S]*?)<\/thead>/)[1].matchAll(/<t[hd][^>]*>([^<]*)<\/t[hd]>/g)].map((m) => m[1]);
      const rows = [...tb.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].slice(1).map((m) => m[1]);
      assert.ok(rows.length > 0);
      for (const row of rows) {
        const labels = [...row.matchAll(/<td data-label="([^"]*)"/g)].map((m) => m[1]);
        assert.equal(labels.length, heads.length, row.slice(0, 80));
        labels.forEach((l, i) => assert.equal(l, heads[i] || escapeHtml(t('th', 'admin.col.actions'))));
      }
    }
  } finally { await h.close(); }
});

test('Q-08 / Q-03: a machine row folds its rename field, says "waiting" once, and a long email wraps on /me', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an.very.long.name.for.testing@example.com', 'An');
    await (async () => {
      const start = await startCode(h);
      await form(h, an, '/device/approve', { user_code: start.user_code });
      assert.equal((await postJson(h.url, '/api/v1/device/token', { device_code: start.device_code })).status, 200);
    })();
    const me = await (await page(h, '/me', [an.cookie])).text();
    assert.ok(me.includes(`<span class="pill waiting">${escapeHtml(t('en', 'me.state.waiting'))}</span>`));
    assert.ok(!has(me, 'en', 'me.neverSent'), 'the pill already says it has sent nothing');
    assert.match(me, /<details class="meta"><summary[^>]*>[^<]*<\/summary><form method="post" action="\/me\/devices\/rename"/,
      'the rename field is behind a summary, closed');
    assert.match(me, /\.email\{[^}]*overflow-wrap:anywhere/);
    const id = h.hub.db.listDevices(an.islandId)[0].id;
    const bad = await form(h, an, '/me/devices/rename', { device_id: id, name: '' });
    const me2 = await (await page(h, '/me', [an.cookie, ...cookiesOf(bad)])).text();
    assert.match(me2, /<details class="meta" open>/, 'open when its name was refused');
  } finally { await h.close(); }
});

test('Q-01: Thai pages load a Thai face and drop the label letter-spacing; other languages do not load it', async () => {
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const th = await (await page(h, '/me', [an.cookie], { 'accept-language': 'th' })).text();
    assert.match(th, /<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com\/css2\?[^"]*family=Noto\+Sans\+Thai/);
    assert.match(th, /body,[^{]*\{font-family:'JetBrains Mono','Noto Sans Thai'/);
    assert.match(th, /\.label\{letter-spacing:0\}/);
    for (const lang of ['en', 'vi']) {
      const body = await (await page(h, '/me', [an.cookie], { 'accept-language': lang })).text();
      assert.ok(!body.includes('Noto+Sans+Thai') && !body.includes("'Noto Sans Thai'"), lang);
    }
  } finally { await h.close(); }
});

test('Q-06: Recent actions says private on / off and the machine\'s system in words, not "on" / "macos"', async () => {
  const h = await startDevHub();
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const start = await startCode(h);
    await form(h, an, '/device/approve', { user_code: start.user_code });
    await form(h, an, '/me/private', { on: '1' });
    await form(h, an, '/me/private', { on: '0' });
    const body = await (await page(h, '/admin', [boss.cookie], { 'accept-language': 'vi' })).text();
    const log = body.slice(body.indexOf(escapeHtml(t('vi', 'admin.audit'))));
    const cell = (text) => new RegExp(`<td data-label="[^"]*">${text}</td>`).test(log);
    assert.ok(cell(escapeHtml(t('vi', 'admin.detail.private_on'))) && cell(escapeHtml(t('vi', 'admin.detail.private_off'))));
    assert.ok(cell(escapeHtml(t('vi', 'device.os.macos'))));
    assert.ok(!cell('on') && !cell('off') && !cell('macos'));
  } finally { await h.close(); }
});

test('Q-11: "Matsushita" (a common Japanese surname) is a name, while "shit" stays refused', () => {
  const path = require('node:path');
  const { checkName, loadPool } = require('../hub/names.js');
  const { banned } = loadPool(path.join(import.meta.dirname, '..', 'hub'));
  for (const good of ['Matsushita', 'Matsushita Bay', 'MatsushitaIsle']) assert.equal(checkName(good, { banned }).ok, true, good);
  for (const bad of ['Shit Bay', 'Shitty Isle', 'Matsushit']) assert.equal(checkName(bad, { banned }).ok, false, bad);
});

test('Q-12: privacy s1 no longer says the hub keeps a pairing machine\'s name (it takes none since M-8)', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { TABLES } = require('../hub/strings.js');
  const said = {
    en: 'the operating system, connector version and IP address of the machine asking to pair',
    vi: 'hệ điều hành, phiên bản bộ kết nối và địa chỉ IP của máy đang xin ghép',
    ja: 'ペアリングを求めているマシンの OS、コネクターのバージョン、IP アドレス',
    ko: '연결을 요청한 컴퓨터의 운영체제, 커넥터 버전, IP 주소',
    zh: '请求配对的电脑的操作系统、连接器版本和 IP 地址',
    es: 'el sistema operativo, la versión del conector y la dirección IP del equipo que pide vincularse',
    th: 'ระบบปฏิบัติการ เวอร์ชันของตัวเชื่อมต่อ และที่อยู่ IP ของเครื่องที่ขอจับคู่',
  };
  const old = { en: 'the name, operating system', vi: 'tên, hệ điều hành', ja: 'マシンの名前、OS', ko: '컴퓨터의 이름,',
    zh: '电脑的名字、', es: 'el nombre, el sistema', th: 'ชื่อ ระบบปฏิบัติการ' };
  for (const lang of LANGS) {
    const body = TABLES[lang]['privacy.s1.body'];
    assert.ok(body.includes(said[lang]), lang);
    assert.ok(!body.includes(old[lang]), lang);
  }
  const md = fs.readFileSync(path.join(import.meta.dirname, '..', 'docs', 'policy', 'privacy-vi.md'), 'utf8');
  assert.ok(md.includes(said.vi) && !md.includes(old.vi), 'the Vietnamese source says the same');
});

test('Q-13: the colour hint says the list dot shows the colour only while the island is online', () => {
  const said = { en: 'while your island is online', vi: 'khi đảo đang trực tuyến', ja: 'オンラインの間', ko: '온라인일 때',
    zh: '在线时', es: 'mientras tu isla está en línea', th: 'ขณะที่เกาะออนไลน์' };
  for (const lang of LANGS) assert.ok(t(lang, 'me.colorHint').includes(said[lang]), lang);
});

// H-14 (review I-1): the hub brands its own copy of claude-office.html on the server, so the tab and the boot line
// say "AI Terrarium" from the first byte; the file itself (the local page) is not touched.
const OFFICE_96C4D1D = '<title>Claude Office</title>\n<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
  '<link rel="stylesheet" href="/web/styles.css">\n<div id="root"><p class="boot">Loading the office… If it does not ' +
  'appear, restart the server (<code>node server.js</code>) — it predates this version of the page.</p></div>\n' +
  '<script type="module" src="/web/main.js"></script>\n';

test('H-14: withHubBrand rewrites the title and the boot line of the office page, nothing else', () => {
  const { withHubBrand } = require('../hub/csp.js');
  const out = withHubBrand(OFFICE_96C4D1D, 'Đang tải <AI> Terrarium…');
  assert.ok(out.startsWith('<title>AI Terrarium</title>\n'));
  assert.ok(out.includes('<div id="root"><p class="boot">Đang tải &lt;AI&gt; Terrarium…</p></div>'));
  assert.ok(!out.includes('Claude Office') && !out.includes('node server.js'));
  assert.equal(out.replace(/<title>[^<]*<\/title>/, '').replace(/<p class="boot">[\s\S]*?<\/p>/, ''),
    OFFICE_96C4D1D.replace(/<title>[^<]*<\/title>/, '').replace(/<p class="boot">[\s\S]*?<\/p>/, ''));
});

test('H-14: the hub serves the world page titled "AI Terrarium" with a loading line in the page language; CSP hashes match', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { inlineScriptHashes } = require('../hub/csp.js');
  const file = fs.readFileSync(path.join(import.meta.dirname, '..', 'claude-office.html'), 'utf8');
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    for (const [p, lang] of [['/', 'vi'], [`/i/${an.islandId}`, 'th'], ['/build', 'en']]) {
      const r = await page(h, p, [an.cookie], { 'accept-language': lang });
      assert.equal(r.status, 200, p);
      const body = await r.text();
      assert.ok(body.includes('<title>AI Terrarium</title>'), p);
      assert.ok(body.includes(`<p class="boot">${escapeHtml(t(lang, 'page.loading'))}</p>`), `${p} ${lang}`);
      assert.ok(!body.includes('Claude Office') && !body.includes('node server.js'), p);
      const csp = r.headers.get('content-security-policy');
      for (const hash of inlineScriptHashes(body)) assert.ok(csp.includes(hash), `${p}: ${hash}`);
      assert.match(csp, /script-src 'self'/);
    }
    assert.equal(fs.readFileSync(path.join(import.meta.dirname, '..', 'claude-office.html'), 'utf8'), file, 'the file is untouched');
  } finally { await h.close(); }
  for (const lang of LANGS) assert.match(t(lang, 'page.loading'), /AI Terrarium/, lang);
});

// Review M-1: machines still waiting to connect count against the limit, and an approval names the machine once,
// the same in the notice, the flash, the waiting row and the machine it becomes.
test('N-02: waiting approvals count against the machine limit; the approval names the machine as its row does', async () => {
  const { flashOf } = await import('./hub-helpers.mjs');
  const h = await startDevHub();
  try {
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const collect = async () => {
      const s = await startCode(h);
      await form(h, an, '/device/approve', { user_code: s.user_code });
      assert.equal((await postJson(h.url, '/api/v1/device/token', { device_code: s.device_code })).status, 200);
    };
    for (let i = 0; i < 3; i++) await collect();
    // 3 machines; approve two more that do not connect yet
    const w4 = await startCode(h);
    const a4 = await form(h, an, '/device/approve', { user_code: w4.user_code });
    assert.equal(flashOf(a4).name, 'Mac 4');
    const w5 = await startCode(h, 'linux');
    const a5 = await form(h, an, '/device/approve', { user_code: w5.user_code });
    assert.equal(a5.headers.get('location'), '/me');
    assert.equal(flashOf(a5).name, 'Linux 5', 'counted after the waiting one');
    const notices = h.hub.db.raw.prepare("SELECT data FROM notices WHERE kind='device_added' ORDER BY id").all()
      .map((n) => JSON.parse(n.data).name);
    assert.deepEqual(notices.slice(-2), ['Mac 4', 'Linux 5']);
    const me = await (await page(h, '/me', [an.cookie])).text();
    assert.ok(me.includes('>Mac 4</span>') && me.includes('>Linux 5</span>'), 'the waiting rows use the same names');
    assert.ok(has(me, 'en', 'me.devicesFull', { n: 5 }));
    // 3 + 2 waiting = 5: a sixth approval (and its lookup) is refused with the limit, not accepted
    const w6 = await startCode(h);
    for (const action of ['lookup', 'approve']) {
      const r = await form(h, an, `/device/${action}`, { user_code: w6.user_code });
      assert.equal(r.status, 302, action);
      assert.equal(r.headers.get('location'), '/device', action);
      assert.equal(flashOf(r).k, 'limit', action);
    }
    assert.equal(h.hub.db.getDeviceCodeByUserCode(w6.user_code).approved_user_id, null);
    // The machines connect in the other order and keep the names they were approved under.
    for (const w of [w5, w4]) assert.equal((await postJson(h.url, '/api/v1/device/token', { device_code: w.device_code })).status, 200);
    const names = h.hub.db.listDevices(an.islandId).map((d) => d.name).sort();
    assert.deepEqual(names, ['Linux 5', 'Mac 1', 'Mac 2', 'Mac 3', 'Mac 4']);
  } finally { await h.close(); }
});

// Review M-2: "banned" is the hide reason a ban stores and that lifting the ban looks for; an admin cannot type it.
test('N-06: an admin cannot hide an island with the reserved reason "banned"; a ban still hides and unban shows', async () => {
  const { flashOf } = await import('./hub-helpers.mjs');
  const h = await startDevHub();
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const bo = await devLogin(h.url, 'bo@example.com', 'Bo');
    for (const reason of ['banned', ' Banned ', 'BANNED']) {
      const r = await form(h, boss, '/admin/act', { do: 'hide', id: an.islandId, reason });
      assert.equal(r.status, 302);
      assert.deepEqual(flashOf(r), { k: 'error', code: 'reserved_reason' }, reason);
      assert.equal(h.hub.db.getIsland(an.islandId).hidden_at, null, reason);
      if (reason === 'banned') {
        const body = await (await page(h, '/admin', [boss.cookie, ...cookiesOf(r)], { 'accept-language': 'vi' })).text();
        assert.ok(has(body, 'vi', 'admin.error.reserved_reason'));
      }
    }
    const api = await json(h, boss, `/api/v1/admin/islands/${an.islandId}/hide`, { reason: 'banned' });
    assert.equal(api.status, 422);
    assert.equal((await api.json()).error.code, 'reserved_reason');
    assert.equal((await form(h, boss, '/admin/act', { do: 'hide', id: an.islandId, reason: 'banned words' })).status, 302);
    assert.equal(h.hub.db.getIsland(an.islandId).hidden_reason, 'banned words', 'a longer reason is fine');
    // the ban's own hide, and unban showing it again, still work
    const boId = String(userIdOf(h, bo.islandId));
    await form(h, boss, '/admin/act', { do: 'ban', id: boId, reason: 'spam' });
    assert.equal(h.hub.db.getIsland(bo.islandId).hidden_reason, 'banned');
    await form(h, boss, '/admin/act', { do: 'unban', id: boId });
    assert.equal(h.hub.db.getIsland(bo.islandId).hidden_at, null);
    for (const lang of LANGS) assert.ok(t(lang, 'admin.error.reserved_reason').includes('banned'), lang);
  } finally { await h.close(); }
});

// Review M-4: a ban and the closing of the island's reports are one transaction: all or nothing.
test('P-12: a ban closes the island\'s reports inside the ban\'s own transaction', async () => {
  const h = await startDevHub();
  try {
    const boss = await devLogin(h.url, 'boss@example.com', 'Boss');
    const an = await devLogin(h.url, 'an@example.com', 'An');
    const bo = await devLogin(h.url, 'bo@example.com', 'Bo');
    assert.equal((await reportIsland(h, an, bo.islandId, 'name')).status, 204);
    const id = String(userIdOf(h, bo.islandId));
    // closing the reports fails: nothing of the ban stays
    const real = h.hub.db.resolveIslandReports;
    h.hub.db.resolveIslandReports = () => { throw new Error('disk full'); };
    const r = await form(h, boss, '/admin/act', { do: 'ban', id, reason: 'spam' });
    h.hub.db.resolveIslandReports = real;
    assert.equal(r.status, 500);
    assert.equal(h.hub.db.getIsland(bo.islandId).hidden_at, null, 'the island is not hidden');
    assert.equal((await page(h, '/me', [bo.cookie])).status, 200, 'the account is not banned, its session lives');
    assert.equal(h.hub.db.listAudit({ limit: 100 }).filter((a) => a.action === 'user_banned').length, 0);
    assert.equal(h.hub.db.listReports({ open: true }).length, 1);
    // and when it works, both happen
    assert.equal((await form(h, boss, '/admin/act', { do: 'ban', id, reason: 'spam' })).status, 302);
    assert.equal(h.hub.db.listReports({ open: true }).length, 0);
    assert.equal(h.hub.db.listAudit({ limit: 100 }).filter((a) => a.action === 'report_resolved' && a.detail === 'by_ban').length, 1);
  } finally { await h.close(); }
});
