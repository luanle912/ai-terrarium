// The three office dogs out on the lawn: where they may go, what they do next and which pose they show.
// Pure (no DOM, no canvas): the page and tests/dog-logic.test.mjs both run this block. Randomness comes in
// through world.rand so a test can replay a whole day. Where they may be (the lawn, the paths, the den) is
// web/dog-places.js, re-exported here under the names it always had.
import { DogPlaces } from './dog-places.js';

const { roamCells, path, drinkSpots, denCells, besideCell, hypot } = DogPlaces;
const BREEDS = ['corgi', 'husky', 'dalmatian'];
const key = (x, y) => x + ',' + y,
  fl = Math.floor;
// Tiles per second. A corgi's short legs cover less ground; the long-legged dalmatian is the fastest.
const STROLL = 1.1,
  RUN = 3.2,
  LEGS = { corgi: 0.88, husky: 1.06, dalmatian: 1.12 };
const isNight = h => h >= 22 || h < 6;
// How far a dog's colours blend toward the night blue (#0d1322): half of what the lawn gets (SkyRender.night uses
// (1-df)*0.6). The dogs are characters, like the people (who are not dimmed at all), so they must stay readable at
// night while still looking lit by the same moon.
const nightMix = df => (1 - df) * 0.3;

const dist = (a, b) => hypot(a.x - b.x, a.y - b.y);
// Facing on screen: +1 = right. Screen x grows with x−y, so that is what decides left or right.
const faceToward = (d, tx, ty) => (tx - ty - (d.x - d.y) < 0 ? -1 : 1);
const tileOf = d => [fl(d.x), fl(d.y)];
const pick = (arr, r) => arr[fl(r() * arr.length) % arr.length];
function goTo(d, w, tile, speed) {
  const p = path(w.roam, tileOf(d), tile);
  if (!p.length) return false;
  d.path = p.slice(1).map(c => [c[0] + 0.5, c[1] + 0.5]);
  if (!d.path.length) d.path = [[tile[0] + 0.5, tile[1] + 0.5]];
  d.speed = speed;
  return true;
}
const settleable = (w, c) => !(w.clear && w.clear.has(key(c[0], c[1])));
// A random cell within r tiles where a dog may stop (null when none turned up).
function near(d, w, r) {
  for (let i = 0; i < 20; i++) {
    const c = pick(w.roamList, w.rand);
    if (Math.abs(c[0] + 0.5 - d.x) <= r && Math.abs(c[1] + 0.5 - d.y) <= r && settleable(w, c)) return c;
  }
  return null;
}
function idle(d, w, s, happy) {
  Object.assign(d, { act: 'idle', path: [], until: w.now + s, wag: !!happy, partner: null, lead: false });
}
// Mostly a stroll of a few tiles; now and then (FAR_WALK) a long walk to anywhere on the lawn, so the dogs get round
// to the back lawn and the lake shore too.
const FAR_WALK = 0.2;
function wander(d, w) {
  d.act = 'wander';
  d.wag = false;
  const c = near(d, w, w.rand() < FAR_WALK ? 99 : 6);
  if (!c || !goTo(d, w, c, STROLL * LEGS[d.breed])) idle(d, w, 1 + w.rand() * 2);
}
function rest(d, dogs, w) {
  d.act = 'rest';
  d.wag = false;
  d.until = Infinity;
  // Half the time lie down next to a dog that is already resting.
  const buddy = dogs.find(o => o !== d && o.act === 'rest' && !o.path.length);
  const spot = (buddy && w.rand() < 0.5 && near(buddy, w, 1.5)) || near(d, w, 5);
  if (!spot || !goTo(d, w, spot, STROLL * LEGS[d.breed])) wander(d, w);
}
function drink(d, w) {
  if (w.frozen || !w.drink.length) return wander(d, w);
  const s = [...w.drink].sort((a, b) => Math.hypot(a.x - d.x, a.y - d.y) - Math.hypot(b.x - d.x, b.y - d.y))[
    fl(w.rand() * 3) % w.drink.length
  ];
  d.act = 'drink';
  d.wag = false;
  d.spot = s;
  d.until = Infinity;
  if (!goTo(d, w, [s.x, s.y], STROLL * LEGS[d.breed])) wander(d, w);
}
// Chase: the runner dashes off, stops to look back when it has room, the chaser closes in; a catch ends in a play
// bow, then they swap. The chaser is always a little faster than the runner so every round ends.
function startChase(a, b, w) {
  a.rounds = 1 + (w.rand() < 0.6 ? 1 : 0) + (w.rand() < 0.3 ? 1 : 0);
  round(a, b, w);
}
function round(a, b, w) {
  const rs = RUN * LEGS[b.breed];
  b.act = 'flee';
  b.partner = a;
  b.lead = false;
  b.wag = true;
  flee(b, a, w, rs);
  a.act = 'chase';
  a.partner = b;
  a.lead = true;
  a.wag = true;
  a.repath = 0;
  a.roundEnd = w.now + 12;
  a.speed = Math.max(RUN * LEGS[a.breed], rs * 1.15);
  a.path = [];
}
function flee(b, a, w, speed) {
  let best = null,
    bd = -1;
  for (let i = 0; i < 10; i++) {
    const c = pick(w.roamList, w.rand),
      dx = c[0] + 0.5 - b.x,
      dy = c[1] + 0.5 - b.y;
    if (Math.abs(dx) > 7 || Math.abs(dy) > 7 || !settleable(w, c)) continue;
    const da = Math.hypot(c[0] + 0.5 - a.x, c[1] + 0.5 - a.y);
    if (da > bd) {
      bd = da;
      best = c;
    }
  }
  if (!best || !goTo(b, w, best, speed || b.speed)) {
    b.path = [];
  }
}
function bow(a, b, w, s) {
  for (const [d, o] of [
    [a, b],
    [b, a],
  ]) {
    d.act = 'bow';
    d.path = [];
    d.face = faceToward(d, o.x, o.y);
    d.until = w.now + s;
    d.wag = true;
  }
}
// Play: one trots up to the other, then both bow and hop at each other for a few seconds.
function startPlay(a, b, w) {
  a.act = 'play';
  a.partner = b;
  a.lead = true;
  a.wag = true;
  a.until = Infinity;
  b.act = 'play';
  b.partner = a;
  b.lead = false;
  b.wag = true;
  b.until = Infinity;
  b.path = [];
  b.face = faceToward(b, a.x, a.y);
  const t = tileOf(b),
    side = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]
      .map(([dx, dy]) => [t[0] + dx, t[1] + dy])
      .filter(c => w.roam.has(key(...c)) && settleable(w, c));
  if (!side.length || !goTo(a, w, pick(side, w.rand), RUN * 0.7 * LEGS[a.breed])) {
    idle(a, w, 1, true);
    idle(b, w, 1, true);
  }
}
// Zoomies: the husky tears round a loop of nearby points on its own.
function zoom(d, w) {
  d.act = 'zoom';
  d.wag = true;
  d.laps = 3 + fl(w.rand() * 3);
  const c = near(d, w, 5);
  if (!c || !goTo(d, w, c, RUN * 1.15 * LEGS[d.breed])) idle(d, w, 1, true);
}

