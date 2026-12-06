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

// Re-reads and re-hashes the file whenever its mtime changes. icon: the href of the tab icon to link (withIcon).
function createOfficePage(file, { icon = null } = {}) {
  let cached = null;
  let mtimeMs = -1;
  return {
    get() {
      const st = fs.statSync(file);
      if (!cached || st.mtimeMs !== mtimeMs) {
        let body = fs.readFileSync(file);
        if (icon) body = Buffer.from(withIcon(body.toString('utf8'), icon), 'utf8');
        cached = { body, csp: officeCsp(inlineScriptHashes(body.toString('utf8'))) };
        mtimeMs = st.mtimeMs;
      }
      return cached;
    },
  };
}

module.exports = { inlineScriptHashes, officeCsp, createOfficePage, withIcon };
