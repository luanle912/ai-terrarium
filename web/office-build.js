// The builder's shell on the page (docs/specs/2026-11-20-island-builder-design.md §7.4, 7.5, 8): Build mode entered
// and left, the island standing still meanwhile, the draft saved as it goes, Done and Cancel, the pointer and the keys.
// What it shows is web/edit-ui.js's; the state is EditState's (web/edit-state.js), kept on the office (this.edit),
// never in React's state: a pointer move reduces it and hands it to the overlay (web/edit-overlay.js, one picture per
// animation frame at most), and React renders again only when what the toolbar shows changed (uiKey).
//   enterBuild({ take })  not as the wallpaper, in the world (hub) or with no layout sync; GET /api/layout: a draft of
//                     another tab whose lock is fresh (the server's draft.fresh, else under LOCK_MS) asks first
//                     (buildAsk 'take'; take: yes, the lock is taken); else the draft (this tab's, or one whose lock
//                     ran out) is opened again over its base revision, or the document shown is. The draft is saved
//                     at once (the lock: a second tab is told).
//                     The island before the last Done (GET /api/layout/prev) is asked once then (buildPrev).
//   leaveBuild('done' | 'cancel')
//                     done: LayoutSync.save; ok: the document adopted, the people settled on it (the scene they were
//                     placed on put back first), the draft gone (the server drops it); conflict: the draft kept, its
//                     base the server's revision now, and asked (buildAsk 'conflict', C16): keep mine (Done again,
//                     over that revision) or take theirs (buildTheirs: the draft dropped, the server's opened); taken:
//                     another tab holds the lock (buildAsk 'takeDone'); issues: listed (buildIssues); tooBig: said;
//                     the hub's refusals (401, 429, 503, a banned sign word: buildFail) said, the draft kept.
//                     cancel: asked first when anything changed (EditState's confirm 'cancel'); the draft dropped, the
//                     scene shown before building adopted again (the very same object, unless the server's document
//                     changed meanwhile: then that one, the people settled on it).
//   The draft (saved as it goes, the lock held) is web/office-build-draft.js's; the pointer and the keys are
//   web/office-build-input.js's (the edge-slide while dragging, web/office-build-pan.js's; a finger's,
//   web/office-touch.js's); what React is asked to
//   show again, web/office-build-ui.js's. A hidden or shown tab saves at once (a hidden tab's timers are throttled).
//   The island stands still: office.js frame() steps nobody while this.building (as when paused; the user's pause is
//   left alone), no finished sub-agent is swept out, and a snapshot of the sessions waits (syncLive keeps the newest
//   in this.pendingSnap), applied on leaving. People are drawn at 35% (fadePeople).
//   buildResume(draft)  the draft GET /api/layout answered with (LayoutSync's onDraft): this tab's own, Build mode is
//                     entered again (a reload goes on where it was)
//   buildLoad(doc)     a document from elsewhere (vetted: an imported file, web/own-boot.js buildImport) made the
//                     draft as Restore previous does (LayoutOps.restore, one command taken whatever the rules say,
//                     undone by Undo; nextId never down), unsaved: Done as usual. false (nothing done) when not
//                     building, busy, or the command was refused
//   buildStop()        leaves at once with nothing saved or dropped (the page unmounts)
// Cost: entering builds the document once (none when the scene shown is the user's own document's build) and bakes
// the overlay's grid once; a pointer move is two picks and a reduce (no build); an edit builds once and adopts it.
import { EditState } from './edit-state.js';
import { EditCommit } from './edit-commit.js';
import { EditOverlay } from './edit-overlay.js';
import { PresetStore } from './preset-store.js';
import { EditPanel } from './edit-panel.js';
import { EditPanelFrame } from './edit-panel-frame.js';
import { EditUi } from './edit-ui.js';
import { LayoutEqual } from './layout-equal.js';
import { LayoutBuild } from './layout-build.js';
import { LayoutSeed } from './layout-seed.js';
import { LayoutRules } from './layout-rules.js';
import { LayoutReach } from './layout-reach.js';
import { LayoutSync } from './layout-sync.js';
import { LayoutOps } from './layout-ops.js';
import { SceneLayout } from './scene-layout.js';
import { adopt, currentScene } from './office-scene.js';
import { ClaudeOffice, mixin } from './office.js';
import { OfficeBuildDraft } from './office-build-draft.js';
import './office-build-input.js';
import './office-build-pan.js';
import './office-touch.js';
import './office-build-ui.js';
import './office-build-presets.js';

