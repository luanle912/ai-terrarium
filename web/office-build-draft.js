// The builder's draft (web/office-build.js): saved DRAFT_MS after the last edit, and again every HOLD_MS while nothing
// changes (the lock, 60 s on the server, held); taken by another tab: build.taken said, Build mode left (the draft is
// the other tab's now). One save at a time, none while Done is under way; Done and Cancel wait for one in flight
// before they write (buildSavingP), and the server refuses a draft begun before a Done or a drop (stale: the draft
// stays, over the revision now). One refused as stale over the same revision (a put or a drop raced it) is tried
// again later each time, 1.5 s, 3 s, 6 s ... at most BACK_MAX_MS (C18), back to DRAFT_MS once one lands.
//   buildQueue(ms)      the draft is behind the edits: a save ms (DRAFT_MS) from now; buildDraftWait the wait asked
//   buildSaveDraft(take, hold)  a save now (one at a time; another asked meanwhile runs after it). hold: the lock's
//                       beat; with a transport that touches (the hub's) and nothing to save, the lock alone is held
//                       (LayoutSync.touchDraft), not the whole draft sent again
//   buildTick()         every VIEW_MS (web/office-build-input.js buildListen): the overlay's view, the lock held, the
//                       panel asked whether it shows something new (buildUi: the sessions waiting, for the zone panel);
//                       the status line (a refusal in red, a fix in gold) cleared STATUS_MS after it came (spec §4.1)
//   buildFail(r)        a write the hub refused (GĐ6b Task 10: web/layout-sync.js's { ok: false, status,
//                       retryAfter? }, or 422 for a banned sign word) said with its own line (failNote); signed out
//                       (401) in own mode, the page asks again whether it is (web/own-boot.js ownCheck). Whether it
//                       was one. Never closes the builder nor drops the draft. A draft refused 429 says nothing:
//                       saved again after its Retry-After (else the backoff the draft has, buildBack)
//   A draft refused as taken closes the builder (build.taken), except after a 401 with nothing saved since
//   (buildUnsaved: edits made while signed out, the lock taken meanwhile by the tab that signed in): then asked,
//   take over and keep mine (buildAsk 'takeDraft'; yes: saved with take; no: the builder left, build.taken)
import { LayoutSync } from './layout-sync.js';
import { EditPanelFrame } from './edit-panel-frame.js';
import { SceneLayout } from './scene-layout.js';
import { ClaudeOffice, mixin } from './office.js';

const DRAFT_MS = 1500,
  HOLD_MS = 20000,
  BACK_MAX_MS = 60000,
  STATUS_MS = 4000;
const STATUS_OFF = Object.freeze({ type: 'statusOff' });
// The line a refused write says, as [key, args], or null when it is none of the hub's refusals.
function failNote(r) {
  if (!r) return null;
  if (r.status === 401) return ['build.signedOut', null];
  // (in whole minutes, at least one; under a minute (a draft's second, a pending check): "in a moment")
  if (r.status === 429)
    return r.retryAfter >= 60
      ? ['build.tooFast', { n: Math.ceil(r.retryAfter / 60) }]
      : ['build.tooFastSoon', null];
  if (r.status === 503) return ['build.hubBusy', null];
  if (Array.isArray(r.issues) && r.issues.some(q => q && q.code === 'text.banned')) return ['build.banned', null];
  return null;
}
// the notes a draft that lands clears
const CLEARED = /^build\.(saveFailed|tooBig|draftRefused|signedOut|tooFast|tooFastSoon|hubBusy|banned)$/;

