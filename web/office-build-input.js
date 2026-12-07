// The builder's pointer and keys (web/office-build.js): the left button on an item drags it (on the ground: a box);
// with the pan tool (GĐ3 Task 15b) the left button drags the camera instead (the hand; no box), as Space + drag or the
// middle button do with any tool; the wheel zooms as ever; with a shell tool (web/edit-tools.js) the left button
// strokes, Alt held at the press erasing. Keys (none while the focus is in a text entry, EditPanel.textEntry: a
// checkbox is none): R rotate (Shift+R back), H pan, F/L/T/Z the floor, path, wall, zone tools (T, not W: W pans),
// Delete/Backspace delete, Ctrl/Cmd+Z undo, Shift+Ctrl/Cmd+Z (or Ctrl+Y) redo, Ctrl/Cmd+D duplicate, ? the shortcuts,
// Esc (the shortcuts shut, else EditState's esc), WASD pan; the arrows and Enter (GĐ5 Q13, web/edit-keys.js): while a
// piece is placed or something is selected the arrows move the ghost (the selection) a cell and Enter places (drops the
// move), the camera following the cell when it leaves the view; else the arrows pan. Enter on a control (a button: the
// inventory's card, Done) is that control's click. An arrow that moves a piece with the focus on a control moves the
// focus to the stage (tabIndex -1 while building, an outline when the keyboard put it there: web/styles.css), so the
// next Enter is the island's, not that control's again. While the keyboard drags, the mouse's moves are not its.
// The Select tool with nothing selected (fix round 1): the arrows move a cell cursor (drawn by the overlay), Enter
// selects what a click at its cell picks (buildPickAt); a card picked by the keyboard shows its ghost (buildGhostMid).
//   buildListen(on)     the stage's pointer events (its context menu prevented: a long press), the window's keys, the
//                       tab hidden or shown, the VIEW_MS tick
//   buildPoint(e)       the cell, the edge, the movable item and the fixed one under a pointer event (no build)
//   buildHeld()         a dialog or a save in flight: the island takes no edit
//   buildArrow(e, k)    an arrow or Enter for the piece placed or the selection (EditKeys): true when it was theirs
//   buildFollow(tile)   the camera panned so the cell is in the view (PAN_PX in from its sides), when it is not
// Cost: a pointer move is two picks and a reduce (no build), into records reused: nothing made of its own unless the
// cell under the pointer changed (the tile, kept by the state).
import { Catalog } from './catalog.js';
import { EditPick } from './edit-pick.js';
import { CameraLogic } from './camera-logic.js';
import { EditPanel } from './edit-panel.js';
import { EditRail } from './edit-rail.js';
import { EditKeys } from './edit-keys.js';
import { EditState } from './edit-state.js';
import { ClaudeOffice, mixin } from './office.js';

const VIEW_MS = 250,
  PAN_PX = 48;

// The picking view, one object reused (EditPick: rect the wrapper's box on the screen, camera and bob included).
const PICK_VIEW = { OX: 0, OY: 0, LW: 1, LH: 1, cam: { tx: 0, ty: 0, z: 1 }, rect: null };
// A pointer move's action, one record reused (EditState's reducers read its fields and keep none of the record; the
// tile in it is kept while the cell stays: buildPoint)
const MOVE = { type: 'move', tile: null, id: null, lock: null, slot: null, edge: null };
const KCUR_OFF = Object.freeze({ type: 'kcurOff' });
// The shell tools' keys: F floor, L path (lối), T wall (tường: W pans, as A, S, D), Z zone (Ctrl/Cmd+Z undoes)
const TOOL_KEYS = Object.freeze({ h: 'pan', f: 'floor', l: 'path', t: 'wall', z: 'zone' });
// what Space clicks while it has the focus (a checkbox, a radio or the head menu's summary too: its own toggle)
const CONTROL =
  'button, summary, a[href], [role="button"], [role="dialog"], [role="toolbar"], ' +
  'input[type="checkbox"], input[type="radio"]';
// the arrows and WASD that pan (the camera's way: the island moves the other way), made once
const PAN = Object.freeze({
  ArrowLeft: [1, 0],
  a: [1, 0],
  ArrowRight: [-1, 0],
  d: [-1, 0],
  ArrowUp: [0, 1],
  w: [0, 1],
  ArrowDown: [0, -1],
  s: [0, -1],
});
// the middle of the view, as a pointer event (one record reused)
const MID = { clientX: 0, clientY: 0 };
// the cursor's cell as a pointer event (one record reused)
const AT = { clientX: 0, clientY: 0 };
const FOCUS = { preventScroll: true };
const STAGE_ATTRS = [
  ['tabindex', '-1'],
  ['data-build-stage', ''],
];

