// The owner's page on the hub (GĐ6b own mode, GET /build): the local page's own scene and builder, with its layout
// read and written through the hub (/api/v1/me/layout, X-CSRF-Token) and its people from the hub's stream of the
// owner's island (GET /api/v1/stream?watch=<id>, its `island` frames). web/world-local.js boot() asks
// /api/config?page=build on /build and hands an answer {mode: 'own', csrf, me: {islandId}} to startOwn.
//   startOwn(host, cfg, env)  host.localBoot and host.ownMode set (the builder may open: web/office-build.js
//                     canBuild), startWorld never called; LayoutSync started again with the hub's transport
//                     ({url: OWN_LAYOUT, headers: X-CSRF-Token, touch: true, island: true}: an island's layout is
//                     vetted as the hub keeps it, SceneLayout.vetIsland); no layout cache (the hub's origin keeps
//                     none); the stream opened (host.ownSource). env (tests): {EventSource, setTimeout, rand}.
//   ownSessions(agents, zoneName) -> Session[]   the frame's agents as the local server's sessions: id key, parentId
//                     parent, status state (an unknown one: idle), tool the usual name for its toolKind (TOOL_OF;
//                     unknown: null), project zoneName(zone) (by default "Zone {zone}" in the page's language, which
//                     only a reload changes; '' with none: one zone's agents share a department and sit together,
//                     web/office-zones.js freeDeskFor), name, cwd and model empty, tokens 0. Pure.
//   host.ownSource()  (web/office-agents.js startSource in own mode while live) the people dropped, the stream opened
//   host.ownBack()    the header's "Back to my island" link to /i/<islandId> (web/world-local.js worldChip); signed
//                     out (own.signedOut), a line saying so before it, with a link to sign in again: GET /build in a
//                     new tab (signed out, the hub keeps /build as where sign-in lands: hub/auth.js RETURN_RE), so
//                     this tab and its builder stay as they are
//   host.ownCheck()   GET /api/config?page=build again (a stream lost, a write answered 401, the tab focused again
//                     while signed out): still own mode, its CSRF token taken (a new session's) and, back from signed
//                     out, the stream opened again and the builder's draft saved; signed out (401) or no longer own
//                     mode: own.signedOut, the stream not tried again until a check says otherwise; no answer: nothing
//                     changes (the stream's steps go on). Never touches the builder's draft
// /build#build (the Build button of one's island on the hub page, web/world-render.js worldBuildButton): the hash is
// taken off the address at once and the builder opened once the first layout pull has answered (LayoutSync's
// pulling), unless the screen is too small for the builder (narrowMq, as its Build button: web/edit-ui.js).
// What the local page's fromServer (web/office.js) does with a snapshot that own mode leaves out: it reads
// pageSettings (the weather, event, season and arrival choices shared by the local server's pages, and the
// /api/settings url they are posted back to): here the choices are the browser's storage, followed across tabs as
// the hub's world page does (SettingsSync.follow; SettingsSync.share sends nothing in own mode); it hands
// LayoutSync.receive the snapshot's server url (/api/layout): here the transport's url stays. syncLive is fed as
// startSource's onmessage feeds it (web/office-agents.js: while the first layout is held back the newest frame waits
// in heldSnap), but a frame carries no usage, usagePlan, version or recentProjects: no usage board (noUsage), no
// server version, and the Zone tool and its recent projects are not offered (web/edit-rail.js tools). The local
// page's hub link (the World chip, join/leave, the machine's log: web/world-local.js, web/world-machine.js) is not
// shown and /api/publisher is never polled.
// Import layout from file (GĐ6b Task 11; the builder's island page offers it in own mode, web/edit-pages.js):
//   host.buildImport(file, env)  -> Promise<boolean>  while building in own mode: the file (one the browser handed in)
//                     read as text (env.FileReader, by default the browser's), then OwnImport.read; a document: the
//                     builder's draft (buildLoad, one step of its history, unsaved: Done as usual, the draft autosave
//                     as usual), said 'build.import.done'; else its one line said (buildSay), the builder unchanged.
//                     A file over LayoutSchema.MAX_BYTES is never read
//   OwnImport.read(text) -> { doc } | { key, args? }  pure: over MAX_BYTES (UTF-8): 'build.import.tooBig'; not JSON:
//                     'build.import.notJson'; the local server's file form {rev, savedAt, layout} unwrapped (layout
//                     null, the default island: 'build.import.default'); SceneLayout.vet (a local file's zones name
//                     their projects), else vetIsland (a file whose zones name none), refused: 'build.import.invalid';
//                     then LayoutSchema.strip with zoneProjects false (no project name or unknown key reaches the hub)
// A lost stream keeps the scene (dimmed by live 'error' as the local page's) and reconnects after the hub page's
// steps (WorldLogic.reconnectDelay: 1, 2, 4, 8, 16, then 30 s, ±20 %), counted again from the first after an open.
import { tr } from './i18n.js';
import { adopt, h } from './office-scene.js';
import { ClaudeOffice } from './office.js';
import { LayoutSync } from './layout-sync.js';
import { SettingsSync } from './settings-sync.js';
import { WorldLogic } from './world-logic.js';
import { LayoutSchema } from './layout-schema.js';
import { SceneLayout } from './scene-layout.js';
import { HubBrand } from './hub-brand.js';

