// The office page's first paint on the hub (QA H-14, P-11): a plain script in the head, run before the body is
// parsed. The hub links its tab icon in the copy it serves (hub/csp.js withIcon); the local server and the view relay
// serve claude-office.html as it is, with no icon. On the hub only: the tab says the hub's one name (web/hub-brand.js
// NAME) instead of "Claude Office", and .hub-boot on <html> swaps the boot line for the hub's own (web/styles.css):
// the local one asks to restart `node server.js`, which means nothing on the hub. React replaces both once it mounts.
// Elsewhere it does nothing, so the local page stays exactly as it was.
(function () {
  var d = document;
  if (!d.querySelector('link[rel="icon"]')) return;
  d.documentElement.classList.add('hub-boot');
  d.title = 'AI Terrarium';
})();
