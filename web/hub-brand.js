// The hub's one name (QA H-14, P-11): the hub's own pages say "AI Terrarium" (hub/pages.js), so the office page and
// the assets page say it too when the hub serves them: the header's logo and the tab's title. The local page keeps
// its own ("CLAUDE CO.", "Claude Office"), unchanged.
//   HubBrand.NAME, HubBrand.LOGO      the name, and as the header's pixel logo shows it
//   HubBrand.logo(onHub)              the logo's text for a page on the hub or not
//   HubBrand.title(page?)             the tab's title on the hub: "AI Terrarium" or "<page> · AI Terrarium" (an
//                                     island's name on its own view, QA P-16); written only when it changes
//   HubBrand.probe(fetch?, host?)     whether this page is served by a hub: GET /healthz answers the hub's
//                                     {ok: true}; a Promise<boolean>, never rejects. Never asked on a loopback host
//                                     (the local server answers only there, server.js hostAllowed: its page makes no
//                                     request it did not make before; a dev hub on 127.0.0.1 keeps the local logo).
//                                     For the assets page, which never asks /api/config.
const NAME = 'AI Terrarium',
  LOGO = 'AI TERRARIUM',
  LOCAL_LOGO = 'CLAUDE CO.';
const logo = onHub => (onHub ? LOGO : LOCAL_LOGO);
function title(page) {
  if (typeof document === 'undefined') return;
  const t = page ? page + ' · ' + NAME : NAME;
  if (document.title !== t) document.title = t;
}
const LOOPBACK = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|::1)$/i;
function probe(f = globalThis.fetch, host = typeof location !== 'undefined' ? location.hostname : '') {
  if (typeof f !== 'function' || LOOPBACK.test(String(host || ''))) return Promise.resolve(false);
  return Promise.resolve()
    .then(() => f('/healthz', { cache: 'no-store', headers: { accept: 'application/json' } }))
    .then(r => (r && r.status === 200 ? r.json() : null))
    .then(j => !!j && typeof j === 'object' && j.ok === true)
    .catch(() => false);
}
export const HubBrand = { NAME, LOGO, LOCAL_LOGO, logo, title, probe };