mixin(
  ClaudeOffice,
  class {
    // ---- the draft ----
    buildQueue(ms = DRAFT_MS) {
      // the server's draft is behind the edits until a save lands (buildSaveOnce): a reload before asks first
      this.buildDraftPending = true;
      clearTimeout(this.buildDraftT);
      this.buildDraftWait = ms;
      this.buildDraftT = setTimeout(() => this.buildSaveDraft(), ms);
    }
    // A draft save: none while Done is under way; one at a time, its promise kept (buildSavingP) so that Done and
    // Cancel wait for it before they write (a draft must never land after them).
    buildSaveDraft(take = false, hold = false) {
      clearTimeout(this.buildDraftT);
      if (!this.building || this.buildBusy) return Promise.resolve();
      if (this.buildSavingP) {
        this.buildAgain = true;
        return this.buildSavingP;
      }
      return (this.buildSavingP = this.buildSaveOnce(take, hold));
    }
    async buildSaveOnce(take, hold = false) {
      const gen = this.buildGen,
        doc = this.edit.draft,
        sent = this.edit.baseRev,
        touch = hold && !take && this.layoutSync.touch && !this.buildDraftPending;
      this.buildSaving = true;
      let r = null;
      try {
        r = touch
          ? await LayoutSync.touchDraft(this)
          : await LayoutSync.saveDraft(this, doc, this.edit.baseRev, { take });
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
          this.buildQueue();
        } else {
          // the same revision: again later each time, so a race that keeps losing never spins
          const wait = this.buildBack || DRAFT_MS;
          this.buildBack = Math.min(wait * 2, BACK_MAX_MS);
          this.buildQueue(wait);
        }
      } else if (r && r.ok) {
        this.buildBack = DRAFT_MS;
        this.buildUnsaved = false;
        if (this.buildNote && CLEARED.test(this.buildNote.key)) this.buildSay(null);
        if (this.edit.draft === doc) this.buildDraftPending = false;
        this.buildDo({ type: 'saved', draft: doc });
      } else if (r && r.taken) {
        // edits made while signed out (never saved: buildUnsaved) are not given up to the tab that took the lock
        // meanwhile (the sign-in tab): asked first, take over and keep mine (buildAsk 'takeDraft', web/office-build.js)
        if (!this.buildUnsaved) return this.buildEnd('taken');
        this.buildAsk = { kind: 'takeDraft', at: r.taken.at };
        this.buildUi(true);
      }
      else if (r && r.status === 429) {
        // the hub's limit: again after its Retry-After, quietly
        const wait = r.retryAfter > 0 ? r.retryAfter * 1000 : this.buildBack || DRAFT_MS;
        this.buildBack = Math.min((this.buildBack || DRAFT_MS) * 2, BACK_MAX_MS);
        this.buildQueue(wait);
      } else if (this.buildFail(r)) {
        // (said; the next edit or the lock's beat saves it again)
      } else if (r && r.tooBig) this.buildSay('build.tooBig', { kb: Math.ceil(r.tooBig.bytes / 1024) });
      else if (r && r.issues) this.buildSay('build.draftRefused');
      else this.buildSay('build.saveFailed');
      if (this.buildAgain) {
        this.buildAgain = false;
        if (this.edit.draft !== doc) this.buildSaveDraft();
      }
    }
    buildFail(r) {
      const n = failNote(r);
      if (!n) return false;
      this.buildSay(n[0], n[1]);
      if (r.status === 401 && this.ownMode && this.ownCheck) {
        this.buildUnsaved = true;
        this.ownCheck();
      }
      return true;
    }
    // Every VIEW_MS: the overlay's view (a zoom settled, the light changed); the lock held when nothing was saved
    // for HOLD_MS.
    buildTick() {
      if (!this.building) return;
      const v = this.buildView();
      if (this.overlay) this.overlay.draw(this.edit, v, EditPanelFrame.places(this));
      if (!this.buildSaving && !this.buildBusy && Date.now() - (this.buildSavedAt || 0) >= HOLD_MS)
        this.buildSaveDraft(false, true);
      // (the status kept with when it came: a new one starts its own seconds)
      const st = this.edit.status,
        at = this.buildStatusAt;
      if (!st) this.buildStatusAt = null;
      else if (!at || at.st !== st) this.buildStatusAt = { st, t: Date.now() };
      else if (Date.now() - at.t >= STATUS_MS) return this.buildDo(STATUS_OFF);
      this.buildUi();
    }
  },
);

export const OfficeBuildDraft = { DRAFT_MS, HOLD_MS, BACK_MAX_MS, STATUS_MS, failNote };
