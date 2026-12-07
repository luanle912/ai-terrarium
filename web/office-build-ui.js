// What the builder asks React to show again (web/office-build.js; the panel is web/edit-panel.js's, the dialogs and the
// note web/edit-ui.js's): React renders again only when what the panel shows changed (the render key), never per
// frame, and per pointer move only when the key moved (the piece's fit, the building or the zone under the pointer).
//   buildView()       the overlay's view (web/edit-overlay.js): a new one only when the scene's resolution, the look or
//                     the light changed
//   buildUi(force)    a render when the key changed (force: at once). The zone panel's project list follows the
//                     sessions waiting while building (this.pendingSnap, web/office-agents.js syncLive) while a zone
//                     is picked (Task 15 review M2): the builder's tick asks (office-build-draft.js buildTick)
//   buildSay(key, args)  a note (EditUi.note), or none
//   buildKeysShow(on, opener) the shortcuts dialog shown or shut; shut, the focus back to its opener (B13)
//   buildFocusIn()    Build just entered (buildFocusDue): the focus to the panel's first tool button (B13)
//   buildLumAt(x, y)  the island bake's luminance at a scene point: the keyboard cursor's ink (B14)
//   buildResize()     the window resized (the stage's ResizeObserver, office.js): the panel's scale for the viewport's
//                     width again (EditPanel.rescale, GĐ5 FW4 R3b), and its width measured after the next render
//   buildMeasure()    after a render that asked it (componentDidUpdate, buildMeasureDue): the panel's width read
//                     (EditPanel.measure), the stage laid out again when it changed. Never per frame
import { EditShellPanels } from './edit-shell-panels.js';
import { EditPanel } from './edit-panel.js';
import { EditPanelFrame } from './edit-panel-frame.js';
import { EditRail } from './edit-rail.js';
import { EditOverlay } from './edit-overlay.js';
import { ClaudeOffice, mixin } from './office.js';

// What the panel shows of the piece being placed: its definition and why it may not go where the pointer is (a
// string per cell is no allocation: the code is the issue's own).
const placeKey = s =>
  s.tool !== 'place' || !s.placing ? null : s.placing.ok === false && s.placing.why ? s.placing.why.code : s.placing.d;
// the sessions waiting, while the zone panel lists the projects
// the focus handed back with no scroll (the stage never scrolls)
const KEEP = { preventScroll: true };
const snapKey = (o, s) => (s.tool === 'zone' && s.zonePick ? o.pendingSnap || null : null);

