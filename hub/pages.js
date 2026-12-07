'use strict';
// Server-rendered HTML pages. EVERY dynamic value goes through escapeHtml (S18).
// ISLAND_COLORS is the fixed 8-colour palette; an island's colour is ISLAND_COLORS[hash(user.id) % 8].
// Every page function takes the page language first (strings.js LANGS; the caller picks it with langOf: the tr_lang
// cookie, else Accept-Language): welcomePage(lang), devicePage(lang, opts), mePage(lang, opts), deletePage(lang, opts),
// leftPage(lang), noticePage(lang, title, text), adminPage(lang, opts), errorPage(lang, status, message),
// policyPage(lang, kind, facts). All text is in strings.js. Every page's footer links /privacy and /terms.

const fs = require('node:fs');
const path = require('node:path');
const { t, has, formatDate, relTime, LANGS, LANG_NAMES } = require('./strings.js');
const { BAN_HIDE_REASON } = require('./members.js');

const ISLAND_COLORS = ['#e76f51', '#f4a261', '#e9c46a', '#8ab17d', '#2a9d8f', '#4a90d9', '#7b6cd9', '#d96ca8'];
// What each palette colour is called on /me (me.colorName.*, QA H-17): a screen reader says "Coral", not "#e76f51".
const COLOR_NAMES = ['coral', 'orange', 'yellow', 'green', 'teal', 'blue', 'violet', 'pink'];
// The command that pairs a machine, pinned to this release (review M-5): the same one the world guide shows
// (web/world-list.js CONNECT_PKG, kept equal to package.json by tests/world-list.test.mjs).
const PKG = require('../package.json');
const connectCmd = (origin) => `npx ${PKG.name}@${PKG.version} connect --hub ${origin}`;

const escapeHtml = (s) => String(s == null ? '' : s).replace(/[&<>"'`]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' })[c]);

// Pages carry no script at all. Fonts come from Google Fonts like the world page; the logo is an inline data: image,
// the tab's icon the hub's own /favicon.ico (img-src 'self').
const PAGE_CSP = "default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; " +
  "img-src 'self' data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'";

let LOGO = '';
try { LOGO = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, '..', 'assets', 'logo.png')).toString('base64'); } catch { /* no logo */ }

const FONTS = 'https://fonts.googleapis.com/css2?family=Pixelify+Sans:wght@500;600;700&family=JetBrains+Mono:wght@400;600&display=swap';
// Thai (QA Q-01): neither face has Thai letters, and the browser's monospaced fallback spaces them apart ("เ ก า ะ").
// A Thai page also loads Noto Sans Thai, next after each face, and its labels lose their letter-spacing.
const FONTS_TH = FONTS.replace('&display=swap', '&family=Noto+Sans+Thai:wght@400;600;700&display=swap');
const CSS_TH = "body,input[type=text],input[type=search],input.plain,.code{font-family:'JetBrains Mono','Noto Sans Thai',ui-monospace,monospace}" +
  "h1,h2,.btn,.brand,.avatar{font-family:'Pixelify Sans','Noto Sans Thai',monospace}.label{letter-spacing:0}";

