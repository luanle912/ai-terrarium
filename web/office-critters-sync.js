// The island's animals by kind and count (docs/plans/2026-11-20-island-builder-gd2-plan.md, Task 17): the dogs and
// the polar bears the layout document asks for (its critters: LayoutBuild's built.critters, legacy.critters; the
// flock of birds is read where it is drawn, web/office-draw.js), kept in step with each scene adopted. Only dogsStep
// runs per frame, and it allocates nothing.
//   syncCritters()   the current scene's animals, once per scene: called by seePlaces (web/office-draw-bears.js, on
//                    the first step after an adopt), layoutAdopted (web/office-rebuilt.js) and the builder after it
//                    shows a draft (web/office-build.js). Changing a count works the dogs and bears out once.
//     dogs    the first `dogs` breeds (DogLogic.BREEDS' order; a dog's id is its breed's index). One added comes in
//             on a roam cell DogLogic.create picks with the world's dice; one taken off is the last, standing still
//             and fading out where it is. While building or paused (nothing steps) both happen at once.
//     homes   a dog keeps its kennel by the kennel's item id (d.homeId) while the scene has it; a kennel nobody holds
//             goes to the first dog (by id) without one. d.house is its index in DOG_HOUSES (-1: none; the doghouse
//             shows the dog at home in that kennel, web/office-draw-doghouse.js). A dog with a kennel goes in at
//             night and in the rain; one without curls up at the den out on the lawn (DOG_PLACES.den).
//     ground  a dog on a cell the new lawn lacks (DOG_ROAM) is put on the nearest one (unless already walking off it
//             to the lawn); a walk across such a cell stops; a dog at or on its way into a kennel that is gone or
//             moved comes out and starts again.
//     bears   PolarBears.create(BEARS) cut to `bears`, made again only when the igloo (its cell) or the count
//             changed: an igloo placed after the page loaded brings them, one removed takes them away.
//   dogsStep(w, dt)  DogLogic.step for the dogs: all in one call when all or none of them have a kennel (as before),
//                    else the dogs with a kennel and those without as two packs, the second in a world of its own
//                    over w (no houses, no bench: Object.create, so it reads w's hour, rain and lawn as they are);
//                    then the fades
//   CritterSync.of(scene)  the scene's animals: its critters, or today's (3 dogs, 2 bears, birds) for one with none
//   CritterSync.FADE       seconds a dog takes to fade in or out
import { DogLogic } from './dog-logic.js';
import { PolarBears } from './polar-bears.js';
import { BEARS, DOG_HOUSES, DOG_PLACES, DOG_ROAM, currentScene } from './office-scene.js';
import { ClaudeOffice, mixin } from './office.js';

const TODAY = Object.freeze({
  dogs: DogLogic.BREEDS.length,
  bears: 2,
  birds: true,
  why: Object.freeze({ bears: null }),
});
const FADE = 1.2,
  NONE = Object.freeze([]),
  STILL = { partner: null, lead: false, greet: null, wag: false, playing: false, speed: 0 };
const fl = Math.floor;
const of = scene => (scene && (scene.critters || (scene.legacy && scene.legacy.critters))) || TODAY;

// The roam cell nearest (x, y), or null when the lawn has none.
function nearest(list, x, y) {
  let best = null,
    bd = Infinity;
  for (const c of list) {
    const d = Math.hypot(c[0] + 0.5 - x, c[1] + 0.5 - y);
    if (d < bd) (bd = d), (best = c);
  }
  return best;
}
// A dog let go of whatever it was doing: standing, about to pick something new.
const still = (d, w) => Object.assign(d, STILL, { path: [], act: 'idle', until: w.now + 1 });