mixin(
  ClaudeOffice,
  class {
    buildView() {
      const rk = this.k || 1,
        look = this.look,
        day = this.islandCache ? this.islandCache.df : -1,
        v = this.editView;
      if (v && v.rk === rk && v.look === look && v.day === day) return v;
      return (this.editView = { rk, host: this, t: this.buildT, look, day });
    }
    buildUi(force = false) {
      const s = this.edit,
        k = this.buildUiKey,
        // (the page as the panel shows it: one closed since, by another tool or selection, is none, T1 review P9)
        pg = this.buildPage ? EditPanel.page(this) : null,
        busy = this.buildBusy || null,
        ask = this.buildAsk || null,
        note = this.buildNote || null,
        list = this.buildIssues || null;
      // the dock's marker follows the inventory's tab, its search, a page or the panel folded (nothing when the same)
      if (this.overlay && s && this.building) this.overlay.draw(s, this.buildView(), EditPanelFrame.places(this));
      if (!force && k && s && k.on === this.building && k.b === busy && k.a === ask && k.n === note && k.l === list)
        if (k.s === s.status && k.d === s.dirty && k.p === s.past.length && k.f === s.future.length)
          if (k.c === s.confirm && k.i === s.issues && k.sel === s.sel && k.v === s.view && k.t === s.tool)
            if (
              k.er === s.erase &&
              k.br === s.brush &&
              k.zp === s.zonePick &&
              k.pl === placeKey(s) &&
              k.zs === snapKey(this, s)
            )
              if (k.h === !!(s.hover && s.hover.lock) && k.w === ((s.drag && s.drag.why) || null))
                if (k.fc === EditShellPanels.focus(s) && k.pn === s.pin && k.sv === !!this.buildSaving)
                  if (k.pg === pg && k.fd === (this.buildFind || '')) if (k.ps === (s.pathSel || null)) return;
      const K = (this.buildUiKey = { on: this.building, b: busy, a: ask, n: note, l: list, sv: !!this.buildSaving });
      // (the panel's page, R9: web/edit-rail.js)
      K.pg = pg;
      K.fd = this.buildFind || ''; // (the inventory's search text, R9 Task 2)
      if (s) {
        Object.assign(K, { s: s.status, d: s.dirty, p: s.past.length, f: s.future.length, c: s.confirm });
        Object.assign(K, { i: s.issues, sel: s.sel, v: s.view, t: s.tool, br: s.brush, zp: s.zonePick });
        K.er = s.erase;
        Object.assign(K, { pl: placeKey(s), zs: snapKey(this, s), h: !!(s.hover && s.hover.lock) });
        // the building or the zone under the pointer (its panel)
        Object.assign(K, { w: (s.drag && s.drag.why) || null, fc: EditShellPanels.focus(s) });
        // (the pin: its panel's "Pinned" line, and with Select the panel itself, GĐ5 FW2 review 1)
        K.pn = s.pin;
        K.ps = s.pathSel || null; // (a path run selected, R9 Task 4)
      }
      // the control with the focus, should this render take it away (componentDidUpdate: buildFocusIn, T1 review P2)
      const at = typeof document !== 'undefined' ? document.activeElement : null;
      if (at && at.closest && at.closest('[data-section="panel"]')) {
        this.buildFocusAt = at;
        this.buildFocusDue = true;
      }
      this.setState(p => ({ buildTick: (p.buildTick || 0) + 1 }));
    }
    buildResize() {
      this.hdrMeasureDue = true; // (the header's chips row too, building or not: FW4 fix M6)
      if (!this.building) return;
      this.buildMeasureDue = true;
      if (EditPanel.rescale(this, this.viewW())) this.buildUi(true);
      else this.setState(p => ({ buildTick: (p.buildTick || 0) + 1 }));
    }
    buildMeasure() {
      this.buildMeasureDue = false;
      const st = this.stageEl;
      if (!this.building || !st || !st.querySelector) return;
      if (EditPanel.measure(this, st, st.querySelector('[data-section="panel"]'))) this.buildUi(true);
    }
    // B13: Build just entered: the focus to the panel's first tool button once it is on the page; after a render that
    // took away the control with the focus: the rail's button on (P2)
    buildFocusIn() {
      const st = this.stageEl,
        at = this.buildFocusAt;
      this.buildFocusAt = null;
      if (!this.building) return void (this.buildFocusDue = false);
      const panel = st && st.querySelector ? st.querySelector('[data-section="panel"]') : null;
      // (a render while the focus was in the panel, no fold or entry waiting on it: kept, or handed to the rail)
      if (at && !this.buildFocusTo && !this.buildFocusEntry)
        return void ((this.buildFocusDue = false), EditPanel.focusKeep(globalThis.document, panel, at));
      // (after a fold by keyboard, the fold button that replaced the one pressed: M5)
      if (EditPanel.focusIn(panel, this.buildFocusTo))
        this.buildFocusDue = this.buildFocusTo = this.buildFocusEntry = false;
    }
    // "/": the focus to the inventory's search box; from a tool or a page that does not show it, Select first and the
    // focus there once rendered (spec 2026-12-07 §2); whether it did either
    buildFindFocus() {
      const st = this.stageEl,
        box = st && st.querySelector ? st.querySelector('[data-section="panel"] [data-find]') : null;
      if (box && box.focus) {
        box.focus({ preventScroll: true });
        return true;
      }
      if (!this.building || !this.edit) return false;
      this.buildFocusTo = '[data-find]';
      this.buildFocusDue = true;
      if ((this.edit.sel || []).length > 1 || this.edit.pathSel) this.buildDo({ type: 'select', ids: [] });
      EditRail.pick(this, 'select');
      this.buildUi(true);
      return true;
    }
    // The relative luminance (0..1) of the island's bake at scene point (x, y), NaN when unknown: the keyboard cursor's
    // ink follows it (web/edit-overlay.js, B14). One pixel read, only when the cursor moves or the light changes.
    buildLumAt(x, y) {
      const ic = this.islandCache,
        img = ic && ic.img,
        k = (ic && ic.k) || 1;
      if (!img || !img.getContext) return NaN;
      // (kept per bake, by pixel: an arrow held reads each cell's pixel once, FW4 fix N2)
      const px = Math.floor(x * k),
        py = Math.floor(y * k),
        at = py * 65536 + px;
      let c = this.lumCache;
      if (!c || c.img !== img) c = this.lumCache = { img, m: new Map() };
      if (c.m.has(at)) return c.m.get(at);
      let v = NaN;
      try {
        const d = img.getContext('2d').getImageData(px, py, 1, 1).data;
        v = d && d[3] ? EditOverlay.luminance(d[0], d[1], d[2]) : NaN;
      } catch (e) {
        v = NaN;
      }
      c.m.set(at, v);
      return v;
    }
    // the viewport's CSS width (the panel's scale steps by it)
    viewW() {
      return typeof window !== 'undefined' ? window.innerWidth || 0 : 0;
    }
    buildSay(key, args = null) {
      this.buildNote = key ? { key, args, at: Date.now() } : null;
      this.buildUi();
    }
    // Open: where the focus was kept (the dialog takes it as it mounts, web/edit-ui.js); shut: handed back there, when
    // that element is still on the page (GĐ5 Task 10 fix round 1)
    buildKeysShow(on, opener = null) {
      const doc = typeof document !== 'undefined' ? document : null;
      // (the button clicked, which a click leaves unfocused; else the focus at the key; else the "?" button: B13)
      if (on && !this.buildKeys) this.buildKeysFrom = EditPanel.keysFrom(doc, this.stageEl, opener);
      const shut = !on && this.buildKeys,
        from = shut ? this.buildKeysFrom : null;
      this.buildKeys = !!on;
      this.buildUi(true);
      if (!shut) return;
      this.buildKeysFrom = null;
      // (its opener gone, or none: a panel control, never the body: FW4 fix M4)
      const to = EditPanel.focusBack(doc, this.stageEl, from);
      if (to && to.focus) to.focus(KEEP);
    }
  },
);
