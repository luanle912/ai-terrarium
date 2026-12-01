'use strict';
// Server-rendered HTML pages. EVERY dynamic value goes through escapeHtml (S18).
// ISLAND_COLORS is the fixed 8-colour palette; an island's colour is ISLAND_COLORS[hash(user.id) % 8].

const fs = require('node:fs');
const path = require('node:path');

const ISLAND_COLORS = ['#e76f51', '#f4a261', '#e9c46a', '#8ab17d', '#2a9d8f', '#4a90d9', '#7b6cd9', '#d96ca8'];

const escapeHtml = (s) => String(s == null ? '' : s).replace(/[&<>"'`]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' })[c]);

// Pages carry no script at all. Fonts come from Google Fonts like the world page; the logo is an inline data: image.
const PAGE_CSP = "default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; " +
  "img-src data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'";

let LOGO = '';
try { LOGO = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, '..', 'assets', 'logo.png')).toString('base64'); } catch { /* no logo */ }

const FONTS = 'https://fonts.googleapis.com/css2?family=Pixelify+Sans:wght@500;600;700&family=JetBrains+Mono:wght@400;600&display=swap';

const CSS = `
:root{--bg:#0e1117;--surface:#151a24;--raise:#1b2130;--well:#0b0f17;--border:#2a3142;--fg:#e6e9ef;--muted:#8b93a7;--accent:#7fb2ff;
--ok:#46a758;--ok-edge:#2f7a40;--warn:#ffd166;--danger:#e5484d;--danger-edge:#a8292d;color-scheme:dark}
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
.btn:focus-visible,input:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.btn.ok{background:var(--ok);border-color:var(--ok-edge);color:#fff}
.btn.danger{background:var(--danger);border-color:var(--danger-edge);color:#fff}
.btn.ghost{background:transparent}
.btn.sm{font-size:13px;padding:7px 12px}
.btn.wide{width:100%}
.link-danger{color:#ff8a8d}
.notice{border-left:4px solid var(--warn);background:#2a2412;padding:12px 14px;color:#f3e3b0;display:flex;flex-direction:column;gap:8px}
.notice.bad{border-left-color:var(--danger);background:#2a1416;color:#f5c2c4}
.code{font:600 30px/1 'JetBrains Mono',monospace;letter-spacing:.22em;padding:16px;background:var(--well);border:2px dashed var(--border);text-align:center;color:var(--warn)}
input[type=text]{font:600 22px 'JetBrains Mono',monospace;letter-spacing:.25em;text-transform:uppercase;text-align:center;width:100%;padding:12px;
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
.item.off{opacity:.6}
.pill{font-size:11px;padding:2px 8px;border:1px solid currentColor;white-space:nowrap}
.pill.sending{color:var(--ok)}.pill.private{color:var(--muted)}.pill.offline{color:var(--warn)}.pill.revoked{color:var(--danger)}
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
@media (max-width:480px){.card{padding:20px}h1{font-size:22px}.code{font-size:24px}}
`;

