import { SeasonTree } from './season-tree.js';
import { Catalog } from './catalog.js';
import { SeasonLogic } from './season-logic.js';
import { CameraLogic } from './camera-logic.js';
import { SkyRender } from './sky-render.js';
import { IslandLife } from './island-life.js';
import { IslandSeasonLife } from './island-season-life.js';
import { EXIT, holidayKeys } from './office-instances.js';
import { WallpaperLogic } from './wallpaper-logic.js';
import { dropSnowScratch } from './island-art-snow.js';
import { SceneHooks } from './scene-hooks.js';
import { SceneLayout } from './scene-layout.js';
import { LayoutFrame } from './layout-frame.js';
import { FH, ISLAND, LH, LW, OX, OY, P, PG, THEMES, currentScene, lerpTheme } from './office-scene.js';
import { isCold, officeG } from './office-util.js';
import { ClaudeOffice, mixin } from './office.js';
import { Labels, OUTDOOR_LABELS } from './labels.js';
import { Paint } from './paint.js';
import { eventTreeSprite } from './event-tree-sprite.js';
import { CritterSync } from './office-critters-sync.js';
import { ShellPaint } from './shell-paint.js';
import { facesOf } from './shell-paint-bake.js';
import { openOf } from './shell-paint-floor.js';
import { DrawCull } from './draw-cull.js';
import { DrawSprite } from './draw-sprite.js';
import './office-draw-walk.js';
import './office-draw-arrive.js';

// What the island's bake shows of the look: the outdoor labels and the extras it stands on the lawn; its image also
// the floor's runner and the pantry's tiles (ShellPaint's bake).
const ISLAND_PARTS = Object.freeze([...OUTDOOR_LABELS, 'snowman.lawn', 'cane', 'cathedral', 'ourlady']),
  IMAGE_PARTS = Object.freeze([...ISLAND_PARTS, 'floor.corridor', 'floor.pantry']);