const CSS = `
:root{--bg:#0e1117;--surface:#151a24;--raise:#1b2130;--well:#0b0f17;--border:#2a3142;--fg:#e6e9ef;--muted:#8b93a7;--accent:#7fb2ff;
--ok:#46a758;--ok-bg:#2f7a40;--ok-edge:#1f5a2d;--warn:#ffd166;--danger:#c9373c;--danger-edge:#8f2226;color-scheme:dark}
*{box-sizing:border-box}
html{background:var(--bg)}
body{margin:0;min-height:100vh;color:var(--fg);font:15px/1.6 'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,monospace;
background:radial-gradient(1px 1px at 12% 14%,#ffffff99 50%,transparent 51%),radial-gradient(1px 1px at 78% 9%,#ffffff80 50%,transparent 51%),
radial-gradient(2px 2px at 64% 26%,#ffffff70 50%,transparent 51%),radial-gradient(1px 1px at 31% 6%,#ffffff70 50%,transparent 51%),
radial-gradient(1px 1px at 91% 33%,#ffffff60 50%,transparent 51%),radial-gradient(2px 2px at 6% 38%,#ffffff50 50%,transparent 51%),
linear-gradient(180deg,#0b1633 0%,#0e1117 62%) fixed;
padding-block:40px 56px;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px))}
.wrap{max-width:30rem;margin:0 auto;display:flex;flex-direction:column;gap:20px}
.wrap.wide{max-width:46rem}
.wrap>header{display:flex}
.wrap>main,.wrap>footer{display:flex;flex-direction:column;gap:20px}
.brand{display:flex;align-items:center;gap:10px;color:var(--fg);text-decoration:none;font:700 17px 'Pixelify Sans',monospace;letter-spacing:.06em;text-transform:uppercase;align-self:flex-start}
.brand img{width:36px;height:36px;image-rendering:pixelated}
.card{background:var(--surface);border:2px solid var(--border);box-shadow:6px 6px 0 #05070b;padding:28px;display:flex;flex-direction:column;gap:16px;min-width:0}
.hero{align-items:center;text-align:center}
.hero img{width:120px;height:120px;image-rendering:pixelated}
h1{font:600 26px/1.25 'Pixelify Sans',monospace;margin:0;text-wrap:balance}
h2{font:600 18px/1.3 'Pixelify Sans',monospace;margin:0}
p{margin:0}
a{color:var(--accent)}
.muted{color:var(--muted)}
.small{font-size:12px}
.label{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
.row{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.row form{margin:0}
.spread{justify-content:space-between}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;font:600 15px/1 'Pixelify Sans',monospace;padding:11px 18px;
border:2px solid var(--border);background:var(--raise);color:var(--fg);cursor:pointer;text-decoration:none;box-shadow:inset 0 -3px 0 #00000066}
.btn:hover{filter:brightness(1.15)}
.btn:active{transform:translateY(2px);box-shadow:none}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.btn.ok{background:var(--ok-bg);border-color:var(--ok-edge);color:#fff}
.btn.danger{background:var(--danger);border-color:var(--danger-edge);color:#fff}
.btn.ghost{background:transparent}
.btn.sm{font-size:13px;padding:7px 12px}
.btn.wide{width:100%}
.btn[aria-disabled=true]{opacity:.45;cursor:not-allowed;filter:none;transform:none}
.link-danger{color:#ff8a8d}
.notice{border-left:4px solid var(--warn);background:#2a2412;padding:12px 14px;color:#f3e3b0;display:flex;flex-direction:column;gap:8px}
.notice.bad{border-left-color:var(--danger);background:#2a1416;color:#f5c2c4}
.notice.ok{border-left-color:var(--ok);background:#14261a;color:#c6ecd0}
.code{font:600 30px/1 'JetBrains Mono',monospace;letter-spacing:.22em;padding:16px;background:var(--well);border:2px dashed var(--border);text-align:center;color:var(--warn)}
input[type=text],input[type=search]{font:600 22px 'JetBrains Mono',monospace;letter-spacing:.25em;text-transform:uppercase;text-align:center;width:100%;padding:12px;
background:var(--well);color:var(--fg);border:2px solid var(--border);border-radius:0}
input.plain{font:15px 'JetBrains Mono',monospace;letter-spacing:0;text-transform:none;text-align:left;padding:10px 12px}
.device{display:flex;gap:14px;align-items:center;padding:14px;background:var(--raise);border:2px solid var(--border);min-width:0}
.device div{min-width:0;display:flex;flex-direction:column;gap:2px}
.device strong{font-size:17px;overflow-wrap:anywhere}
.pix{flex:none;display:block}
.list{display:flex;flex-direction:column;gap:10px}
.item{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;padding:12px 14px;background:var(--raise);border:2px solid var(--border)}
.item .name{font-weight:600;flex:1 1 10rem;min-width:0;overflow-wrap:anywhere}
.item .meta{flex:1 1 100%;font-size:12px;color:var(--muted)}
.item.off{border-style:dashed}
.item .notice{flex:1 1 100%}
.pill{font-size:11px;padding:2px 8px;border:1px solid currentColor;white-space:nowrap}
.pill.sending{color:var(--ok)}.pill.private{color:var(--muted)}.pill.offline{color:var(--warn)}.pill.waiting{color:var(--accent)}
.field{display:flex;flex-direction:column;gap:6px}
.swatches{display:flex;flex-wrap:wrap;gap:10px}
.swatches label{cursor:pointer;position:relative}
.swatches input{position:absolute;opacity:0;width:1px;height:1px}
.swatches span{display:block;width:32px;height:32px;box-shadow:inset 0 -4px 0 #00000055}
.swatches input:checked+span{outline:3px solid var(--fg);outline-offset:3px}
.swatches input:focus-visible+span{outline:3px solid var(--accent);outline-offset:3px}
.who{display:flex;gap:14px;align-items:center;min-width:0}
.who div{min-width:0}
.who .email{color:var(--muted);overflow-wrap:anywhere}
.avatar{width:52px;height:52px;display:flex;align-items:center;justify-content:center;font:700 24px 'Pixelify Sans',monospace;color:#fff;flex:none;box-shadow:inset 0 -5px 0 #00000055}
.foot{font-size:12px;color:var(--muted);text-align:center}
.ask{font-size:13px;overflow-wrap:anywhere}
.email{overflow-wrap:anywhere}
.item details summary{cursor:pointer;color:var(--accent);width:max-content}
.item details[open] summary{margin-bottom:6px}
.item details .row input{flex:1 1 10rem;min-width:0;width:auto}
.sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.langs{display:flex;flex-wrap:wrap;justify-content:center;gap:4px 14px}
.langs strong{color:var(--fg)}
.links{display:flex;flex-wrap:wrap;justify-content:center;gap:4px 14px}
.prose{display:flex;flex-direction:column;gap:10px}
.prose ul{margin:0;padding-left:1.3em;display:flex;flex-direction:column;gap:6px}
.cmd{margin:0;padding:10px 12px;background:var(--well);border:2px solid var(--border);overflow-x:auto;font-size:13px}
@media (max-width:480px){.card{padding:20px}h1{font-size:22px}.code{font-size:24px}.swatches{gap:6px}}
`;

// The language switch (QA H-09, P-07): links to `path?lang=xx`, which server.js answers with the tr_lang cookie and a
// redirect back to path. No script. Only pages that are a plain GET of their path pass one.
function langSwitch(lang, path) {
  if (!path) return '';
  const items = LANGS.map((l) => (l === lang ? `<strong aria-current="true" lang="${l}">${escapeHtml(LANG_NAMES[l])}</strong>`
    : `<a href="${escapeHtml(path)}?lang=${l}" hreflang="${l}" lang="${l}">${escapeHtml(LANG_NAMES[l])}</a>`));
  return `<nav class="foot langs" aria-label="${escapeHtml(t(lang, 'page.language'))}">${items.join('')}</nav>`;
}

// path: the page's own path, for the language switch (none: no switch); cls: one more class on the wrapper.
// Landmarks (QA H-17): the brand in <header>, the page in <main>, the notes, policy links and languages in <footer>.
function layout(lang, title, body, { wide = false, head = '', path = null, cls = '' } = {}) {
  const brand = `<a class="brand" href="/">${LOGO ? `<img src="${LOGO}" alt="">` : ''}AI Terrarium</a>`;
  return `<!doctype html><html lang="${escapeHtml(lang)}"><head><meta charset="utf-8">` +
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
    `<title>${escapeHtml(title)} · AI Terrarium</title><link rel="icon" type="image/png" href="/favicon.ico">${head}` +
    `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="${lang === 'th' ? FONTS_TH : FONTS}">` +
    `<style>${CSS}${lang === 'th' ? CSS_TH : ''}</style></head>` +
    `<body><div class="wrap${wide ? ' wide' : ''}${cls ? ` ${cls}` : ''}"><header>${brand}</header><main>${body}</main>` +
    `<footer><p class="foot">${escapeHtml(t(lang, 'page.foot'))}</p>` +
    `<nav class="foot links" aria-label="${escapeHtml(t(lang, 'page.links'))}"><a href="/privacy">` +
    `${escapeHtml(t(lang, 'page.privacy'))}</a><a href="/terms">${escapeHtml(t(lang, 'page.terms'))}</a></nav>` +
    `${langSwitch(lang, path)}</footer></div></body></html>`;
}

