'use strict';
// CSP for claude-office.html (spec S13). Every script is a file the hub serves itself under /web/ ('self'), React
// included (web/vendor/); any inline <script> left in the page is hashed at serve time, so the policy never needs
// 'unsafe-inline' for scripts. Trusted Types are required: the only policy allowed is `default` (web/trusted.js),
// so no string reaches innerHTML or another script sink unless that policy lets it through.

const fs = require('node:fs');
const crypto = require('node:crypto');

// Every <script> without a src attribute. The browser hashes the exact text between the tags.
const INLINE_SCRIPT = /<script(?![^>]*\ssrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi;

function inlineScriptHashes(html) {
  const out = [];
  for (const m of String(html).matchAll(INLINE_SCRIPT)) {
    const h = "'sha256-" + crypto.createHash('sha256').update(m[1], 'utf8').digest('base64') + "'";
    if (!out.includes(h)) out.push(h);
  }
  return out;
}

function officeCsp(hashes) {
  return [
    "default-src 'none'",
    `script-src ${["'self'", ...hashes].join(' ')}`,
    // Inline <style> and style="" attributes are used by the page; the Google Fonts stylesheet is external.
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    'font-src https://fonts.gstatic.com',
    "connect-src 'self' https://api.open-meteo.com https://geocoding-api.open-meteo.com",
    "img-src 'self' data:",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "require-trusted-types-for 'script'",
    'trusted-types default',
  ].join('; ');
}

// The page's tab icon (QA H-19): any <link rel="icon"> in the file (claude-assets.html asks for none with data:,)
// gives way to `href`, else the link goes right after </title>. The files are shared with the local server, which
// serves no /favicon.ico, so the link is added only here, in the copy the hub serves.
const ICON_LINK = /<link\s+rel="icon"[^>]*>/i;
function withIcon(html, href) {
  const link = `<link rel="icon" type="image/png" href="${href}">`;
  if (ICON_LINK.test(html)) return html.replace(ICON_LINK, () => link);
  return html.replace(/<\/title>/i, (m) => m + link);
}

// The hub's brand on its copy of the office page (QA H-14, review I-1): the file is the local page, titled "Claude
// Office" with a boot line that says to restart `node server.js`. The hub serves it titled "AI Terrarium" and with
// `boot` (a loading line in the page's language) as the first boot paragraph, so the tab and the line are right from
// the first byte, before any script or stylesheet. Text only: `boot` is escaped; nothing else in the file changes.
const escapeText = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function withHubBrand(html, boot) {
  return html.replace(/<title>[^<]*<\/title>/i, () => '<title>AI Terrarium</title>')
    .replace(/<p class="boot">[\s\S]*?<\/p>/, () => `<p class="boot">${escapeText(boot)}</p>`);
}

// Re-reads the file whenever its mtime changes. icon: the href of the tab icon to link (withIcon). boot(lang) -> the
// hub's loading line (withHubBrand; none: the file's title and line stay). get(lang) builds one copy per language and
// hashes its inline scripts after every rewrite, so the CSP always matches the bytes sent.
function createOfficePage(file, { icon = null, boot = null } = {}) {
  let copies = new Map();
  let mtimeMs = -1;
  return {
    get(lang = '') {
      const st = fs.statSync(file);
      if (st.mtimeMs !== mtimeMs) { copies = new Map(); mtimeMs = st.mtimeMs; }
      const key = boot ? String(lang) : '';
      let cached = copies.get(key);
      if (!cached) {
        let html = fs.readFileSync(file).toString('utf8');
        if (icon) html = withIcon(html, icon);
        if (boot) html = withHubBrand(html, boot(key));
        cached = { body: Buffer.from(html, 'utf8'), csp: officeCsp(inlineScriptHashes(html)) };
        copies.set(key, cached);
      }
      return cached;
    },
  };
}

module.exports = { inlineScriptHashes, officeCsp, createOfficePage, withIcon, withHubBrand };
