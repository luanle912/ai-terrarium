// World mode drawing: the one island opened (view 'one') in full, cloud transitions, hit testing. The island list
// (view 'list') is DOM (web/world-list.js) over the sky; only the open island has an IslandScene and steps.
import { WorldLogic } from './world-logic.js';
import { WorldList } from './world-list.js';
import { SkyRender } from './sky-render.js';
import { FH, LH, LW, adopt, currentScene } from './office-scene.js';
import { SceneLayout } from './scene-layout.js';
import { LayoutFrame } from './layout-frame.js';
import { ClaudeOffice } from './office.js';
import { LINK_DIM, ME_EVERY_MS, ONE_BOTTOM, ONE_TOP, PANEL_COL } from './world-ui.js';
Object.assign(ClaudeOffice.prototype, {
  // How old what an island shows is (WorldLogic.freshness, on the hub's clock) and the alpha to draw it with. The
  // island watched goes by its own frame (WorldLogic.lookAlpha): offline or waking (the hub restarted, its machine not
  // heard yet) looks offline, anything else is lit, whatever the list row says (rows are frozen while watching).
  islandLook(meta) {
    const w = this.world,
      f = WorldLogic.freshness(meta.lastAt, w.hubNow, w.recvAt, performance.now(), meta.online),
      st = meta.id === w.watching ? w.islandState : null;
    return { f, alpha: WorldLogic.lookAlpha(f.alpha, st, WorldLogic.OFFLINE_ALPHA) };
  },
  // One island alone, as wide as the local page draws it (no camera), in the room the controls leave
  // (WorldLogic.oneArea): between the back control and the collapsed sheet on a phone, beside an open panel on a
  // wide stage when that keeps it large.
  // The frame (lw, fh, lh) is the island's own (its Built's, web/layout-frame.js), the page's by default.
  oneIslandRect(sw, sh, lw = LW, fh = FH, lh = LH) {
    const phone = this.phoneStage(sw);
    const a = WorldLogic.oneArea(sw, sh, {
      phone,
      panelOpen: !phone && this.sheetOpen(),
      panelW: PANEL_COL,
      top: ONE_TOP,
      bottom: ONE_BOTTOM,
      lw,
      fh,
    });
    return WorldLogic.fitOne(a, lw, fh, lh);
  },
  phoneStage(sw) {
    return sw > 0 && sw <= WorldLogic.PHONE_MAX_W;
  },
  // The island panel: open unless the viewer collapsed it; a phone starts collapsed. An open question (confirm) or a
  // report being written always shows.
  sheetOpen() {
    const w = this.world;
    if (w.confirm || w.report) return true;
    if (w.sheetOpen != null) return w.sheetOpen;
    return !this.phoneStage(w.sw);
  },

  // The hub's islands are the default island until the "Hub" phase: entering the hub (on) adopts the default's build
  // (SceneLayout.defaultBuilt) once, leaving it adopts the user's own (SceneLayout.built()) back; never per frame. In
  // between, a layout the user's server sends is taken (built()) but not adopted (web/layout-sync.js use), and the
  // events coming or going build the default again (SceneLayout.sceneFor), so the user's own layout reaches no island.
  // The round trip is lossless for the page's own people: the office is not shown in the hub, so they are not settled
  // on the default (they keep their desk ids, spots and places to stand); leaving settles them (layoutAdopted) only
  // when the scene left to is not the one entered from (a layout came meanwhile).
  hubPin(on) {
    if (!!this.hubPinned === on) return;
    this.hubPinned = on;
    if (on) {
      this.hubLeft = currentScene();
      adopt(SceneLayout.defaultBuilt().legacy);
      return;
    }
    // (a scene injected by a test, with no build made here: the scene shown before)
    const back = SceneLayout.built(),
      next = back ? back.legacy : this.hubLeft;
    adopt(next);
    if (next !== this.hubLeft && this.layoutAdopted) this.layoutAdopted();
  },
  worldFrame(ts) {
    const w = this.world,
      dt = Math.min(0.05, Math.max(0, (ts - this.last) / 1000));
    this.last = ts;
    this.computeMoment(); // the moment every island of the world reads this frame (IslandScene)
    if (this.look !== this.lastLook) this.seeLook();
    this.env = this.envNow();
    this.frameTheme = this.theme;
    const st = this.stageEl;
    w.sw = st ? st.clientWidth : 0;
    w.sh = st ? st.clientHeight : 0;
    // The list builds the rows its scroller shows: follow its height (a resize, the phone turning).
    const ls = this.listEl;
    if (w.view === 'list' && ls && ls.clientHeight !== w.list.viewH) {
      w.list.viewH = ls.clientHeight;
      this.forceUpdate();
    }
    // The page was opened at /i/<id>: open that island once the first list is in (or straight away when it is mine).
    if (w.pendingOpen === undefined) w.pendingOpen = WorldList.islandPath(location.pathname);
    if (w.pendingOpen && (w.metaSeen || w.pendingOpen === this.myIslandId()) && !w.trans) this.openPending(w);
    // /api/v1/me once at the start (my island, and whether it was ever paired: the newcomer guide), then every
    // ME_EVERY_MS while my island's panel is open and the tab visible.
    const now = performance.now(),
      visible = document.visibilityState === 'visible';
    if (w.meAskedAt == null || (this.viewingMine() && visible && now - w.meAskedAt > ME_EVERY_MS)) {
      w.meAskedAt = now;
      this.loadMe();
    }
    const phone = this.phoneStage(w.sw);
    if (phone !== w.phone) {
      w.phone = phone;
      w.oneR = null;
      this.forceUpdate();
    }
    // The view swaps on the first frame the clouds cover it (the hold, when nothing moves, so a slow first full
    // draw of the new island does not show as a stutter).
    const step = WorldLogic.transStep(w.trans, performance.now(), w.transReduced);
    if (step.swapNow) {
      w.trans.swapped = true;
      this.applyView(w.trans.to);
      this.landed(w);
    }
    this.stepCritters(dt); // the sleigh crosses the world's sky too
    this.drawWorld(ts / 1000, dt, w.sw, w.sh);
    this.drawSky(ts / 1000);
    if (step.phase) this.drawClouds(this.frontCanvas.getContext('2d'), step.phase, w.sw, w.sh, ts / 1000);
    // An island removed while the clouds ran (navigate was refused then) is caught once they are gone.
    if (w.trans && step.done) {
      w.trans = null;
      this.dropGone();
      this.followUrl(); // a back or forward pressed while the clouds ran
      this.forceUpdate(); // the list fades back in
    }
  },
  // The transition over everything on the stage but the React panels: two cloud banks (cover), or with reduced motion
  // a plain veil of cloud colour (fade). Drawn on the front canvas, which drawSky has just painted this frame.
  drawClouds(ctx, phase, sw, sh, t) {
    const col = this.env && this.env.col;
    if (!col || sw <= 0 || sh <= 0) return;
    if (phase.cover > 0) {
      const b = WorldLogic.cloudBands(phase.cover, sw);
      SkyRender.drawCurtains(ctx, sw, sh, b.left, b.right, t || 0, col);
    }
    if (phase.fade > 0) {
      ctx.globalAlpha = phase.fade;
      ctx.fillStyle = col.cloud;
      ctx.fillRect(0, 0, sw, sh);
      ctx.globalAlpha = 1;
    }
  },
  drawWorld(t, dt, sw, sh) {
    const w = this.world,
      cv = this.worldCanvas;
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1,
      bw = Math.round(sw * dpr),
      bh = Math.round(sh * dpr);
    if (cv.width !== bw || cv.height !== bh) {
      cv.width = bw;
      cv.height = bh;
    }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, sw, sh);
    // While the link to the hub is lost the island stays, dimmed: what it shows may be old.
    this.linkDim = w.link.phase !== 'live' ? LINK_DIM : 1;
    // Only the island watched has a scene (world-state.js setWatch): it alone steps and draws, on the 'one' view.
    if (sw > 0 && sh > 0 && w.view === 'one') this.drawOne(ctx, t, dt, sw, sh, performance.now());
  },
  // The island opened: the full scene every frame, at the screen's resolution. Returns its id.
  drawOne(ctx, t, dt, sw, sh, now) {
    const w = this.world,
      id = w.focus,
      sc = id && w.scenes.get(id);
    if (!sc) return null;
    // (my own island hidden from others has no row: drawn as online)
    const meta = w.rows.get(id) || { id, online: true };
    const dpr = window.devicePixelRatio || 1,
      simDt = Math.min(1, (now - (sc.simAt || now)) / 1000) || dt;
    sc.simAt = now;
    sc.frame(Math.min(0.05, simDt)); // (first: it looks up the island's Built, whose frame sizes what follows)
    // The island's own frame (its Built's; the default the page is pinned to, the medium one, without) and its largest
    // render scale (LayoutFrame.kMax: 4 on the medium island, less on a larger one), as ClaudeOffice#renderK.
    const f = sc.built ? sc.built.frame : null,
      target = f ? this.oneIslandRect(sw, sh, f.LW, f.FH, f.LH) : this.oneIslandRect(sw, sh),
      kMax = LayoutFrame.kMax(f || LayoutFrame.M);
    // The island glides to its new place when the panel opens or closes (the bake keeps the target's resolution).
    const o = w.oneR,
      ease = o && !(this.env && this.env.reduced) ? 1 - Math.exp(-dt * 14) : 1;
    const r = (w.oneR = o
      ? {
          x: o.x + (target.x - o.x) * ease,
          y: o.y + (target.y - o.y) * ease,
          w: o.w + (target.w - o.w) * ease,
          h: o.h + (target.h - o.h) * ease,
          fh: target.fh,
        }
      : target);
    if (Math.abs(r.x - target.x) + Math.abs(r.y - target.y) + Math.abs(r.w - target.w) < 0.5) w.oneR = target;
    sc.lodK = Math.min(kMax, Math.max(0.5, (target.w * dpr) / (f ? f.LW : LW)));
    sc.lod = 'full';
    sc.state.sel = this.state.selIsland === sc.id ? this.state.sel : null;
    sc.draw(t);
    sc.drawnAt = now;
    const bob = this.env && this.env.reduced ? 0 : Math.round(Math.sin(t * 0.7) * 3);
    ctx.globalAlpha = this.islandLook(meta).alpha * this.linkDim;
    ctx.imageSmoothingEnabled = r.w < sc.canvas.width / dpr;
    ctx.drawImage(sc.canvas, r.x, r.y + bob, r.w, r.h);
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
    // no name plate here: the panel title and the back control already name the island
    w.shown = id;
    return id;
  },
  // ---- pointer: hover and click on the island opened ----
  worldPt(e) {
    const el = this.worldScroller,
      r = el.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  },
  // The agent under a stage point on the island drawn in full, if any.
  oneHit(px, py) {
    const w = this.world,
      sc = w.view === 'one' && w.focus && w.scenes.get(w.focus);
    if (!sc || sc.k == null) return null;
    const f = sc.built && sc.built.frame,
      r = w.oneR || (f ? this.oneIslandRect(w.sw, w.sh, f.LW, f.FH, f.LH) : this.oneIslandRect(w.sw, w.sh));
    const ev = {
      currentTarget: { getBoundingClientRect: () => ({ left: r.x, top: r.y, width: r.w, height: r.h }) },
      clientX: px,
      clientY: py,
    };
    // (hit reads the scene's size and projection: an island of its own, its Built's, not the pinned default's)
    return sc.built ? SceneLayout.withBuilt(sc.built, () => sc.hit(ev)) : sc.hit(ev);
  },
  worldHover(e) {
    const w = this.world,
      el = this.worldScroller;
    if (!el || w.dead || w.trans) return; // no hover while the clouds run
    const hand = e.type !== 'pointerleave' && w.view === 'one' && !!this.oneHit(...this.worldPt(e));
    const cur = hand ? 'pointer' : 'default';
    if (el.style.cursor !== cur) el.style.cursor = cur;
  },
  onWorldClick(e) {
    const w = this.world;
    if (!this.worldScroller || w.dead || w.trans || w.view !== 'one') return; // dropped while the clouds run
    const a = this.oneHit(...this.worldPt(e));
    if (a && this.phoneStage(w.sw)) w.sheetOpen = true;
    this.setState(a ? { selIsland: w.focus, sel: a.id } : { sel: null });
  },
});
