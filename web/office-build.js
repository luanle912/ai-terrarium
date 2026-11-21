// The builder's shell on the page (docs/specs/2026-11-20-island-builder-design.md §7.4, 7.5, 8): Build mode entered
// and left, the island standing still meanwhile, the draft saved as it goes, Done and Cancel, the pointer and the keys.
// What it shows is web/edit-ui.js's; the state is EditState's (web/edit-state.js), kept on the office (this.edit),
// never in React's state: a pointer move reduces it and hands it to the overlay (web/edit-overlay.js, one picture per
// animation frame at most), and React renders again only when what the toolbar shows changed (uiKey).
//   enterBuild({ take })  not as the wallpaper, in the world (hub) or with no layout sync; GET /api/layout: a draft of
//                     another tab whose lock is fresh (under LOCK_MS) asks first (buildAsk 'take'; take: yes, the lock
//                     is taken); else the draft (this tab's, or one whose lock ran out) is opened again over its base
//                     revision, or the document shown is. The draft is saved at once (the lock: a second tab is told).
//   leaveBuild('done' | 'cancel')
//                     done: LayoutSync.save; ok: the document adopted, the people settled on it (the scene they were
//                     placed on put back first), the draft gone (the server drops it); conflict: the draft kept, the
//                     base the server's now, build.conflict said, the next Done saves over that revision; taken:
//                     another tab holds the lock (buildAsk 'takeDone'); issues: listed (buildIssues); tooBig: said.
//                     cancel: asked first when anything changed (EditState's confirm 'cancel'); the draft dropped, the
//                     scene shown before building adopted again (the very same object, unless the server's document
//                     changed meanwhile: then that one, the people settled on it).
//   The draft: saved DRAFT_MS after the last edit, and again every HOLD_MS while nothing changes (the lock, 60 s on
//   the server, held); taken by another tab: build.taken said, Build mode left (the draft is the other tab's now). One
//   save at a time, none while Done is under way; Done and Cancel wait for one in flight before they write, and the
//   server refuses a draft begun before a Done or a drop (stale: the draft stays, over the revision now). A tab
//   hidden or shown saves at once (a hidden tab's timers are throttled).
//   The island stands still: office.js frame() steps nobody while this.building (as when paused; the user's pause is
//   left alone), no finished sub-agent is swept out, and a snapshot of the sessions waits (syncLive keeps the newest
//   in this.pendingSnap), applied on leaving. People are drawn at 35% (fadePeople).
//   Pointer: the left button on an item drags it (on the ground: a box); Space + drag or the middle button pans; the
//   wheel zooms as ever; with a shell tool (web/edit-tools.js) the left button strokes, Alt held at the press
//   erasing. Keys (none while the focus is in a text field): R flip, F/L/T/Z the floor, path, wall, zone tools (T, not
//   W: W pans), Delete/Backspace delete,
//   Ctrl/Cmd+Z undo, Shift+Ctrl/Cmd+Z (or Ctrl+Y) redo, Ctrl/Cmd+D duplicate, Esc (EditState's esc), arrows/WASD pan.
//   buildResume(draft)  the draft GET /api/layout answered with (LayoutSync's onDraft): this tab's own, Build mode is
//                     entered again (a reload goes on where it was)
//   buildStop()        leaves at once with nothing saved or dropped (the page unmounts)
// Cost: entering builds the document once (none when the scene shown is the user's own document's build) and bakes
// the overlay's grid once; a pointer move is two picks and a reduce (no build); an edit builds once and adopts it.
import { EditState } from './edit-state.js';
import { EditCommit } from './edit-commit.js';
import { EditPick } from './edit-pick.js';
import { EditOverlay } from './edit-overlay.js';
import { LayoutEqual } from './layout-equal.js';
import { LayoutBuild } from './layout-build.js';
import { LayoutRules } from './layout-rules.js';
import { LayoutReach } from './layout-reach.js';
import { LayoutSync } from './layout-sync.js';
import { SceneLayout } from './scene-layout.js';
import { CameraLogic } from './camera-logic.js';
import { adopt, currentScene } from './office-scene.js';
import { ClaudeOffice, mixin } from './office.js';

