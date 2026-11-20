// The page follows the layout document the local server keeps (lib/layout-store.js;
// docs/specs/2026-11-20-island-builder-design.md §8). Each snapshot carries the document's revision (layoutRev); when
// it is new the page asks GET /api/layout (with the X-Terrarium header, as it posts its settings), brings the document
// up to this version, checks and builds it (SceneLayout.take: LayoutMigrate, LayoutSchema, LayoutBuild) and adopts the
// build. No reload: the wallpaper's web view, on the same stream, follows too. `layout: null` is the default island
// (LayoutDefault.make(); the build adds the events' items), which the page already shows until a document of the
// server's was used.
// A document the page cannot use (newer, broken, or whose build throws) is never shown and never stops the page: the
// default island stands in, and the console says why once for that revision.
//   LayoutSync.start(host, { adopt, fetch, warn, debug })  host.layoutSync: what was seen and asked; adopt(legacy)
//                     takes a build (web/office-scene.js adopt), host.layoutAdopted() then settles the page's people.
//                     With debug (?debug) host.useLayout(doc) shows a document at once, for tools that must never
//                     write to the user's own (it is followed until the server's revision changes).
//   LayoutSync.receive(host, snap, url)  a snapshot: fetch url when its layoutRev is new (none: an older server)
//   LayoutSync.use(host, doc, rev)       shows doc (null: the default) and returns its build (null when adopting it
//                                        threw: the island stays as it was, and the console says why once). While
//                                        the hub pins its islands to the default (host.hubPinned, web/world-draw.js
//                                        hubPin) the build is taken (SceneLayout.built()) but not adopted: leaving
//                                        the hub adopts it
import { SceneLayout } from './scene-layout.js';

// a fetch that failed is tried again on the first snapshot after this long
const RETRY_MS = 30_000;

const say = (s, rev, text) => {
  if (s.warned === rev) return;
  s.warned = rev;
  s.warn(`terrarium: layout ${rev} ${text}`);
};
// Shows doc and returns its build. Adopting it, or settling the people on it, that throws: said once, and the
// document shown before is built and adopted again (null returned).
function use(host, doc, rev = 'debug') {
  const s = host.layoutSync,
    keep = SceneLayout.doc(),
    mine = SceneLayout.own();
  try {
    const r = SceneLayout.take(doc);
    if (r.why) say(s, rev, `not used (${r.why}); the default island stands in`);
    if (!host.hubPinned) {
      s.adopt(r.built.legacy);
      if (host.layoutAdopted) host.layoutAdopted();
    }
    s.own = doc !== null && !r.why;
    return r.built;
  } catch (e) {
    say(s, rev, `not adopted (${(e && e.message) || e}); the island stays as it was`);
    try {
      const back = SceneLayout.use(keep, mine).legacy;
      if (!host.hubPinned) {
        s.adopt(back);
        if (host.layoutAdopted) host.layoutAdopted();
      }
    } catch (e2) {}
    return null;
  }
}

async function pull(host, url) {
  const s = host.layoutSync;
  s.busy = true;
  try {
    let asked;
    do {
      asked = s.want;
      const r = await s.fetch(url, { headers: { 'X-Terrarium': 'layout' }, cache: 'no-store' });
      if (!r || !r.ok) throw new Error('layout not read');
      const j = await r.json();
      if (!j || typeof j.rev !== 'number' || !('layout' in j)) throw new Error('not a layout answer');
      s.seen = j.rev;
      // null while the default stands (never a document of the server's): nothing to build again
      if (j.layout !== null || s.own) use(host, j.layout, j.rev);
    } while (s.want !== asked && s.want !== s.seen);
  } catch (e) {
    s.retryAt = s.now() + RETRY_MS;
  } finally {
    s.busy = false;
  }
}

function receive(host, snap, url) {
  const s = host.layoutSync;
  if (!s || !snap || typeof snap.layoutRev !== 'number') return;
  s.want = snap.layoutRev;
  if (s.want !== s.seen && !s.busy && s.now() >= s.retryAt) pull(host, url);
}

function start(host, { adopt, fetch: f, warn = m => console.warn(m), debug = false } = {}) {
  if (!f && typeof fetch === 'function') f = (u, o) => fetch(u, o);
  host.layoutSync = { seen: null, want: null, busy: false, own: false, warned: null, retryAt: 0 };
  Object.assign(host.layoutSync, { adopt, fetch: f, warn, now: () => Date.now() });
  if (debug) host.useLayout = doc => use(host, doc);
}

export const LayoutSync = { start, receive, use };