// Small pixel icons drawn on a 16x16 grid.
const rects = (fill, list) => list.map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`).join('');
const svg = (size, inner) => `<svg class="pix" width="${size}" height="${size}" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">${inner}</svg>`;
const ICON = {
  computer: (s = 52) => svg(s, rects('#2a3142', [[1, 2, 14, 10], [7, 12, 2, 2], [4, 14, 8, 1]]) + rects('#7fb2ff', [[2, 3, 12, 8]]) +
    rects('#e6e9ef', [[3, 4, 4, 1]]) + rects('#cfe0ff', [[3, 6, 7, 1], [3, 8, 5, 1]])),
  check: (s = 64) => svg(s, rects('#46a758', [[0, 0, 16, 16]]) + rects('#2f7a40', [[0, 14, 16, 2]]) +
    rects('#ffffff', [[3, 7, 2, 2], [4, 8, 2, 2], [5, 9, 2, 2], [6, 10, 2, 2], [7, 9, 2, 2], [8, 8, 2, 2], [9, 7, 2, 2], [10, 6, 2, 2], [11, 5, 2, 2], [12, 4, 2, 2]])),
  cross: (s = 64) => svg(s, rects('#e5484d', [[0, 0, 16, 16]]) + rects('#a8292d', [[0, 14, 16, 2]]) +
    rects('#ffffff', [[4, 3, 2, 2], [6, 5, 2, 2], [8, 7, 2, 2], [10, 9, 2, 2], [10, 3, 2, 2], [8, 5, 2, 2], [6, 7, 2, 2], [4, 9, 2, 2]])),
  lock: (s = 64) => svg(s, rects('#8b93a7', [[5, 1, 6, 2], [4, 2, 2, 5], [10, 2, 2, 5]]) + rects('#ffd166', [[2, 7, 12, 8]]) +
    rects('#b8902f', [[2, 13, 12, 2]]) + rects('#2a2412', [[7, 9, 2, 3]])),
};

const when = (lang, ms) => (ms == null ? '-' : formatDate(lang, ms, { time: true }));
// A time as people read it (QA H-13): relative to the server clock ("3 minutes ago"), the exact UTC time on hover.
// Already escaped HTML.
const ago = (lang, ms, now) => (ms == null ? '-' : `<time datetime="${new Date(ms).toISOString()}" ` +
  `title="${escapeHtml(formatDate(lang, ms, { time: true }))}">${escapeHtml(relTime(lang, ms, now))}</time>`);
