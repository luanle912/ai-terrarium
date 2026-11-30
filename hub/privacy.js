'use strict';
// The privacy policy Google's OAuth branding review links to.
//   GET /privacy   public HTML page (pages.privacyPage), contact from HUB_CONTACT_EMAIL or the first owner email.

const { send } = require('./http.js');
const { privacyPage, PAGE_CSP } = require('./pages.js');

const HTML = { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': PAGE_CSP, 'Cache-Control': 'public, max-age=3600' };

function routes(ctx) {
  const page = privacyPage({ contact: ctx.config.contactEmail });
  return [{ method: 'GET', path: '/privacy', handler(req, res) { send(res, 200, page, HTML); } }];
}

module.exports = { routes };
