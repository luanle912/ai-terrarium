// Winter's polar bears and their igloo on the canvas (their behaviour is web/polar-bears.js, their pixels
// web/critter-sprites.js). Each bear is one drawImage a frame from the critters' sprite cache; the igloo is painted
// once per light and kept for all islands. While the bears are about, the dogs' lawn leaves out the ring round them.
// The igloo stands while the look has it (winter's); in the user's own island all year (as the church: SceneLayout's
// ownOf), so a piece put down is seen whatever the season (GĐ3 Task 15b), but the default's own igloo (wn: 1) until
// its first edit (GĐ5 Q17-B). The untouched default: as today.
import { SkyRender } from './sky-render.js';
import { DogLogic } from './dog-logic.js';
import { EventCritters } from './event-critters.js';
import { PolarBears } from './polar-bears.js';
import {
  BEARS,
  CRITTER_PLACES,
  DOG_PLACES,
  DOG_PLACES_WINTER,
  DOG_ROAM,
  OX,
  OY,
  TH,
  TW,
  currentScene,
} from './office-scene.js';
import { ClaudeOffice, mixin } from './office.js';
import { ItemPaint } from './item-paint.js';
import { SceneLayout } from './scene-layout.js';
import './office-critters-sync.js';

const NIGHT = '#0d1322',
  SNOW = ['#aebbd0', '#d3dbe7', '#eef2f8', '#fbfcfe'],
  JOINT = '#b4c1d5',
  HOLE = '#27304a',
  // the igloo's picture: base middle at (CX, CY), dome RX wide and HT tall, base ellipse RY deep; the tunnel to the
  // door sticks out toward the viewer's right, where the door cell is
  IW = 64,
  IH = 46,
  CX = 30,
  CY = 30,
  RX = 25,
  RY = 12,
  HT = 24,
  IGLOOS = [];

// One pixel of a snow dome centred (cx, cy): its shade (0 dark .. 3 light) or -1 outside, with the block joints.
function dome(px, py, cx, cy, rx, ry, ht, joints) {
  const dx = (px + 0.5 - cx) / rx,
    up = (cy - py - 0.5) / ht,
    down = (py + 0.5 - cy) / ry;
  const inside = up >= 0 ? dx * dx + up * up <= 1 : dx * dx + down * down <= 1;
  if (!inside) return -1;
  const v = Math.max(0, up),
    lit = -dx * 0.55 + v * 0.6 + 0.35,
    shade = lit > 0.75 ? 3 : lit > 0.45 ? 2 : lit > 0.15 ? 1 : 0;
  if (!joints || v <= 0) return shade;
  const course = Math.floor(v * 5),
    w = Math.sqrt(Math.max(0.05, 1 - v * v)),
    col = (dx / w) * 4 + (course % 2) * 0.5;
  const edgeV = Math.abs(v * 5 - Math.round(v * 5)) < 0.12,
    edgeH = Math.abs(col - Math.round(col)) < 0.09;
  return edgeV || edgeH ? 4 : shade;
}
function paintIgloo(dfB) {
  const cv = document.createElement('canvas'),
    dim = DogLogic.nightMix(dfB / 10),
    pal = [...SNOW, JOINT, HOLE].map(c => SkyRender.mix(c, NIGHT, dim));
  cv.width = IW;
  cv.height = IH;
  const c = cv.getContext('2d');
  c.fillStyle = 'rgba(0,0,0,0.16)';
  c.beginPath();
  c.ellipse(CX + 3, CY + 2, RX + 3, RY + 2, 0, 0, Math.PI * 2);
  c.fill();
  const tx = CX + 15,
    ty = CY + 8;
  for (let y = 0; y < IH; y++)
    for (let x = 0; x < IW; x++) {
      // the tunnel in front of the dome, then the dome behind it
      let s = dome(x, y, tx, ty, 9, 5, 10, false);
      if (s >= 0) {
        const hx = (x + 0.5 - (tx + 3)) / 3.6,
          hy = (ty + 2 - y - 0.5) / 7;
        if (hy >= 0 && hx * hx + hy * hy <= 1 && y < ty + 4) s = 5;
      } else s = dome(x, y, CX, CY, RX, RY, HT, true);
      if (s < 0) continue;
      c.fillStyle = pal[s];
      c.fillRect(x, y, 1, 1);
    }
  return cv;
}