// Drawing the office: sky, camera, the floor, walls, planters, pantry and desks.
// On a holiday these few trees by the office turn into the holiday's tree; the rest keep the season's (a Set of
// 'x,y', worked out once per scene: web/office-instances.js).
const holidayTrees = holidayKeys;
// What the island's image holds besides the light, the snow, the season and the look (once per Built): the land's
// art (rev.art: the land as rev.land, but a lake's ducks, fish and duckweed, drawn every frame, left out), the floors,
// paths and cover (rev.shell), the block it is laid round (the first building's box), the low decor on the lawn
// (the rocks and mushrooms, which are items), the paint on the floor (floor.* items: the aisles,
// the words), the work zones' cells (which cells are a corridor, darkened, and where the runner may lie: desks and
// walls decide it), the raised faces as laid out (a wall at a face's start moves it) and the flights of stairs
// (movable from GĐ3 Task 8) and which buildings are open to the sky (no wall round them, GĐ5 FW2 B10). Any other wall
// or item moved bakes nothing again.
const KEYS = new WeakMap();
function imageKey(built) {
  let k = KEYS.get(built);
  if (k === undefined) {
    const d = built.legacy.ISLAND.decor.map(d => `${d.kind}${d.x},${d.y},${d.s ? d.s.join(',') : ''}`).join('|'),
      paint = built.items
        .filter(p => p.def.id.startsWith('floor.') && !p.it.hide)
        .map(({ it }) => JSON.stringify([it.d, it.x, it.y, it.f, it.o]))
        .join('|');
    const work = built.zones
        .filter(z => z.work)
        .map(z => [...z.runs].join(','))
        .join('|'),
      faces = JSON.stringify(facesOf(built.shell, built.grid)),
      stairs = built.shell.stairs.map(s => `${s.side}${s.x},${s.y},${s.len}`).join('|');
    k = `${built.rev.art}|${built.rev.shell}|${blockOf(built).W},${blockOf(built).H}|${d}|${paint}|${work}|${faces}`;
    // (which buildings are open to the sky, lit at night as the lawn: the walls decide it, GĐ5 FW2 B10)
    k += `|${stairs}|${openOf(built.shell, built.grid).map(o => (o ? 1 : 0)).join('')}`;
    KEYS.set(built, k);
  }
  return k;
}
// The block the island's lawn is laid round (the season's flowers', the snowmen's): the first building's box from the
// origin. floor: every floor cell of the scene (the shell's, as 'x,y' keys), where the snow (web/island-art-snow.js)
// leaves the lawn bare and lays its drifts along the near sides, wherever the floors stand (the box from the origin
// put them on open lawn on an island built elsewhere: the PO's "lỗi sàn tuyết", 2026-11-24). own: the scene is the
// user's own (built.legacy.own); then the snowmen and spring's flowers keep off its floors and its items (items: the
// cells the items standing on the land take, their footprints) wherever they stand, and the snowmen gather by the
// floors, or by the landing (the boat dock) on an island with none (GĐ5 FW1 H3, M1), and a flower the season hides
// stays as a bud (B8); any other scene (the untouched default) as ever. Made once per Built.
const BLOCKS = new WeakMap();
function blockOf(built) {
  let b = BLOCKS.get(built);
  if (!b) {
    const box = built.shell.buildings.length ? built.shell.buildings[0].box : [0, 0, 0, 0],
      { x0, y0, w } = built.grid,
      level = built.shell.level,
      floor = new Set(),
      own = !!built.legacy.own,
      items = new Set();
    for (let i = 0; i < level.length; i++) if (level[i] >= 0) floor.add(x0 + (i % w) + ',' + (y0 + Math.floor(i / w)));
    if (own)
      for (const { it, def } of built.items)
        if (!it.hide && !it.at && Number.isFinite(it.x))
          for (const [dx, dy] of Catalog.footprint(def, it.f).cells) items.add(it.x + dx + ',' + (it.y + dy));
    b = { W: box[2], H: box[3], floor, own };
    if (own) Object.assign(b, { items, home: built.landing });
    BLOCKS.set(built, (b = Object.freeze(b)));
  }
  return b;
}
// The office's theme at a tenth of a day (what the image is baked in), kept.
const THEME_AT = [];
const themeAt = dfB =>
  THEME_AT[dfB] ||
  (THEME_AT[dfB] =
    dfB <= 0
      ? Object.assign({ _day: 0 }, THEMES.night)
      : dfB >= 10
        ? Object.assign({ _day: 1 }, THEMES.day)
        : lerpTheme(dfB / 10));
// How strongly a holiday tree takes the lawn's night tint at light level dfB (0..10): SkyRender.night's
// (1 - light) x 0.6.
export { imageKey };
export const treeDusk = dfB => (1 - dfB / 10) * 0.6;
// The holiday trees are the tree.holiday label's variants: 'none' (the season's tree stays), 'xmas' the decorated
// Christmas tree, any other a small holiday's own; each drawn by the office's drawEventTree.
for (const v of Labels.byId('tree.holiday').variants) {
  const season = v === 'xmas' ? 'christmas' : v;
  Paint.variant(
    'tree.holiday',
    v,
    v === 'none' ? () => {} : (o, ctx, d, t, k, dusk) => o.drawEventTree(ctx, d, season, t, k, dusk),
  );
}
// The floor cell the EXIT door's kit stands on (OfficeDecor.kit at P of it), the current scene's.
export let DOOR_KIT;
const placeKit = () => (DOOR_KIT = EXIT.kit);
placeKit();
SceneHooks.onBuilt(placeKit);
// The largest render scale the current scene's frame takes (LayoutFrame.kMax: 4 on the medium island, about 3.59 on
// the large one, so its canvas stays under about 16.4 MP) and its largest zoom (CameraLogic.zoomMax: 4 on the medium
// island, about 4.46 on the large one), once per scene.
let K_MAX = 4,
  Z_MAX = 4;