export const OWN_LAYOUT = '/api/v1/me/layout';
const ISLAND_ID = /^[a-z2-7]{16}$/;
const TOOL_OF = {
  shell: 'Bash',
  edit: 'Edit',
  read: 'Read',
  search: 'Grep',
  web: 'WebFetch',
  subagent: 'Task',
  mcp: 'mcp__hub',
  other: null,
};
const STATES = new Set(['working', 'thinking', 'talking', 'waiting', 'permission', 'error', 'idle', 'done']);
const str = v => (typeof v === 'string' ? v : '');

const ZONE = zone => tr('world.own.zone', { zone });
export function ownSessions(agents, zoneName = ZONE) {
  const out = [];
  if (!Array.isArray(agents)) return out;
  for (const a of agents) {
    if (!a || typeof a !== 'object' || typeof a.key !== 'string' || !a.key) continue;
    const zone = str(a.zone);
    const s = {
      id: a.key,
      parentId: typeof a.parent === 'string' && a.parent ? a.parent : null,
      status: STATES.has(a.state) ? a.state : 'idle',
      tool: Object.prototype.hasOwnProperty.call(TOOL_OF, a.toolKind) ? TOOL_OF[a.toolKind] : null,
      project: zone ? zoneName(zone) : '',
      name: '',
      cwd: '',
      model: '',
      tokens: 0,
    };
    // (the hub's 'waiting' is a wait for the human, a question or input: hub/packet.js viewerState; QA H-02)
    if (s.status === 'waiting') s.waitHuman = true;
    out.push(s);
  }
  return out;
}

export function startOwn(host, cfg, env = {}) {
  const me = cfg && cfg.me,
    id = me && ISLAND_ID.test(me.islandId) ? me.islandId : null;
  host.localBoot = true;
  host.ownMode = true;
  HubBrand.title(); // (the hub's one name in the tab, QA P-11)
  host.noUsage = true;
  host.own = {
    id,
    csrf: str(cfg && cfg.csrf),
    attempt: 0,
    timer: null,
    env: {
      EventSource: env.EventSource || globalThis.EventSource,
      setTimeout: env.setTimeout || ((fn, ms) => setTimeout(fn, ms)),
      rand: env.rand || Math.random,
    },
    seq: 0,
    signedOut: false,
    wantBuild: false,
  };
  // /build#build: the builder once the layout is in (ownFrame), the hash gone from the address meanwhile
  const loc = typeof location !== 'undefined' ? location : null;
  if (loc && loc.hash === '#build') {
    host.own.wantBuild = !(host.narrowMq && host.narrowMq.matches);
    try {
      history.replaceState(history.state, '', loc.pathname + (loc.search || ''));
    } catch (e) {}
  }
  // The mount started LayoutSync for the local server (web/office.js); started again with the hub's transport, its
  // first-layout hold and its tab channel let go first.
  const was = host.layoutSync;
  if (was) {
    clearTimeout(was.holdTimer);
    was.held = false;
    if (was.channel && was.channel.close) was.channel.close();
  }
  const transport = { url: OWN_LAYOUT, headers: () => ({ 'X-CSRF-Token': host.own.csrf }), touch: true, island: true };
  LayoutSync.start(host, { ...(host.syncOpts || { adopt }), cache: null, transport });
  // the page's choices are its storage: a change made in another tab is followed (as world-state.js startWorld)
  if (!host.onWorldStorage && typeof window !== 'undefined' && window.addEventListener) {
    host.onWorldStorage = e => host.ownMode && SettingsSync.follow(host, e.key);
    window.addEventListener('storage', host.onWorldStorage);
  }
  host.ownSource();
}

