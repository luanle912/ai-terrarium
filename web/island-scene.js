// One island of the world view (several islands in one sky). Its simulation and drawing are the component's own
// methods, borrowed rather than copied, so every island in the world looks and moves exactly like the local page.
// What belongs to one island lives here; the sky, light, speed and selection come from the host component.
import './office-agents.js';
import './office-draw.js';
import './office-draw-furniture.js';
import './office-draw-restroom.js';
import './office-draw-smoking.js';
import './office-draw-doghouse.js';
import './office-draw-fate.js';
import './office-draw-fate-more.js';
import './office-draw-fate-xmas.js';
import './office-draw-winter.js';
import './office-draw-xmas.js';
import './office-draw-festive.js';
import './office-draw-cathedral.js';
import './office-draw-critters.js';
import './office-draw-idle-xmas.js';
import './office-draw-teleport.js';
import './office-draw-people.js';
import './office-render.js';
import { DogLogic } from './dog-logic.js';
import { DOG_PLACES, currentScene } from './office-scene.js';
import { SceneLayout } from './scene-layout.js';
import { ClaudeOffice } from './office.js';
export const SCENE_METHODS = [
  'syncLive',
  'addAgent',
  'dept',
  'colOwners',
  'freeDeskFor',
  'nearDeskFor',
  'subSeat',
  'deskIx',
  'deskOf',
  'entryFor',
  'exitFor',
  'freeDesk',
  'log',
  'byId',
  'leave',
  'pickFate',
  'doneSweep',
  'goalFor',
  'subGoal',
  'visitGoal',
  'idleGoal',
  'idlePick',
  'standGoal',
  'standLeave',
  'standTable',
  'standSet',
  'standFree',
  'standPick',
  'standPickGroup',
  'standNearest',
  'standSpill',
  'standUnspill',
  'fateVia',
  'viaPath',
  'updateAgent',
  'walkAlong',
  'pathTo',
  'draw',
  'followFrame',
  'bakeIsland',
  'rebakeIsland',
  // (the view's culling: an island of the world view has no camera, so no view, nothing culled; web/draw-cull.js)
  'blitView',
  'cullFrame',
  'walkSees',
  'viewCells',
  'shellBuilt',
  'shellStrip',
  'shellFlat',
  'walkBegin',
  'walkMake',
  'drawFlatItems',
  'drawWalk',
  'walkPut',
  'walkSlot',
  'walkHost',
  'walkNode',
  'walkPiece',
  'walkEntry',
  'walkWith',
  'walkStamp',
  'walkActor',
  'drawZzz',
  'drawEventTree',
  'drawSeg',
  'drawPlanter',
  'pantryItems',
  'deskItems',
  'drawDesk',
  'actArms',
  'drawPerson',
  'drawFigure',
  'standsAtWork',
  'drawStander',
  'standMark',
  'drawRod',
  'drawSleeper',
  'headPos',
  'hit',
  'smokingItems',
  'drawKennel',
  'doghouseItems',
  'doghouseSleeper',
  'doghouseZs',
  'doghouseShingles',
  'doghouseBowl',
  'doghouseBone',
  'doghouseLantern',
  'fateCtx',
  'startFate',
  'fateItems',
  // (GĐ5 Q7: the hub's islands keep the door, arriveStyle 'door': no scene starts; the frame's loop is borrowed)
  'arriveStyle',
  'arriveStart',
  'arriveStep',
  'arriveLive',
  'arriveItems',
  'drawArrive',
  'tpItems',
  'tpPerson',
  'tpPlan',
  'xmasItems',
  'cathedralItems',
  'xmasTree',
  'xmasTreeLights',
  'xmasWallLights',
  'dressWalls',
  'dressItems',
  'xmasString',
  'drawPrints',
  'stepPrints',
  'restroomItems',
  'restroomPaint',
  'seasonNow',
  'eventNow',
  'stepDogs',
  'stepCritters',
  'idleCtx',
  'xmasArms',
  'idleXmasItems',
  'drawSnowball',
  'drawRolled',
  'drawTrail',
  'critterItems',
  'critterSprite',
  'drawCritter',
  'drawPile',
  'stepBears',
  'seePlaces',
  'critterScene',
  'syncCritters',
  'syncBears',
  'stepBearFades',
  'rehomeBears',
  'syncDogs',
  'syncHomes',
  'syncGround',
  'dogsStep',
  'stepFades',
  'dogGround',
  'bearItems',
  'drawBear',
  'drawIgloo',
  'dogOut',
  'stepProps',
  'dogSprite',
  'drawDog',
];
// Every island of one build bakes the same ground for a given resolution, light, snow and season, so one bake per k and
// build serves them all: keyed k + ':' + the build's rev.all (SceneLayout.revOf), so a build adopted again (the same
// rev.all) is not baked again. At most SCENE_ISLAND_MAX bakes: a new one past that lets the oldest go (Map order), so
// opening island after island never drops the one shown (GĐ6b Task 7).
export const SCENE_ISLAND_CACHE = new Map();
export const SCENE_ISLAND_MAX = 6;
// Dog sprites depend only on breed, frame and light, so all islands share one cache.
export const SCENE_DOG_SPRITES = new Map();
export class IslandScene {
  constructor(host, id) {
    this.host = host;
    this.id = id;
    this.agents = [];
    this.seq = 0;
    this.usedLooks = 0;
    this.goneSids = new Map();
    this.depts = new Map();
    this.firstSnap = true;
    this.canvas = document.createElement('canvas');
    this.k = null;
    this.lodK = 1;
    this.lod = null;
    this.drawnAt = -1e9;
    this.simAt = 0;
    this.state = { sel: null }; // the host's selected agent, when it is on this island
    this.raw = new Map(); // session id -> the session as the hub sent it (kind, tool, model for the detail panel)
    this.noUsage = true; // hubs carry no 5H / 7D usage, so the wall bars are left off
    this.dogWorld = { ...DOG_PLACES, agents: [], hour: 12, snow: 0, calm: false, now: 0, rand: Math.random };
    this.dogs = DogLogic.create(this.dogWorld);
    this.dogsOn = currentScene(); // the scene whose places dogWorld holds (layoutBuilt)
    this.dogSprites = SCENE_DOG_SPRITES;
    this.built = null;
    // an island of the world view: people come in by the door, as before GĐ5 (Q7: web/office-arrive.js arriveStyle)
    this.hubIsland = true;
  }
  get theme() {
    return this.host.frameTheme || this.host.theme;
  }
  get env() {
    return this.host.env;
  }
  get speed() {
    return this.host.speed;
  }
  get seasonChoice() {
    return this.host.seasonChoice;
  }
  get eventChoice() {
    return this.host.eventChoice;
  }
  get eventPreview() {
    return this.host.eventPreview;
  }
  get seasonPreview() {
    return this.host.seasonPreview;
  }
  get snowShown() {
    return this.host.snowShown;
  }
  // Every island shows the viewer's moment and look (ClaudeOffice#computeMoment), worked out once a frame by the host:
  // no island keeps its own, so they all turn in the same frame as the host's own island.
  get moment() {
    return this.host.moment;
  }
  get look() {
    return this.host.look;
  }
  seasonNow() {
    return this.host.moment.season;
  }
  // The bake's key, made again only when k or the scene's build changed (nothing allocated on other frames).
  bakeKey() {
    const r = SceneLayout.revOf(currentScene());
    if (this.bakeK !== this.k || this.bakeRev !== r) {
      this.bakeK = this.k;
      this.bakeRev = r;
      this.bakeAt = this.k + ':' + r;
    }
    return this.bakeAt;
  }
  get islandCache() {
    return SCENE_ISLAND_CACHE.get(this.bakeKey());
  }
  set islandCache(v) {
    const key = this.bakeKey();
    if (SCENE_ISLAND_CACHE.size >= SCENE_ISLAND_MAX && !SCENE_ISLAND_CACHE.has(key))
      SCENE_ISLAND_CACHE.delete(SCENE_ISLAND_CACHE.keys().next().value);
    SCENE_ISLAND_CACHE.set(key, v);
  }
  renderK() {
    return this.lodK;
  } // canvas px per scene px, chosen by the world view from the island's level of detail
  // an island of the world view keeps no camera of its own (the host's moves the whole view); followFrame never reaches
  // this (no wrapper), it is here for the borrowed methods' sake
  camHome() {}
  // The island's sessions: seated in the scene the island is drawn in (its Built's desks, when it has one: the
  // sessions are kept, so a Built that comes or goes later seats them again, takeBuilt).
  sync(sessions) {
    this.raw = new Map(sessions.map(s => [s.id, s]));
    this.sessions = sessions;
    if (this.host.worldLayouts) this.takeBuilt(this.host.worldLayouts.builtFor(this.id));
    if (this.built) SceneLayout.withBuilt(this.built, () => this.syncLive({ sessions }));
    else this.syncLive({ sessions });
  }
  // A Built (or null: the default) for this island; a change seats its people afresh on the new scene's desks (as
  // on a first frame: firstSnap), the selection dropped when it was one of them. Never per frame: only on a change.
  takeBuilt(b) {
    if (b === this.built) return;
    this.built = b;
    if (!this.sessions || !this.agents.length) return;
    this.agents = [];
    this.goneSids = new Map();
    this.firstSnap = true;
    const h_ = this.host;
    if (h_.state.selIsland === this.id && h_.state.sel != null) h_.setState({ sel: null });
    if (b) SceneLayout.withBuilt(b, () => this.syncLive({ sessions: this.sessions }));
    else this.syncLive({ sessions: this.sessions });
  }
  // An island with a Built of its own (its owner's layout: host.worldLayouts, web/world-layouts.js, asked before each
  // frame and draw) steps and draws with it (withBuilt); none (the default, or not loaded yet) with the scene the page
  // adopted, which the hub pins to the default (web/world-draw.js hubPin). The viewer's event and season are watched
  // here by their keys (strings: nothing allocated a frame), and a change has the Builts built again. The dogs' places
  // (dogWorld) are the Built's from the moment it changes (dogPlaces), not the scene the island was made on.
  layoutBuilt() {
    const wl = this.host.worldLayouts,
      m = this.host.moment;
    if (!wl) return;
    if (m) {
      const ek = m.event ? m.event.key : null;
      if (ek !== this.layoutEv || m.season !== this.layoutSeason) {
        this.layoutEv = ek;
        this.layoutSeason = m.season;
        wl.eventsChanged();
      }
    }
    this.takeBuilt(wl.builtFor(this.id));
    const L = this.built ? this.built.legacy : currentScene();
    if (L !== this.dogsOn) this.dogPlaces(L);
  }
  // The dogs' world takes scene L's places (its DOG_PLACES: lawn, walks, kennels, den); dogs not yet stepped (no
  // scene's places seen: seePlaces, web/office-draw-bears.js) are made again on them, so they start on this island's
  // own lawn rather than walking over from the default's. Once a Built change, never per frame.
  dogPlaces(L) {
    this.dogsOn = L;
    Object.assign(this.dogWorld, L.DOG_PLACES);
    if (this.placesOf === undefined) this.dogs = DogLogic.create(this.dogWorld);
  }
  frame(dt) {
    this.layoutBuilt();
    if (this.built) SceneLayout.withBuilt(this.built, () => this.step(dt));
    else this.step(dt);
  }
  draw(t) {
    if (this.host.worldLayouts) this.takeBuilt(this.host.worldLayouts.builtFor(this.id));
    if (this.built) SceneLayout.withBuilt(this.built, () => this.drawScene(t));
    else this.drawScene(t);
  }
  step(dt) {
    this.doneSweep(Date.now());
    this.agents.forEach(a => this.updateAgent(a, dt));
    this.stepDogs(dt);
    this.stepCritters(dt);
    this.stepBears(dt);
    this.stepProps(dt);
    if (this.agents.some(a => a.gone)) {
      const gone = this.agents.filter(a => a.gone);
      gone.forEach(a => this.goneSids.set(a.sid, a.leftWhy || 'missing'));
      gone.forEach(a => a.fated && this.startFate(a));
      this.agents = this.agents.filter(a => !a.gone);
      const h_ = this.host;
      if (h_.state.selIsland === this.id && gone.some(a => a.id === h_.state.sel)) h_.setState({ sel: null });
    }
  }
}
for (const m of SCENE_METHODS) if (m !== 'draw') IslandScene.prototype[m] = ClaudeOffice.prototype[m];
IslandScene.prototype.drawScene = ClaudeOffice.prototype.draw;
for (const g of ['season', 'treeOn'])
  Object.defineProperty(IslandScene.prototype, g, Object.getOwnPropertyDescriptor(ClaudeOffice.prototype, g));