const { DRAFT_MS, HOLD_MS } = OfficeBuildDraft,
  LOCK_MS = 60000, // the server's (lib/layout-store.js LOCK_MS)
  FADE = 0.35;

// The base Build opens on with no draft: the document shown; the untouched default while an event or its snowmen show
// with the event's pieces (LayoutBuild.eventAdds) and its own snowmen as items on their tiles in their looks
// (BuildEvent.snowmen, R6) and, at Christmas, its own reindeer as items on their homes (BuildEvent.reindeer, PO
// 01/12/2026) joined (web/layout-seed.js: Back to default gives the same). What a draft is compared with too
// (enterBuild: equal, it is no draft).
function baseOf(events = SceneLayout.events()) {
  const base = SceneLayout.doc();
  return SceneLayout.own() ? base : LayoutSeed.seed(base, events, SceneLayout.built());
}
// The rules' reach of a build, once per build (the check of the next edit compares with it; the ghost too).
const reachOf = LayoutReach.cached;
// The builder's rebuild (EditState): the draft built as the user's own (Done saves it so), with the events now,
// reusing the land of the build before; known to SceneLayout (its grid and draw order) without being taken.
// A shell edit (carry) has the zones' projects carried over it before the build is shown or checked (EditCommit).
function rebuilder(events) {
  return (doc, prev, { carry = false } = {}) => {
    const cur = SceneLayout.built();
    let built;
    if (!prev && cur && doc === SceneLayout.doc() && SceneLayout.own() && cur.legacy === currentScene()) built = cur;
    else {
      built = LayoutBuild.build(doc, { events, own: true, prev: prev ? prev.built : null });
      if (carry && prev) ({ doc, built } = EditCommit.carried(doc, prev.built, built));
      SceneLayout.preview(built, doc);
    }
    return { built, doc, issues: LayoutRules.check(doc, built, { before: prev ? reachOf(prev.built) : null }) };
  };
}

// globalAlpha scaled by FADE while a person is drawn (enter/leave nest): a painter's own alpha (a wisp at 0.5, a body
// back at 1) is taken as relative. Installed on the scene's context once per building, removed on leaving.
const FADERS = new WeakMap();
function fader(ctx) {
  let f = FADERS.get(ctx);
  if (f || !ctx) return f || null;
  let o = ctx,
    d = null;
  while (o && !(d = Object.getOwnPropertyDescriptor(o, 'globalAlpha'))) o = Object.getPrototypeOf(o);
  if (!d) return null;
  const mine = o === ctx;
  let val = ctx.globalAlpha,
    depth = 0;
  const get = d.get ? () => d.get.call(ctx) : () => val,
    put = d.set ? v => d.set.call(ctx, v) : v => (val = v);
  Object.defineProperty(ctx, 'globalAlpha', {
    configurable: true,
    enumerable: true,
    get: () => (depth ? get() / FADE : get()),
    set: v => put(depth ? v * FADE : v),
  });
  f = {
    enter() {
      if (!depth++) put(get() * FADE);
    },
    leave() {
      if (!--depth) put(get() / FADE);
    },
    remove() {
      FADERS.delete(ctx);
      delete ctx.globalAlpha;
      if (mine) ctx.globalAlpha = val;
    },
  };
  FADERS.set(ctx, f);
  return f;
}
const PEOPLE = ['drawPerson', 'drawSleeper', 'drawZzz'];
function fadePeople(o) {
  for (const k of PEOPLE) {
    const draw = ClaudeOffice.prototype[k];
    if (!draw) continue;
    o[k] = function (G, a) {
      const f = fader(G && G.ctx);
      if (f) f.enter();
      try {
        return draw.call(this, G, a);
      } finally {
        if (f) f.leave();
      }
    };
  }
}
function unfadePeople(o) {
  for (const k of PEOPLE) delete o[k];
  const f = o.canvas && FADERS.get(o.canvas.getContext('2d'));
  if (f) f.remove();
}

