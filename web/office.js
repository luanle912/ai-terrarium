import { tr } from './i18n.js';
import { SeasonLogic } from './season-logic.js';
import { SkyLogic } from './sky-logic.js';
import { CameraLogic } from './camera-logic.js';
import { DogLogic } from './dog-logic.js';
import { EventCritters } from './event-critters.js';
import { WorldLogic } from './world-logic.js';
import { WallpaperLogic } from './wallpaper-logic.js';
import { EventLogic } from './event-logic.js';
import { EventLandmark } from './event-landmark.js';
import { Moment } from './moment.js';
import { Theme } from './theme.js';
import { LookChange } from './look-change.js';
import { SettingsSync } from './settings-sync.js';
import { SceneLayout } from './scene-layout.js';
import { LayoutSync } from './layout-sync.js';
import {
  adopt,
  DOG_PLACES,
  EVENT_LAND,
  LH,
  LW,
  REAL_WEATHER_EVERY_MS,
  THEMES,
  WEATHER_LABEL,
  currentScene,
  dayFactor,
  lerpTheme,
} from './office-scene.js';
// ClaudeOffice, the page component. Its methods are spread over the office-*.js files; each adds its own with
// mixin(ClaudeOffice, class{ ... }), which copies them onto the prototype exactly as if they were written here.
export function mixin(target, src) {
  for (const k of Object.getOwnPropertyNames(src.prototype))
    if (k !== 'constructor')
      Object.defineProperty(target.prototype, k, Object.getOwnPropertyDescriptor(src.prototype, k));
}
// A frame that threw (the render loop below): warns when the message is new, or the same one was last told a minute or
// more ago; returns what to remember ({ msg, at }: the message last told and when).
export const FRAME_WARN_MS = 60000;
export function frameWarn(was, e, now, warn = console.warn) {
  const msg = String((e && e.message) || e);
  if (was && was.msg === msg && now - was.at < FRAME_WARN_MS) return was;
  warn('terrarium: a frame failed', e);
  return { msg, at: now };
}
// The daylight (dayFactor), or the builder's Day / Night (edit.view.light, web/edit-ui.js) while building only.
function dayNow(host, date) {
  const l = host.building && host.edit ? host.edit.view.light : 'auto';
  return l === 'day' ? 1 : l === 'night' ? 0 : dayFactor(date);
}