// The page asked again (ownCheck): { kind: 'own', csrf } still the owner's page of this island; 'out' signed out
// (401) or no longer own mode (another answer: the island gone, another account); 'down' no answer to go by.
function askOwn(id) {
  const ask = { credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' } };
  return fetch('/api/config?page=build', ask)
    .then(r => {
      if (r.status === 401) return { kind: 'out' };
      const json = /^application\/json\b/i.test((r.headers && r.headers.get('content-type')) || '');
      if (r.status !== 200 || !json) return { kind: 'down' };
      return r.json().then(cfg => {
        const own = cfg && cfg.mode === 'own' && cfg.me && cfg.me.islandId === id;
        return own ? { kind: 'own', csrf: str(cfg.csrf) } : { kind: 'out' };
      });
    })
    .catch(() => ({ kind: 'down' }));
}

const MAX = LayoutSchema.MAX_BYTES,
  TOO_BIG = { key: 'build.import.tooBig', args: { kb: Math.floor(MAX / 1024) } };
const isDoc = v => !!v && typeof v === 'object' && !Array.isArray(v);
function readImport(text) {
  if (typeof text !== 'string') return { key: 'build.import.invalid' };
  if (text.length > MAX || new TextEncoder().encode(text).length > MAX) return TOO_BIG;
  let j;
  try {
    j = JSON.parse(text);
  } catch (e) {
    return { key: 'build.import.notJson' };
  }
  // (the local server's layout file, lib/layout-store.js: {rev, savedAt, layout}; layout null is the default island)
  if (isDoc(j) && 'layout' in j && ('rev' in j || 'savedAt' in j)) {
    if (j.layout === null) return { key: 'build.import.default' };
    j = j.layout;
  }
  const doc = isDoc(j) ? SceneLayout.vet(j) || SceneLayout.vetIsland(j) : null;
  return doc ? { doc: LayoutSchema.strip(doc, { zoneProjects: false }) } : { key: 'build.import.invalid' };
}
export const OwnImport = { read: readImport };
// the file's text, or null when it could not be read
function readText(file, Reader) {
  return new Promise(done => {
    try {
      const r = new Reader();
      r.onload = () => done(typeof r.result === 'string' ? r.result : null);
      r.onerror = () => done(null);
      r.readAsText(file);
    } catch (e) {
      done(null);
    }
  });
}

Object.assign(ClaudeOffice.prototype, {
  buildImport(file, env = {}) {
    const on = () => !!this.ownMode && !!this.building,
      gen = this.buildGen;
    if (!on() || !file) return Promise.resolve(false);
    const say = (key, args = null) => {
      if (on() && gen === this.buildGen) this.buildSay(key, args);
      return false;
    };
    if (typeof file.size === 'number' && file.size > MAX) return Promise.resolve(say(TOO_BIG.key, TOO_BIG.args));
    const Reader = env.FileReader || globalThis.FileReader;
    if (!Reader) return Promise.resolve(say('build.import.readFailed'));
    return readText(file, Reader).then(text => {
      if (!on() || gen !== this.buildGen) return false;
      if (text === null) return say('build.import.readFailed');
      const got = readImport(text);
      if (!got.doc) return say(got.key, got.args);
      if (!this.buildLoad(got.doc)) return say('build.import.invalid');
      this.buildSay('build.import.done');
      return true;
    });
  },
  startOwn(cfg) {
    startOwn(this, cfg);
  },
  ownSource() {
    const o = this.own;
    clearTimeout(o.timer);
    o.timer = null;
    o.attempt = 0;
    this.es && this.es.close();
    this.es = null;
    this.agents = [];
    this.goneSids = new Map();
    this.depts = new Map();
    this.firstSnap = true;
    this.setState({ live: 'connecting', sel: null });
    this.ownOpen();
  },
  ownOpen() {
    const o = this.own,
      Source = o.env.EventSource;
    if (!o.id || !Source) return void this.setState({ live: 'error' });
    let es;
    try {
      es = new Source('/api/v1/stream?watch=' + o.id);
    } catch (e) {
      return void this.ownLost();
    }
    this.es = es;
    es.onopen = () => {
      if (this.es !== es) return;
      o.attempt = 0;
      this.setState({ live: 'ok' });
    };
    // the page reconnects by itself, so the browser's own retry is cut short (as web/world-link-ui.js)
    es.onerror = () => this.es === es && this.ownLost();
    es.addEventListener('island', e => {
      if (this.es !== es) return;
      let d = null;
      try {
        d = JSON.parse(e.data);
      } catch (err) {}
      this.ownFrame(d);
    });
  },
  // The stream lost (an EventSource never says why): the next try planned, and the page asked whether it is still
  // signed in (ownCheck stops the tries when not).
  ownLost() {
    const o = this.own;
    if (this.es) this.es.close();
    this.es = null;
    this.setState({ live: 'error' });
    clearTimeout(o.timer);
    o.timer = o.env.setTimeout(
      () => {
        o.timer = null;
        if (this.ownMode && this.isLive && !this.es && !o.signedOut) this.ownOpen();
      },
      WorldLogic.reconnectDelay(o.attempt++, o.env.rand()),
    );
    this.ownCheck();
  },
  ownCheck() {
    const o = this.own,
      seq = ++o.seq;
    return askOwn(o.id).then(x => {
      if (seq !== o.seq || !this.ownMode) return x;
      if (x.kind === 'own') {
        if (x.csrf) o.csrf = x.csrf;
        if (!o.signedOut) return x;
        o.signedOut = false;
        this.forceUpdate();
        if (this.isLive && !this.es) {
          clearTimeout(o.timer);
          o.timer = null;
          o.attempt = 0;
          this.ownOpen();
        }
        if (this.building) this.buildSaveDraft();
      } else if (x.kind === 'out') {
        // the next return to the tab (signed in again in the tab the link opened?) asks again: once, armed again
        // while still signed out
        if (!o.armed && typeof window !== 'undefined' && window.addEventListener) {
          o.armed = true;
          const again = () => {
            o.armed = false;
            if (this.ownMode && o.signedOut) this.ownCheck();
          };
          window.addEventListener('focus', again, { once: true });
        }
        if (o.signedOut) return x;
        o.signedOut = true;
        clearTimeout(o.timer);
        o.timer = null;
        if (this.es) this.es.close();
        this.es = null;
        this.setState({ live: 'error' });
        this.forceUpdate();
      }
      return x;
    });
  },
  // One frame of the owner's island: its layout's revision (fetched when new, LayoutSync), then its people.
  ownFrame(d) {
    if (!d || typeof d !== 'object' || d.id !== this.own.id) return;
    if (typeof d.rev === 'number') LayoutSync.receive(this, { layoutRev: d.rev });
    if (this.own.wantBuild) {
      // (#build: once, after the first pull has answered)
      this.own.wantBuild = false;
      const s = this.layoutSync;
      Promise.resolve(s && s.pulling).then(got => this.ownMode && this.enterBuild({ got }));
    }
    const snap = { sessions: ownSessions(d.agents) };
    if (this.layoutSync && this.layoutSync.held) return void (this.heldSnap = snap);
    this.syncLive(snap);
    this.state.live !== 'ok' && this.setState({ live: 'ok' });
  },
  ownBack() {
    const id = this.own && this.own.id;
    if (!id) return null;
    const back = h(
      'a',
      { className: 'chip', href: '/i/' + id, 'data-action': 'own-back', style: { textDecoration: 'none' } },
      tr('world.own.back'),
    );
    return back;
  },
  // Signed out (ownCheck): a row of its own under the header (QA H-24: in the chips' row it pushed the counts out of
  // their labels), with the way to sign in again; null while signed in.
  ownSignedOutRow() {
    if (!this.own || !this.own.signedOut) return null;
    return h(
      'div',
      {
        key: 'own-signed-out',
        className: 'chip',
        role: 'alert',
        'data-section': 'own-signed-out',
        style: {
          borderColor: '#f5a524',
          alignSelf: 'flex-start',
          maxWidth: '100%',
          whiteSpace: 'normal',
          flex: 'none',
        },
      },
      h('span', null, tr('world.own.signedOut') + ' '),
      h(
        'a',
        { href: '/build', target: '_blank', rel: 'noopener', style: { color: '#ffd166', marginLeft: 4 } },
        tr('world.own.signIn'),
      ),
    );
  },
});