mixin(
  ClaudeOffice,
  class {
    // localBoot: the page knows it is the local page, not the world's (web/world-local.js boot), so no startWorld can
    // come while building
    canBuild() {
      const s = this.layoutSync;
      return !this.wallpaper && !!this.localBoot && !this.world && !this.hubPinned && !!s && !s.readOnly;
    }
    // The server's layout answer (GET, as LayoutSync's own, through its transport).
    buildGet() {
      return LayoutSync.pullFull(this);
    }
    // got: the answer the page's own pull just took (the hub's /build: #build, a draft resumed), opened on as it is
    // when still the revision seen, so the layout is not asked twice (QA P-13)
    async enterBuild({ take = false, resume = false, got = null } = {}) {
      if (!this.canBuild() || this.building || this.buildOpening) return false;
      this.buildOpening = true;
      this.buildAsk = null;
      try {
        await LayoutSync.tabReady(this);
        const s = this.layoutSync,
          j = got && typeof got.rev === 'number' && got.rev === s.seen ? got : await this.buildGet();
        // an answer older than what this tab has seen: never shown over it (as LayoutSync's own pull)
        if (s.seen !== null && j.rev < s.seen) {
          s.below = j.rev;
          this.buildSay('build.behind');
          return false;
        }
        if (j.rev !== s.seen && (j.layout !== null || SceneLayout.own())) LayoutSync.use(this, j.layout, j.rev);
        LayoutSync.see(s, j.rev);
        LayoutSync.remember(this, j.rev, j.layout); // (the page's cache, FW3 M6 review 4)
        let d = j.draft || null;
        // the server's own word on the lock (fresh, by its steady clock: lib/layout-store.js get) when it gives one;
        // else by `at` (Kiet 25/11: a day-old draft the server held on after a restart opened Build, then closed it)
        const fresh = d && (typeof d.fresh === 'boolean' ? d.fresh : Date.now() - d.at < LOCK_MS),
          held = fresh && d.editor !== LayoutSync.tab(this);
        if (held && !take) {
          this.buildAsk = { kind: 'take', at: d.at };
          this.buildUi(true);
          return false;
        }
        // a draft equal to its base (an edit undone, then a reload) is no draft: dropped, and not opened again. The
        // base is the one Build opens on (baseOf: the untouched default's with the event's pieces and its snowmen
        // seeded while they show), so a Build opened and left as it was is no draft either (R6 fix round 2, M1)
        if (d && d.layout && !held && d.baseRev === j.rev && LayoutEqual.equal(d.layout, baseOf())) {
          // dropped before this tab's own draft is saved below (a DELETE landing after it would drop that one)
          await LayoutSync.dropDraft(this).catch(() => {});
          d = null;
          if (resume) return false;
        }
        if (this.building || !this.canBuild()) return false;
        this.buildOpen(d && d.layout ? d : null, j.rev);
        this.buildPrev();
        this.buildPresets();
        // a draft over an older revision (Done elsewhere since): kept, over the revision now, and said so
        if (d && d.layout && d.baseRev !== j.rev) this.buildSay('build.conflict');
        this.buildSaveDraft(take);
        return true;
      } catch (e) {
        this.buildSay('build.saveFailed');
        return false;
      } finally {
        this.buildOpening = false;
      }
    }
    // Build mode, on the document shown or the draft ({ layout }), over revision rev. The untouched default while an
    // event is on: the event's pieces (the big tree, the cathedral) join the document as items, so they stay where
    // they stand; after Done they are the user's (kept hidden out of season, on their place). So do its own snowmen
    // while they show (winter or an event), as snowman items on their tiles in their looks (R6), and its reindeer at
    // Christmas on their homes (PO 01/12/2026).
    buildOpen(draft, rev) {
      const events = SceneLayout.events(),
        base = draft ? SceneLayout.doc() : baseOf(events);
      this.buildFrom = currentScene();
      this.buildBuilt = SceneLayout.built();
      this.pendingSnap = null;
      this.building = true;
      EditUi.hinted(this); // the one-time hint by the Build button: never again (Q15)
      this.buildGen = (this.buildGen || 0) + 1;
      this.buildIssues = null;
      this.buildNote = null;
      this.buildDraftPending = false;
      this.buildBack = DRAFT_MS;
      this.buildT = (typeof performance !== 'undefined' ? performance.now() : 0) / 1000;
      const st = EditState.init({
        base,
        baseRev: rev,
        draft: draft ? draft.layout : null,
        events,
        rebuild: rebuilder(events),
      });
      this.edit = null;
      this.buildUiKey = null;
      this.buildKeys = false;
      this.buildFind = this.buildFindQ = ''; // (the inventory's search text, R9 Task 2)
      this.buildFindIme = false;
      this.buildPage = null; // (the panel's middle on the tool's own, R9)
      EditPanel.restore(this);
      // the panel's scale for this viewport and the viewer's A−/A+ (GĐ5 FW4 R3b), measured once rendered
      EditPanel.scaleRead(this);
      EditPanel.rescale(this, this.viewW());
      this.buildPanelW = null;
      this.buildMeasureDue = true;
      this.buildFocusDue = true; // (the focus into the panel once rendered: B13)
      this.buildFocusEntry = true; // (not a focus kept across a render: buildFocusIn)
      fadePeople(this);
      this.buildListen(true);
      const w = this.wrapEl;
      if (w && w.appendChild) this.overlay = EditOverlay.create(w);
      this.buildSet(st);
    }
    // The island before the last Done (GĐ5 Q12), asked once per Build mode: Restore previous waits for it (off, no
    // note, while unknown or when the server could not be asked).
    buildPrev() {
      const gen = this.buildGen;
      LayoutSync.pullPrev(this)
        .then(prev => {
          if (!this.building || gen !== this.buildGen) return;
          this.buildDo({ type: 'prevLoaded', prev });
          this.buildUi(true);
        })
        .catch(() => {});
    }
    // The island templates (web/preset-store.js), fetched once per page: the gallery's cards wait for them, the rest
    // of Build does not (classic, the island default, never needs them).
    buildPresets() {
      const gen = this.buildGen;
      PresetStore.load()
        .then(() => {
          if (this.building && gen === this.buildGen) this.buildUi(true);
        })
        .catch(() => {});
      // the user's own, from the local server (web/office-build-presets.js)
      this.buildPresetsMine();
    }
    // Reduce an action and show what it changed.
    buildDo(a) {
      if (!this.building) return;
      const s = EditState.reduce(this.edit, a);
      if (s !== this.edit) this.buildSet(s);
    }
    buildSet(s) {
      const was = this.edit;
      this.edit = s;
      // no drag left (dropped, Esc, a cancel, undo): none is the keyboard's (web/office-build-input.js)
      if (!s.drag) this.buildKeyDrag = false;
      if (s.closed === 'cancel') return this.buildEnd('cancel');
      if (!was || s.built !== was.built) {
        const L = s.built.legacy;
        if (currentScene() !== L && currentScene() !== s.built) adopt(L);
        this.critterScene(); // the draft's animals, at once (web/office-critters-sync.js)
      }
      if (was && s.draft !== was.draft) this.buildQueue();
      // a piece selected on the island while the panel is folded: the panel opens again (R9, spec §4.6)
      EditPanel.selected(this, was, s);
      if (this.overlay) this.overlay.draw(s, this.buildView(), EditPanelFrame.places(this));
      this.buildCursor();
      this.buildUi();
    }
    // ---- Done, Cancel ----
    leaveBuild(how) {
      if (!this.building || this.buildBusy) return;
      if (how === 'done') return this.buildDone();
      const s = this.edit;
      if (s.dirty || s.draft !== s.base || s.past.length) return this.buildDo({ type: 'reset', how: 'cancel' });
      return this.buildEnd('cancel');
    }
    async buildDone({ take = false } = {}) {
      let s = this.edit;
      if (!this.building || this.buildBusy || s.issues.some(q => q.cls === 'pending' || q.cls === 'reject')) return;
      this.buildBusy = 'done';
      this.buildAsk = null;
      this.buildIssues = null;
      this.buildUi();
      clearTimeout(this.buildDraftT);
      // a draft save under way lands first (else it could write the draft again after Done removed it)
      if (this.buildSavingP) await this.buildSavingP.catch(() => {});
      if (!this.building) return void (this.buildBusy = null);
      s = this.edit;
      const gen = this.buildGen;
      let r = null;
      try {
        // the lock taken first; refused (signed out, the hub's limits): said, and Done goes no further
        const t = take ? await LayoutSync.saveDraft(this, s.draft, s.baseRev, { take: true }) : null;
        if (t && t.ok === false && t.status) {
          this.buildBusy = null;
          if (gen === this.buildGen && this.building && !this.buildFail(t)) this.buildSay('build.saveFailed');
          return this.buildUi(true);
        }
        // the people were placed on the scene shown before building: it is put back (in the same task as the new one
        // is adopted) so that layoutAdopted measures what moved from there
        const settle = () => {
          this.buildEnd('done', { quiet: true });
        };
        r = await LayoutSync.save(this, s.draft, s.baseRev, { settle });
      } catch (e) {
        r = null;
      }
      this.buildBusy = null;
      if (gen !== this.buildGen) return this.buildUi(true);
      if (r && r.ok) return;
      if (!this.building) return;
      if (r && r.conflict !== undefined) {
        // the draft stays over the server's revision now (its saves go on); the user says whose wins
        this.edit = { ...this.edit, base: SceneLayout.doc(), baseRev: r.conflict };
        this.buildAsk = { kind: 'conflict', rev: r.conflict };
      } else if (r && r.taken) this.buildAsk = { kind: 'takeDone', at: r.taken.at };
      else if (this.buildFail(r)) {
        // (signed out, the hub's limits, a banned sign word: its own line; the builder and the draft stay)
      } else if (r && r.issues) this.buildIssues = r.issues;
      else if (r && r.tooBig) this.buildSay('build.tooBig', { kb: Math.ceil(r.tooBig.bytes / 1024) });
      else this.buildSay('build.saveFailed');
      this.buildUi(true);
    }
    // Leaves Build mode. cancel: the draft dropped, the scene before adopted again; taken: the same, the draft left to
    // the tab that took it; done: the scene before put back (LayoutSync.save adopts the saved one right after).
    buildEnd(how, { quiet = false } = {}) {
      if (!this.building) return;
      const from = this.buildFrom,
        was = this.buildBuilt,
        now = SceneLayout.built();
      this.building = false;
      this.buildGen++;
      clearTimeout(this.buildDraftT);
      this.buildListen(false);
      unfadePeople(this);
      if (this.overlay) this.overlay.destroy();
      this.overlay = null;
      this.edit = null;
      this.editView = null;
      this.buildAsk = null;
      this.buildIssues = null;
      this.buildBusy = null;
      this.buildKeys = false;
      // dropped after any draft save under way has landed (it would write the draft again after the drop)
      if (how === 'cancel')
        Promise.resolve(this.buildSavingP)
          .catch(() => {})
          .then(() => LayoutSync.dropDraft(this))
          .catch(() => {});
      // the server's document changed while building (LayoutSync took it without adopting): that one, the people
      // settled on it; else the very scene shown before
      if (how !== 'done' && now && now !== was) {
        adopt(now.legacy);
        if (this.layoutAdopted) this.layoutAdopted();
      } else if (from && currentScene() !== from) adopt(from);
      // the animals of the scene shown now (on Done the saved one, adopted right after, settles them)
      if (how !== 'done') this.critterScene();
      this.buildFrom = this.buildBuilt = null;
      const snap = this.pendingSnap;
      this.pendingSnap = null;
      if (snap) this.syncLive(snap);
      if (this.canvas) this.canvas.style.cursor = '';
      if (how === 'taken') this.buildNote = { key: 'build.taken', args: null, at: Date.now() };
      if (!quiet) this.buildUi(true);
    }
    buildLoad(doc) {
      const s = this.edit;
      if (!this.building || this.buildBusy || !s) return false;
      const run = d => LayoutOps.restore(d, { layout: doc }),
        next = EditCommit.commit({ ...s, tool: 'select', placing: null, confirm: null }, run, () => [], false, true);
      if (next.draft === s.draft && next.status) return false;
      this.buildSet(next);
      return true;
    }
    buildStop() {
      if (this.building) this.buildEnd('stop', { quiet: true });
    }
    // A draft of this tab's (a reload): Build mode again, once per load.
    buildResume(d, j = null) {
      if (this.buildResumed || this.building || !d || !this.layoutSync) return;
      this.buildResumed = true;
      LayoutSync.tabReady(this).then(() => {
        if (d.editor === LayoutSync.tab(this)) this.enterBuild({ resume: true, got: this.ownMode ? j : null });
      });
    }
    // An answer to buildAsk: take the lock (and Build, or Done again), or not; a conflict: 'keep' (Done again over
    // the server's revision) or 'theirs' (buildTheirs); no answer (Esc) keeps the draft and saves nothing.
    buildAnswer(yes) {
      const ask = this.buildAsk;
      this.buildAsk = null;
      this.buildUi(true);
      if (!ask) return;
      // (edits kept from a signed-out spell: no gives the builder up to the tab holding the lock)
      if (ask.kind === 'takeDraft') return void (yes ? this.buildSaveDraft(true) : this.buildEnd('taken'));
      if (!yes) return;
      if (ask.kind === 'take') this.enterBuild({ take: true });
      else if (ask.kind === 'takeDone') this.buildDone({ take: true });
      else if (ask.kind === 'conflict') return yes === 'theirs' ? this.buildTheirs() : this.buildDone();
    }
    // The server's document taken over the draft (C16): the draft dropped, Build mode opened again on what the server
    // holds now (its history gone); its build is shown, the draft saved again at once (the lock).
    async buildTheirs() {
      if (!this.building || this.buildBusy) return;
      this.buildBusy = 'theirs';
      this.buildUi();
      clearTimeout(this.buildDraftT);
      const gen = this.buildGen;
      try {
        if (this.buildSavingP) await this.buildSavingP.catch(() => {});
        const j = await this.buildGet();
        if (gen !== this.buildGen) return;
        if (j.rev !== this.layoutSync.seen && (j.layout !== null || SceneLayout.own()))
          LayoutSync.use(this, j.layout, j.rev);
        LayoutSync.see(this.layoutSync, j.rev);
        LayoutSync.remember(this, j.rev, j.layout);
        await LayoutSync.dropDraft(this).catch(() => {});
        if (gen !== this.buildGen) return;
        const events = SceneLayout.events();
        this.buildBusy = null;
        this.buildDraftPending = false;
        const st = EditState.init({ base: SceneLayout.doc(), baseRev: j.rev, events, rebuild: rebuilder(events) });
        this.buildSet(st);
        // (another tab's Done came: the island before it is another one now)
        this.buildPrev();
        this.buildSaveDraft();
      } catch (e) {
        this.buildSay('build.saveFailed');
      } finally {
        if (gen === this.buildGen) this.buildBusy = null;
        this.buildUi(true);
      }
    }
  },
);

export const OfficeBuild = { DRAFT_MS, HOLD_MS, LOCK_MS, FADE };
