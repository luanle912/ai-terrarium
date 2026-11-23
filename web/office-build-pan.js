// The builder's edge-slide (GĐ4a Q13): while an item, a ghost being placed or a floor/wall/path stroke is dragged, the
// pointer held within CameraLogic.EDGE_PX of a side of the view slides the camera toward it, up to EDGE_STEP px a
// frame, so a drag reaches every shore of a large island without letting go. The ghost or the stroke then follows the
// cell under the pointer as it slides (buildPoint, once a frame, with the last pointer event's place).
//   buildSlideAt(e, press)  a pointer event of the builder's: its place kept (the last event's record, one object
//                     reused); at the press, where the builder's panel is (its rect read then, never per frame)
//   buildSlide()      once a frame while building (office.js frame()): the slide, when a drag is on and the pointer
//                     is in the band
// The band's right side (Task 6 review): the panel's own left edge beside it; under a short panel (the Floor and the
// Zone tools' end above the island) the stage's own right edge, so a stroke into the strip below the panel is no
// stroke past the view's side.
// Cost: nothing unless building with the button held over a drag; then edgePan, one camera box and one pan, each
// into an object kept for it (no allocation of its own), and only when the camera moved, the camera's transform
// (setCam) and one pick and reduce as a pointer move does (no build).
import { CameraLogic } from './camera-logic.js';
import { ClaudeOffice, mixin } from './office.js';

// The slide's own objects, made once per page: the last pointer event's record (stage px for the band, client px for
// the pick), the frame's pan, the camera box, two cameras taken in turn (setCam keeps the one it is given, and
// compares the next with it), and the move action.
function slideOf(host) {
  return (host.slide ||= {
    px: 0,
    py: 0,
    ev: { clientX: 0, clientY: 0 },
    pan: [0, 0],
    box: {},
    // the band's view (the panel's left edge, or the stage's right under it) and the panel's place at the press
    band: { stageW: 0, stageH: 0 },
    panelL: NaN,
    panelB: NaN,
    fullW: 0,
    cams: [
      { z: 1, tx: 0, ty: 0 },
      { z: 1, tx: 0, ty: 0 },
    ],
    turn: 0,
    on: false,
    // the move handed to EditState (its reducers read the fields, keep none of the record)
    act: { type: 'move', tile: null, id: null, lock: null, slot: null, edge: null },
  });
}

mixin(
  ClaudeOffice,
  class {
    buildSlideAt(e, press = false) {
      const st = this.stageEl;
      if (!st || !st.getBoundingClientRect) return;
      const p = slideOf(this),
        r = st.getBoundingClientRect();
      if (press) {
        const el = st.querySelector ? st.querySelector('[data-section="panel"]') : null,
          q = el && el.getBoundingClientRect();
        p.panelL = q ? q.left - r.left : NaN;
        p.panelB = q ? q.bottom - r.top : NaN;
        p.fullW = st.clientWidth;
      }
      p.ev.clientX = e.clientX;
      p.ev.clientY = e.clientY;
      p.px = e.clientX - r.left;
      p.py = e.clientY - r.top;
      p.on = true;
    }
    buildSlide() {
      const p = this.slide,
        s = this.edit;
      // a drag of the builder's own (the button held since a press on the island), not the camera's or a pinch
      if (!p || !p.on || this.buildPtr == null || !s || this.drag || this.pinchAt || this.buildHeld()) return;
      const g = s.drag;
      if (g ? g.kind === 'box' : !(s.tool === 'place' && s.placing)) return;
      const b = this.camBox(p.box);
      if (!b) return;
      const band = p.band;
      band.stageH = b.stageH;
      band.stageW = !(p.panelB >= 0) ? b.stageW : p.py > p.panelB ? p.fullW : p.panelL;
      const v = CameraLogic.edgePan(p.px, p.py, band, p.pan);
      if (!v) return;
      const cam = this.cam,
        next = CameraLogic.panInto(cam, v[0], v[1], b, p.cams[p.turn]);
      if (next.tx === cam.tx && next.ty === cam.ty) return; // at the shore already
      p.turn ^= 1;
      this.setCam(next);
      this.buildDo(this.buildPoint(p.ev, p.act));
    }
  },
);