mixin(
  ClaudeOffice,
  class {
    // The dogs' and the critters' worlds hold a copy of the scene's places (DOG_PLACES, CRITTER_PLACES, spread in when
    // each was made): copied again once the scene is a new one (web/office-scene.js adopt). Only through critterScene
    // (web/office-critters-sync.js), which then has the dogs and the bears follow the scene's animals, kennels and
    // lawn; the event's critters stay where they are unless their homes moved (EventCritters.sync). It calls nothing
    // back.
    seePlaces() {
      const of = currentScene();
      if (this.placesOf === of) return;
      this.placesOf = of;
      Object.assign(this.dogWorld, DOG_PLACES);
      if (!this.critterWorld) return;
      Object.assign(this.critterWorld, CRITTER_PLACES);
      // (the reindeer items' homes: a scene with none, the default, leaves the game to pick them)
      this.critterWorld.deer = CRITTER_PLACES.deer || null;
      // the event's critters follow now, even while building or paused (nothing steps): one whose home the new
      // places no longer give it would stand off the land or on nothing
      EventCritters.sync(this.critters, this.critterWorld);
    }
    // The dogs' lawn, their walk list and drinking spots: the winter ones while the bears are out.
    dogGround() {
      const places = this.bearWorld && this.bearWorld.bears ? DOG_PLACES_WINTER : DOG_PLACES;
      this.dogWorld.roam = places.roam;
      this.dogWorld.roamList = places.roamList;
      this.dogWorld.drink = places.drink;
    }
    // One frame of the bears' lives, on every island, while the look has them (its extras 'bear' and 'igloo',
    // winter's); and the dogs keep their distance while the bears are about.
    stepBears(dt) {
      let w = this.bearWorld;
      if (!w) {
        w = this.bearWorld = { bears: false, igloo: false, night: false, calm: false, now: 0, rand: Math.random };
        // (as many as the island asks for, and made again with its igloo: syncCritters)
        if (!this.bears) this.bears = PolarBears.create(BEARS);
      }
      const look = this.look;
      w.bears = !!look && look.extras.has('bear');
      w.igloo = !!look && look.extras.has('igloo');
      w.night = DogLogic.isNight(this.dogWorld.hour);
      w.calm = !!(this.env && this.env.reduced);
      PolarBears.step(this.bears, BEARS, w, dt);
      if (this.bearFades > 0) this.stepBearFades(dt);
      this.dogGround();
      if (w.bears) for (let i = 0; i < this.dogs.length; i++) this.dogOut(this.dogs[i]);
    }
    // A dog that stands in the ring round the bears (it was there when winter came, or the page opened with it there)
    // walks out to the nearest lawn outside it, over the whole lawn since its own ground no longer reaches it.
    dogOut(d) {
      const x = Math.floor(d.x),
        y = Math.floor(d.y);
      if (d.path.length || !PolarBears.kept(BEARS, x, y) || d.act === 'home' || d.act === 'inside') return;
      let best = null,
        bd = Infinity;
      for (const c of DOG_PLACES_WINTER.roamList) {
        const dd = Math.hypot(c[0] - x, c[1] - y);
        if (dd < bd) ((bd = dd), (best = c));
      }
      const p = best ? DogLogic.path(DOG_ROAM, [x, y], best) : [];
      if (!p.length) return;
      Object.assign(d, {
        act: 'wander',
        wag: false,
        partner: null,
        lead: false,
        until: Infinity,
        speed: DogLogic.STROLL,
      });
      d.path = p.slice(1).map(c => [c[0] + 0.5, c[1] + 0.5]);
    }
    // The igloo (its node) and the bears (each at its place) into the frame's entries (web/office-draw-walk.js).
    bearItems(G, list, dfB) {
      const w = this.bearWorld;
      if (!w) return;
      const ig = BEARS.igloo,
        sc = currentScene(),
        L = sc.legacy || sc;
      // (the user's own island all year, unless its igloo is still the default's winter-only one: wn, GĐ5 Q17-B)
      if (ig && (w.igloo || (SceneLayout.ownOf(L) && !L.iglooWn)))
        list.push({ z: ig.x + ig.y + 2, f: () => this.drawIgloo(G, dfB), node: ig, x: ig.x + 1, y: ig.y + 1 });
      if (!this.bears.length || this.bears[0].away) return;
      for (const b of this.bears) list.push({ x: b.x, y: b.y, z: b.x + b.y, f: () => this.drawBear(G, b, dfB) });
    }
    drawBear(G, b, dfB) {
      const p = PolarBears.pose(b, G.t),
        img = this.critterSprite(b.kind, p.frame, dfB, false, p.flip),
        fade = b.fade !== undefined; // coming or going (web/office-critters-sync.js)
      if (fade) G.ctx.globalAlpha = b.fade;
      G.ctx.drawImage(img, Math.round(OX + (b.x - b.y) * TW) - img.ax, Math.round(OY + (b.x + b.y) * TH) - img.fh);
      if (fade) G.ctx.globalAlpha = 1;
    }
    // (ig: the igloo's cell, the scene's own unless given: the catalogue's painter's, below)
    drawIgloo(G, dfB, ig = BEARS.igloo) {
      const img = IGLOOS[dfB] || (IGLOOS[dfB] = paintIgloo(dfB));
      G.ctx.drawImage(img, Math.round(OX + (ig.x - ig.y) * TW) - CX, Math.round(OY + (ig.x + ig.y + 2) * TH) - CY);
    }
  },
);

// The catalogue's painter (web/item-paint.js): today's igloo (BEARS.igloo), its anchor cell moved to the origin; on an
// island with none (the builder's ghost of the first one) the igloo at its own cell.
ItemPaint.register('igloo', (K, inst, t, st) => {
  const ig = BEARS.igloo || inst;
  K.scene(ig.x, ig.y, 0, () => K.host.drawIgloo(K.G, Math.round(st.df * 10), ig), true);
});