const DRAFT_MS = 1500,
  HOLD_MS = 20000,
  VIEW_MS = 250,
  LOCK_MS = 60000, // the server's (lib/layout-store.js LOCK_MS)
  PAN_PX = 48,
  FADE = 0.35;

// The rules' reach of a build, once per build (the check of the next edit compares with it).
const REACH = new WeakMap();
const reachOf = b => {
  if (!REACH.has(b)) REACH.set(b, LayoutReach.of(b));
  return REACH.get(b);
};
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

// What the toolbar shows of the piece being placed: its definition and why it may not go where the pointer is (a
// string per cell is no allocation: the code is the issue's own).
const placeKey = s =>
  s.tool !== 'place' || !s.placing ? null : s.placing.ok === false && s.placing.why ? s.placing.why.code : s.placing.d;

// The picking view, one object reused (EditPick: rect the wrapper's box on the screen, camera and bob included).
const PICK_VIEW = { OX: 0, OY: 0, LW: 1, LH: 1, cam: { tx: 0, ty: 0, z: 1 }, rect: null };
// The shell tools' keys: F floor, L path (lối), T wall (tường: W pans, as A, S, D), Z zone (Ctrl/Cmd+Z undoes)
const TOOL_KEYS = Object.freeze({ f: 'floor', l: 'path', t: 'wall', z: 'zone' });
const TEXT_FIELD = /^(INPUT|TEXTAREA|SELECT)$/,
  CONTROL = 'button, a[href], [role="button"], [role="dialog"], [role="toolbar"]';

