// The speech bubbles over the people (web/bubble-logic.js): who speaks, and where each bubble hangs this frame.
//   bubblesNow(sel, mode)  [{ a, v, txt }] the bubbles the render draws (v 'show' | 'fade'): approval, errors, the
//                          selected and the hovered agent always speak; mode 'speech' (compact) also keeps those at
//                          work, while those on a break speak a line and fade; 'always' everyone, 'off' only the
//                          pinned. Of those drawn, a standing group (standGroupOf) shows one: its speaker's, approval
//                          and errors besides (BubbleLogic.quiet, FW3 B4, review 2, 6). Made on the render's tick.
//   placeBubbles()         each frame: every bubble drawn moved to its person's head, then apart where bubbles overlap
//                          in screen space (BubbleLogic.spread: approval and errors first, keeping their place; the
//                          rest, lowest first, stacked above, at most 3 heights; a fading bubble takes no room). Each
//                          bubble's size is measured every MEASURE_MS (its box over its parent's, in the scene's
//                          units); the buffers are kept and grown only when there are more bubbles than ever before:
//                          nothing allocated per frame for the spread. A bubble whose person is unseen in a
//                          teleport (TeleportLogic.unseen) is hidden and takes no room.
import { BubbleLogic } from './bubble-logic.js';
import { TeleportLogic } from './teleport-logic.js';
import { LH, LW, actLabel } from './office-scene.js';
import { ClaudeOffice, mixin } from './office.js';

const MEASURE_MS = 250,
  GAP = 2,
  CAP = 3;
// B's bubbles [from, to) by their anchor's y, lowest on screen first (an insertion sort in place: nothing allocated)
function bubbleSort(B, from, to) {
  const { x, y, w, h, el } = B;
  for (let i = from + 1; i < to; i++)
    for (let j = i; j > from && y[j] > y[j - 1]; j--) {
      const k = j - 1,
        tx = x[j],
        ty = y[j],
        tw = w[j],
        th = h[j],
        te = el[j];
      (x[j] = x[k]), (y[j] = y[k]), (w[j] = w[k]), (h[j] = h[k]), (el[j] = el[k]);
      (x[k] = tx), (y[k] = ty), (w[k] = tw), (h[k] = th), (el[k] = te);
    }
}
const urgent = a => a.status === 'permission' || a.status === 'error';

mixin(
  ClaudeOffice,
  class {
    bubblesNow(sel, mode) {
      // (someone arriving speaks once their scene is over: web/office-arrive.js; the bubble hung at their place
      // would cover the canopy, the balloon or the bird)
      const shown = this.agents.filter(a => !a.gone && !a.arrive),
        pinnedOf = a => sel === a.id || this.hoverId === a.id || urgent(a),
        busy = a => BubbleLogic.BUSY.has(a.status);
      const talk = BubbleLogic.step(
        this.bubbleMem,
        shown.map(a => ({
          id: a.id,
          status: a.status,
          tool: a.tool,
          actNow: a.actNow,
          say: a.actNow ? actLabel(a.actNow, this.look) : null,
          target: a.target,
          pinned: pinnedOf(a) || busy(a),
        })),
        performance.now(),
      );
      const said = [];
      for (const a of shown) {
        const v =
          pinnedOf(a) || mode === 'always' || (mode === 'speech' && busy(a))
            ? 'show'
            : mode === 'speech'
              ? talk.get(a.id)
              : null;
        const txt = v ? this.bubbleText(a) : null;
        if (txt) said.push({ a, v, txt });
      }
      // (only those drawn are handed in: the speaker is always one of them, review 6)
      const hush = BubbleLogic.quiet(
        this.bubbleMem,
        said.map(({ a }) => ({
          id: a.id,
          group: this.standGroupOf(a),
          urgent: urgent(a),
          pick: sel === a.id || this.hoverId === a.id,
        })),
      );
      return said.filter(({ a }) => !hush.has(a.id));
    }
    placeBubbles(now = performance.now()) {
      const els = this.bubbleEls,
        list = this.agents;
      let B = this.bubbleBuf;
      if (!B || B.x.length < list.length) {
        const n = Math.max(32, list.length * 2),
          F = () => new Float64Array(n);
        B = this.bubbleBuf = { x: F(), y: F(), w: F(), h: F(), el: new Array(n).fill(null), at: -Infinity };
      }
      const measure = now - B.at >= MEASURE_MS;
      if (measure) B.at = now;
      let n = 0;
      // approval and errors first (they keep their place), then the rest; within each, the lowest on screen first,
      // so those above it stack upward (a fading bubble, opacity 0, takes no room)
      for (let pass = 0; pass < 2; pass++) {
        const from = n;
        for (const a of list) {
          const el = els[a.id];
          if (!el) continue;
          // (hidden while its person is unseen in a teleport, web/teleport-logic.js unseen: it takes no room either)
          if (pass === 0) {
            const vis = TeleportLogic.unseen(a.tp) ? 'hidden' : '';
            if (el.style.visibility !== vis) el.style.visibility = vis;
          }
          if (urgent(a) !== (pass === 0) || el.style.opacity === '0' || el.style.visibility === 'hidden') continue;
          const [sx, sy] = this.headPos(a);
          if (measure || el.bw == null) this.bubbleMeasure(el);
          B.x[n] = Math.min(0.92 * LW, Math.max(0.08 * LW, sx));
          B.y[n] = sy - 12;
          B.w[n] = el.bw || 0;
          B.h[n] = el.bh || 0;
          B.el[n++] = el;
        }
        bubbleSort(B, from, n);
      }
      BubbleLogic.spread(n, B.x, B.y, B.w, B.h, GAP, CAP);
      for (let i = 0; i < n; i++) {
        const el = B.el[i];
        el.style.left = (B.x[i] / LW) * 100 + '%';
        el.style.top = (B.y[i] / LH) * 100 + '%';
        B.el[i] = null;
      }
    }
    // a bubble's size in the scene's units (its on-screen box over its parent's): kept on the element
    bubbleMeasure(el) {
      const p = el.offsetParent,
        r = el.getBoundingClientRect && el.getBoundingClientRect(),
        q = p && p.getBoundingClientRect();
      if (!r || !q || !q.width || !q.height) return void ((el.bw = 0), (el.bh = 0));
      el.bw = (r.width / q.width) * LW;
      el.bh = (r.height / q.height) * LH;
    }
  },
);