mixin(
  ClaudeOffice,
  class {
    syncCritters() {
      const scene = currentScene(),
        w = this.dogWorld;
      if (!w || !this.dogs || !scene) return;
      // the dogs' world takes the scene's places first (seePlaces calls back here)
      if (this.placesOf !== scene) return void this.seePlaces();
      if (this.critterOf === scene) return;
      this.critterOf = scene;
      const cr = of(scene),
        L = scene.legacy || scene,
        instant = !!(this.building || (this.state && this.state.paused));
      this.syncDogs(w, cr.dogs, instant);
      this.syncHomes(w, L);
      this.syncGround(w);
      const n = BEARS && BEARS.door ? cr.bears : 0,
        key = n ? BEARS.igloo.x + ',' + BEARS.igloo.y + '/' + n : '';
      if (this.bearKey !== key || !this.bears) {
        this.bearKey = key;
        this.bears = n ? PolarBears.create(BEARS).slice(0, n) : [];
      }
    }
    // the count: the first `want` ids live, the others fading out (or gone at once)
    syncDogs(w, want, instant) {
      const dogs = this.dogs;
      for (let i = dogs.length - 1; i >= 0; i--) {
        const d = dogs[i];
        if (d.id < want) {
          // taken off and wanted again: it fades back in where it stands, and goes on with its day
          if (d.fadeTo === 0) still(d, w).fadeTo = 1;
          continue;
        }
        if (instant) dogs.splice(i, 1);
        else if (d.fadeTo !== 0) {
          still(d, w).until = Infinity;
          d.fade = d.fade ?? 1;
          d.fadeTo = 0;
        }
      }
      // whoever was with a dog taken off lets go of it
      for (const d of dogs) if (d.partner && (d.partner.fadeTo === 0 || !dogs.includes(d.partner))) still(d, w);
      const have = new Set(dogs.map(d => d.id));
      let fresh = null;
      for (let id = 0; id < want; id++) {
        if (have.has(id) || !(w.roamList && w.roamList.length)) continue;
        fresh ??= DogLogic.create(w.rand ? w : { ...w, rand: Math.random });
        const d = fresh[id];
        if (!instant) (d.fade = 0), (d.fadeTo = 1);
        dogs.push(d);
      }
      if (instant) for (const d of dogs) if (d.fadeTo !== undefined) d.fade = d.fadeTo = undefined;
      this.dogFades = dogs.filter(d => d.fadeTo !== undefined).length;
      this.dogPack = dogs.filter(d => d.fadeTo !== 0).sort((a, b) => a.id - b.id);
    }
    // the kennels: kept by item id, the free ones to the dogs without, by id; the two packs
    syncHomes(w, L) {
      const ids =
          L.kennelIds && L.kennelIds.length === DOG_HOUSES.length ? L.kennelIds : DOG_HOUSES.map((_, i) => '#' + i),
        at = new Map(ids.map((id, i) => [id, i])),
        taken = new Set(),
        pack = this.dogPack;
      const was = new Map(pack.map(d => [d, d.house >= 0 ? this.houseWas && this.houseWas[d.house] : null]));
      for (const d of pack) {
        const i = d.homeId != null ? at.get(d.homeId) : undefined;
        d.house = i !== undefined && !taken.has(i) ? i : -1;
        if (d.house >= 0) taken.add(d.house);
      }
      let next = 0;
      for (const d of pack) {
        if (d.house >= 0) continue;
        while (next < ids.length && taken.has(next)) next++;
        d.house = next < ids.length ? next++ : -1;
        d.homeId = d.house >= 0 ? ids[d.house] : null;
      }
      const houses = [],
        inn = [],
        out = [];
      for (const d of pack) {
        const h = d.house >= 0 ? DOG_HOUSES[d.house] : null;
        if (h) (houses[d.id] = h), inn.push(d);
        else out.push(d);
        // at or on the way into a kennel that is gone or moved: out, to start again
        const o = was.get(d);
        if ((d.act === 'inside' || d.act === 'home') && (!h || !o || o.x !== h.x || o.y !== h.y)) {
          const c = h ? h.front : nearest(DOG_PLACES.roamList, d.x, d.y) || [d.x - 0.5, d.y - 0.5];
          still(d, w);
          [d.x, d.y] = h ? [c[0], c[1]] : [c[0] + 0.5, c[1] + 0.5];
        }
      }
      this.houseWas = DOG_HOUSES;
      this.dogMixed = inn.length > 0 && out.length > 0;
      this.dogPackIn = inn;
      this.dogPackOut = out;
      // each dog in the kennel of its own number (today's): the scene's own list, as the places have it
      w.houses = !inn.length ? NONE : !out.length && inn.every(d => d.house === d.id) ? DOG_HOUSES : houses;
      if (!this.dogWorldOut || Object.getPrototypeOf(this.dogWorldOut) !== w)
        this.dogWorldOut = Object.assign(Object.create(w), { houses: NONE, rest: null });
    }
    // the lawn: nobody left on a cell it lacks, no walk across one. A dog already walking off such a cell to the lawn
    // (the event's landmark sends them so, EventLandmark.shoo) goes on.
    syncGround(w) {
      const on = p => DOG_ROAM.has(fl(p[0]) + ',' + fl(p[1]));
      for (const d of this.dogs) {
        if (d.act === 'inside') continue;
        if (!on([d.x, d.y])) {
          if (d.path.length && on(d.path[d.path.length - 1])) continue;
          const c = nearest(DOG_PLACES.roamList, d.x, d.y);
          if (c) [d.x, d.y] = [c[0] + 0.5, c[1] + 0.5];
          const away = d.fadeTo === 0;
          still(d, w);
          if (away) d.until = Infinity;
        } else if (d.path.some(p => !on(p))) still(d, w);
      }
    }
    dogsStep(w, dt) {
      const pack = this.dogPack || this.dogs;
      if (!this.dogMixed) DogLogic.step(pack, w, dt);
      else {
        DogLogic.step(this.dogPackIn, w, dt);
        DogLogic.step(this.dogPackOut, this.dogWorldOut, dt);
      }
      if (this.dogFades > 0) this.stepFades(dt);
    }
    // the dogs coming and going fade in and out; one faded out is gone
    stepFades(dt) {
      const dogs = this.dogs;
      for (let i = dogs.length - 1; i >= 0; i--) {
        const d = dogs[i];
        if (d.fadeTo === undefined) continue;
        d.fade = Math.max(0, Math.min(1, d.fade + ((d.fadeTo ? 1 : -1) * dt) / FADE));
        if (d.fade === d.fadeTo) {
          this.dogFades--;
          if (d.fadeTo) d.fade = d.fadeTo = undefined;
          else dogs.splice(i, 1);
        }
      }
    }
  },
);

export const CritterSync = { of, FADE, TODAY };