mixin(
  ClaudeOffice,
  class {
    // ---- pointer and keys ----
    // The cell, the movable item and the fixed one under a pointer event. A fixed item drawn in front of the movable
    // one (the stairs over the rug nudged under them) wins: the lock hint, nothing picked. While a counter-top piece
    // is placed or dragged, the free slot under the pointer too (EditPick.pickSlot: O(hosts), no build).
    // Into out when given (a move's record, reused): its tile kept while the cell under the pointer stays (a new
    // one only when it changes: the state keeps the one it was handed), so a move inside a cell makes nothing.
    // the picking view (PICK_VIEW) filled for now
    buildPickView() {
      const b = this.edit.built,
        V = PICK_VIEW;
      V.OX = b.frame.OX;
      V.OY = b.frame.OY;
      V.LW = b.frame.LW;
      V.LH = b.frame.LH;
      V.rect = this.wrapEl.getBoundingClientRect();
      return V;
    }
    buildPoint(e, out = null) {
      const b = this.edit.built,
        V = this.buildPickView();
      const raised = EditPick.raisedOf(b),
        tile = EditPick.screenToTile(e.clientX, e.clientY, V, raised, out && out.tile),
        hd = this.buildHungDef(),
        // (a hung piece placed or dragged: the wall whose face is pointed at, GĐ5 FW5)
        edge = hd
          ? EditPick.screenToWallEdge(e.clientX, e.clientY, V, b, hd)
          : EditPick.screenToEdge(e.clientX, e.clientY, V, raised);
      let id = EditPick.pickItem(b, V, e.clientX, e.clientY),
        lock = EditPick.pickAny(b, V, e.clientX, e.clientY);
      if (lock === id) lock = null;
      else id = null;
      const s = this.edit,
        g = s.drag,
        d = g && g.top ? g.d : s.tool === 'place' && s.placing ? s.placing.d : null,
        slot = d ? EditPick.pickSlot(b, V, e.clientX, e.clientY, d, g && g.top ? g.ids[0] : null) : null;
      if (!out) return { tile, id, lock, slot, edge };
      out.tile = tile;
      out.id = id;
      out.lock = lock;
      out.slot = slot;
      out.edge = edge;
      return out;
    }
    // the definition of the hung piece being placed or dragged along the walls, else null
    buildHungDef() {
      const s = this.edit,
        d = s.drag && s.drag.hung ? s.drag.d : s.tool === 'place' && s.placing ? s.placing.d : null,
        def = d ? Catalog.get(d) : null;
      return def && def.layer === 'mount' && !def.onCells ? def : null;
    }
    buildCursor() {
      const c = this.canvas,
        s = this.edit;
      if (!c || !s) return;
      const h = s.hover,
        cur = this.buildSpace
          ? 'grab'
          : s.tool === 'pan'
            ? this.drag && this.drag.on
              ? 'grabbing'
              : 'grab'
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
      return !!(
        this.buildBusy ||
        this.buildAsk ||
        this.buildIssues ||
        this.buildKeys ||
        (this.edit && this.edit.confirm)
      );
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
          // a long press on the island (Chrome on a Windows touch screen, Android): no browser menu, whose
          // pointercancel would drop the finger's drag
          menu: e => {
            if (this.building && this.onScene(e)) e.preventDefault();
          },
          // a press outside the head's open ⋮ menu shuts it (T1 review P3)
          outside: e => {
            if (this.building) EditPanel.shutMenu(this.stageEl, e.target);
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
      // the stage takes the focus from the keyboard's placing (buildArrow), never from Tab
      // (data-build-stage: its outline when the keyboard put the focus there, web/styles.css)
      if (st && st.setAttribute) {
        for (const [k, v] of STAGE_ATTRS) {
          if (on) st.setAttribute(k, v);
          else st.removeAttribute(k);
        }
      }
      if (st && st[m]) {
        st[m]('pointerdown', H.down, true);
        st[m]('pointermove', H.move, true);
        st[m]('pointerup', H.up, true);
        st[m]('pointercancel', H.up, true);
        st[m]('click', H.stop, true);
        st[m]('mousemove', H.stop, true);
        st[m]('contextmenu', H.menu, true);
      }
      if (win) {
        win[m]('pointerdown', H.outside, true);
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
        this.buildKeyDrag = false;
      }
    }
    buildPointerDown(e) {
      if (!this.building || !this.onScene(e) || this.buildHeld()) return;
      // the keyboard's drag let go: the pointer's press is its own
      if (this.buildKeyDrag) {
        this.buildKeyDrag = false;
        this.buildDo({ type: 'cancelDrag' });
      }
      // a finger or a pen: web/office-touch.js (no hover, one finger the left button, two the camera)
      if (e.pointerType === 'touch' || e.pointerType === 'pen') return this.buildTouchDown(e);
      // the camera: Space + the left button is the page's own drag (office.js onDown); the middle button starts it, and
      // the left one with the pan tool
      if (e.button === 1 || (e.button === 0 && this.edit.tool === 'pan' && !this.buildSpace)) {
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
      this.buildSlideAt(e, true);
      try {
        this.stageEl.setPointerCapture(e.pointerId);
      } catch (_) {}
    }
    buildPointerMove(e) {
      if (!this.building || this.drag || this.pinchAt || this.buildHeld()) return;
      // the keyboard drags: a nudge of the mouse is not a move of it
      if (this.buildKeyDrag && this.edit.drag) return;
      // a finger has no hover: only the one pressed on the island moves anything
      if ((e.pointerType === 'touch' || e.pointerType === 'pen') && this.buildPtr !== e.pointerId) return;
      if (this.buildPtr == null && !this.onScene(e)) return;
      // the keyboard's cell cursor hidden while the pointer works the island (shown again by the next arrow)
      if (this.edit.kcur && !this.edit.kcurOff) this.buildDo(KCUR_OFF);
      this.buildSlideAt(e);
      this.buildDo(this.buildPoint(e, MOVE));
    }
    buildPointerUp(e) {
      if (e.pointerType === 'touch' || e.pointerType === 'pen') return this.buildTouchUp(e);
      if (!this.building || this.buildPtr !== e.pointerId) return;
      this.buildPtr = null;
      this.buildDo({ type: 'up', shift: e.shiftKey || e.metaKey || e.ctrlKey });
    }
    buildKey(e, down) {
      if (!this.building) return;
      const t = e.target;
      // a text entry keeps its keys; a checkbox (Raised floor), a radio or a button does not (US-28)
      if (EditPanel.textEntry(t)) return;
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
        this.buildKeyDrag = false;
        if (this.buildKeys) return this.buildKeysShow(false);
        // (the head's ⋮ menu open: shut, and nothing else; P3)
        if (EditPanel.shutMenu(this.stageEl)) return;
        if (this.buildAsk) return this.buildAnswer(false);
        if (this.buildIssues) return void ((this.buildIssues = null), this.buildUi(true));
        return this.buildDo({ type: 'esc' });
      }
      // the browser's own (bookmark, reopen) never runs for these, a dialog open or not
      if (mod && (lower === 'z' || lower === 'y' || lower === 'd')) e.preventDefault();
      if (k === '?' && !this.buildAsk && !this.buildIssues && !(this.edit && this.edit.confirm))
        return this.buildKeysShow(!this.buildKeys);
      if (this.buildHeld()) return;
      let a = null;
      if (mod && lower === 'z') a = { type: e.shiftKey ? 'redo' : 'undo' };
      else if (mod && lower === 'y') a = { type: 'redo' };
      else if (mod && lower === 'd') a = { type: 'dup' };
      else if (mod || e.altKey) return;
      // "/" the inventory's search box (R9 Task 2; only while it is on the page)
      else if (EditKeys.isFind(e)) return void (this.buildFindFocus() && e.preventDefault());
      // R turns the ghost or the selection clockwise, Shift+R back (web/edit-keys.js rotate)
      else if (lower === 'r') a = EditKeys.rotate(e);
      // the letters as the rail's buttons and digits: folded, a tool with options opens the panel (T1 review P4)
      else if (TOOL_KEYS[lower]) return void (e.preventDefault(), EditRail.pick(this, TOOL_KEYS[lower]));
      // 1–7 the rail's tools, 8 View, 9 Island (R9: web/edit-rail.js)
      else if (EditRail.KEYS[k]) return void (e.preventDefault(), EditRail.key(this, k));
      else if (k === 'Delete' || k === 'Backspace') a = { type: 'delete' };
      else {
        if (this.buildPtr == null && this.buildArrow(e, k)) return;
        const pan = Object.prototype.hasOwnProperty.call(PAN, lower) ? PAN[lower] : null;
        const b = pan && this.camBox();
        if (!pan) return;
        e.preventDefault();
        if (b) this.setCam(CameraLogic.panBy(this.cam, pan[0] * PAN_PX, pan[1] * PAN_PX, b));
        return;
      }
      e.preventDefault();
      this.buildDo(a);
    }
    buildArrow(e, k) {
      const enter = k === 'Enter',
        t = e.target;
      if (!enter && !EditKeys.step(k)) return false;
      // Enter held down places once; on a control it is that control's click
      if (enter && (e.repeat || (t && t.closest && t.closest(CONTROL)))) return false;
      const s0 = this.edit,
        r = EditKeys.actions(s0, k, EditKeys.cursorOf(s0) || this.buildMid());
      if (!r.actions.length && !r.pick) return false;
      e.preventDefault();
      // a piece moved with the focus on a control (the card just picked): the focus to the island, so Enter is ours
      const st = this.stageEl;
      if (!enter && st && st.focus && t && t !== st && t.closest && t.closest(CONTROL)) st.focus(FOCUS);
      let s = s0;
      for (const a of r.actions) s = EditState.reduce(s, a);
      // Enter on the Select tool's cursor: what a click at that cell picks (the front-most piece first), selected
      const id = r.pick ? this.buildPickAt(r.pick) : null;
      if (id) s = EditState.reduce(s, { type: 'select', ids: [id] });
      if (s !== s0) this.buildSet(s);
      if (!this.building) return true;
      this.buildKeyDrag = !!this.edit.drag && (this.buildKeyDrag || !s0.drag);
      const cur = EditKeys.cursorOf(this.edit) || r.cursor;
      if (cur) this.buildFollow(cur);
      return true;
    }
    // the movable piece a click at the middle of the cell would pick (buildPoint, EditPick.pickItem), or null
    buildPickAt(tile) {
      const p = EditPick.tileToScreen(tile.x + 0.5, tile.y + 0.5, tile.z || 0, this.buildPickView());
      AT.clientX = p[0];
      AT.clientY = p[1];
      return this.buildPoint(AT).id;
    }
    // A card picked by the keyboard (Enter or Space on it, web/edit-inventory.js): the ghost in the middle of the
    // view at once, as Enter on the island shows it, and again on a second press (not the mouse's toggle off)
    buildGhostMid() {
      const s = this.edit;
      if (!this.building || this.buildHeld() || EditKeys.modeOf(s) !== 'place') return;
      const t = this.buildMid();
      if (!t) return;
      this.buildDo({ type: 'move', tile: t, id: null, lock: null, slot: null, edge: null });
      this.buildDo({ type: 'kcur', tile: t });
      this.buildFollow(t);
    }
    // the cell in the middle of the view (the panel left out), where the keys start with nothing of their own
    buildMid() {
      const st = this.stageEl,
        b = st && st.getBoundingClientRect && this.wrapEl && this.camBox();
      if (!b) return null;
      const r = st.getBoundingClientRect(),
        V = this.buildPickView();
      MID.clientX = r.left + b.stageW / 2;
      MID.clientY = r.top + b.stageH / 2;
      return EditPick.screenToTile(MID.clientX, MID.clientY, V, EditPick.raisedOf(this.edit.built));
    }
    buildFollow(tile) {
      const st = this.stageEl,
        b = st && st.getBoundingClientRect && this.wrapEl && this.camBox();
      if (!b) return;
      const r = st.getBoundingClientRect(),
        p = EditPick.tileToScreen(tile.x + 0.5, tile.y + 0.5, tile.z || 0, this.buildPickView()),
        px = p[0] - r.left,
        py = p[1] - r.top,
        M = PAN_PX,
        dx = px < M ? M - px : px > b.stageW - M ? b.stageW - M - px : 0,
        dy = py < M ? M - py : py > b.stageH - M ? b.stageH - M - py : 0;
      if (dx || dy) this.setCam(CameraLogic.panBy(this.cam, dx, dy, b));
    }
  },
);