export class ClaudeOffice extends React.Component {
  constructor(props) {
    super(props);
    const params = new URLSearchParams(location.search);
    // ?wallpaper=1: only the scene, edge to edge, for the LiveWallpaper app (wallpaper/; office-render.js).
    this.wallpaper = WallpaperLogic.fromSearch(location.search);
    // Over https the page never reads ?server=: a crafted link must not point a hosted page at another host.
    const secure = location.protocol === 'https:';
    const srv = params.get('server') || location.host || 'localhost:4317';
    const ep = secure
      ? location.origin + '/events'
      : srv.includes('/events')
        ? srv
        : (srv.startsWith('http') ? srv : 'http://' + srv) + '/events';
    // Reading localStorage itself can throw (blocked site data), so the storage handle is fetched defensively too.
    try {
      this.storage = window.localStorage;
    } catch (e) {
      this.storage = null;
    }
    const ws = SkyLogic.loadWeatherSettings(this.storage);
    this.state = {
      sel: null,
      paused: false,
      tick: 0,
      live: 'off',
      dataSource: 'live',
      endpoint: ep,
      agentCount: 6,
      speed: 1,
      bubbleMode: this.loadBubbleMode(),
      autoApprove: false,
      showSettings: false,
      weatherMode: ws.mode,
      city: ws.city,
      cityDraft: ws.city,
      arriveChoice: 'random',
      realStatus: { state: 'idle', text: '' },
    };
    this.dogWorld = { ...DOG_PLACES, agents: [], hour: 12, snow: 0, calm: false, now: 0, rand: Math.random };
    this.dogs = DogLogic.create(this.dogWorld);
    this.dogSprites = new Map();
    this.agents = [];
    this.seq = 0;
    this.bubbleEls = {};
    this.usedLooks = 0;
    this.last = 0;
    this.seasonChoice = SeasonLogic.loadSeasonChoice(this.storage);
    this.seasonPreview = null;
    this.eventChoice = EventLogic.loadChoice(this.storage);
    this.eventPreview = null;
    this.sync = SettingsSync.create(this.storage); // when the choices were made, what was sent (settings-sync.js)
    this.goneSids = new Map();
    this.depts = new Map();
    // The scene canvas: its size is draw()'s (LW x LH at k), set here once as it mounts and never by React, whose
    // re-render after a new frame (another island size) would otherwise wipe the canvas drawn at k.
    this.setCanvas = el => {
      this.canvas = el;
      if (el) (el.width = LW), (el.height = LH);
    };
    this.setStage = el => {
      this.stageEl = el;
    };
    // The stage clips the scene (overflow hidden) but the browser can still scroll it, e.g. to bring a focused control
    // into view; it would slide the island and leave a band of bare page under the sky. The stage never scrolls.
    this.onStageScroll = () => {
      const st = this.stageEl;
      if (st && (st.scrollTop || st.scrollLeft)) st.scrollTop = st.scrollLeft = 0;
    };
    this.setBack = el => {
      this.backCanvas = el;
    };
    this.setFront = el => {
      this.frontCanvas = el;
    };
    // a wrapper mounted again (back from the world view) takes the camera the user left (it is not sent home)
    this.setWrap = el => {
      this.wrapEl = el;
      const c = this.cam;
      if (el && c && (c.z !== 1 || c.tx || c.ty)) this.camApply(el, c);
    };
    // Weather: this.wx is the SkyLogic transition state; snow (lawn cover) and flash (lightning) are 0..1.
    this.wx = {
      ...SkyLogic.initialWeather('clear', Date.now()),
      nextAt: Date.now() + SkyLogic.changeDelayMs(Math.random()),
    };
    this.snow = 0;
    this.snowShown = 0;
    this.flash = 0;
    this.flashStart = 0;
    this.flashMs = 0;
    this.nextFlashAt = 0;
    this.preview = null;
    this.lastSky = Date.now();
    this.computeMoment(); // render() reads it before the first frame
    this.reducedMq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    // Phones (narrow, or a phone on its side) get a compact header: one row of controls plus one sideways-scrolling
    // strip, so the island keeps the height. render() runs every 300 ms (uiTimer), so it simply reads the query each
    // time.
    this.narrowMq = window.matchMedia ? window.matchMedia('(max-width: 640px), (max-height: 520px)') : null;
    // a touch screen (GĐ4a Q10): Select many, the tools named (web/edit-panel.js); any touch screen, a touch laptop's
    // too (GĐ5 Q14): the panel's buttons a finger's size (web/styles.css, the folded strip's width)
    this.coarseMq = window.matchMedia ? window.matchMedia('(pointer: coarse)') : null;
    this.anyCoarseMq = window.matchMedia ? window.matchMedia('(any-pointer: coarse)') : null;
    // Camera: drag pans, wheel/trackpad pinch zooms about the cursor, two fingers pinch-zoom (CameraLogic). kZoom is
    // the zoom the canvas resolution follows; it catches up 150 ms after the last wheel tick so the island bitmap is
    // not re-baked on every tick.
    this.cam = { z: 1, tx: 0, ty: 0 };
    this.kZoom = 1;
    this.drag = null;
    this.dragged = false;
    this.onClick = e => {
      if (this.dragged) {
        this.dragged = false;
        return;
      }
      const a = this.hit(e);
      this.setState({ sel: a ? a.id : null });
    };
    this.onMove = e => {
      if (this.drag) return;
      const a = this.hit(e);
      e.currentTarget.style.cursor = a ? 'pointer' : 'grab';
      this.hoverId = a ? a.id : null;
    };
    this.onLeave = () => {
      this.hoverId = null;
    };
    this.bubbleMem = new Map();
    // Only the island and the open sky react; panels, buttons and the settings form keep their own wheel and clicks.
    this.onScene = e =>
      e.target === this.stageEl || e.target === this.backCanvas || (this.wrapEl && this.wrapEl.contains(e.target));
    this.onWheel = e => {
      if (!this.onScene(e) || !e.deltaY) return;
      e.preventDefault();
      const r = this.stageEl.getBoundingClientRect(),
        b = this.camBox();
      if (!b) return;
      this.setCam(CameraLogic.zoomAt(this.cam, e.clientX - r.left, e.clientY - r.top, CameraLogic.wheelFactor(e), b));
    };
    // Every pointer down on the scene is tracked (stage px). With a second finger down the one-finger drag stops and
    // the view follows CameraLogic.pinch until a finger lifts; the finger left behind does nothing until a new touch.
    this.pts = new Map();
    this.pinchAt = null;
    // (into out when given: a finger's move updates its own point, so a move makes nothing)
    this.stagePt = (e, out = [0, 0]) => {
      const r = this.stageEl.getBoundingClientRect();
      out[0] = e.clientX - r.left;
      out[1] = e.clientY - r.top;
      return out;
    };
    // the moves' records: the camera box, two views taken in turn (setCam keeps the one it is given)
    this.dragRec = {
      box: {},
      cams: [
        { z: 1, tx: 0, ty: 0 },
        { z: 1, tx: 0, ty: 0 },
      ],
      turn: 0,
    };
    this.dragCam = cam => {
      const R = this.dragRec;
      if (cam.z === this.cam.z && cam.tx === this.cam.tx && cam.ty === this.cam.ty) return;
      R.turn ^= 1;
      this.setCam(cam);
    };
    this.onDown = e => {
      if (e.button !== 0 || !this.onScene(e)) return;
      this.dragged = false;
      if (e.isPrimary) this.pts.clear();
      this.pts.set(e.pointerId, this.stagePt(e));
      if (this.pts.size === 2) {
        const ids = [...this.pts.keys()];
        // (copies: the fingers' points are updated in place as they move)
        const c = this.cam;
        this.pinchAt = {
          cam: { z: c.z, tx: c.tx, ty: c.ty },
          ids,
          a: [...this.pts.get(ids[0])],
          b: [...this.pts.get(ids[1])],
        };
        this.drag = null;
        for (const id of ids)
          try {
            this.stageEl.setPointerCapture(id);
          } catch (_) {}
        return;
      }
      if (this.pts.size > 2) return;
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, z: 1, tx: this.cam.tx, ty: this.cam.ty, on: false };
    };
    // A move makes nothing: the finger's point updated in place, the view into the record's turn (dragCam)
    this.onDrag = e => {
      const q = this.pts.get(e.pointerId),
        R = this.dragRec;
      if (q) this.stagePt(e, q);
      const p = this.pinchAt;
      if (p) {
        if (p.ids[0] !== e.pointerId && p.ids[1] !== e.pointerId) return;
        const b = this.camBox(R.box);
        if (!b) return;
        this.dragged = true;
        const A = this.pts.get(p.ids[0]),
          B = this.pts.get(p.ids[1]);
        this.dragCam(CameraLogic.pinchInto(p.cam, p.a, p.b, A, B, b, R.cams[R.turn]));
        return;
      }
      const d = this.drag;
      if (!d || e.pointerId !== d.id) return;
      const dx = e.clientX - d.x,
        dy = e.clientY - d.y;
      if (!d.on) {
        if (!CameraLogic.isDrag(dx, dy)) return;
        d.on = true;
        try {
          this.stageEl.setPointerCapture(d.id);
        } catch (_) {}
        this.setDragCursor('grabbing');
      }
      const b = this.camBox(R.box),
        k = CameraLogic.DRAG_SPEED;
      d.z = this.cam.z; // (the zoom now, the place where the drag began)
      if (b) this.dragCam(CameraLogic.panInto(d, dx * k, dy * k, b, R.cams[R.turn]));
    };
    this.onUp = e => {
      this.pts.delete(e.pointerId);
      const p = this.pinchAt;
      if (p && p.ids.includes(e.pointerId)) {
        this.pinchAt = null;
        setTimeout(() => {
          this.dragged = false;
        }, 0);
        return;
      }
      const d = this.drag;
      if (!d || e.pointerId !== d.id) return;
      this.drag = null;
      if (d.on) {
        this.dragged = true;
        setTimeout(() => {
          this.dragged = false;
        }, 0);
        this.setDragCursor('grab');
      }
    };
    this.setDragCursor = c => {
      for (const el of [this.canvas, this.backCanvas]) if (el) el.style.cursor = c;
    };
  }

  componentDidMount() {
    this.boot();
    this.hdrWatch(); // (the header measured again once the web fonts land: FW4 fix M6)
    const st = this.stageEl;
    if (st) {
      st.addEventListener('wheel', this.onWheel, { passive: false });
      st.addEventListener('pointerdown', this.onDown);
      st.addEventListener('pointermove', this.onDrag);
      st.addEventListener('pointerup', this.onUp);
      st.addEventListener('pointercancel', this.onUp);
      st.addEventListener('scroll', this.onStageScroll);
      this.stageGestures(true); // (iPad Safari: a pinch zooms the island, not the page: web/office-touch.js)
      // A resized window changes the fitted layout; pull the view back inside the new limits, and repaint the sky at
      // the new size before the browser shows it (no stretched or short sky for a frame).
      if (window.ResizeObserver) {
        this.ro = new ResizeObserver(() => {
          const b = this.camBox();
          if (b) this.setCam(CameraLogic.clamp(this.cam, b));
          this.drawSky(performance.now() / 1000);
          this.buildResize(); // (the header and the builder's panel measured again for the new width: GĐ5 FW4)
        });
        this.ro.observe(st);
      }
    }
    this.simTimer = setInterval(() => this.simTick(), 250);
    // In world mode a wall-clock jump between two ticks (WAKE_JUMP_MS) means the machine slept: reconnect at once.
    this.uiTimer = setInterval(() => {
      const wall = Date.now();
      if (this.world && this.tickWall && wall - this.tickWall > WorldLogic.WAKE_JUMP_MS)
        this.relink({
          type: 'wake',
          visible: document.visibilityState === 'visible',
          quietMs: wall - (this.world.lastEventWall || 0),
        });
      this.tickWall = wall;
      // Hidden tab: no render and no setState; only finished sub-agents still leave on time.
      if (document.visibilityState === 'hidden') {
        if (!this.building) this.doneSweep(wall);
        if (this.world) for (const sc of this.world.scenes.values()) sc.doneSweep(wall);
        return;
      }
      if (performance.now() - (this.lastFrame || 0) > 200) this.frame(performance.now());
      this.setState(s => ({ tick: s.tick + 1 }));
    }, 300);
    // Back from hidden: one frame and one render at once.
    this.onShown = () => {
      if (document.visibilityState !== 'visible') return;
      this.frame(performance.now());
      this.setState(s => ({ tick: s.tick + 1 }));
    };
    document.addEventListener('visibilitychange', this.onShown);
    this.last = performance.now();
    setTimeout(() => this.frame(performance.now()), 0);
    // As a wallpaper only every WallpaperLogic.FPS-th of a second is drawn (wallpaper-logic.js).
    // A frame that throws never stops the loop (a later frame may well draw); it is told when its message is new and
    // again at most once a minute while the same message repeats (frameFailed: the last told, and when).
    const loop = t => {
      if (!this.wallpaper || WallpaperLogic.frameDue(t, this.wallFrameAt)) {
        this.wallFrameAt = t;
        this.lastFrame = performance.now();
        try {
          this.frame(t);
        } catch (e) {
          this.frameFailed = frameWarn(this.frameFailed, e, Date.now());
        }
      }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
    const params = new URLSearchParams(location.search);
    window.__sky = {
      preview: type => this.previewWeather(type),
      state: () => ({
        to: this.wx.to,
        fx: SkyLogic.weatherFx(this.wx, Date.now()),
        snow: this.snow,
        snowShown: this.snowShown,
        flash: this.flash,
      }),
    };
    window.__dogs = { dogs: this.dogs, world: this.dogWorld };
    window.__critters = () => ({ list: this.critters, world: this.critterWorld });
    // Santa's sleigh sets off now (while the event is on), for checking the flight
    window.__sleigh = () => this.critterWorld && EventCritters.flyNow(this.critterWorld);
    window.__office = this; // for tools/shot.mjs --eval: switch to simulated agents, pose someone
    // the server's layout, followed from the snapshots (fromServer); ?debug adds __office.useLayout(doc)
    // (a draft of this tab's, after a reload: the builder opens again, web/office-build.js; a duplicated tab gets an id
    // of its own: the channel)
    const onDraft = d => this.buildResume(d),
      onNotice = n => this.buildSay && this.buildSay('layout.notice.' + n);
    // (FW3 M6, cache: the last document, built at once on a reload; none: the sky alone until the first answer)
    const sync = { adopt, debug: params.has('debug'), onDraft, onNotice, channel: window.BroadcastChannel };
    this.syncOpts = sync; // (own mode starts it again with the hub's transport: web/own-boot.js)
    LayoutSync.start(this, { ...sync, cache: this.storage });
    LayoutSync.boot(this);
    // the first person on the floor drops from the EXIT door, as if they had just gone out (for checking the fall)
    window.__fall = () => this.agents[0] && this.startFall(this.agents[0], performance.now() / 1000);
    // the first person on the floor leaves by the named fate (web/fate-logic.js), for checking the scenes
    // (jump: they are there at once). Returns where it happens, in tiles.
    window.__fate = (kind, i = 0, jump = false) => {
      const a = this.agents[i];
      if (!a) return null;
      this.forceFate = kind;
      this.leave(a);
      this.forceFate = null;
      if (jump && a.fateGoal) {
        [a.x, a.y] = a.fateGoal.pt;
        a.gone = a.fated = true;
      }
      return a.fateGoal ? a.fateGoal.pt : null;
    };
    if (this.state.weatherMode === 'real') this.refreshReal();
    this.realTimer = setInterval(() => {
      if (this.state.weatherMode === 'real') this.refreshReal();
    }, REAL_WEATHER_EVERY_MS);
  }
  componentWillUnmount() {
    const st = this.stageEl;
    if (st) {
      st.removeEventListener('wheel', this.onWheel);
      st.removeEventListener('pointerdown', this.onDown);
      st.removeEventListener('pointermove', this.onDrag);
      st.removeEventListener('pointerup', this.onUp);
      st.removeEventListener('pointercancel', this.onUp);
      st.removeEventListener('scroll', this.onStageScroll);
      this.stageGestures(false);
    }
    this.hdrUnwatch(); // (the stage's observer, the header's fonts listener and row observer: FW4 re-review R3)
    clearTimeout(this.kTimer);
    clearInterval(this.simTimer);
    clearInterval(this.uiTimer);
    clearInterval(this.realTimer);
    clearTimeout(this.layoutSync && this.layoutSync.holdTimer); // (FW3 M6: the first layout's wait)
    cancelAnimationFrame(this.raf);
    this.es && this.es.close();
    clearTimeout(this.own && this.own.timer); // (own mode's planned reconnect: web/own-boot.js)
    clearInterval(this.previewTimer);
    clearTimeout(this.joinTimer);
    clearTimeout(this.armTimer);
    clearTimeout(this.wcTimer);
    this.world && this.world.es && this.world.es.close();
    if (this.onWorldKey) window.removeEventListener('keydown', this.onWorldKey);
    if (this.world) this.stopWorld(this.world);
    if (this.onWorldVisible) document.removeEventListener('visibilitychange', this.onWorldVisible);
    if (this.onShown) document.removeEventListener('visibilitychange', this.onShown);
    if (this.onPreviewVis) document.removeEventListener('visibilitychange', this.onPreviewVis);
    if (this.onWorldOnline) window.removeEventListener('online', this.onWorldOnline);
    if (this.onWorldStorage) window.removeEventListener('storage', this.onWorldStorage);
    if (this.building) this.buildStop();
  }
  // ---- weather settings ----
  // `fromServer`: adopting what another page chose (adoptSettings), so it is not posted back.
  setWeather(patch, fromServer) {
    this.setState(patch, () => {
      SkyLogic.saveWeatherSettings(this.storage, { mode: this.state.weatherMode, city: this.state.city });
      if (!fromServer) this.pushSettings(true);
      if (this.state.weatherMode === 'real' && (patch.weatherMode === 'real' || 'city' in patch)) this.refreshReal();
      if (this.state.weatherMode !== 'real') this.setState({ realStatus: { state: 'idle', text: '' } });
    });
  }
  // The local server keeps one weather and event choice for all its pages (lib/page-settings.js) and sends it in
  // every snapshot, so the wallpaper app's web view, which has its own storage and no settings panel, follows what was
  // chosen here. The newest choice wins, and a server that has none yet gets this page's own (SettingsSync.receive).
  adoptSettings(ps) {
    SettingsSync.receive(this, ps);
  }
  // A snapshot of the local server (from its /events stream at `url`): the shared choices (adoptSettings), posted back
  // to the same server, and the layout's revision, whose new document the page fetches and adopts (LayoutSync).
  fromServer(snap, url) {
    const at = p => new URL(p, new URL(url, location.href)).href;
    if ('pageSettings' in snap) {
      this.settingsUrl = at('/api/settings');
      this.adoptSettings(snap.pageSettings);
    }
    LayoutSync.receive(this, snap, at('/api/layout'));
  }
  // The moment (web/moment.js) and its look (web/theme.js), worked out once a frame, paused or not, before anything
  // moves or is drawn: the choices and previews in Settings, the daylight and the snow on the lawn. Every scene reads
  // these two, the islands of the world view included (IslandScene asks its host), so nothing keeps its own clock.
  computeMoment(date = new Date()) {
    this.moment = Moment.at({
      date,
      now: date.getTime(),
      seasonChoice: this.seasonChoice,
      seasonPreview: this.seasonPreview,
      eventChoice: this.eventChoice,
      eventPreview: this.eventPreview,
      df: dayNow(this, date),
      snow: this.snowShown || 0,
    });
    this.look = Theme.resolve(this.moment);
    return this.moment;
  }
  // The moment's event ({ key, since }, EventLogic.active's), one object while it stays the same, and its shown season:
  // inputs of the scene's build, the season when a piece asks for it (SceneLayout.occasions: winter, the snowmen, R6).
  // When one changes, or a scene without them is adopted, the scene is built again (the big tree's cells, the
  // cathedral's ground, the pieces shown) and adopted, never rewritten in place; each scene of the world view asks too.
  // Dogs on the cathedral's ground are sent off. Asked every frame: with nothing changed it returns at once.
  eventNow() {
    const e = this.moment && this.moment.event,
      season = this.moment ? this.moment.season : null;
    if (e === this.evE && season === this.evSeason && currentScene() === this.evScene) return this.evNow;
    const k = e ? e.key + '@' + e.since : '',
      fresh = this.evK !== k;
    if (fresh) {
      this.evK = k;
      this.evNow = e;
    }
    const next = SceneLayout.sceneFor(currentScene(), SceneLayout.occasions(e ? e.key : null, season));
    if (next) adopt(next);
    // (off the scene's church only: none on the user's own island without one, EventLandmark.offOf)
    if (e && (fresh || next))
      EventLandmark.shoo(
        EVENT_LAND,
        this.dogs || [],
        EventLandmark.offOf(EVENT_LAND, SceneLayout.ownOf(currentScene())),
      );
    (this.evE = e), (this.evSeason = season);
    this.evScene = currentScene();
    return this.evNow;
  }
  setEventChoice(choice, fromServer) {
    if (!EventLogic.CHOICES.includes(choice)) return;
    this.eventChoice = choice;
    EventLogic.saveChoice(this.storage, choice);
    this.computeMoment();
    this.setState({ eventChoice: choice });
    if (!fromServer) this.pushSettings(true);
  }
  // Sends the choices to the local server from any data source (SettingsSync.share); `changed` when made just now.
  pushSettings(changed) {
    return SettingsSync.share(this, { touch: !!changed });
  }
  async refreshReal() {
    const city = this.state.city,
      seq = (this.realSeq = (this.realSeq || 0) + 1);
    this.setState({ realStatus: { state: 'loading', text: tr('weather.status.loading') } });
    const r = await SkyLogic.fetchRealWeather(city, url => fetch(url));
    if (seq !== this.realSeq || this.state.weatherMode !== 'real') return; // a newer request or a mode change won
    if (r.ok) {
      if (this.preview)
        this.preview = { ...this.preview, back: r.type }; // the real weather takes over when the preview ends
      else if (this.wx.to !== r.type)
        this.wx = SkyLogic.startTransition(this.wx, r.type, Date.now(), SkyLogic.transitionMs(Math.random()));
      this.setState({
        realStatus: {
          state: 'ok',
          text: tr('weather.status.following', { place: r.place, weather: WEATHER_LABEL[r.type] }),
        },
      });
    } else this.setState({ realStatus: { state: 'error', text: tr('weather.status.fallback', { reason: r.reason }) } });
  }
  // Called every frame: Random steps its schedule, Off settles on clear, Real follows refreshReal (or Random while it
  // fails).
  stepWeather(now) {
    const mode = this.state.weatherMode;
    if (mode === 'random' || (mode === 'real' && this.state.realStatus.state === 'error'))
      this.wx = SkyLogic.stepRandom(this.wx, now, new Date(now).getMonth(), Math.random);
    else if (mode === 'off' && this.wx.to !== 'clear')
      this.wx = SkyLogic.startTransition(this.wx, 'clear', now, SkyLogic.transitionMs(Math.random()));
  }
  componentDidUpdate(_, ps) {
    // the builder's panel measured once rendered at a new scale or fold (web/office-build-ui.js; never per frame)
    if (this.buildMeasureDue) this.buildMeasure();
    if (this.buildFocusDue) this.buildFocusIn(); // (Build just entered: the focus into its panel, B13)
    if (this.hdrMeasureDue) this.hdrMeasure(); // (the header's chips row, its overflow: FW4 fix M6)
    if (ps.dataSource !== this.state.dataSource || ps.endpoint !== this.state.endpoint) {
      this.startSource();
      return;
    }
    if (!this.isLive && ps.agentCount !== this.state.agentCount) {
      const n = this.state.agentCount,
        live = this.agents.filter(a => !a.leaving && !a.parent);
      for (let i = live.length; i < n; i++) this.addAgent({});
      live.slice(n).forEach(a => this.leave(a));
    }
  }
  get isLive() {
    return this.state.dataSource === 'live';
  }
  get speed() {
    return this.state.speed || 1;
  }
  // The small holiday whose trees stand by the office (a key of SeasonTree.SEASONS), or 'default' for none.
  get season() {
    return this.moment.holiday || 'default';
  }
  // The season the island shows (web/moment.js): a one-minute preview, else the choice in Settings, else the date;
  // the Christmas event brings winter with it.
  seasonNow() {
    return this.moment.season;
  }
  get treeOn() {
    return this.season !== 'default';
  }
  get theme() {
    const f = dayNow(this);
    if (f <= 0) return Object.assign({ _day: 0 }, THEMES.night);
    if (f >= 1) return Object.assign({ _day: 1 }, THEMES.day);
    return lerpTheme(f);
  }

  frame(ts) {
    if (this.world) return this.worldFrame(ts);
    const dt = Math.min(0.05, (ts - this.last) / 1000);
    this.last = ts;
    this.computeMoment();
    // waiting for the first layout (FW3 M6, LayoutSync.boot): the sky alone, no island, nobody moved
    if (this.layoutSync && this.layoutSync.held) {
      this.env = this.envNow();
      return void this.drawSky(ts / 1000);
    }
    if (this.look !== this.lastLook) this.seeLook(); // a new Look: everything follows now, paused or not
    // building (web/office-build.js): the island stands still as when paused, the user's pause left alone
    if (!this.state.paused && !this.building) {
      for (let i = 0, L = this.agents, n = L.length; i < n; i++) if (i in L) this.updateAgent(L[i], dt);
      this.stepDogs(dt);
      this.stepCritters(dt);
      this.stepBears(dt);
      this.stepProps(dt);
      if (this.agents.some(a => a.gone)) {
        const goneA = this.agents.filter(a => a.gone);
        goneA.forEach(a => this.goneSids.set(a.sid, a.leftWhy || 'missing'));
        // out of a door (or off the dock): they drop straight down from it (web/office-draw-fall.js)
        // or some other way, where they stand (web/office-draw-fate.js)
        goneA.forEach(a => (a.exited ? this.startFall(a, ts / 1000, a.exitAt) : a.fated && this.startFate(a)));
        const goneIds = goneA.map(a => a.id);
        this.agents = this.agents.filter(a => !a.gone);
        if (goneIds.includes(this.state.sel)) this.setState({ sel: null });
      }
    }
    if (!this.building) this.doneSweep(Date.now());
    this.env = this.envNow();
    if (this.building) this.buildSlide(); // dragging at the view's edge slides it (web/office-build-pan.js)
    this.draw(ts / 1000);
    this.drawSky(ts / 1000);
    this.placeBubbles(); // at their heads, apart (web/office-bubbles.js)
  }
  // Preview buttons show a weather within 3 s for a minute, then the mode's own weather returns
  // (a snow preview shows a white lawn only while it lasts, see SkyLogic.stepSnow).
  previewWeather(type) {
    if (!SkyLogic.FX[type]) return;
    const r = SkyLogic.startPreview(this.wx, this.preview, type, Date.now());
    this.wx = r.wx;
    this.preview = r.preview;
  }
  // Everything the sky, the island and the office need to agree on for this frame.
  envNow() {
    const now = Date.now(),
      d = new Date(),
      dtMs = Math.min(5000, now - this.lastSky);
    this.lastSky = now;
    if (this.preview) {
      const r = SkyLogic.stepPreview(this.wx, this.preview, now);
      this.wx = r.wx;
      this.preview = r.preview;
    } else this.stepWeather(now);
    // An event's look may force its weather (Christmas: it snows), unless the weather is switched off in Settings.
    // eventNow keeps the event's blocked cells in step with the moment.
    this.eventNow();
    const reduced = !!(this.reducedMq && this.reducedMq.matches),
      fx = EventLogic.weather(SkyLogic.weatherFx(this.wx, now), this.state.weatherMode === 'off' ? null : this.look),
      df = dayNow(this);
    // Winter keeps at least its own snow on the lawn, the roofs and the mountain whatever the weather. The snow an
    // event brought melts within seconds once it ends, unless it is snowing (meltUntil, web/office-look.js).
    const season = this.seasonNow();
    {
      const sn = SkyLogic.stepSnow(this.snow, fx, this.preview, dtMs),
        melt = this.meltUntil > now && !(fx.snow > 0);
      this.snow = melt ? LookChange.melt(sn.cover, this.meltUntil - now, dtMs) : sn.cover;
      this.snowShown = Math.max(sn.shown === sn.cover ? this.snow : sn.shown, SeasonLogic.look(season).minSnow);
    }
    if (fx.storm > 0.5 && !reduced) {
      if (now >= this.nextFlashAt) {
        this.flashStart = now;
        this.flashMs = SkyLogic.lightningFlashMs(Math.random());
        this.nextFlashAt = now + SkyLogic.lightningDelayMs(Math.random());
      }
    } else this.nextFlashAt = now + 2000;
    this.flash = reduced ? 0 : SkyLogic.flashLevel(now, this.flashStart || 0, this.flashMs || 0);
    const hour = d.getHours() + d.getMinutes() / 60;
    return {
      df,
      hour,
      fx,
      reduced,
      frozen: SeasonLogic.look(season).frozen,
      flash: this.flash,
      col: SkyLogic.skyColors(df, hour, fx),
      season,
      // the look (web/theme.js) the sky's far islands wear
      look: this.look,
    };
  }
}