const isFree = d => d.act === 'idle' || d.act === 'wander' || d.act === 'sniff';
function next(d, dogs, w) {
  const evening = w.hour >= 18,
    free = dogs.filter(o => o !== d && isFree(o));
  const opts = [
    ['wander', 4],
    ['rest', evening ? 3.2 : 1.4],
    ['drink', 0.8],
  ];
  // The lakes are iced over in winter (w.frozen): no drinking there.
  if (w.frozen) opts.pop();
  // With reduced motion (w.calm) they only stroll, sniff, drink and nap: no dashing about.
  if (free.length && !w.calm) opts.push(['chase', evening ? 0.3 : 1.3], ['play', evening ? 0.3 : 0.9]);
  if (d.breed === 'husky' && !w.calm) opts.push(['zoom', 0.35 + 1.6 * (w.snow || 0)]);
  let r = w.rand() * opts.reduce((s, o) => s + o[1], 0),
    choice = opts[0][0];
  for (const [o, wt] of opts) {
    if (r < wt) {
      choice = o;
      break;
    }
    r -= wt;
  }
  const mate = () => pick(free, w.rand);
  if (choice === 'wander') wander(d, w);
  else if (choice === 'rest') rest(d, dogs, w);
  else if (choice === 'drink') drink(d, w);
  else if (choice === 'chase') startChase(d, mate(), w);
  else if (choice === 'play') startPlay(d, mate(), w);
  else zoom(d, w);
}