const placeKMax = () => ((K_MAX = LayoutFrame.kMax({ LW, LH })), (Z_MAX = CameraLogic.zoomMax({ LW })));
placeKMax();
SceneHooks.onBuilt(placeKMax);
mixin(
  ClaudeOffice,
  class {
    // The sky fills the whole stage behind the scene canvas; rain, snow, fog and a near cloud go over it.
    drawSky(t) {
      const st = this.stageEl,
        env = this.env;
      if (!st || !env) return;
      const w = st.clientWidth,
        hh = st.clientHeight,
        dpr = window.devicePixelRatio || 1,
        b = this.camBox(),
        // as a wallpaper the far sky is redrawn on every other frame only (WallpaperLogic.skyDue)
        backDue = !this.wallpaper || WallpaperLogic.skyDue((this.skyFrames = (this.skyFrames || 0) + 1));
      // Clouds follow the island camera (zoom and pan), each layer by its depth.
      // The world's "Toàn cảnh" of 8 islands keeps its own far islands (SkyRender.drawBack, env.overview).
      const overview = !!(this.world && this.world.view === 'all'),
        skyEnv = b
          ? { ...env, view: CameraLogic.skyView(this.cam, b), overview, build: !!this.building }
          : overview
            ? { ...env, overview }
            : env;
      for (const [cv, fn] of [
        [this.backCanvas, SkyRender.drawBack],
        [this.frontCanvas, SkyRender.drawFront],
      ]) {
        if (!cv || (cv === this.backCanvas && !backDue)) continue;
        const bw = Math.round(w * dpr),
          bh = Math.round(hh * dpr);
        if (cv.width !== bw || cv.height !== bh) {
          cv.width = bw;
          cv.height = bh;
        }
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, hh);
        fn(ctx, w, hh, t, skyEnv);
        if (cv === this.backCanvas) this.drawFallers(ctx, t, hh);
        this.drawSleigh(ctx, cv === this.backCanvas, w, hh);
      }
      // The island bobs a few pixels; moving the wrapper (not a transform) keeps bubbles, clicks and layering intact.
      // While building it holds still (GĐ4b Q16): the cell under the pointer is the same at the ghost and at the click.
      if (this.wrapEl) {
        const top = env.reduced || this.building ? 0 : Math.round(Math.sin(t * 0.7) * 3);
        if (this.wrapTop !== top) {
          this.wrapTop = top;
          this.wrapEl.style.top = top + 'px';
        }
      }
    }
    // The wrapper's place and focus box on the stage, in stage pixels (layout, before the camera transform), and the
    // frame's largest zoom. Into `out` when given (the edge-slide's frames: one object reused), else a new one.
    // (while building, the stage's right is the builder's panel: stagePad, the stage's padding, set as it renders)
    camBox(out) {
      const st = this.stageEl,
        w = this.wrapEl;
      if (!st || !w) return null;
      const b = out || {};
      b.stageW = st.clientWidth - (this.stagePad || 0);
      b.stageH = st.clientHeight;
      b.ox = w.offsetLeft;
      b.oy = w.offsetTop - (this.wrapTop || 0);
      b.cw = w.offsetWidth;
      b.ch = (w.offsetHeight * FH) / LH;
      b.zMax = Z_MAX;
      return b;
    }
    // The camera's transform on the wrapper w (setCam; a wrapper mounted again, office.js setWrap).
    camApply(w, cam) {
      w.style.transform =
        cam.z === 1 && !cam.tx && !cam.ty ? '' : 'translate(' + cam.tx + 'px,' + cam.ty + 'px) scale(' + cam.z + ')';
      w.style.setProperty('--cam-inv', String(1 / cam.z));
    }
    // setCam keeps the very object given (this.cam = cam, no copy): a caller never writes into one once passed, and
    // one reused (the edge-slide's two, taken in turn: web/office-build-pan.js) is never the one in use (GĐ4b D14).
    setCam(cam) {
      if (cam.z === this.cam.z && cam.tx === this.cam.tx && cam.ty === this.cam.ty) return;
      this.cam = cam;
      const w = this.wrapEl;
      if (w) {
        this.camApply(w, cam);
        // will-change only while the camera moves: Chrome keeps a will-change layer at the scale it was first painted
        // at, so left on it upscales the bubbles' text into a blur once zoomed. At rest the layer is re-painted sharp.
        w.style.willChange = 'transform';
        clearTimeout(this.wcTimer);
        this.wcTimer = setTimeout(() => {
          if (this.wrapEl) this.wrapEl.style.willChange = '';
        }, 200);
      }
      if (cam.z !== this.kZoom) {
        clearTimeout(this.kTimer);
        this.kTimer = setTimeout(() => {
          this.kZoom = this.cam.z;
        }, 150);
      }
    }

    // One event tree at its tile, tinted for the night by `dusk` (0 = full day): stamped from its sprite
    // (web/event-tree-sprite.js) when it has one, else drawn straight onto the scene.
    drawEventTree(ctx, d, season, t, k, dusk) {
      const [px, py] = PG(d.x + 0.5, d.y + 0.5, 0),
        X = Math.round(px),
        Y = Math.round(py),
        s = eventTreeSprite(season, X, Y, t, k, dusk);
      if (!s) {
        ctx.save();
        ctx.translate(X, Y);
        SeasonTree.drawSeasonTree(ctx, 0, 0, season, t);
        ctx.restore();
        return;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(s.img, s.x, s.y);
      ctx.setTransform(k, 0, 0, k, 0, 0);
    }
    // The island's image and its props (draw), each made again only when what it holds changes.
    // (the check makes nothing; what a rebake needs is made in rebakeIsland)
    bakeIsland(built, of, k, dfB, snB, season, look) {
      const ic = this.islandCache,
        lookK = look.keyOf(ISLAND_PARTS),
        imgK = look.keyOf(IMAGE_PARTS),
        key = imageKey(built),
        same = ic && ic.k === k && ic.df === dfB && ic.sn === snB && ic.season === season,
        at = ic && ic.ox === OX && ic.oy === OY && ic.lw === LW && ic.lh === LH,
        // (the user's own lays its flowers otherwise only in a season of more or fewer flowers: blockOf's own)
        ownK = blockOf(built).own && SeasonLogic.look(season).flowers !== 1,
        img = same && at && ic.key === key && ic.imgLook === imgK && ic.ownK === ownK ? ic.img : null,
        props = same && ic.of === of && ic.look === lookK ? ic.props : null;
      if (img && props) return;
      this.rebakeIsland(built, of, k, dfB, snB, season, look, img, props, { key, imgK, lookK, ownK });
    }
    rebakeIsland(built, of, k, dfB, snB, season, look, img, props, keys) {
      const ic = this.islandCache,
        frame = { LW, LH, OX, OY },
        th = themeAt(dfB),
        // church: where the props paint it (SceneLayout.churchOf: its site, and whether the scene is the user's own,
        // where it stands all year; any other while the look has it), false for none
        site = SceneLayout.churchOf(of),
        light = {
          df: dfB / 10,
          snow: snB / 10,
          season,
          block: blockOf(built),
          look,
          church: site ? { site, own: SceneLayout.ownOf(of) } : false,
          shell: (ctx, Pb) => ShellPaint.bake(ctx, Pb, built, th, look, dfB / 10, snB / 10),
        };
      // let the browser drop the old bake's canvases now rather than at the next collection
      if (ic && !img) ic.img.width = ic.img.height = 0;
      if (ic && !props) for (const p of ic.props) p.img.width = p.img.height = 0;
      this.islandCache = {
        img: img || SkyRender.renderIsland(ISLAND, frame, k, light),
        props: props || SkyRender.renderProps(ISLAND, frame, k, light),
        th,
        key: keys.key,
        ownK: keys.ownK,
        imgLook: keys.imgK,
        ox: OX,
        oy: OY,
        lw: LW,
        lh: LH,
        k,
        df: dfB,
        sn: snB,
        season,
        look: keys.lookK,
        of,
      };
    }
    // The image's pixels under the view (frame px v, at k), copied one to one.
    blitView(ctx, img, v, k) {
      const x0 = Math.max(0, Math.floor(v[0] * k)),
        y0 = Math.max(0, Math.floor(v[1] * k)),
        x1 = Math.min(img.width, Math.ceil(v[2] * k)),
        y1 = Math.min(img.height, Math.ceil(v[3] * k));
      if (x1 > x0 && y1 > y0) ctx.drawImage(img, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
    }
    renderK() {
      return CameraLogic.renderScale(this.canvas.clientWidth, window.devicePixelRatio || 1, this.kZoom, LW, K_MAX);
    }
    // The scene's frame changed since the last frame drawn (a Built of another island size adopted, GĐ4a), or this is
    // the first frame: k is worked out afresh; the wrapper is laid out for the new frame at once (its style written
    // here, the strings office-render.js gives it, so this frame's renderK reads the new width: one bake, not two),
    // the snow's scratch canvas is let go (dropSnowScratch), and the camera goes home (camHome). Checked as the frame
    // is drawn, not in adopt(): a Built adopted for a moment (SceneLayout.withBuilt: the builder's thumbnails, the
    // hub's islands) moves nothing, and the hub's own round trip (web/world-draw.js hubPin) ends on the frame it left,
    // so the user's camera stays (office.js setWrap puts it back on the wrapper mounted again). An island of the
    // world view (IslandScene) has no wrapper and no camera.
    followFrame() {
      const first = this.drawnLW === undefined,
        w = this.wrapEl;
      this.drawnLW = LW;
      this.drawnLH = LH;
      this.drawnFH = FH;
      this.k = null;
      if (!w) return;
      dropSnowScratch();
      if (!first) Object.assign(w.style, CameraLogic.fitStyle(LW, LH, FH));
      this.camHome();
      if (!first && this.forceUpdate) this.forceUpdate();
    }
    // The camera's home for the current frame (CameraLogic.home, the one place it is worked out): on the medium and
    // the small island the whole island at zoom 1, as before sizes; on the large one a tile as large as the medium's,
    // the land's middle in the middle of the view. kZoom with it at once (the island baked once, at that zoom). The
    // wallpaper never pans or zooms: the whole island at zoom 1 on every size.
    camHome() {
      const b = this.camBox();
      if (!b) return;
      const s = ISLAND && ISLAND.shape,
        at = s ? PG(s.cx, s.cy) : null,
        frame = { LW, LH, FH },
        cam = this.wallpaper || !at ? { z: 1, tx: 0, ty: 0 } : CameraLogic.home(frame, b, at[0], at[1]);
      clearTimeout(this.kTimer);
      this.kZoom = cam.z;
      this.setCam(cam);
    }
    draw(t) {
      const c = this.canvas;
      if (!c) return;
      const ctx = c.getContext('2d'),
        th = this.theme,
        env = this.env;
      const df = th._day != null ? th._day : 1;
      // Draw at the screen's own resolution so edges stay sharp when the canvas is shown large. k is not rounded:
      // with the island-sized scene a whole-number k would make the browser shrink the bitmap and drop pixel rows.
      // Zoomed in, the resolution follows the zoom (CameraLogic.renderScale); past the frame's kMax (4 on the medium
      // island) the browser scales it up pixelated.
      if (this.drawnLW !== LW || this.drawnLH !== LH || this.drawnFH !== FH) this.followFrame();
      // the canvas is sized again when its size at k is not the one it has: k changed, or the frame did (only then;
      // nothing made on other frames)
      const k = this.renderK(),
        cw = Math.round(LW * k),
        chh = Math.round(LH * k);
      if (this.k !== k || c.width !== cw || c.height !== chh) {
        this.k = k;
        c.width = cw;
        c.height = chh;
      }
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, LW, LH);
      // the big tree's and the cathedral's cells follow the event on every scene this draws (an IslandScene of the
      // world view has no envNow of its own to do it); first, as it may adopt the scene built with the event
      this.eventNow();
      // The island is baked once per land, shell, block and low decor (imageKey) / resolution / light level / snow
      // level
      // / season / look (the outdoor labels' variants, decor and extras, the floor's runner and tiles), with the
      // shell's floor, paths and faces in it (ShellPaint.bake); its props once per scene. Both are stamped under the
      // office.
      const snow = this.snowShown || 0,
        dfB = Math.round(df * 10),
        snB = Math.round(snow * 10),
        season = this.seasonNow(),
        look = this.look,
        of = currentScene(),
        built = SceneLayout.paintOf(of);
      this.bakeIsland(built, of, k, dfB, snB, season, look);
      // whether this frame draws the still things from images (the large island's: web/draw-sprite.js)
      DrawSprite.frame(built, k);
      // the part of the frame the view shows (web/draw-cull.js; null: all of it), the island's image only there
      const view = (this.cullView = DrawCull.view(this, LW, this.cullBuf || (this.cullBuf = new Float64Array(4))));
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (view) this.blitView(ctx, this.islandCache.img, view, k);
      else ctx.drawImage(this.islandCache.img, 0, 0);
      ctx.restore();
      // Water, falls, mist, lamp pools, vines, birds, fireflies and the rainbow (web/island-life.js).
      // (the flock only on an island that keeps birds: its critters, web/layout-build.js)
      if (env) IslandLife.drawLife(ctx, ISLAND, PG, t, env, (currentScene().critters || CritterSync.TODAY).birds);
      // The island's trees: the few by the office (holidayTrees) are the look's holiday tree while one stands
      // (tree.holiday: a small holiday's own, or 'xmas', the decorated Christmas tree); the rest are the season's,
      // baked among the props. Holiday trees are drawn in their own colours; after dark each goes through a scratch
      // canvas and takes the same night tint as the lawn (SkyRender.night: toward #0d1322 by (1 - light) x 0.6), so
      // it does not glow.
      const hv = this.look.of('tree.holiday'),
        holiday = hv !== 'none',
        trees = holidayTrees(),
        held = d => holiday && trees.has(d.x + ',' + d.y);
      const G = officeG(ctx, P, th);
      // what the shell's painter draws with this frame (web/shell-paint.js): the Built, the island's image (the rims
      // stamp it back) at k, the projects, whether the image's floor is outlined
      G.built = built;
      G.bake = this.islandCache.img;
      G.k = k;
      G.lined = !!this.islandCache.th.stroke;
      G.depts = this.depts;
      // the projects working in each work zone this frame
      G.own = this.colOwners();
      G.t = t;
      G.df = df;
      G.look = this.look;
      G.cold = isCold(snow, df, env);
      this.drawPrints(G, this.printNow || 0);
      // The floor and what lies flat on it; then what stands up, in the draw graph's order (web/office-draw-walk.js):
      // the walls a strip at a time, the island's sprites, the office's items, the people, dogs, bears and critters.
      // The loops below push the frame's entries (and draw what lies flat at once, as the restroom's floors).
      const items = this.walkBegin(
        G,
        this.islandCache.props,
        hv,
        held,
        Paint.painter('tree.holiday', hv),
        treeDusk(dfB),
      );
      this.shellFlat(G);
      this.deskItems(G, items);
      this.pantryItems(G, items);
      const smokeAt = items.length;
      this.smokingItems(G, items, snow);
      this.doghouseItems(G, items, snow, dfB, snB);
      this.fateItems(G, items);
      this.arriveItems(G, items);
      this.xmasItems(G, items);
      const wcAt = items.length;
      this.restroomItems(G, items, snow);
      this.dressItems(G, items);
      this.critterItems(G, items, dfB);
      this.bearItems(G, items, dfB);
      this.idleXmasItems(G, items);
      this.drawFlatItems(items);
      this.drawWalk(G, items, smokeAt, wcAt, dfB, snB);
      // The season's petals, leaves or snow drift down over everything on the island.
      if (env) IslandSeasonLife.drawFall(ctx, ISLAND, PG, t, env, view);
      // A storm darkens the island and office; source-atop only tints what is already drawn, never the sky behind.
      if (env && env.fx.storm > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = 'rgba(10,15,30,' + 0.18 * env.fx.storm + ')';
        ctx.fillRect(0, 0, LW, LH);
        ctx.restore();
      }
    }
  },
);
