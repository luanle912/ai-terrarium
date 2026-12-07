// Hub mode's page on the control port (claude-hub.html, served by server.js while config.json says mode 'hub'): the
// island lives on the hub, so this page only points there. The scene is not loaded. Once the machine is back in local
// mode (terrarium disconnect) the server serves the island page again; this page asks every 1 s (the server caches
// the mode for 2 s) and reloads.
import { tr } from './i18n.js';

const set = (id, text) => {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
};
document.title = tr('hubmode.title');
set('hp-title', tr('hubmode.title'));
set('hp-open', tr('hubmode.open'));
set('hp-back', tr('hubmode.back'));

setInterval(() => {
  fetch('/api/mode', { cache: 'no-store' })
    .then(r => (r.ok ? r.json() : null))
    .then(j => {
      if (j && j.mode === 'local') location.reload();
    })
    .catch(() => {});
}, 1000);
