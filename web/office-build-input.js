// The builder's pointer and keys (web/office-build.js): the left button on an item drags it (on the ground: a box);
// with the pan tool (GĐ3 Task 15b) the left button drags the camera instead (the hand; no box), as Space + drag or the
// middle button do with any tool; the wheel zooms as ever; with a shell tool (web/edit-tools.js) the left button
// strokes, Alt held at the press erasing. Keys (none while the focus is in a text entry, EditPanel.textEntry: a
// checkbox is none): R flip, H pan, F/L/T/Z the floor, path, wall, zone tools (T, not W: W pans), Delete/Backspace
// delete, Ctrl/Cmd+Z undo, Shift+Ctrl/Cmd+Z (or Ctrl+Y) redo, Ctrl/Cmd+D duplicate, ? the shortcuts, Esc (the
// shortcuts shut, else EditState's esc), arrows/WASD pan.
//   buildListen(on)     the stage's pointer events (its context menu prevented: a long press), the window's keys, the
//                       tab hidden or shown, the VIEW_MS tick
//   buildPoint(e)       the cell, the edge, the movable item and the fixed one under a pointer event (no build)
//   buildHeld()         a dialog or a save in flight: the island takes no edit
// Cost: a pointer move is two picks and a reduce (no build), into records reused: nothing made of its own unless the
// cell under the pointer changed (the tile, kept by the state).
import { EditPick } from './edit-pick.js';
import { CameraLogic } from './camera-logic.js';
import { EditPanel } from './edit-panel.js';
import { ClaudeOffice, mixin } from './office.js';

const VIEW_MS = 250,
  PAN_PX = 48;

// The picking view, one object reused (EditPick: rect the wrapper's box on the screen, camera and bob included).
const PICK_VIEW = { OX: 0, OY: 0, LW: 1, LH: 1, cam: { tx: 0, ty: 0, z: 1 }, rect: null };
// A pointer move's action, one record reused (EditState's reducers read its fields and keep none of the record; the
// tile in it is kept while the cell stays: buildPoint)
const MOVE = { type: 'move', tile: null, id: null, lock: null, slot: null, edge: null };
// The shell tools' keys: F floor, L path (lối), T wall (tường: W pans, as A, S, D), Z zone (Ctrl/Cmd+Z undoes)
const TOOL_KEYS = Object.freeze({ h: 'pan', f: 'floor', l: 'path', t: 'wall', z: 'zone' });
// what Space clicks while it has the focus (a checkbox or a radio too: its own toggle)
const CONTROL =
  'button, a[href], [role="button"], [role="dialog"], [role="toolbar"], input[type="checkbox"], input[type="radio"]';

mixin(
  ClaudeOffice,
  class {
    // ---- pointer and keys ----
    // The cell, the movable item and the fixed one under a pointer event. A fixed item drawn in front of the movable
    // one (the stairs over the rug nudged under them) wins: the lock hint, nothing picked. While a counter-top piece
    // is placed or dragged, the free slot under the pointer too (EditPick.pickSlot: O(hosts), no build).
    // Into out when given (a move's record, reused): its tile kept while the cell under the pointer stays (a new
    // one only when it changes: the state keeps the one it was handed), so a move inside a cell makes nothing.
    buildPoint(e, out = null) {
      const b = this.edit.built,
        V = PICK_VIEW;
      V.OX = b.frame.OX;
      V.OY = b.frame.OY;
      V.LW = b.frame.LW;
      V.LH = b.frame.LH;
      V.rect = this.wrapEl.getBoundingClientRect();
      const raised = EditPick.raisedOf(b),
        tile = EditPick.screenToTile(e.clientX, e.clientY, V, raised, out && out.tile),
        edge = EditPick.screenToEdge(e.clientX, e.clientY, V, raised);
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
        st[m]('contextmenu', H.menu, true);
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
      // a finger has no hover: only the one pressed on the island moves anything
      if ((e.pointerType === 'touch' || e.pointerType === 'pen') && this.buildPtr !== e.pointerId) return;
      if (this.buildPtr == null && !this.onScene(e)) return;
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
        if (this.buildKeys) return this.buildKeysShow(false);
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