// A person out on the lawn (bathing in the pond, walking past) gets one dog trotting over to sit by them, wagging.
const GREET_AGAIN = 90;
// Dogs keep away from the smoke: nobody greets a person smoking or heading to the smoking corner (act 'smoke').
// (These run every frame: plain loops, nothing allocated. The nearest dog is the first of the nearest, as a stable
// sort's first was.)
const greetable = a => a.act !== 'smoke';
// the person `id` the dogs may greet, or null (gone, or off to smoke)
function greetee(w, id) {
  const list = w.agents;
  if (list) for (let i = 0; i < list.length; i++) if (list[i].id === id && greetable(list[i])) return list[i];
  return null;
}
// a dog already with this person, or one that greeted them a moment ago
function greeted(dogs, a, w) {
  for (let i = 0; i < dogs.length; i++) {
    const d = dogs[i];
    if (d.greet === a.id && (d.act === 'greet' || d.act === 'sit' || d.act === 'company')) return true;
  }
  for (let i = 0; i < dogs.length; i++) if (dogs[i].greeted && dogs[i].greeted[a.id] > w.now - GREET_AGAIN) return true;
  return false;
}
function greet(dogs, w) {
  const list = w.agents;
  if (!list) return;
  for (let j = 0; j < list.length; j++) {
    const a = list[j];
    if (!greetable(a) || greeted(dogs, a, w)) continue;
    let cand = null,
      cd = Infinity;
    for (let i = 0; i < dogs.length; i++) {
      const d = dogs[i];
      if (!(isFree(d) || (d.act === 'rest' && !d.path.length))) continue;
      const dd = hypot(d.x - a.x, d.y - a.y);
      if (dd < cd) (cd = dd), (cand = d);
    }
    if (!cand) continue;
    cand.greeted = cand.greeted || {};
    cand.greeted[a.id] = w.now;
    cand.act = 'greet';
    cand.greet = a.id;
    cand.wag = true;
    cand.until = w.now + 25;
    cand.repath = 0;
  }
}
// Someone sitting on the bench at the rest corner (act 'bench', arrived: `at`) gets one dog lying on the cell beside it
// (w.rest) for as long as they sit, used like the den: it stays there into the night. A free or resting dog comes, or
// the one already greeting them.
function benchSitter(w) {
  const list = w.agents;
  if (list) for (let i = 0; i < list.length; i++) if (list[i].act === 'bench' && list[i].at) return list[i];
  return undefined;
}
function company(dogs, w) {
  const a = w.rest && benchSitter(w);
  if (!a) return;
  for (let i = 0; i < dogs.length; i++) if (dogs[i].act === 'company') return;
  const rx = w.rest[0],
    ry = w.rest[1];
  let cand = null,
    cd = Infinity;
  for (let i = 0; i < dogs.length; i++) {
    const d = dogs[i];
    if (d.noCompany > w.now) continue;
    if (
      !(
        isFree(d) ||
        (d.act === 'rest' && !d.path.length) ||
        ((d.act === 'greet' || d.act === 'sit') && d.greet === a.id)
      )
    )
      continue;
    const dd = hypot(d.x - rx, d.y - ry);
    if (dd < cd) (cd = dd), (cand = d);
  }
  if (!cand) return;
  Object.assign(cand, { act: 'company', greet: a.id, partner: null, lead: false, wag: false, until: Infinity });
  // a dog that cannot get there is left out for a while, so the path search is not retried every step
  if (!goTo(cand, w, w.rest, STROLL * LEGS[cand.breed])) idle(cand, w, 1), (cand.noCompany = w.now + 30);
}
// The cell a greeting dog sits on: right beside the person, or on the nearest bank when they bathe out in the pond
// with water all round; off the path if any such cell is free, else on it anyway.
function greetSpot(d, a, w) {
  const t = [fl(a.x), fl(a.y)];
  for (const r of [1, 2]) {
    const cands = [];
    // Ring 2 leaves out its far corners (2.8 tiles off) so the dog still sits close by.
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++)
        if (
          Math.max(Math.abs(dx), Math.abs(dy)) === r &&
          Math.hypot(dx, dy) < 2.3 &&
          w.roam.has(key(t[0] + dx, t[1] + dy))
        )
          cands.push([t[0] + dx, t[1] + dy]);
    if (!cands.length) continue;
    const off = cands.filter(c => settleable(w, c));
    // The viewer's side first (largest x+y), so furniture and the person never hide the dog; then the nearest.
    return (off.length ? off : cands).sort(
      (p, q) =>
        q[0] + q[1] - (p[0] + p[1]) ||
        Math.hypot(p[0] + 0.5 - d.x, p[1] + 0.5 - d.y) - Math.hypot(q[0] + 0.5 - d.x, q[1] + 0.5 - d.y),
    )[0];
  }
  return null;
}