const DAY_MS = 86400000;
const nextUtcDay = (now) => (Math.floor(now / DAY_MS) + 1) * DAY_MS; // when the daily rename count starts again
const safeColor = (c) => (/^#[0-9a-fA-F]{6}$/.test(c) ? c : '#888888');
const csrfField = (csrf) => `<input type="hidden" name="csrf" value="${escapeHtml(csrf)}">`;
// The escaped text of a key: the pages' shorthand.
const tx = (lang) => (key, params) => escapeHtml(t(lang, key, params));

// A one-shot notice (flash.js) as a page shows it: only the keys in `table` (flash key -> {key: strings key, bad?,
// params?(flash, lang) -> params}); anything else shows nothing. Values are escaped like every other text.
function flashNotice(lang, flash, table) {
  const f = flash && Object.prototype.hasOwnProperty.call(table, flash.k) ? table[flash.k] : null;
  if (!f) return '';
  const text = escapeHtml(t(lang, f.key, f.params ? f.params(flash, lang) : undefined));
  return f.bad ? `<p class="notice bad" role="alert">${text}</p>` : `<p class="notice ok" role="status">${text}</p>`;
}

const WELCOME_FLASH = {
  signed_out: { key: 'welcome.signedOut' },
};

// welcomePage(lang, {flash}): the signed-out start page; flash = a sign-out's notice.
function welcomePage(lang, { flash = null } = {}) {
  const T = tx(lang);
  return layout(lang, t(lang, 'welcome.title'), flashNotice(lang, flash, WELCOME_FLASH) +
    `<section class="card hero">${LOGO ? `<img src="${LOGO}" alt="">` : ''}<h1>${T('welcome.heading')}</h1>` +
    `<p class="muted">${T('welcome.text')}</p>` +
    `<a class="btn ok wide" href="/auth/login">${T('welcome.signIn')}</a></section>`, { path: '/' });
}

// devicePage(lang, {csrf, error, device, limit, origin})
//   error: 'wrongCode' | 'locked' | 'waitlist' (a device.error.* key)
//   device = {name, os ('macos' | 'windows' | 'linux' | 'other'), connectorVer, from (country or IP), ageMin, userCode}
// - nothing: the form where the user types the code (never prefilled), under the command whose connector prints it
//   (origin: the hub's address, QA P-10);
// - device: the approval page (name, system, connector, origin, age, the two buttons);
// - limit (a number): the island is full, with a link to /me.
// Approve and deny land on /me with a notice (ME_FLASH device_approved / device_denied).
function devicePage(lang, { csrf, error, device, limit, origin = '' } = {}) {
  const T = tx(lang);
  const err = error ? `<p class="notice bad" role="alert">${T(`device.error.${error}`)}</p>` : '';
  if (limit) {
    return layout(lang, t(lang, 'device.limitTitle'), `<section class="card hero">${ICON.lock()}` +
      `<h1>${T('device.limitTitle')}</h1><p class="muted">${T('device.limit', { n: limit })}</p>` +
      `<a class="btn ok wide" href="/me">${T('device.toMe')}</a></section>`);
  }
  if (device) {
    const fact = (label, value) => `<span class="muted small">${label}: ${value ? escapeHtml(value) : T('device.unknown')}</span>`;
    const button = (action, cls, text) => `<form method="post" action="/device/${action}">${csrfField(csrf)}` +
      `<input type="hidden" name="user_code" value="${escapeHtml(device.userCode)}">` +
      `<button class="btn ${cls}" type="submit">${text}</button></form>`;
    const os = has(`device.os.${device.os}`) ? t(lang, `device.os.${device.os}`) : t(lang, 'device.os.other');
    const ago = device.ageMin < 1 ? T('device.agoNow') : device.ageMin === 1 ? T('device.agoOne')
      : T('device.ago', { n: device.ageMin });
    return layout(lang, t(lang, 'device.confirmDoc'), `<section class="card"><h1>${T('device.confirmTitle')}</h1>${err}` +
      `<div class="device">${ICON.computer()}<div><span class="label">${T('device.nameLabel')}</span>` +
      `<strong>${escapeHtml(device.name)}</strong>${fact(T('device.osLabel'), os)}` +
      `${fact(T('device.connectorLabel'), device.connectorVer)}` +
      `${fact(T('device.fromLabel'), device.from)}<span class="muted small">${ago}</span></div></div>` +
      `<div class="field"><span class="label">${T('device.codeShown')}</span>` +
      `<div class="code">${escapeHtml(device.userCode)}</div></div>` +
      `<p class="notice">${T('device.warn')}</p>` +
      `<div class="row">${button('approve', 'ok', T('device.approve'))}${button('deny', 'ghost', T('device.deny'))}</div>` +
      '</section>');
  }
  // The code field has a visible label; its error sits under it and is tied to it (QA H-17).
  const codeErr = error ? `<p class="notice bad" role="alert" id="code-err">${T(`device.error.${error}`)}</p>` : '';
  return layout(lang, t(lang, 'device.formTitle'), `<section class="card"><h1>${T('device.formTitle')}</h1>` +
    `<p class="muted">${T('device.formHint')}</p><pre class="cmd"><code>${escapeHtml(connectCmd(origin))}</code></pre>` +
    `<form method="post" action="/device/lookup" class="field">${csrfField(csrf)}` +
    `<label class="field"><span class="label">${T('device.codeLabel')}</span><input type="text" name="user_code"` +
    `${error ? ' aria-invalid="true" aria-describedby="code-err"' : ''} placeholder="XXXX-XXXX" autocomplete="off" ` +
    `autocapitalize="characters" maxlength="12" required></label>${codeErr}` +
    `<button class="btn ok wide" type="submit">${T('device.next')}</button></form></section>`, { path: '/device' });
}

// The key of an error {code, reason, device, noIsland} from me.js.
function meErrorKey(e) {
  if (e.code === 'name_invalid') {
    const key = `me.error.${e.device ? 'device' : 'name'}.${e.reason}`;
    return has(key) ? key : 'me.error.invalid';
  }
  if (e.code === 'not_found') return e.noIsland ? 'me.error.no_island' : 'me.error.no_device';
  return has(`me.error.${e.code}`) ? `me.error.${e.code}` : 'me.error.invalid';
}

// mePage(lang, {csrf, email, island: {id, name, color, hidden, hiddenReason?, private, removalAt?} | null,
//         waitlist: {position} | null, devices: [{id, name, os, connectorVer, createdAt, lastUsedAt}],
//         pending: [{name, expiresAt}] (approved, the machine not connected yet: a row without actions, QA N-02),
//         notices: [{id, kind, data, at}], limits: {renamesLeft, devicesLeft}, colors, now (ms), origin (the hub's
//         address, for the pairing command), role ('owner' shows the Admin link),
//         error: {code, reason, value?, device?, deviceId?, noIsland?, retryAt?} | null, flash: a ME_FLASH notice | null})
// The one-shot notices /me shows after a form (flash.js); a refused value comes as `error` instead.
const ME_FLASH = {
  saved: { key: 'me.done.saved' },
  private_on: { key: 'me.done.privateOn' },
  private_off: { key: 'me.done.privateOff' },
  device_renamed: { key: 'me.done.deviceRenamed' },
  device_revoked: { key: 'me.done.deviceRevoked' },
  device_approved: { key: 'device.approved', params: (f) => ({ name: typeof f.name === 'string' ? f.name : '' }) },
  device_denied: { key: 'device.denied' },
};

function mePage(lang, { csrf, email, island, waitlist, devices = [], pending = [], notices = [], limits = {}, colors = ISLAND_COLORS,
  error = null, flash = null, now = Date.now(), origin = '', role = 'member' } = {}) {
  const T = tx(lang);
  const e = (s) => escapeHtml(s);
  const post = (action, inner, cls = '') => `<form method="post" action="${action}"${cls ? ` class="${cls}"` : ''}>` +
    `${csrfField(csrf)}${inner}</form>`;
  const who = `<section class="card"><div class="row spread"><div><h1>${T('me.title')}</h1>` +
    `<p class="email">${e(email || '')}</p></div>` +
    post('/auth/logout', `<button class="btn ghost sm" type="submit">${T('me.signOut')}</button>`) + '</div></section>';
  // The rename limit says when the count starts again (US-03 AC4): relative, and the exact UTC time.
  const retryAt = error && error.code === 'rate_limited' ? error.retryAt ?? nextUtcDay(now) : null;
  const errParams = retryAt == null ? undefined
    : { wait: relTime(lang, retryAt, now), time: formatDate(lang, retryAt, { time: true }) };
  // An error of the island form sits under the name field, a machine rename's in that machine's row, each tied to its
  // field (QA H-17); any other at the top.
  const errText = error ? T(meErrorKey(error), errParams) : '';
  const nameErr = !!(island && error && !error.device && error.value != null);
  const devErrAt = error && error.device && error.deviceId ? devices.findIndex((d) => d.id === error.deviceId) : -1;
  const fieldErr = (id) => `<p class="notice bad" role="alert" id="${id}">${errText}</p>`;
  const invalid = (id) => ` aria-invalid="true" aria-describedby="${id}"`;
  const err = (error && !nameErr && devErrAt < 0 ? `<p class="notice bad" role="alert">${errText}</p>` : '') +
    flashNotice(lang, flash, ME_FLASH);
  const noticeItems = notices.map((n) => {
    const key = `me.notice.${n.kind}`;
    const text = has(key) ? t(lang, key, { name: (n.data && n.data.name) || '?' }) : n.kind;
    return `<p>${e(text)} <span class="muted small">${ago(lang, n.at, now)}</span></p>`;
  }).join('');
  const noticeBox = notices.length ? `<section class="card"><h2>${T('me.notices')}</h2><div class="notice">${noticeItems}` +
    post('/me/notices/read', `<input type="hidden" name="ids" value="${e(notices.map((n) => n.id).join(','))}">` +
      `<button class="btn ghost sm" type="submit">${T('me.markRead')}</button>`) + '</div></section>' : '';
  let isl;
  if (island) {
    const nameValue = error && error.value != null && !error.device ? error.value : island.name;
    const renames = limits.renamesLeft ?? 0;
    const flags = (island.hidden ? `<p class="notice bad">${T('me.hidden')}` +
      (island.hiddenReason ? ` ${T('me.hiddenReason', { reason: island.hiddenReason })}` : '') + '</p>' : '') +
      (island.removalAt != null ? `<p class="notice">${T('me.removal', { date: when(lang, island.removalAt) })}</p>` : '');
    isl = `<section class="card"><h2>${T('me.island')}</h2>${flags}` +
      post('/me/island', `<label class="field"><span class="label">${T('me.islandName')}</span>` +
        `<input class="plain" type="text" name="name"${nameErr ? invalid('name-err') : ''} value="${e(nameValue)}" ` +
        `maxlength="24" required></label>${nameErr ? fieldErr('name-err') : ''}` +
        `<span class="muted small">${renames === 0 ? T('me.renamesNone', { wait: relTime(lang, nextUtcDay(now), now) })
          : renames === 1 ? T('me.renamesLeftOne') : T('me.renamesLeft', { n: renames })}</span>` +
        '<fieldset class="field" style="border:0;padding:0;margin:0" aria-describedby="color-hint">' +
        `<legend class="label" style="padding:0;margin-bottom:6px">${T('me.color')}</legend><div class="swatches">` +
        colors.map((col) => {
          const i = ISLAND_COLORS.indexOf(col);
          const name = i < 0 ? e(col) : T(`me.colorName.${COLOR_NAMES[i]}`);
          return `<label title="${name}"><input type="radio" name="color" value="${e(col)}"` +
            `${col === island.color ? ' checked' : ''}><span style="background:${e(safeColor(col))}"></span>` +
            `<span class="sr">${name}</span></label>`;
        }).join('') +
        `</div><span class="muted small" id="color-hint">${T('me.colorHint')}</span></fieldset><div class="row"><button class="btn ok" type="submit">${T('me.save')}</button></div>`,
      'field') +
      `<div class="field"><span class="label">${T('me.privateTitle')}</span>` +
      `<p class="muted">${T(island.private ? 'me.privateOn' : 'me.privateOff')}</p>` +
      post('/me/private', `<input type="hidden" name="on" value="${island.private ? '0' : '1'}">` +
        `<button class="btn ghost sm" type="submit">${T(island.private ? 'me.makePublic' : 'me.makePrivate')}</button>`) +
      '</div></section>';
  } else {
    isl = `<section class="card"><h2>${T('me.island')}</h2>` +
      `<p class="muted">${T('me.waitlist', { n: waitlist ? waitlist.position : '?' })}</p></section>`;
  }
  const items = devices.map((d, i) => {
    // The row's Revoke and Rename are told apart by the machine's name (aria-describedby).
    const nameId = `dev-${i}`;
    const bad = i === devErrAt;
    const hid = `<input type="hidden" name="device_id" value="${e(d.id)}">`;
    // What the machine does now (US-12 AC1, QA H-06): sending, online but private, offline, or paired and silent.
    const state = d.send === 'offline' && d.lastUsedAt == null ? 'waiting'
      : ['sending', 'private', 'offline'].includes(d.send) ? d.send : 'offline';
    const os = has(`device.os.${d.os}`) ? T(`device.os.${d.os}`) : T('device.os.other');
    // "never sent" only when the pill does not already say so (QA Q-08).
    const meta = `${os}${d.connectorVer ? ` · ${T('device.connectorLabel')} ${e(d.connectorVer)}` : ''} · ` +
      `${T('me.pairedAt')} ${ago(lang, d.createdAt, now)}` +
      (d.lastUsedAt == null ? (state === 'waiting' ? '' : ` · ${T('me.neverSent')}`)
        : ` · ${T('me.lastSent')} ${ago(lang, d.lastUsedAt, now)}`);
    return `<div class="item${state === 'offline' ? ' off' : ''}"><span class="name" id="${nameId}">${e(d.name)}</span>` +
      `<span class="pill ${state}">${T(`me.state.${state}`)}</span>` +
      `<a class="btn danger sm" href="/me/devices/revoke?device_id=${encodeURIComponent(d.id)}" ` +
      `aria-describedby="${nameId}">${T('me.revoke')}</a>` +
      `<span class="meta">${meta}</span>` +
      // The rename field folds away (QA Q-08: five open fields took a screen), open when its name was refused.
      `<details class="meta"${bad ? ' open' : ''}><summary aria-describedby="${nameId}">${T('me.renameOpen')}</summary>` +
      post('/me/devices/rename', `${hid}<span class="row"><input class="plain" type="text" name="name" ` +
        `aria-label="${T('me.machineName')}" value="${e(d.name)}" maxlength="32" required${bad ? invalid('dev-err') : ''}>` +
        `<button class="btn ghost sm" type="submit" aria-describedby="${nameId}">${T('me.rename')}</button></span>`) +
      `</details>${bad ? fieldErr('dev-err') : ''}</div>`;
  }).join('');
  // An approved machine that has not connected yet: its name and when the approval lapses; rename and revoke come
  // with the real row, a moment later.
  const waiting = pending.map((p) => `<div class="item"><span class="name">${e(p.name)}</span>` +
    `<span class="pill waiting">${T('me.state.connecting')}</span>` +
    `<span class="meta">${T('me.pendingMeta', { wait: relTime(lang, p.expiresAt, now) })}</span></div>`).join('');
  const total = devices.length + pending.length;
  const left = Math.max(0, (limits.devicesLeft ?? 0) - pending.length);
  // At the limit the pairing would be refused after the command and the code (QA H-30): no link, and why.
  const pairBtn = left > 0 || !total ? `<a class="btn ghost sm" href="/device">${T('me.pairNew')}</a>`
    : `<a class="btn ghost sm" role="link" aria-disabled="true">${T('me.pairNew')}</a>`;
  const machines = island ? `<section class="card"><div class="row spread"><h2>${T('me.machines')}</h2>${pairBtn}</div>` +
    (total ? `<div class="list">${items}${waiting}</div>`
      : `<p class="muted">${T(island.paired ? 'me.noMachinesAgain' : 'me.noMachines')}</p>` +
        `<p class="small">${T('me.noMachinesHow')}</p><pre class="cmd"><code>${e(connectCmd(origin))}</code></pre>`) +
    `<p class="muted small">${left === 0 && total ? T('me.devicesFull', { n: total })
      : left === 1 ? T('me.devicesLeftOne') : T('me.devicesLeft', { n: left })}</p></section>` : '';
  // The hub's admins reach /admin from here (QA H-15a).
  const nav = `<div class="row spread"><span class="row"><a class="btn ok" href="/">${T('me.toWorld')}</a>` +
    `${role === 'owner' ? `<a class="btn ghost" href="/admin">${T('me.adminLink')}</a>` : ''}</span>` +
    `<a class="link-danger small" href="/me/delete">${T('me.deleteLink')}</a></div>`;
  return layout(lang, t(lang, 'me.title'), `${who}${err}${noticeBox}${isl}${machines}${nav}`, { wide: true, path: '/me' });
}

// The delete step: type the island name (or "delete" without an island), then the button. mismatch: the name typed
// was not the island's.
function deletePage(lang, { csrf, islandName, mismatch = false } = {}) {
  const T = tx(lang);
  // The field is named by the visible instruction itself, in its own case (the name must be typed as written), and a
  // mismatch is tied to it (QA H-17).
  const err = mismatch ? `<p class="notice bad" role="alert" id="confirm-err">${T('me.error.confirm_mismatch')}</p>` : '';
  const ask = islandName != null ? T('me.deleteType', { name: islandName }) : T('me.deleteTypeNoIsland');
  return layout(lang, t(lang, 'me.deleteDoc'), `<section class="card">${ICON.cross(48)}<h1>${T('me.deleteTitle')}</h1>` +
    `<div class="notice bad"><p>${T('me.deleteWarn')}</p></div>` +
    `<form method="post" action="/me/delete" class="field">${csrfField(csrf)}` +
    `<label class="field"><span class="ask">${ask}</span>` +
    `<input class="plain" type="text" name="confirm"${mismatch ? ' aria-invalid="true" aria-describedby="confirm-err"' : ''} ` +
    `autocomplete="off" required></label>${err}<div class="row"><button class="btn danger" type="submit">${T('me.deleteButton')}</button>` +
    `<a class="btn ghost" href="/me">${T('me.back')}</a></div></form></section>`, { path: '/me/delete' });
}

// After an account deletion: when this Google account may sign up again (until, ms), and the way back to the start.
// No sign-in button: signing in is refused until then (FR-A12).
function leftPage(lang, { until } = {}) {
  const T = tx(lang);
  return layout(lang, t(lang, 'me.leftTitle'), `<section class="card hero">${ICON.check()}<h1>${T('me.leftTitle')}</h1>` +
    `<p class="muted">${T('me.left', { date: formatDate(lang, until) })}</p>` +
    `<a class="btn ghost wide" href="/">${T('me.toStart')}</a></section>`);
}

// confirmPage(lang, {title, text, csrf, action, fields, button, back, reason, reasonError}): the one confirm step of every
// destructive action (QA P-06: admin delete, rename and ban, revoke on /me). title and text (already translated) say
// what will happen; the form posts `fields` with the CSRF field to `action` (and asks a reason when reason is true);
// back is the way out; reasonError (translated text): why the reason was refused, shown by its field (QA N-07). The
// GET that shows it changes nothing.
function confirmPage(lang, { title, text, csrf, action, fields = {}, button, back, reason = false, reasonError = null }) {
  const T = tx(lang);
  const hidden = Object.entries(fields).filter(([, v]) => v != null && v !== '')
    .map(([k, v]) => `<input type="hidden" name="${escapeHtml(k)}" value="${escapeHtml(v)}">`).join('');
  return layout(lang, title, `<section class="card">${ICON.cross(48)}<h1>${escapeHtml(title)}</h1>` +
    `<div class="notice bad"><p>${escapeHtml(text)}</p></div>` +
    `<form method="post" action="${escapeHtml(action)}" class="field">${csrfField(csrf)}${hidden}` +
    (reason ? `<label class="field"><span class="label">${T('admin.reasonLabel')}</span>` +
      '<input class="plain" type="text" name="reason" maxlength="200" autocomplete="off" required' +
      `${reasonError ? ' aria-invalid="true" aria-describedby="reason-err"' : ''}></label>` +
      (reasonError ? `<p class="notice bad" role="alert" id="reason-err">${escapeHtml(reasonError)}</p>` : '') : '') +
    `<div class="row"><button class="btn danger" type="submit">${escapeHtml(button)}</button>` +
    `<a class="btn ghost" href="${escapeHtml(back)}">${T('page.cancel')}</a></div></form></section>`);
}

// A plain message page (sign-in refusals: blocked, rejoin wait, sign-up limit; admins only). title and text are
// already translated; they are escaped here.
function noticePage(lang, title, text) {
  return layout(lang, title, `<section class="card hero">${ICON.lock()}<h1>${escapeHtml(title)}</h1>` +
    `<p class="muted">${escapeHtml(text)}</p><div class="row" style="justify-content:center">` +
    '<a class="btn ghost" href="/">AI Terrarium</a></div></section>');
}

// /admin (QA N-05): on a desktop the tables keep whole words (break-word, not anywhere, which shrinks a column to one
// letter); on a phone each row is a block of labelled cells (the column name from data-label), so the page never
// scrolls sideways. The actions of a row sit in .acts, apart from each other.
const ADMIN_CSS = '<style>.tbl{width:100%;border-collapse:collapse;font-size:13px}' +
  '.tbl th{text-align:left;font-weight:600;color:var(--muted);padding:4px 6px}' +
  '.tbl td{border-top:1px solid var(--border);padding:8px 6px;vertical-align:top;overflow-wrap:break-word}' +
  '.acts{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.acts form{display:flex;flex-wrap:wrap;gap:6px;margin:0}' +
  '.tbl input.plain{width:9rem}.wrap.wide.admin{max-width:72rem}.admin input[type=search]{width:auto;flex:1 1 16rem;min-width:0}' +
  '@media (max-width:640px){.tbl thead{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)}' +
  '.tbl,.tbl tbody,.tbl tr,.tbl td{display:block;width:100%}.tbl tr{border-top:1px solid var(--border);padding:10px 0}' +
  '.tbl td{border:0;padding:3px 0}.tbl td:empty{display:none}' +
  '.tbl td::before{content:attr(data-label);display:block;font-size:11px;color:var(--muted)}' +
  '.tbl input.plain{width:auto;flex:1 1 10rem;min-width:0}}</style>';

// adminPage(lang, {csrf, q, islands, users, reports, audit, error: {code} | null, next: {islands, users}, flash}) —
// the shapes of admin.js's list items. Forms post to /admin/act {csrf, do, id, reason?, q?}; search is GET /admin?q=.
// The one-shot notices /admin shows after a form (flash.js).
const ADMIN_FLASH = {
  done_hide: { key: 'admin.done.hide' },
  done_unhide: { key: 'admin.done.unhide' },
  done_rename: { key: 'admin.done.rename', params: (f) => ({ name: typeof f.name === 'string' ? f.name : '' }) },
  done_delete: { key: 'admin.done.delete' },
  done_ban: { key: 'admin.done.ban' },
  done_unban: { key: 'admin.done.unban' },
  done_resolve: { key: 'admin.done.resolve' },
};

function adminPage(lang, { csrf, q = '', islands = [], users = [], reports = [], audit = [], error = null,
  next = {}, flash = null, now = Date.now() } = {}) {
  const T = tx(lang);
  const e = (s) => escapeHtml(s);
  // Every form carries the search, so the redirect comes back to the same list.
  const keepQ = q ? `<input type="hidden" name="q" value="${e(q)}">` : '';
  const act = (what, id, label, { reason = false, danger = false } = {}) =>
    `<form method="post" action="/admin/act">${csrfField(csrf)}<input type="hidden" name="do" value="${e(what)}">` +
    `<input type="hidden" name="id" value="${e(id)}">${keepQ}` +
    (reason ? `<input class="plain" type="text" name="reason" maxlength="200" required aria-label="${T('admin.reasonLabel')}" ` +
      `placeholder="${T('admin.reasonLabel')}">` : '') +
    `<button class="btn ${danger ? 'danger' : 'ghost'} sm" type="submit">${label}</button></form>`;
  // A table with its column headers (keys admin.col.*). rows: arrays of cells, each its HTML or [HTML, class]; every
  // cell carries its column's name for the phone layout (data-label).
  const colName = (c) => T(c === 'reason' ? 'admin.reasonLabel' : `admin.col.${c}`);
  const table = (rows, cols) => (rows.length ? `<table class="tbl"><thead><tr>` +
    `${cols.map((c) => `<th scope="col">${colName(c)}</th>`).join('')}</tr></thead><tbody>` +
    rows.map((cells) => `<tr>${cells.map((cell, i) => {
      const [html, cls] = Array.isArray(cell) ? cell : [cell, ''];
      return `<td data-label="${colName(cols[i])}"${cls ? ` class="${cls}"` : ''}>${html}</td>`;
    }).join('')}</tr>`).join('') + '</tbody></table>' : `<p class="muted">${T('admin.none')}</p>`);
  const acts = (html) => (html ? `<div class="acts">${html}</div>` : '');
  // Delete, rename and ban go through their confirm page (confirmPage); the search rides along.
  const confirmLink = (what, id, label, danger) => `<a class="btn ${danger ? 'danger' : 'ghost'} sm" ` +
    `href="/admin/confirm?do=${what}&amp;id=${encodeURIComponent(id)}${q ? `&amp;q=${encodeURIComponent(q)}` : ''}">` +
    `${label}</a>`;
  const more = (key) => (next[key] != null
    ? `<a class="small" href="/admin?q=${encodeURIComponent(q)}&amp;${key}=${encodeURIComponent(next[key])}">${T('admin.more')}</a>`
    : '');
  const errKey = error && has(`admin.error.${error.code}`) ? `admin.error.${error.code}` : 'admin.error.invalid';
  const err = (error ? `<p class="notice bad" role="alert">${T(errKey)}</p>` : '') + flashNotice(lang, flash, ADMIN_FLASH);
  const head = `<section class="card"><h1>${T('admin.title')}</h1><form method="get" action="/admin" class="row">` +
    `<input class="plain" type="search" name="q" value="${e(q)}" aria-label="${T('admin.searchLabel')}" ` +
    `placeholder="${T('admin.searchLabel')}"><button class="btn ok sm" type="submit">${T('admin.search')}</button></form></section>`;
  const reasonText = (r) => (has(`admin.reason.${r}`) ? T(`admin.reason.${r}`) : e(r));
  const rep = reports.length ? table(reports.map((r) => [`<a href="/i/${e(r.island.id)}">${e(r.island.name)}</a>`,
    reasonText(r.reason), e(r.note || ''), [ago(lang, r.createdAt, now), 'muted'], acts(act('resolve', r.id, T('admin.resolve')))]),
  ['island', 'reason', 'note', 'when', 'actions'])
    : `<p class="muted">${T('admin.noReports')}</p>`;
  const isl = table(islands.map((i) => {
    // A ban hides the island with members.BAN_HIDE_REASON, which no admin can type: said in words (QA N-06).
    const state = i.hidden ? (i.hiddenReason === BAN_HIDE_REASON ? T('admin.hiddenBanned')
      : T('admin.hiddenFor', { reason: i.hiddenReason || '-' }))
      : T(i.private ? 'admin.private' : 'admin.visible');
    const devices = i.devices === 1 ? T('admin.devicesOne') : T('admin.devices', { n: i.devices });
    return [`<strong>${e(i.name)}</strong><br><span class="muted small">${e(i.id)}</span>`,
      `${e(i.owner.email)}<br><span class="muted small">${devices} · ${T('admin.created')} ${ago(lang, i.createdAt, now)}</span>`,
      state,
      acts((i.hidden ? act('unhide', i.id, T('admin.unhide')) : act('hide', i.id, T('admin.hide'), { reason: true })) +
        confirmLink('rename', i.id, T('admin.rename')) + confirmLink('delete', i.id, T('admin.delete'), true))];
  }), ['island', 'owner', 'state', 'actions']);
  const usr = table(users.map((u) => {
    const where = u.island ? e(u.island.name) : T(u.waitlist ? 'admin.waitlist' : 'admin.noIsland');
    const flags = [u.admin ? T('admin.admin') : '', u.banned ? T('admin.banned') : ''].filter(Boolean).join(' · ');
    return [`${e(u.email)}<br><span class="muted small">#${e(u.id)} · ${T('admin.seen')} ${ago(lang, u.lastSeenAt, now)}</span>`,
      where, flags,
      acts(u.admin ? '' : u.banned ? act('unban', u.id, T('admin.unban')) : confirmLink('ban', u.id, T('admin.ban'), true))];
  }), ['person', 'island', 'flags', 'actions']);
  // Recent actions as people read them (QA H-15): who by email (the hub itself for automatic ones), the action in
  // words, the target's name with its id, a rename as "from → to".
  const detailText = (d, action) => {
    if (typeof d !== 'string' || !d) return '';
    if (action === 'report_resolved' && has(`admin.detail.${d}`)) return t(lang, `admin.detail.${d}`);
    // Codes in words (QA Q-06): private on / off, the system of a machine approved or denied.
    if (action === 'island_private' && (d === 'on' || d === 'off')) return t(lang, `admin.detail.private_${d}`);
    if ((action === 'device_approved' || action === 'device_denied') && has(`device.os.${d}`)) return t(lang, `device.os.${d}`);
    try {
      const o = JSON.parse(d);
      if (o && typeof o.from === 'string' && typeof o.to === 'string') return `${o.from} → ${o.to}`;
    } catch { /* plain text */ }
    return d;
  };
  const log = table(audit.map((a) => [[ago(lang, a.at, now), 'muted'],
    a.actorEmail ? e(a.actorEmail) : `<span class="muted">${T('admin.system')}</span>`,
    has(`admin.action.${a.action}`) ? T(`admin.action.${a.action}`) : e(a.action),
    a.targetLabel ? `${e(a.targetLabel)}<br><span class="muted small">${e(a.target)}</span>` : e(a.target || ''),
    e(detailText(a.detail, a.action)), [e(a.ip || ''), 'muted']]),
  ['when', 'who', 'action', 'target', 'detail', 'ip']);
  const card = (titleKey, inner) => `<section class="card"><h2>${T(titleKey)}</h2>${inner}</section>`;
  return layout(lang, t(lang, 'admin.title'), head + err + card('admin.reports', rep) +
    card('admin.islands', isl + more('islands')) + card('admin.users', usr + more('users')) + card('admin.audit', log),
  { wide: true, head: ADMIN_CSS, path: '/admin', cls: 'admin' });
}

// /privacy and /terms (FR-L2, launch plan Task 1). The texts are in strings.js (privacy.*, terms.*; the Vietnamese
// source for review is docs/policy/*-vi.md). A body is lines; a line starting with "- " is a list item.
// facts = {sessionDays, deviceDays, idleDays, restricted (a domain-restricted hub: fixed sessions, the Google refresh
// token kept), contactEmail (config.contactEmail, already a plain address) | null}: the hub's real numbers.
const POLICY_DATE = Date.UTC(2026, 11, 6); // when the texts last changed: bump it with them
const ISSUES_URL = 'https://github.com/luanle912/ai-terrarium/issues';
const PRIVACY_SECTIONS = 10;
const TERMS_SECTIONS = 9;

function prose(text) {
  const out = [];
  let items = [];
  const flush = () => { if (items.length) out.push(`<ul>${items.join('')}</ul>`); items = []; };
  for (const line of String(text).split('\n')) {
    if (line.startsWith('- ')) items.push(`<li>${escapeHtml(line.slice(2))}</li>`);
    else { flush(); out.push(`<p>${escapeHtml(line)}</p>`); }
  }
  flush();
  return `<div class="prose">${out.join('')}</div>`;
}

function contactBlock(lang, email) {
  const T = tx(lang);
  if (email) {
    // email_off: Cloudflare's Email Obfuscation would swap the address for a link that needs a script; pages carry none.
    return `<p>${T('privacy.contactEmail')} <!--email_off--><a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a><!--/email_off--></p>`;
  }
  return `<p>${T('privacy.contactIssues')}</p><p><a href="${ISSUES_URL}">${ISSUES_URL.replace('https://', '')}</a></p>`;
}

// Google's OAuth branding review asks the privacy policy to say which Google data the hub takes and that it keeps to
// the Limited Use requirements of this policy (from main's f24a0f5, in privacy s8, the third parties).
const GOOGLE_POLICY_URL = 'https://developers.google.com/terms/api-services-user-data-policy';
const GOOGLE_PERMISSIONS_URL = 'https://myaccount.google.com/permissions';
function googleBlock(lang) {
  return `<div class="prose"><p>${tx(lang)('privacy.google')}</p><ul><li><a href="${GOOGLE_POLICY_URL}">Google API ` +
    `Services User Data Policy</a></li><li><a href="${GOOGLE_PERMISSIONS_URL}">` +
    `${GOOGLE_PERMISSIONS_URL.replace('https://', '')}</a></li></ul></div>`;
}

// The keys of each page, written out so tests/hub-strings.test.mjs sees every one used.
const POLICY_KEYS = {
  privacy: { title: 'privacy.title', intro: 'privacy.intro', count: PRIVACY_SECTIONS, path: '/privacy',
    section: (n, part) => `privacy.s${n}.${part}` },
  terms: { title: 'terms.title', intro: 'terms.intro', count: TERMS_SECTIONS, path: '/terms',
    section: (n, part) => `terms.s${n}.${part}` },
};

function policyPage(lang, kind, { sessionDays = 30, deviceDays = 60, idleDays = 60, restricted = false,
  contactEmail = null } = {}) {
  const T = tx(lang);
  const K = kind === 'terms' ? POLICY_KEYS.terms : POLICY_KEYS.privacy;
  const signin = restricted ? t(lang, 'privacy.s6.sessionRestricted')
    : t(lang, 'privacy.s6.session', { session: sessionDays });
  const params = { device: deviceDays, idle: idleDays, signin };
  const head = `<section class="card"><h1>${T(K.title)}</h1>` +
    `<p class="muted small">${T('page.updated', { date: formatDate(lang, POLICY_DATE) })}</p>` +
    `<p class="muted small">${T('page.translation')}</p><p>${T(K.intro)}</p></section>`;
  let body = '';
  for (let n = 1; n <= K.count; n++) {
    const id = `${kind === 'terms' ? 'terms' : 'privacy'}-${n}`;
    let inner = has(K.section(n, 'body')) ? prose(t(lang, K.section(n, 'body'), params)) : '';
    if (K === POLICY_KEYS.privacy && n === 1 && restricted) inner += `<p>${T('privacy.restricted')}</p>`;
    if (K === POLICY_KEYS.privacy && n === 8) inner += googleBlock(lang);
    if (n === K.count) inner += contactBlock(lang, contactEmail);
    body += `<section class="card" aria-labelledby="${id}"><h2 id="${id}">${n}. ${T(K.section(n, 'title'))}</h2>` +
      `${inner}</section>`;
  }
  return layout(lang, t(lang, K.title), head + body, { wide: true, path: K.path });
}

// Friendly page for errors a browser lands on. API callers keep the plain-text body. The router's English message
// picks the text (error.msg.*); an unknown message gets a generic line.
const ERROR_MESSAGES = {
  'this account is not allowed to sign in': 'not_allowed',
  'login expired, try again': 'login_expired',
  'login not started in this browser': 'other_browser',
  'sign-in failed': 'sign_in_failed',
  'could not reach Google': 'no_google',
  'too many requests': 'too_many',
  'not signed in': 'not_signed_in',
  forbidden: 'forbidden',
  'not found': 'not_found',
};
function errorPage(lang, status, message) {
  const T = tx(lang);
  const titleKey = status === 404 ? 'error.title.notFound' : status === 429 ? 'error.title.slowDown'
    : status === 403 || status === 401 ? 'error.title.noEntry' : status >= 500 ? 'error.title.hubDown' : 'error.title.wrong';
  const known = Object.prototype.hasOwnProperty.call(ERROR_MESSAGES, message) ? ERROR_MESSAGES[message] : null;
  const text = known ? T(`error.msg.${known}`) : T(status >= 500 ? 'error.later' : 'error.restart');
  const login = status === 400 || status === 401 || status === 403
    ? `<a class="btn ok" href="/auth/login">${T('error.signInAgain')}</a>` : '';
  return layout(lang, t(lang, titleKey), `<section class="card hero">${status === 404 ? ICON.computer(64) : ICON.lock()}` +
    `<h1>${T(titleKey)}</h1><p class="muted">${text}</p><div class="row" style="justify-content:center">${login}` +
    `<a class="btn ghost" href="/">${T('error.toWorld')}</a></div></section>`);
}

module.exports = {
  escapeHtml, devicePage, mePage, deletePage, leftPage, welcomePage, errorPage, noticePage, adminPage, confirmPage,
  policyPage,
  ISLAND_COLORS,
  PAGE_CSP,
};