function layout(title, body, { wide = false, head = '' } = {}) {
  const brand = `<a class="brand" href="/">${LOGO ? `<img src="${LOGO}" alt="">` : ''}AI Terrarium</a>`;
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">` +
    `<title>${escapeHtml(title)} · AI Terrarium</title>${head}` +
    `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="${FONTS}"><style>${CSS}</style></head>` +
    `<body><main class="wrap${wide ? ' wide' : ''}">${brand}${body}<p class="foot">Mỗi phiên Claude Code là một nhân vật trên đảo của bạn</p></main></body></html>`;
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

const when = (t) => (t == null ? '-' : new Date(t).toISOString().replace('T', ' ').slice(0, 16) + ' UTC');
const safeColor = (c) => (/^#[0-9a-fA-F]{6}$/.test(c) ? c : '#888888');
const csrfField = (csrf) => `<input type="hidden" name="csrf" value="${escapeHtml(csrf)}">`;

function welcomePage() {
  return layout('Chào mừng',
    `<section class="card hero">${LOGO ? `<img src="${LOGO}" alt="">` : ''}<h1>Một bầu trời, nhiều hòn đảo</h1>` +
    `<p class="muted">Mỗi máy chạy Claude Code là một hòn đảo nhỏ có văn phòng pixel. Đăng nhập để thấy đảo của mọi người cùng làm việc. ` +
    `Hub chỉ nhận trạng thái đã lọc: không tên session, không thư mục, không nội dung lệnh.</p>` +
    `<a class="btn ok wide" href="/auth/login">Đăng nhập bằng Google</a></section>`);
}

// Text of the pairing pages, kept together (English for now; Task 15 moves it into strings.js, 7 languages).
const DEVICE_TEXT = {
  formTitle: 'Pair a machine', formHint: 'Type the code shown on your machine.', codeLabel: 'Pairing code', next: 'Continue',
  confirmTitle: 'Let this machine in?', confirmDoc: 'Approve machine',
  nameLabel: 'Machine', osLabel: 'System', connectorLabel: 'Connector', fromLabel: 'Asked from', codeShown: 'Code on your machine',
  ago: (n) => (n === 1 ? 'Asked 1 minute ago' : `Asked ${n} minutes ago`), unknown: 'unknown',
  warn: 'Only approve if you just ran "join" (or pressed "Join the world") on your own machine.',
  approve: 'Approve', deny: 'Deny',
  approvedTitle: 'Approved', approved: 'will connect in a few seconds.', approvedNext: 'Opening your page…', toMe: 'Go to my page',
  deniedTitle: 'Denied', denied: 'That machine will not be connected.', toWorld: 'Back to the world',
  wrongCode: 'That code is wrong or has expired.',
  locked: 'Too many wrong codes. Code entry is blocked for an hour.',
  waitlist: 'You are on the waitlist: once a place opens, your island is made and you can pair machines.',
  limitTitle: 'Machine limit reached', limit: (n) => `Your island already has ${n} machines. Revoke one on your page first.`,
};

// devicePage({csrf, error, device, done, limit})
//   device = {name, os (label), connectorVer, from (country or IP), ageMin, userCode}
// - nothing: the form where the user types the code (never prefilled);
// - device: the approval page (name, system, connector, origin, age, the two buttons);
// - done 'approved' | 'denied': the result; limit (a number): the island is full, with a link to /me.
function devicePage({ csrf, error, device, done, limit } = {}) {
  const T = DEVICE_TEXT;
  const err = error ? `<p class="notice bad" role="alert">${escapeHtml(error)}</p>` : '';
  if (done === 'approved') {
    return layout(T.approvedTitle, `<section class="card hero">${ICON.check()}<h1>${escapeHtml(T.approvedTitle)}</h1>` +
      `<p><strong>${escapeHtml(device ? device.name : '')}</strong> ${escapeHtml(T.approved)}</p>` +
      `<p class="muted small">${escapeHtml(T.approvedNext)}</p>` +
      `<a class="btn ok wide" href="/me">${escapeHtml(T.toMe)}</a></section>`, { head: '<meta http-equiv="refresh" content="3;url=/me">' });
  }
  if (done) {
    return layout(T.deniedTitle, `<section class="card hero">${ICON.cross()}<h1>${escapeHtml(T.deniedTitle)}</h1>` +
      `<p class="muted">${escapeHtml(T.denied)}</p><a class="btn ghost wide" href="/">${escapeHtml(T.toWorld)}</a></section>`);
  }
  if (limit) {
    return layout(T.limitTitle, `<section class="card hero">${ICON.lock()}<h1>${escapeHtml(T.limitTitle)}</h1>` +
      `<p class="muted">${escapeHtml(T.limit(limit))}</p><a class="btn ok wide" href="/me">${escapeHtml(T.toMe)}</a></section>`);
  }
  if (device) {
    const fact = (label, value) => `<span class="muted small">${escapeHtml(label)}: ${escapeHtml(value || T.unknown)}</span>`;
    const button = (action, cls, text) => `<form method="post" action="/device/${action}">${csrfField(csrf)}` +
      `<input type="hidden" name="user_code" value="${escapeHtml(device.userCode)}">` +
      `<button class="btn ${cls}" type="submit">${escapeHtml(text)}</button></form>`;
    return layout(T.confirmDoc, `<section class="card"><h1>${escapeHtml(T.confirmTitle)}</h1>${err}` +
      `<div class="device">${ICON.computer()}<div><span class="label">${escapeHtml(T.nameLabel)}</span>` +
      `<strong>${escapeHtml(device.name)}</strong>${fact(T.osLabel, device.os)}${fact(T.connectorLabel, device.connectorVer)}` +
      `${fact(T.fromLabel, device.from)}<span class="muted small">${escapeHtml(T.ago(device.ageMin))}</span></div></div>` +
      `<div class="field"><span class="label">${escapeHtml(T.codeShown)}</span><div class="code">${escapeHtml(device.userCode)}</div></div>` +
      `<p class="notice">${escapeHtml(T.warn)}</p>` +
      `<div class="row">${button('approve', 'ok', T.approve)}${button('deny', 'ghost', T.deny)}</div></section>`);
  }
  return layout(T.formTitle, `<section class="card"><h1>${escapeHtml(T.formTitle)}</h1>${err}` +
    `<p class="muted">${escapeHtml(T.formHint)}</p>` +
    `<form method="post" action="/device/lookup" class="field">${csrfField(csrf)}` +
    `<input type="text" name="user_code" aria-label="${escapeHtml(T.codeLabel)}" placeholder="XXXX-XXXX" autocomplete="off" autocapitalize="characters" maxlength="12" required>` +
    `<button class="btn ok wide" type="submit">${escapeHtml(T.next)}</button></form></section>`);
}

// Text of the account pages, kept together (English for now; Task 15 moves it into strings.js, 7 languages).
const ME_TEXT = {
  title: 'My island', signOut: 'Sign out', island: 'Your island', islandName: 'Island name', color: 'Island colour',
  save: 'Save', renamesLeft: (n) => (n === 1 ? '1 rename left today' : `${n} renames left today`),
  privateTitle: 'Private', privateOn: 'Your island is private: others see it on the list, but not its agents.',
  privateOff: 'Your island is public: signed-in members see its agents.', makePrivate: 'Make private',
  makePublic: 'Make public', hidden: 'An admin has hidden your island from the list.',
  hiddenReason: (r) => `Reason: ${r}`,
  removal: (t) => `Your island had no activity for a long time and was due for removal on ${t}. This visit keeps it.`,
  waitlist: (n) => `The hub is full. You are number ${n} on the waitlist; your island is made once a place opens.`,
  machines: 'Machines', pairNew: 'Pair a machine', noMachines: 'No machines yet.',
  devicesLeft: (n) => `${n} more machine${n === 1 ? '' : 's'} can be paired.`,
  pairedAt: 'Paired', lastSent: 'last sent', neverSent: 'never sent', rename: 'Rename', revoke: 'Revoke',
  machineName: 'Machine name',
  notices: 'Notices', markRead: 'Mark all read',
  notice: {
    device_added: (d) => `A new machine was paired: ${d.name || '?'}. Not you? Revoke it below.`,
    removal_soon: () => 'Your island will be removed soon unless you visit or a machine sends.',
    island_hidden: () => 'An admin hid your island.', island_unhidden: () => 'Your island is visible again.',
    island_renamed: (d) => `An admin renamed your island to ${d.name || '?'}.`,
    island_deleted: () => 'An admin removed your island; you have a new one.',
    island_granted: () => 'A place opened: your island is ready.',
  },
  toWorld: 'Back to the world', deleteLink: 'Delete my account',
  deleteTitle: 'Delete your account?', deleteDoc: 'Delete account',
  deleteWarn: 'Your island, its layout and every paired machine are deleted and you are signed out. This cannot be ' +
    'undone, and this Google account cannot sign up again for 7 days.',
  deleteType: (name) => `Type your island name (${name}) to confirm.`, deleteTypeNoIsland: 'Type "delete" to confirm.',
  confirmLabel: 'Confirm', deleteButton: 'Delete my account', back: 'Back',
  leftTitle: 'Account deleted', left: 'Your island and machines are gone. You can sign up again after 7 days.',
  signIn: 'Sign in',
  errors: {
    name_invalid: {
      too_short: 'Names need at least 3 characters.', too_long: 'Names have at most 24 characters.',
      bad_chars: 'Use letters, digits, single spaces and - . _ only.', banned_word: 'That name is not allowed.',
    },
    device_name: { too_short: 'Give the machine a name.', too_long: 'Machine names have at most 32 characters.',
      bad_chars: 'Use letters, digits, single spaces and - . _ only.' },
    name_taken: 'Another island has that name.', name_held: 'That name was dropped recently and is held for 7 days.',
    rate_limited: 'You renamed your island 3 times today. Try again tomorrow.',
    confirm_mismatch: 'That is not your island name. Nothing was deleted.',
    not_found: 'That machine is not on your island.', invalid: 'That value is not valid.',
  },
};

// The text for an error {code, reason, device} from me.js.
function meError(e) {
  const E = ME_TEXT.errors;
  if (e.code === 'name_invalid') return (e.device ? E.device_name : E.name_invalid)[e.reason] || E.invalid;
  return E[e.code] || E.invalid;
}

// mePage({csrf, email, island: {id, name, color, hidden, hiddenReason?, private, removalAt?} | null, waitlist: {position} | null,
//         devices: [{id, name, os, connectorVer, createdAt, lastUsedAt}], notices: [{id, kind, data, at}],
//         limits: {renamesLeft, devicesLeft}, colors, error: {code, reason, value?, device?} | null})
function mePage({ csrf, email, island, waitlist, devices = [], notices = [], limits = {}, colors = ISLAND_COLORS,
  error = null } = {}) {
  const T = ME_TEXT;
  const t = (s) => escapeHtml(s);
  const post = (action, inner, cls = '') => `<form method="post" action="${action}"${cls ? ` class="${cls}"` : ''}>` +
    `${csrfField(csrf)}${inner}</form>`;
  const who = `<section class="card"><div class="row spread"><div><h1>${t(T.title)}</h1>` +
    `<p class="email">${t(email || '')}</p></div>` +
    post('/auth/logout', `<button class="btn ghost sm" type="submit">${t(T.signOut)}</button>`) + '</div></section>';
  const err = error ? `<p class="notice bad" role="alert">${t(meError(error))}</p>` : '';
  const noticeItems = notices.map((n) => {
    const f = T.notice[n.kind];
    return `<p>${t(f ? f(n.data || {}) : n.kind)} <span class="muted small">${t(when(n.at))}</span></p>`;
  }).join('');
  const noticeBox = notices.length ? `<section class="card"><h2>${t(T.notices)}</h2><div class="notice">${noticeItems}` +
    post('/me/notices/read', `<input type="hidden" name="ids" value="${t(notices.map((n) => n.id).join(','))}">` +
      `<button class="btn ghost sm" type="submit">${t(T.markRead)}</button>`) + '</div></section>' : '';
  let isl;
  if (island) {
    const nameValue = error && error.value != null && !error.device ? error.value : island.name;
    const flags = (island.hidden ? `<p class="notice bad">${t(T.hidden)}` +
      (island.hiddenReason ? ` ${t(T.hiddenReason(island.hiddenReason))}` : '') + '</p>' : '') +
      (island.removalAt != null ? `<p class="notice">${t(T.removal(when(island.removalAt)))}</p>` : '');
    isl = `<section class="card"><h2>${t(T.island)}</h2>${flags}` +
      post('/me/island', `<label class="field"><span class="label">${t(T.islandName)}</span>` +
        `<input class="plain" type="text" name="name" value="${t(nameValue)}" maxlength="24" required></label>` +
        `<span class="muted small">${t(T.renamesLeft(limits.renamesLeft ?? 0))}</span>` +
        `<fieldset class="field" style="border:0;padding:0;margin:0"><legend class="label" style="padding:0;margin-bottom:6px">` +
        `${t(T.color)}</legend><div class="swatches">` +
        colors.map((col) => `<label title="${t(col)}"><input type="radio" name="color" value="${t(col)}"` +
          `${col === island.color ? ' checked' : ''}><span style="background:${t(safeColor(col))}"></span></label>`).join('') +
        `</div></fieldset><div class="row"><button class="btn ok" type="submit">${t(T.save)}</button></div>`,
      'field') +
      `<div class="field"><span class="label">${t(T.privateTitle)}</span>` +
      `<p class="muted">${t(island.private ? T.privateOn : T.privateOff)}</p>` +
      post('/me/private', `<input type="hidden" name="on" value="${island.private ? '0' : '1'}">` +
        `<button class="btn ghost sm" type="submit">${t(island.private ? T.makePublic : T.makePrivate)}</button>`) +
      '</div></section>';
  } else {
    isl = `<section class="card"><h2>${t(T.island)}</h2>` +
      `<p class="muted">${t(T.waitlist(waitlist ? waitlist.position : '?'))}</p></section>`;
  }
  const items = devices.map((d) => {
    const hid = `<input type="hidden" name="device_id" value="${t(d.id)}">`;
    const meta = `${t(T.pairedAt)} ${t(when(d.createdAt))} · ` +
      (d.lastUsedAt == null ? t(T.neverSent) : `${t(T.lastSent)} ${t(when(d.lastUsedAt))}`);
    return `<div class="item"><span class="name">${t(d.name)}</span>` +
      post('/me/devices/revoke', `${hid}<button class="btn danger sm" type="submit">${t(T.revoke)}</button>`) +
      `<span class="meta">${meta}</span>` +
      post('/me/devices/rename', `${hid}<span class="row"><input class="plain" type="text" name="name" ` +
        `aria-label="${t(T.machineName)}" value="${t(d.name)}" maxlength="32" required>` +
        `<button class="btn ghost sm" type="submit">${t(T.rename)}</button></span>`, 'meta') + '</div>';
  }).join('');
  const machines = island ? `<section class="card"><div class="row spread"><h2>${t(T.machines)}</h2>` +
    `<a class="btn ghost sm" href="/device">${t(T.pairNew)}</a></div>` +
    (devices.length ? `<div class="list">${items}</div>` : `<p class="muted">${t(T.noMachines)}</p>`) +
    `<p class="muted small">${t(T.devicesLeft(limits.devicesLeft ?? 0))}</p></section>` : '';
  const nav = `<div class="row spread"><a class="btn ok" href="/">${t(T.toWorld)}</a>` +
    `<a class="link-danger small" href="/me/delete">${t(T.deleteLink)}</a></div>`;
  return layout(T.title, `${who}${err}${noticeBox}${isl}${machines}${nav}`, { wide: true });
}

// The delete step: type the island name (or "delete" without an island), then the button.
function deletePage({ csrf, islandName, error } = {}) {
  const T = ME_TEXT;
  const err = error ? `<p class="notice bad" role="alert">${escapeHtml(error)}</p>` : '';
  const ask = islandName != null ? T.deleteType(islandName) : T.deleteTypeNoIsland;
  return layout(T.deleteDoc, `<section class="card">${ICON.cross(48)}<h1>${escapeHtml(T.deleteTitle)}</h1>${err}` +
    `<div class="notice bad"><p>${escapeHtml(T.deleteWarn)}</p></div>` +
    `<form method="post" action="/me/delete" class="field">${csrfField(csrf)}` +
    `<label class="field"><span class="label">${escapeHtml(ask)}</span>` +
    `<input class="plain" type="text" name="confirm" aria-label="${escapeHtml(T.confirmLabel)}" autocomplete="off" required>` +
    `</label><div class="row"><button class="btn danger" type="submit">${escapeHtml(T.deleteButton)}</button>` +
    `<a class="btn ghost" href="/me">${escapeHtml(T.back)}</a></div></form></section>`);
}

function leftPage() {
  const T = ME_TEXT;
  return layout(T.leftTitle, `<section class="card hero">${ICON.check()}<h1>${escapeHtml(T.leftTitle)}</h1>` +
    `<p class="muted">${escapeHtml(T.left)}</p>` +
    `<a class="btn ok wide" href="/auth/login">${escapeHtml(T.signIn)}</a></section>`);
}

// A plain message page (sign-in refusals: blocked, rejoin wait, sign-up limit). title/text are escaped here.
function noticePage(title, text) {
  return layout(title, `<section class="card hero">${ICON.lock()}<h1>${escapeHtml(title)}</h1>` +
    `<p class="muted">${escapeHtml(text)}</p><div class="row" style="justify-content:center">` +
    `<a class="btn ghost" href="/">AI Terrarium</a></div></section>`);
}

// Text of the admin page, kept together (English for now; Task 15 moves it into strings.js, 7 languages).
const ADMIN_TEXT = {
  title: 'Admin', search: 'Search', searchLabel: 'Island name, email or id', reports: 'Open reports',
  noReports: 'No open reports.', islands: 'Islands', users: 'People', audit: 'Recent actions', none: 'Nothing found.',
  resolve: 'Resolve', hide: 'Hide', unhide: 'Show again', rename: 'Rename from pool', delete: 'Delete island',
  ban: 'Ban', unban: 'Lift ban', reason: 'Reason', visible: 'visible', private: 'private',
  hiddenFor: (r) => `hidden: ${r}`, devices: (n) => `${n} machine${n === 1 ? '' : 's'}`, waitlist: 'waitlist',
  noIsland: 'no island', banned: 'banned', admin: 'admin', created: 'created', seen: 'seen', more: 'More',
  reasons: { name: 'name', sign: 'sign', abuse: 'abuse', other: 'other' },
  forbiddenTitle: 'Admins only', forbidden: 'This page is for the hub\'s admins.',
  errors: {
    invalid: 'That value is not valid (a reason needs 1 to 200 characters).', not_found: 'Not found.',
    admin_target: 'An admin cannot ban, hide or delete another admin.', not_banned: 'That account is not banned.',
    no_free_name: 'The name pool has no free name left.',
  },
};

const ADMIN_CSS = '<style>.tbl{width:100%;border-collapse:collapse;font-size:13px}.tbl td{border-top:1px solid var(--border);' +
  'padding:8px 6px;vertical-align:top;overflow-wrap:anywhere}.tbl form{display:inline-flex;gap:6px;margin:0 6px 6px 0}' +
  '.tbl input.plain{width:9rem}.wrap.admin{max-width:72rem}</style>';

// adminPage({csrf, q, islands, users, reports, audit, error: {code} | null, next: {islands, users}}) — the shapes of
// admin.js's list items. Forms post to /admin/act {csrf, do, id, reason?}; search is GET /admin?q=.
function adminPage({ csrf, q = '', islands = [], users = [], reports = [], audit = [], error = null, next = {} } = {}) {
  const T = ADMIN_TEXT;
  const t = (s) => escapeHtml(s);
  const act = (what, id, label, { reason = false, danger = false } = {}) =>
    `<form method="post" action="/admin/act">${csrfField(csrf)}<input type="hidden" name="do" value="${t(what)}">` +
    `<input type="hidden" name="id" value="${t(id)}">` +
    (reason ? `<input class="plain" type="text" name="reason" maxlength="200" required aria-label="${t(T.reason)}" ` +
      `placeholder="${t(T.reason)}">` : '') +
    `<button class="btn ${danger ? 'danger' : 'ghost'} sm" type="submit">${t(label)}</button></form>`;
  const table = (rows) => (rows.length ? `<table class="tbl">${rows.join('')}</table>` : `<p class="muted">${t(T.none)}</p>`);
  const more = (key) => (next[key] != null
    ? `<a class="small" href="/admin?q=${encodeURIComponent(q)}&amp;${key}=${encodeURIComponent(next[key])}">${t(T.more)}</a>` : '');
  const err = error ? `<p class="notice bad" role="alert">${t(T.errors[error.code] || T.errors.invalid)}</p>` : '';
  const head = `<section class="card"><h1>${t(T.title)}</h1><form method="get" action="/admin" class="row">` +
    `<input class="plain" type="search" name="q" value="${t(q)}" aria-label="${t(T.searchLabel)}" ` +
    `placeholder="${t(T.searchLabel)}"><button class="btn ok sm" type="submit">${t(T.search)}</button></form></section>`;
  const rep = reports.length ? table(reports.map((r) => `<tr><td><a href="/i/${t(r.island.id)}">${t(r.island.name)}</a></td>` +
    `<td>${t(T.reasons[r.reason] || r.reason)}</td><td>${t(r.note || '')}</td><td class="muted">${t(when(r.createdAt))}</td>` +
    `<td>${act('resolve', r.id, T.resolve)}</td></tr>`)) : `<p class="muted">${t(T.noReports)}</p>`;
  const isl = table(islands.map((i) => {
    const state = i.hidden ? T.hiddenFor(i.hiddenReason || '-') : i.private ? T.private : T.visible;
    return `<tr><td><strong>${t(i.name)}</strong><br><span class="muted small">${t(i.id)}</span></td>` +
      `<td>${t(i.owner.email)}<br><span class="muted small">${t(T.devices(i.devices))} · ${t(T.created)} ` +
      `${t(when(i.createdAt))}</span></td><td>${t(state)}</td><td>` +
      (i.hidden ? act('unhide', i.id, T.unhide) : act('hide', i.id, T.hide, { reason: true })) +
      act('rename', i.id, T.rename) + act('delete', i.id, T.delete, { danger: true }) + '</td></tr>';
  }));
  const usr = table(users.map((u) => {
    const where = u.island ? u.island.name : u.waitlist ? T.waitlist : T.noIsland;
    const flags = [u.admin ? T.admin : '', u.banned ? T.banned : ''].filter(Boolean).join(' · ');
    return `<tr><td>${t(u.email)}<br><span class="muted small">#${t(u.id)} · ${t(T.seen)} ${t(when(u.lastSeenAt))}` +
      `</span></td><td>${t(where)}</td><td>${t(flags)}</td><td>` +
      (u.admin ? '' : u.banned ? act('unban', u.id, T.unban) : act('ban', u.id, T.ban, { reason: true, danger: true })) +
      '</td></tr>';
  }));
  const log = table(audit.map((a) => `<tr><td class="muted">${t(when(a.at))}</td><td>${t(a.actorId ?? '-')}</td>` +
    `<td>${t(a.action)}</td><td>${t(a.target || '')}</td><td>${t(a.detail || '')}</td><td class="muted">${t(a.ip || '')}</td></tr>`));
  const card = (title, inner) => `<section class="card"><h2>${t(title)}</h2>${inner}</section>`;
  return layout(T.title, head + err + card(T.reports, rep) + card(T.islands, isl + more('islands')) +
    card(T.users, usr + more('users')) + card(T.audit, log), { wide: true, head: ADMIN_CSS })
    .replace('<main class="wrap wide">', '<main class="wrap wide admin">');
}

// Friendly page for errors a browser lands on. API callers keep the plain-text body.
const ERROR_TEXT = {
  'this account is not allowed to sign in': 'Tài khoản này không được phép đăng nhập vào hub.',
  'login expired, try again': 'Lượt đăng nhập đã hết hạn. Thử đăng nhập lại.',
  'login not started in this browser': 'Đăng nhập phải bắt đầu và kết thúc trên cùng một trình duyệt. Thử lại từ đầu.',
  'sign-in failed': 'Google không xác nhận được lượt đăng nhập này. Thử lại.',
  'could not reach Google': 'Hub không liên lạc được với Google. Thử lại sau ít phút.',
  'too many requests': 'Bạn thao tác hơi nhanh. Đợi một chút rồi thử lại.',
  'not signed in': 'Bạn chưa đăng nhập.',
  forbidden: 'Phiên làm việc đã đổi. Tải lại trang rồi thử lại.',
  'not found': 'Không có trang này.',
};
function errorPage(status, message) {
  const title = status === 404 ? 'Không tìm thấy' : status === 429 ? 'Chậm lại một chút' : status === 403 || status === 401 ? 'Không vào được'
    : status >= 500 ? 'Hub đang gặp sự cố' : 'Có gì đó chưa đúng';
  const text = ERROR_TEXT[message] || (status >= 500 ? 'Thử lại sau ít phút.' : 'Thử lại từ đầu.');
  const login = status === 400 || status === 401 || status === 403 ? `<a class="btn ok" href="/auth/login">Đăng nhập lại</a>` : '';
  return layout(title, `<section class="card hero">${status === 404 ? ICON.computer(64) : ICON.lock()}<h1>${escapeHtml(title)}</h1>` +
    `<p class="muted">${escapeHtml(text)}</p><div class="row" style="justify-content:center">${login}<a class="btn ghost" href="/">Về thế giới</a></div></section>`);
}

module.exports = {
  escapeHtml, devicePage, DEVICE_TEXT, mePage, deletePage, leftPage, ME_TEXT, welcomePage, errorPage, noticePage,
  adminPage, ADMIN_TEXT, ISLAND_COLORS, PAGE_CSP,
};