function move(d, w, dt) {
  let step = (d.speed || 0) * dt;
  while (step > 0 && d.path.length) {
    const p = d.path[0],
      tx = p[0],
      ty = p[1],
      dx = tx - d.x,
      dy = ty - d.y,
      len = hypot(dx, dy);
    if (len > 0.001 && Math.abs(dx - dy) > 0.001) d.face = dx - dy < 0 ? -1 : 1;
    if (len <= step) {
      d.x = tx;
      d.y = ty;
      d.path.shift();
      step -= len;
    } else {
      d.x += (dx / len) * step;
      d.y += (dy / len) * step;
      step = 0;
    }
  }
}
// What a dog does once it has got where it was going.
function arrive(d, dogs, w) {
  const r = w.rand;
  switch (d.act) {
    case 'wander':
      if (r() < 0.5) {
        d.act = 'sniff';
        d.until = w.now + 1.5 + r() * 2;
      } else idle(d, w, 1 + r() * 2);
      break;
    case 'rest':
      d.until = w.now + 14 + r() * 22;
      break;
    case 'drink':
      d.face = faceToward(d, d.spot.tx + 0.5, d.spot.ty + 0.5);
      d.until = w.now + 3 + r() * 2.5;
      break;
    case 'home': {
      const h = w.houses && w.houses[d.id],
        dir = (h && h.dir) || [1, 0];
      Object.assign(d, { act: 'inside', face: dir[0] - dir[1] >= 0 ? 1 : -1 });
      break;
    }
    case 'den':
      d.act = 'sleep';
      d.face = dogs.indexOf(d) % 2 ? -1 : 1;
      break;
    case 'zoom': {
      const c = --d.laps > 0 && near(d, w, 5);
      if (c) goTo(d, w, c, d.speed);
      else idle(d, w, 2 + r() * 2, true);
      break;
    }
    case 'flee':
      d.face = faceToward(d, d.partner.x, d.partner.y);
      break;
    case 'play':
      if (d.lead) {
        const b = d.partner;
        d.face = faceToward(d, b.x, b.y);
        b.face = faceToward(b, d.x, d.y);
        d.until = b.until = w.now + 3.5 + r() * 2.5;
        d.playing = b.playing = true;
      }
      break;
  }
}
function tick(d, dogs, w) {
  const done = w.now >= d.until,
    still = !d.path.length;
  switch (d.act) {
    case 'idle':
    case 'sniff':
      if (done) next(d, dogs, w);
      break;
    case 'wander':
    case 'zoom':
    case 'den':
    case 'home':
      if (still && d.act === 'wander') next(d, dogs, w);
      break;
    case 'rest':
    case 'drink':
      if (still && done) idle(d, w, 1 + w.rand() * 2);
      break;
    case 'sleep':
    case 'inside':
      break;
    case 'chase': {
      const b = d.partner;
      if (dist(d, b) < 0.9 || w.now > d.roundEnd) {
        d.rounds--;
        bow(d, b, w, 1.4);
        break;
      }
      if (w.now >= d.repath) {
        d.repath = w.now + 0.4;
        goTo(d, w, tileOf(b), d.speed);
      }
      break;
    }
    case 'flee': {
      const a = d.partner;
      if (still && dist(d, a) < 2.6) flee(d, a, w, d.speed);
      break;
    }
    case 'bow':
      if (done && d.lead) {
        const b = d.partner;
        if (d.rounds > 0) {
          b.rounds = d.rounds;
          d.lead = false;
          round(b, d, w);
        } else {
          idle(d, w, 2 + w.rand() * 2, true);
          idle(b, w, 2 + w.rand() * 2, true);
        }
      } else if (done && !d.partner) idle(d, w, 1);
      break;
    case 'play':
      if (d.lead && d.playing && done) {
        const b = d.partner;
        d.playing = b.playing = false;
        idle(d, w, 2, true);
        idle(b, w, 2.5, true);
      }
      break;
    case 'greet': {
      const a = greetee(w, d.greet);
      if (!a || done) {
        d.greet = null;
        idle(d, w, 1);
        break;
      }
      // Re-aim once a second (the person may still be walking); sit once standing still on the chosen cell.
      if (w.now >= d.repath) {
        d.repath = w.now + 1;
        d.seat = greetSpot(d, a, w);
        if (d.seat && (d.seat[0] !== fl(d.x) || d.seat[1] !== fl(d.y))) goTo(d, w, d.seat, RUN * 0.75 * LEGS[d.breed]);
      }
      if (still && d.seat && d.seat[0] === fl(d.x) && d.seat[1] === fl(d.y)) {
        d.act = 'sit';
        d.face = faceToward(d, a.x, a.y);
        d.until = w.now + 8 + w.rand() * 5;
        d.since = w.now;
      }
      break;
    }
    case 'sit': {
      const a = greetee(w, d.greet);
      if (a) d.face = faceToward(d, a.x, a.y);
      if (!a || done) {
        d.greet = null;
        idle(d, w, 1.5, true);
      }
      break;
    }
    case 'company': {
      const a = benchSitter(w);
      if (!a || a.id !== d.greet) {
        d.greet = null;
        idle(d, w, 1.5, true);
      } else if (still) d.face = faceToward(d, a.x, a.y);
      break;
    }
  }
}

