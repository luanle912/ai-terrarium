// The builder by finger (GĐ4a Q10: a touch screen of a computer or a tablet on its side, never a phone, whose width
// hides the Build button): a finger or a pen on the island while building (web/office-build-input.js hands them
// here; the mouse's path is GĐ3's, unchanged).
//   One finger is the left button of the tool in use: Select on an item selects it and drags it (a move command at
//   the lift), a shell tool strokes (a floor, a path, flowers, a wall: one command at the lift); except Select on
//   empty ground (no movable item under the finger) and the Pan tool: the finger drags the camera (office.js's own
//   drag, as outside Build mode), no box; a tap there empties the selection as a click on the ground does (not with
//   Select many on). Place: no hover, so the ghost shows where the finger lands, follows it, and is put down where
//   it lifts when it fits there (off the island, or where it does not fit: no command).
//   A second finger down: the drag in progress dropped (EditState cancelDrag: no command, nothing in past), then
//   office.js's pinch, as outside Build mode; no move reaches EditState while it runs (buildPointerMove), and the
//   finger left behind does nothing until a new touch.
//   pointercancel (the browser took the touch): the drag dropped, no command.
//   buildTouchDown(e)  a finger or a pen pressed on the island (buildPointerDown, the island taking edits)
//   buildTouchUp(e)    one lifted, or cancelled (buildPointerUp)
//   stageGestures(on)  iPad Safari's gesturestart / gesturechange on the island prevented (GĐ5 Q14), building or not
// Cost: a finger's move is the mouse's (buildPointerMove: records reused, nothing made unless the cell changed);
// the camera's drag and pinch office.js's onDrag (points updated in place, views in turn: nothing made); a press
// and a lift make the pinch's and the drag's records (office.js onDown), never per move.
import { ClaudeOffice, mixin } from './office.js';

const CANCEL = Object.freeze({ type: 'cancelDrag' }),
  NONE = Object.freeze({ type: 'select', ids: Object.freeze([]) });

const noZoom = e => e.preventDefault();

// The finger's own records, made once per page: the point under it (a move action), the press and the lift
// (EditState's reducers read their fields and keep none of the records), and the finger whose drag is the camera's.
function fingerOf(host) {
  return (host.buildFinger ||= {
    pt: { type: 'move', tile: null, id: null, lock: null, slot: null, edge: null },
    down: { type: 'down', tile: null, id: null, shift: false, edge: null, erase: false },
    up: { type: 'up', shift: false },
    pan: null,
  });
}

mixin(
  ClaudeOffice,
  class {
    buildTouchDown(e) {
      // the page's own pointerdown (office.js onDown) is called here, once: none of it after this
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      else e.stopPropagation();
      const F = fingerOf(this),
        pinching = !!this.pinchAt;
      this.onDown(e); // the finger kept (stage px); a second one starts the pinch and stops the first one's drag
      if (this.pinchAt) {
        if (!pinching) this.buildTouchCancel();
        return;
      }
      if (this.pts.size !== 1) return;
      const s = this.edit,
        p = this.buildPoint(e, F.pt);
      // Select on empty ground, the Pan tool: the camera's drag (office.js onDrag), set by onDown
      if (s.tool === 'pan' || (s.tool === 'select' && !p.id)) {
        F.pan = e.pointerId;
        return;
      }
      F.pan = null;
      this.drag = null;
      this.buildDo(p);
      if (s.tool !== 'place') {
        const D = F.down;
        D.tile = p.tile;
        D.id = p.id;
        D.edge = p.edge;
        this.buildDo(D);
      }
      this.buildPtr = e.pointerId;
      this.buildSlideAt(e, true);
      try {
        this.stageEl.setPointerCapture(e.pointerId);
      } catch (_) {}
    }
    buildTouchUp(e) {
      if (!this.building) return;
      const F = fingerOf(this);
      if (F.pan === e.pointerId) {
        F.pan = null;
        const d = this.drag,
          s = this.edit;
        // a tap on empty ground (the view never moved): the selection emptied, as a click there does; the building
        // there pinned (its panel), on the lawn or water unpinned, as a click's press does (GĐ5 FW2 review 2)
        if (d && d.id === e.pointerId && !d.on && e.type !== 'pointercancel' && s.tool === 'select')
          if (!s.view.multi && !this.buildHeld()) {
            if (s.sel.length) this.buildDo(NONE);
            if (F.pt.tile) this.buildDo({ type: 'pin', tile: F.pt.tile });
          }
        return; // (office.js onUp ends the drag)
      }
      if (this.buildPtr !== e.pointerId) return;
      this.buildPtr = null;
      if (e.type === 'pointercancel' || this.buildHeld()) return void this.buildDo(CANCEL);
      if (this.edit.tool !== 'place') return void this.buildDo(F.up);
      // the ghost where the finger lifts; put down there when it fits
      this.buildDo(this.buildPoint(e, F.pt));
      const s = this.edit,
        p = s.placing;
      if (s.tool !== 'place' || !p || !p.ok || s.drag) return;
      const D = F.down;
      D.tile = F.pt.tile;
      D.id = null;
      D.edge = F.pt.edge;
      this.buildDo(D);
    }
    // iPad Safari (GĐ5 Q14): a pinch on the island is the camera's (office.js onDown / onDrag), never the page's
    // zoom; its gesturestart / gesturechange prevented, building or not. Set up as the page mounts, taken down as it
    // goes (office.js).
    stageGestures(on) {
      const st = this.stageEl;
      if (!st || !st.addEventListener) return;
      const m = on ? 'addEventListener' : 'removeEventListener';
      st[m]('gesturestart', noZoom);
      st[m]('gesturechange', noZoom);
    }
    // a second finger: the builder's drag dropped (no command); the camera's too (office.js onDown did)
    buildTouchCancel() {
      const F = fingerOf(this);
      F.pan = null;
      if (this.buildPtr == null) return;
      this.buildPtr = null;
      this.buildDo(CANCEL);
    }
  },
);