mixin(
  ClaudeOffice,
  class {
    // localBoot: the page knows it is the local page, not the world's (web/world-local.js boot), so no startWorld can
    // come while building
    canBuild() {
      return !this.wallpaper && !!this.localBoot && !this.world && !this.hubPinned && !!this.layoutSync;
    }
    // The server's layout answer (GET, as LayoutSync's own).
    async buildGet() {
      const s = this.layoutSync,
        r = await s.fetch(s.url, { headers: { 'X-Terrarium': 'layout' }, cache: 'no-store' });
      if (!r || !r.ok) throw new Error('layout not read');
      const j = await r.json();
      if (!j || typeof j.rev !== 'number' || !('layout' in j)) throw new Error('not a layout answer');
      return j;
    }
    async enterBuild({ take = false, resume = false } = {}) {
      if (!this.canBuild() || this.building || this.buildOpening) return false;
      this.buildOpening = true;
      this.buildAsk = null;
      try {
        await LayoutSync.tabReady(this);
        const s = this.layoutSync,
          j = await this.buildGet();
        // an answer older than what this tab has seen: never shown over it (as LayoutSync's own pull)
        if (s.seen !== null && j.rev < s.seen) {
          s.below = j.rev;
          throw new Error('layout answer older than seen');
        }
        if (j.rev !== s.seen && (j.layout !== null || SceneLayout.own())) LayoutSync.use(this, j.layout, j.rev);
        LayoutSync.see(s, j.rev);
        let d = j.draft || null;
        const held = d && d.editor !== LayoutSync.tab(this) && Date.now() - d.at < LOCK_MS;
        if (held && !take) {
          this.buildAsk = { kind: 'take', at: d.at };
          this.buildUi(true);
          return false;
        }
        // a draft equal to its base (an edit undone, then a reload) is no draft: dropped, and not opened again
        if (d && d.layout && !held && d.baseRev === j.rev && LayoutEqual.equal(d.layout, SceneLayout.doc())) {
          LayoutSync.dropDraft(this).catch(() => {});
          d = null;
          if (resume) return false;
        }
        if (this.building || !this.canBuild()) return false;
        this.buildOpen(d && d.layout ? d : null, j.rev);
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
    // they stand; after Done they are the user's (kept hidden out of season, on their place).
    buildOpen(draft, rev) {
      const events = SceneLayout.events();
      let base = SceneLayout.doc();
      if (!draft && !SceneLayout.own() && events.length) {
        const adds = LayoutBuild.eventAdds(base.items, events);
        if (adds.length) base = { ...base, items: [...base.items, ...adds] };
      }
      this.buildFrom = currentScene();
      this.buildBuilt = SceneLayout.built();
      this.pendingSnap = null;
      this.building = true;
      this.buildGen = (this.buildGen || 0) + 1;
      this.buildIssues = null;
      this.buildNote = null;
      this.buildDraftPending = false;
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
      fadePeople(this);
      this.buildListen(true);
      const w = this.wrapEl;
      if (w && w.appendChild) this.overlay = EditOverlay.create(w);
      this.buildSet(st);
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
      if (s.closed === 'cancel') return this.buildEnd('cancel');
      if (!was || s.built !== was.built) {
        const L = s.built.legacy;
        if (currentScene() !== L && currentScene() !== s.built) adopt(L);
        this.syncCritters(); // the draft's animals, at once (web/office-critters-sync.js)
      }
      if (was && s.draft !== was.draft) this.buildQueue();
      if (this.overlay) this.overlay.draw(s, this.buildView());
      this.buildCursor();
      this.buildUi();
    }
    // The overlay's view: a new one only when the scene's resolution, the look or the light changed.
    buildView() {
      const rk = this.k || 1,
        look = this.look,
        day = this.islandCache ? this.islandCache.df : -1,
        v = this.editView;
      if (v && v.rk === rk && v.look === look && v.day === day) return v;
      return (this.editView = { rk, host: this, t: this.buildT, look, day });
    }
    // React renders again only when what the toolbar shows changed.
    buildUi(force = false) {
      const s = this.edit,
        k = this.buildUiKey,
        busy = this.buildBusy || null,
        ask = this.buildAsk || null,
        note = this.buildNote || null,
        list = this.buildIssues || null;
      if (
        !force &&
        k &&
        s &&
        k.s === s.status &&
        k.d === s.dirty &&
        k.p === s.past.length &&
        k.f === s.future.length &&
        k.c === s.confirm &&
        k.g === s.view.grid &&
        k.i === s.issues &&
        k.b === busy &&
        k.a === ask &&
        k.n === note &&
        k.l === list &&
        k.on === this.building &&
        k.h === !!(s.hover && s.hover.lock) &&
        k.w === ((s.drag && s.drag.why) || null) &&
        k.sel === s.sel &&
        k.v === s.view &&
        k.pl === placeKey(s) &&
        k.t === s.tool &&
        k.br === s.brush &&
        k.zp === s.zonePick
      )
        return;
      this.buildUiKey = s
        ? { s: s.status, d: s.dirty, p: s.past.length, f: s.future.length, c: s.confirm, g: s.view.grid, i: s.issues }
        : {};
      Object.assign(this.buildUiKey, { b: busy, a: ask, n: note, l: list, on: this.building });
      if (s)
        Object.assign(this.buildUiKey, {
          ...{ h: !!(s.hover && s.hover.lock), w: (s.drag && s.drag.why) || null },
          ...{ sel: s.sel, v: s.view, pl: placeKey(s), t: s.tool, br: s.brush, zp: s.zonePick },
        });
      this.setState(p => ({ buildTick: (p.buildTick || 0) + 1 }));
    }
    buildSay(key, args = null) {
      this.buildNote = key ? { key, args, at: Date.now() } : null;
      this.buildUi();
    }

    // ---- the draft ----
    buildQueue() {
      // the server's draft is behind the edits until a save lands (buildSaveOnce): a reload before asks first
      this.buildDraftPending = true;
      clearTimeout(this.buildDraftT);
      this.buildDraftT = setTimeout(() => this.buildSaveDraft(), DRAFT_MS);
    }
    // A draft save: none while Done is under way; one at a time, its promise kept (buildSavingP) so that Done and
    // Cancel wait for it before they write (a draft must never land after them).
    buildSaveDraft(take = false) {
      clearTimeout(this.buildDraftT);
      if (!this.building || this.buildBusy) return Promise.resolve();
      if (this.buildSavingP) {
        this.buildAgain = true;
        return this.buildSavingP;
      }
      return (this.buildSavingP = this.buildSaveOnce(take));
    }
    async buildSaveOnce(take) {
      const gen = this.buildGen,
        doc = this.edit.draft,
        sent = this.edit.baseRev;
      this.buildSaving = true;
      let r = null;
      try {
        r = await LayoutSync.saveDraft(this, doc, this.edit.baseRev, { take });
      } catch (e) {
        r = null;
      }
      this.buildSaving = false;
      this.buildSavingP = null;
      if (gen !== this.buildGen || !this.building) return;
      this.buildSavedAt = Date.now();
      if (r && r.stale !== undefined) {
        // the document's revision moved on (a Done elsewhere): the draft stays, over the revision now, and that is
        // said; the same revision (a put or a drop raced it): saved again, quietly
        if (r.stale !== sent) {
          this.edit = { ...this.edit, base: SceneLayout.doc(), baseRev: r.stale };
          this.buildSay('build.conflict');
        }
        this.buildQueue();
      } else if (r && r.ok) {
        if (this.buildNote && /^build\.(saveFailed|tooBig|draftRefused)$/.test(this.buildNote.key)) this.buildSay(null);
        if (this.edit.draft === doc) this.buildDraftPending = false;
        this.buildDo({ type: 'saved', draft: doc });
      } else if (r && r.taken) return this.buildEnd('taken');
      else if (r && r.tooBig) this.buildSay('build.tooBig', { kb: Math.ceil(r.tooBig.bytes / 1024) });
      else if (r && r.issues) this.buildSay('build.draftRefused');
      else this.buildSay('build.saveFailed');
      if (this.buildAgain) {
        this.buildAgain = false;
        if (this.edit.draft !== doc) this.buildSaveDraft();
      }
    }
    // Every VIEW_MS: the overlay's view (a zoom settled, the light changed); the lock held when nothing was saved
    // for HOLD_MS.
    buildTick() {
      if (!this.building) return;
      const v = this.buildView();
      if (this.overlay) this.overlay.draw(this.edit, v);
      if (!this.buildSaving && !this.buildBusy && Date.now() - (this.buildSavedAt || 0) >= HOLD_MS)
        this.buildSaveDraft();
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
        if (take) await LayoutSync.saveDraft(this, s.draft, s.baseRev, { take: true });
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
        // the server's document is the base now; the draft stays, the next Done saves over that revision
        this.edit = { ...this.edit, base: SceneLayout.doc(), baseRev: r.conflict };
        this.buildSay('build.conflict');
      } else if (r && r.taken) this.buildAsk = { kind: 'takeDone', at: r.taken.at };
      else if (r && r.issues) this.buildIssues = r.issues;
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
      if (how !== 'done') this.syncCritters();
      this.buildFrom = this.buildBuilt = null;
      const snap = this.pendingSnap;
      this.pendingSnap = null;
      if (snap) this.syncLive(snap);
      if (this.canvas) this.canvas.style.cursor = '';
      if (how === 'taken') this.buildNote = { key: 'build.taken', args: null, at: Date.now() };
      if (!quiet) this.buildUi(true);
    }
    buildStop() {
      if (this.building) this.buildEnd('stop', { quiet: true });
    }
    // A draft of this tab's (a reload): Build mode again, once per load.
    buildResume(d) {
      if (this.buildResumed || this.building || !d || !this.layoutSync) return;
      this.buildResumed = true;
      LayoutSync.tabReady(this).then(() => {
        if (d.editor === LayoutSync.tab(this)) this.enterBuild({ resume: true });
      });
    }
    // An answer to buildAsk: take the lock (and Build, or Done again), or not.
    buildAnswer(yes) {
      const ask = this.buildAsk;
      this.buildAsk = null;
      this.buildUi(true);
      if (!yes || !ask) return;
      if (ask.kind === 'take') this.enterBuild({ take: true });
      else if (ask.kind === 'takeDone') this.buildDone({ take: true });
    }

    // ---- pointer and keys ----
    // The cell, the movable item and the fixed one under a pointer event. A fixed item drawn in front of the movable
    // one (the stairs over the rug nudged under them) wins: the lock hint, nothing picked. While a counter-top piece
    // is placed or dragged, the free slot under the pointer too (EditPick.pickSlot: O(hosts), no build).
    buildPoint(e) {
      const b = this.edit.built,
        V = PICK_VIEW;
      V.OX = b.frame.OX;
      V.OY = b.frame.OY;
      V.LW = b.frame.LW;
      V.LH = b.frame.LH;
      V.rect = this.wrapEl.getBoundingClientRect();
      const raised = EditPick.raisedOf(b),
        tile = EditPick.screenToTile(e.clientX, e.clientY, V, raised),
        edge = EditPick.screenToEdge(e.clientX, e.clientY, V, raised);
      let id = EditPick.pickItem(b, V, e.clientX, e.clientY),
        lock = EditPick.pickAny(b, V, e.clientX, e.clientY);
      if (lock === id) lock = null;
      else id = null;
      const s = this.edit,
        g = s.drag,
        d = g && g.top ? g.d : s.tool === 'place' && s.placing ? s.placing.d : null,
        slot = d ? EditPick.pickSlot(b, V, e.clientX, e.clientY, d, g && g.top ? g.ids[0] : null) : null;
      return { tile, id, lock, slot, edge };
    }
    buildCursor() {
      const c = this.canvas,
        s = this.edit;
      if (!c || !s) return;
      const h = s.hover,
        cur = this.buildSpace
          ? 'grab'
          : s.drag && s.drag.kind === 'move'
            ? s.drag.ok
              ? 'grabbing'
              : 'no-drop'
            : h && h.id
              ? 'move'
              : h && h.lock
                ? 'not-allowed'
                : 'crosshair';
      if (c.style.cursor !== cur) c.style.cursor = cur;
    }
    // A dialog or a save in flight: the island takes no edit.
    buildHeld() {
      return !!(this.buildBusy || this.buildAsk || this.buildIssues || (this.edit && this.edit.confirm));
    }
    buildListen(on) {
      const st = this.stageEl,
        win = typeof window !== 'undefined' && window.addEventListener ? window : null;
      if (on && !this.buildH) {
        this.buildH = {
          down: e => this.buildPointerDown(e),
          move: e => this.buildPointerMove(e),
          up: e => this.buildPointerUp(e),
          stop: e => {
            if (this.building && this.onScene(e)) e.stopPropagation();
          },
          key: e => this.buildKey(e, true),
          keyUp: e => this.buildKey(e, false),
          // hidden, a tab's timers are throttled (the 20 s hold could pass the 60 s lock): saved at once, hidden or
          // shown
          shown: () => {
            if (this.building && !this.buildBusy) this.buildSaveDraft();
          },
          blur: () => {
            if (!this.buildSpace) return;
            this.buildSpace = false;
            this.buildCursor();
          },
          unload: e => {
            if (!this.building || !(this.edit.dirty || this.buildSaving || this.buildDraftPending)) return;
            e.preventDefault();
            e.returnValue = '';
          },
        };
        this.buildTimer = setInterval(() => this.buildTick(), VIEW_MS);
      }
      const H = this.buildH;
      if (!H) return;
      const m = on ? 'addEventListener' : 'removeEventListener';
      if (st && st[m]) {
        st[m]('pointerdown', H.down, true);
        st[m]('pointermove', H.move, true);
        st[m]('pointerup', H.up, true);
        st[m]('pointercancel', H.up, true);
        st[m]('click', H.stop, true);
        st[m]('mousemove', H.stop, true);
      }
      if (win) {
        win[m]('keydown', H.key);
        win[m]('keyup', H.keyUp);
        win[m]('beforeunload', H.unload);
        win[m]('blur', H.blur);
      }
      const doc = typeof document !== 'undefined' && document[m] ? document : null;
      if (doc) doc[m]('visibilitychange', H.shown);
      if (!on) {
        clearInterval(this.buildTimer);
        this.buildH = null;
        this.buildSpace = false;
        this.buildPtr = null;
      }
    }
    buildPointerDown(e) {
      if (!this.building || !this.onScene(e) || this.buildHeld()) return;
      // the camera: Space + the left button is the page's own drag (office.js onDown); the middle button starts it
      if (e.button === 1) {
        e.preventDefault();
        e.stopPropagation();
        this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, tx: this.cam.tx, ty: this.cam.ty, on: false };
        return;
      }
      if (e.button !== 0 || this.buildSpace) return;
      e.stopPropagation();
      const p = this.buildPoint(e);
      this.buildDo({ type: 'move', ...p });
      // Shift, Cmd or Ctrl + click adds the item to the selection or takes it out
      // Alt held at the press: the shell tool's stroke erases (web/edit-tools.js)
      const shift = e.shiftKey || e.metaKey || e.ctrlKey;
      this.buildDo({ type: 'down', tile: p.tile, id: p.id, shift, edge: p.edge, erase: !!e.altKey });
      this.buildPtr = e.pointerId;
      try {
        this.stageEl.setPointerCapture(e.pointerId);
      } catch (_) {}
    }
    buildPointerMove(e) {
      if (!this.building || this.drag || this.pinchAt || this.buildHeld()) return;
      if (this.buildPtr == null && !this.onScene(e)) return;
      this.buildDo({ type: 'move', ...this.buildPoint(e) });
    }
    buildPointerUp(e) {
      if (!this.building || this.buildPtr !== e.pointerId) return;
      this.buildPtr = null;
      this.buildDo({ type: 'up', shift: e.shiftKey || e.metaKey || e.ctrlKey });
    }
    buildKey(e, down) {
      if (!this.building) return;
      const t = e.target;
      if (t && (TEXT_FIELD.test(t.tagName || '') || t.isContentEditable)) return;
      if (e.key === ' ' || e.code === 'Space') {
        // on a button or a dialog's control Space is the keyboard's click (Done, Cancel, Take over), which fires on
        // keyup: neither key event is prevented there; a keyup still lets go of the pan
        const control = !!(t && t.closest && t.closest(CONTROL));
        if (control && down) return;
        if (!control) e.preventDefault();
        if (this.buildSpace !== down) {
          this.buildSpace = down;
          this.buildCursor();
        }
        return;
      }
      if (!down) return;
      const k = e.key,
        lower = k.length === 1 ? k.toLowerCase() : k,
        mod = e.ctrlKey || e.metaKey;
      if (k === 'Escape') {
        if (this.buildAsk) return this.buildAnswer(false);
        if (this.buildIssues) return void ((this.buildIssues = null), this.buildUi(true));
        return this.buildDo({ type: 'esc' });
      }
      // the browser's own (bookmark, reopen) never runs for these, a dialog open or not
      if (mod && (lower === 'z' || lower === 'y' || lower === 'd')) e.preventDefault();
      if (this.buildHeld()) return;
      let a = null;
      if (mod && lower === 'z') a = { type: e.shiftKey ? 'redo' : 'undo' };
      else if (mod && lower === 'y') a = { type: 'redo' };
      else if (mod && lower === 'd') a = { type: 'dup' };
      else if (mod || e.altKey) return;
      else if (lower === 'r') a = { type: 'flip' };
      else if (TOOL_KEYS[lower]) a = { type: 'tool', tool: TOOL_KEYS[lower] };
      else if (k === 'Delete' || k === 'Backspace') a = { type: 'delete' };
      else {
        const pan = {
          ArrowLeft: [1, 0],
          a: [1, 0],
          ArrowRight: [-1, 0],
          d: [-1, 0],
          ArrowUp: [0, 1],
          w: [0, 1],
          ArrowDown: [0, -1],
          s: [0, -1],
        }[lower];
        const b = pan && this.camBox();
        if (!pan) return;
        e.preventDefault();
        if (b) this.setCam(CameraLogic.panBy(this.cam, pan[0] * PAN_PX, pan[1] * PAN_PX, b));
        return;
      }
      e.preventDefault();
      this.buildDo(a);
    }
  },
);

export const OfficeBuild = { DRAFT_MS, HOLD_MS, LOCK_MS, FADE };