function create(w) {
  const used = new Set(),
    ok = c => !used.has(key(...c)) && settleable(w, c);
  return BREEDS.map((breed, id) => {
    let c = pick(w.roamList, w.rand);
    for (let i = 0; i < 40 && !ok(c); i++) c = pick(w.roamList, w.rand);
    used.add(key(...c));
    return {
      id,
      breed,
      x: c[0] + 0.5,
      y: c[1] + 0.5,
      act: 'idle',
      until: w.now + 0.5 + w.rand() * 2,
      path: [],
      speed: 0,
      face: id === 1 ? -1 : 1,
      wag: false,
      // every field a dog takes on later, there from the start (undefined, as if absent): the dog keeps one shape,
      // and a first game or greeting does not grow it while the frames run
      partner: undefined,
      lead: undefined,
      rounds: undefined,
      roundEnd: undefined,
      repath: undefined,
      playing: undefined,
      laps: undefined,
      spot: undefined,
      greet: undefined,
      greeted: undefined,
      seat: undefined,
      since: undefined,
      noCompany: undefined,
      nap: undefined,
      house: undefined,
      homeId: undefined,
      fade: undefined,
      fadeTo: undefined,
    };
  });
}
// Each dog's own house (w.houses[id]: {x, y, door}): in at night and in the rain (w.wet), out when that ends.
const SHELTER = new Set(['home', 'inside']);
function shelter(d, w, night) {
  if (SHELTER.has(d.act) || (night && d.act === 'company')) return;
  const h = w.houses[d.id];
  if (!night) release(d, w);
  Object.assign(d, { partner: null, lead: false, greet: null, wag: false, playing: false, act: 'home' });
  const at = h.front || [h.door[0] + 0.5, h.door[1] + 0.5];
  if (goTo(d, w, h.door, (night ? STROLL : RUN * 0.75) * LEGS[d.breed])) d.path.push([...at]);
  else Object.assign(d, { act: 'inside', path: [], x: at[0], y: at[1] });
}
// A game with a dog that stays out (it has no kennel) ends for that one too when d goes in out of the rain.
function release(d, w) {
  const p = d.partner;
  if (p && p.partner === d && !w.houses[p.id]) idle(p, w, 1, true);
}
// Everyone without a kennel heads for their own cell of the den at night; games and greetings simply stop.
function toDen(d, dogs, w) {
  const c = (w.den || [])[d.id != null ? d.id : dogs.indexOf(d)];
  Object.assign(d, { partner: null, lead: false, greet: null, wag: false, act: 'den' });
  if (!c || !goTo(d, w, c, STROLL * LEGS[d.breed])) {
    d.act = 'sleep';
    d.path = [];
  } else {
    // Curl up a little toward the middle of the den so the three sleep in a huddle, each still in its own cell.
    const mx = w.den.reduce((s, o) => s + o[0] + 0.5, 0) / w.den.length,
      my = w.den.reduce((s, o) => s + o[1] + 0.5, 0) / w.den.length,
      end = d.path[d.path.length - 1];
    end[0] += Math.max(-0.3, Math.min(0.3, mx - end[0]));
    end[1] += Math.max(-0.3, Math.min(0.3, my - end[1]));
  }
}
const NO_HOUSES = Object.freeze([]);
// One frame of the whole pack (GĐ5 Q8: one pack, kennel or not): each dog by its own kennel, w.houses[d.id] (in at
// night and in the rain), or without one by the den (at night only); they play, greet and keep the bench sitter
// company all together. Nothing is allocated unless a dog takes a new decision.
function step(dogs, w, dt) {
  const night = isNight(w.hour),
    houses = w.houses || NO_HOUSES,
    wet = !!w.wet;
  let housed = 0;
  for (let i = 0; i < dogs.length; i++) {
    const d = dogs[i];
    if (houses[d.id]) {
      housed++;
      if (night || wet) shelter(d, w, night), (d.nap = night);
      else if (SHELTER.has(d.act) || d.act === 'sleep') idle(d, w, 1 + w.rand() * 3, true);
    } else if (night && d.act !== 'sleep' && d.act !== 'den' && d.act !== 'company') toDen(d, dogs, w);
    else if (!night && (d.act === 'sleep' || d.act === 'den')) idle(d, w, 1 + w.rand() * 3, true);
  }
  company(dogs, w);
  // (in the rain the dogs with a kennel are in it; while some have none, those still greet)
  if (!night && !(wet && housed === dogs.length)) greet(dogs, w);
  for (let i = 0; i < dogs.length; i++) {
    const d = dogs[i],
      had = d.path.length > 0;
    move(d, w, dt);
    if (had && !d.path.length) arrive(d, dogs, w);
    tick(d, dogs, w);
  }
}

// Which sprite frame to show, mirrored or not, and how many pixels to lift it (a hop).
function pose(d, t) {
  const ph = t + (d.id || 0) * 0.37;
  if (d.path && d.path.length) {
    if ((d.speed || 0) >= 2) {
      const hz = d.breed === 'corgi' ? 11 : 8;
      return { frame: fl(ph * hz) % 2 ? 'run2' : 'run1', dy: fl(ph * hz) % 2 ? 1 : 0, flip: d.face < 0 };
    }
    return { frame: fl(ph * 5) % 2 ? 'run2' : 'stand', dy: 0, flip: d.face < 0 };
  }
  let frame = 'stand',
    dy = 0;
  switch (d.act) {
    case 'rest':
    case 'company':
      frame = 'lie';
      break;
    case 'sleep':
    case 'inside': // in its house: asleep at night, by day lying head up, watching the rain
      frame = d.act === 'inside' && !d.nap ? 'lie' : 'sleep';
      break;
    case 'drink':
    case 'sniff':
      frame = 'drink';
      break;
    case 'sit':
      frame = 'sit';
      break;
    case 'bow':
      frame = 'bow';
      break;
    case 'play':
      if (d.playing) {
        const p = (ph * 1.6) % 2;
        if (p < 1) {
          frame = 'bow';
        } else {
          frame = 'run1';
          dy = Math.round(Math.sin((p - 1) * Math.PI) * 3);
        }
      }
      break;
    // Standing about, a happy dog keeps wagging; any other wags for a moment every few seconds.
    default:
      frame = (d.wag ? fl(ph * 4) % 2 : (ph * 0.4) % 4 < 0.5 ? fl(ph * 4) % 2 : 0) ? 'wag' : 'stand';
  }
  return { frame, dy, flip: d.face < 0 };
}

export const DogLogic = {
  BREEDS,
  STROLL,
  RUN,
  isNight,
  nightMix,
  roamCells,
  path,
  hypot,
  drinkSpots,
  denCells,
  besideCell,
  faceToward,
  create,
  step,
  pose,
  startChase,
  startPlay,
  wander,
  greetSpot,
};
