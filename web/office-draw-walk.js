// The frame's standing part: the draw graph's nodes in order (built.draw, web/build-order.js), each drawn by what
// web/office-draw-static.js worked out for it once, and the actors slotted among them by BuildOrder.walk (through
// SceneLayout.order): the people, sleepers and their Z's, the dogs, and every entry the frame's loops pushed that is
// no node's (a critter, a bear, a fate, an overlay with a place of its own); an overlay on a node (a desk's
// decoration, a pot's bauble, a kennel's string, the landmark's lights) is drawn with that node, merged by depth with
// what the node draws.
// Nothing here allocates per frame: the walk's state (the per-node tables, the actors) is made once per scene, bake
// and holiday tree and reused; each frame only fills it.
import { NODE_DRAW, OWN, drawFixture, staticDraw } from './office-draw-static.js';
import { SceneLayout } from './scene-layout.js';
import { BEARS, DESKS, DOG_HOUSES, FLOOR_Z, ISLAND, OX, OY, PG, TH, TW, WALL, currentScene } from './office-scene.js';
import { POTS, SHELF } from './office-instances.js';
import { EventLogic } from './event-logic.js';
import { IslandLife } from './island-life.js';
import { text3 } from './office-util.js';
import { ClaudeOffice, mixin } from './office.js';
import { ShellPaint } from './shell-paint.js';
import { DrawCull } from './draw-cull.js';
import { DrawSprite } from './draw-sprite.js';
import { ItemPaint } from './item-paint.js';

// (someone arriving is drawn by their scene: web/office-draw-arrive.js)
const walker = a => !a.sleeping && !a.seated && !a.wcIn && !a.arrive;
// How tall an actor is above its foot for the view (web/draw-cull.js): a person or a dog (a raised floor, a hat), a
// sleeper with its Z's rising.
const UP = DrawCull.ACTOR_UP + 24,
  UP_ZZZ = UP + 40;
// The frame's list of entries, kept from frame to frame: push, length, [k] and for-of as an array's, emptied by its
// count (an array's length = 0 throws its store away, and the frame's first push made it again: GĐ5 Q18), what it
// held past the count let go of as it is emptied.
function entryList() {
  const l = {
    length: 0,
    [Symbol.iterator]: Array.prototype.values,
    push(e) {
      this[this.length++] = e;
      return this.length;
    },
    empty() {
      for (let k = 0; k < this.length; k++) this[k] = undefined;
      this.length = 0;
    },
  };
  return l;
}

mixin(
  ClaudeOffice,
  class {
    // The walk's state for the current scene, its bake's props and holiday tree (hv, held(d); plant paints one at
    // dusk); the frame's list of entries, emptied, for its loops to push to.
    walkBegin(G, props, hv, held, plant, dusk) {
      const of = currentScene();
      let w = this.walkState;
      // (made apart, walkMake: its closures over w would make a context at every call, every frame)
      if (!w || w.of !== of || w.props !== props || w.hv !== hv) w = this.walkMake(of, props, hv, held, w);
      w.G = G;
      w.plant = plant;
      w.dusk = dusk;
      w.items.empty();
      // (the view: web/office-draw.js, worked out before this; a flat piece off it is left out)
      const v = this.cullView;
      // (indexed loops here and in drawWalk: a for-of's iterator is an object a frame where the engine keeps it)
      for (let j = 0; j < w.flat.length; j++) {
        const e = w.flat[j];
        if (!v || !e.b || DrawCull.sees(v, e.b, 0)) w.items.push(e);
      }
      return w.items;
    }
    // The walk's state for a scene and its bake's props (walkBegin, once per scene or bake).
    walkMake(of, props, hv, held, w) {
      const draw = SceneLayout.drawOf(of),
        grid = SceneLayout.gridOf(of),
        n = draw.nodes.length,
        S = staticDraw(draw, grid, props, ISLAND.decor, held, {
          items: of.items || [],
          desks: DESKS,
          pots: POTS,
          shelves: SHELF,
          houses: DOG_HOUSES,
          igloo: BEARS && BEARS.igloo,
          tree: EventLogic.TREE_AT,
          // (the church's site: its lights' host, where its item stands; web/office-draw-cathedral.js)
          site: SceneLayout.churchOf(of),
          pavilions: ISLAND.pavilions,
          cull: this.cullFrame(of),
        });
      w = this.walkState = {
        ...{ of, props, hv, S, draw, grid, items: (w && w.items) || entryList(), actors: [], m: 0 },
        ...{
          entryOf: new Int32Array(n),
          head: new Int32Array(n),
          next: new Int32Array(64),
        },
        looseSlot: S.loose.map(l => SceneLayout.order.actorSlot(draw, grid, l.x, l.y, l.z)),
      };
      w.drawNode = (node, i) => this.walkNode(node, i);
      // what lies flat with no loop of its own, pushed each frame for the flat pass (entries made once)
      w.flat = S.flat.map(e => ({ flat: true, z: e.z, node: e.id, f: () => e.o.draw(w.G, this), b: e.b }));
      w.drawActor = a => this.walkActor(a);
      return w;
    }
    // The flat pieces among the entries (the pantry's rug), by depth, on the floor before anything stands on it.
    drawFlatItems(items) {
      let z = -Infinity,
        k = -1;
      for (;;) {
        let best = -1;
        for (let j = 0; j < items.length; j++) {
          const e = items[j];
          if (!e.flat || e.z < z || (e.z === z && j <= k)) continue;
          if (best < 0 || e.z < items[best].z) best = j;
        }
        if (best < 0) return;
        items[best].f();
        (z = items[best].z), (k = best);
      }
    }
    // Routes the frame's entries (smokeAt, wcAt: where the smoking corner's and the restroom's tiles start), places
    // the actors, and walks: the standing part of the frame.
    drawWalk(G, items, smokeAt, wcAt, dfB, snB) {
      const w = this.walkState,
        { S, draw, grid, entryOf, head } = w;
      entryOf.fill(-1);
      head.fill(-1);
      if (w.next.length < items.length) w.next = new Int32Array(items.length * 2);
      w.t = G.t;
      w.dfB = dfB;
      w.snB = snB;
      w.own = G.own || this.colOwners();
      w.m = 0;
      // the view this frame (web/office-draw.js drawView), null: nothing culled
      w.v = S.box ? this.cullView : null;
      const smoke = S.parts.get('block.smoking'),
        wc = S.parts.get('block.restroom');
      for (let k = 0; k < smoke.length; k++) if (smokeAt + k < items.length) entryOf[smoke[k]] = smokeAt + k;
      for (let k = 0; k < wc.length; k++) if (wcAt + k < items.length) entryOf[wc[k]] = wcAt + k;
      for (let k = 0; k < items.length; k++) {
        const e = items[k];
        if (e.flat || (k >= smokeAt && k < smokeAt + smoke.length) || (k >= wcAt && k < wcAt + wc.length)) continue;
        let i = e.node !== undefined ? S.at.get(e.node) : undefined;
        if (i !== undefined && entryOf[i] < 0 && S.kind[i] === NODE_DRAW.ENTRY) {
          entryOf[i] = k;
          continue;
        }
        if (e.host !== undefined && (i = S.at.get(e.host)) !== undefined) {
          this.walkHost(i, k);
          continue;
        }
        const slot = e.x !== undefined ? this.walkSlot(e.x, e.y, e.z) : 0;
        this.walkPut('entry', e, slot, e.z);
      }
      for (let j = 0; j < this.dogs.length; j++) {
        const d = this.dogs[j],
          z = d.x + d.y;
        if (this.walkSees(d.x, d.y, UP)) this.walkPut('dog', d, this.walkSlot(d.x, d.y, z), z);
      }
      for (let j = 0; j < this.agents.length; j++) {
        const a = this.agents[j];
        // a sleeper's desk by its id (a draft may have taken it away, or renumbered DESKS: web/office-zones.js deskIx)
        const ix = a.sleeping ? this.deskIx(a) : -1;
        if (ix >= 0) {
          const d = DESKS[ix],
            z = d.gx + d.gy + 0.5,
            i = S.at.get(d);
          if (!this.walkSees(d.gx + 0.5, d.gy + 0.5, UP_ZZZ)) continue;
          this.walkPut('sleeper', a, SceneLayout.order.actorSlot(draw, grid, d.gx, d.gy, z), z);
          this.walkPut('zzz', a, i === undefined ? 0 : i + 1, z + 1.5);
        } else if (walker(a) && this.walkSees(a.x, a.y, UP)) {
          const z = a.x + a.y + (a.stool ? 0.1 : 0);
          this.walkPut('person', a, this.walkSlot(a.x, a.y, z), z);
        }
      }
      for (let j = 0; j < S.loose.length; j++)
        if (!w.v || DrawCull.sees(w.v, S.loose[j].b, 0)) this.walkPut('prop', S.loose[j], w.looseSlot[j], S.loose[j].z);
      SceneLayout.order.walk(draw, w.actors, w.m, w.drawNode, w.drawActor);
    }
    // What the nodes' boxes are worked out in (web/draw-cull.js): the frame, the walls' height and lines (ShellPaint's
    // plan of the scene's Built), the bake's k.
    cullFrame(of) {
      const built = SceneLayout.paintOf(of),
        p = built && built.shell ? ShellPaint.plan(built) : null,
        k = this.islandCache ? this.islandCache.k : this.k || 1;
      return { OX, OY, TW, TH, lift: FLOOR_Z + 8, wall: WALL + 3, k, lines: p ? [...p.lines, ...p.other] : null };
    }
    // The cells the view can show this frame, or null (all): what the floor's overlay leaves out past them.
    viewCells() {
      const v = this.cullView;
      if (!v) return null;
      const C = this.cellCull || (this.cellCull = { OX: 0, OY: 0, TW: 0, TH: 0, lift: 0, out: new Float64Array(4) });
      (C.OX = OX), (C.OY = OY), (C.TW = TW), (C.TH = TH), (C.lift = FLOOR_Z + 8);
      return DrawCull.cells(v, C, C.out);
    }
    // Whether an actor at (x, y), up px tall, meets the view (none: every one does).
    walkSees(x, y, up) {
      const v = this.walkState.v;
      return !v || DrawCull.actor(v, OX + (x - y) * TW, OY + (x + y) * TH, up);
    }
    // An actor's slot at (x, y), z its depth of today (BuildOrder.actorSlot); in an item's rectangle (a chair, the
    // arcade's spot), after that item when z is at least its depth, as phase 1 merged them.
    walkSlot(x, y, z) {
      const { draw, grid, S } = this.walkState,
        s = SceneLayout.order.actorSlot(draw, grid, x, y, z),
        c = grid.idx(Math.floor(x), Math.floor(y)),
        i = c < 0 ? -1 : S.inside[c];
      return i >= 0 && z >= draw.nodes[i].z && s <= i ? i + 1 : s;
    }
    // An actor of this frame (a record reused frame to frame).
    walkPut(kind, ref, slot, d) {
      const w = this.walkState,
        a = w.actors[w.m] || (w.actors[w.m] = { kind: '', ref: null, slot: 0, d: 0 });
      w.m++;
      a.kind = kind;
      a.ref = ref;
      a.slot = slot;
      a.d = d;
    }
    // Entry k goes with node i: into its list, by depth (pushed order at an equal depth).
    walkHost(i, k) {
      const { head, next, items } = this.walkState,
        z = items[k].z;
      if (head[i] < 0 || items[head[i]].z > z) {
        next[k] = head[i];
        head[i] = k;
        return;
      }
      let j = head[i];
      while (next[j] >= 0 && items[next[j]].z <= z) j = next[j];
      next[k] = next[j];
      next[j] = k;
    }
    walkNode(node, i) {
      const w = this.walkState,
        { S, G, items, next } = w,
        kind = S.kind[i];
      // off the view: not drawn, nor what goes with it (web/draw-cull.js)
      if (w.v && !DrawCull.sees(w.v, S.box, i)) return;
      // a wall strip and a rim: ShellPaint (web/shell-paint.js)
      if (kind === NODE_DRAW.WALL) return this.shellStrip(G, node.ref, S.band[i * 2], S.band[i * 2 + 1]);
      if (kind === NODE_DRAW.RIM) return ShellPaint.rim(G, S.run[i]);
      // its own pieces (or the frame's entry, at the node's depth), merged by depth with the entries that go with it
      let h = w.head[i];
      const list = kind === NODE_DRAW.ENTRY ? null : S.own[i],
        n = kind === NODE_DRAW.ENTRY ? 1 : list ? list.length : 0;
      for (let p = 0; p < n; p++) {
        const z = list ? list[p].z : node.z;
        for (; h >= 0 && items[h].z < z; h = next[h]) this.walkWith(items[h]);
        if (list) this.walkPiece(list[p]);
        else if (w.entryOf[i] >= 0) this.walkEntry(items[w.entryOf[i]]);
      }
      for (; h >= 0; h = next[h]) this.walkWith(items[h]);
    }
    // A node's entry of the frame, and an entry drawn with a node.
    walkEntry(e) {
      e.f();
    }
    walkWith(e) {
      e.f();
    }
    walkPiece(p) {
      const w = this.walkState,
        G = w.G;
      if (p.g === OWN.PROP) this.walkStamp(p.o);
      else if (p.g === OWN.TREE) w.plant(this, G.ctx, p.o, w.t, this.k, w.dusk);
      else if (p.g === OWN.SEG) this.drawSeg(G, p.o, w.own);
      else if (p.g === OWN.PAINT) p.o.draw(G, this);
      else drawFixture(G, G.th, p);
    }
    // A sprite of the island's bake, with the lamp's pool or the pavilion's lantern over it.
    walkStamp(p) {
      const { ctx } = this.walkState.G,
        k = this.k,
        env = this.env,
        t = this.walkState.t;
      // (on the large island under the frame's scale, a device px to a device px: no setTransform, web/draw-sprite.js)
      if (DrawSprite.state.now) ctx.drawImage(p.img, p.dx / k, p.dy / k, p.img.width / k, p.img.height / k);
      else {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(p.img, p.dx, p.dy);
        ctx.setTransform(k, 0, 0, k, 0, 0);
      }
      if (p.lamp >= 0 && env) IslandLife.drawLampLight(ctx, ISLAND, PG, p.lamp, t, env);
      // the pavilion's lantern glows over its own sprite (web/island-life.js, when it draws one)
      if (p.lantern && env && IslandLife.drawLanternLight) IslandLife.drawLanternLight(ctx, ISLAND, PG, t, env, p.pav);
    }
    // (someone idle at a mirror-flipped piece's spot, a.mir, is drawn mirrored round their own column; a sleeper at a
    // flipped desk, with it, round the desk's: GĐ5 Q15, ItemPaint.mirror)
    walkActor(a) {
      const { G, t, dfB, snB } = this.walkState;
      if (a.kind === 'person') {
        const p = a.ref;
        if (!(p.mir && p.actNow && !p.moving && p.status === 'idle')) return this.drawPerson(G, p);
        ItemPaint.mirrorOn(G.ctx, Math.round(OX + (p.x - p.y) * TW));
        this.drawPerson(G, p);
        G.ctx.restore();
      } else if (a.kind === 'dog') this.drawDog(G, a.ref, t, dfB, snB);
      else if (a.kind === 'entry') a.ref.f();
      else if (a.kind === 'sleeper') {
        const d = a.ref.mir ? this.deskOf(a.ref) : null;
        if (!(d && d.f)) return this.drawSleeper(G, a.ref);
        ItemPaint.mirrorOn(G.ctx, OX + (d.gx - d.gy) * TW);
        this.drawSleeper(G, a.ref);
        G.ctx.restore();
      } else if (a.kind === 'zzz') this.drawZzz(G, a.ref);
      else this.walkStamp(a.ref.o);
    }
    // A sleeper's Z's rising off the head.
    drawZzz(G, a) {
      // (headPos's pair read by index: no iterator a frame, GĐ5 Task 14)
      const { ctx, th, t } = G,
        h = this.headPos(a),
        hx = h[0],
        hy = h[1];
      for (let k = 0; k < 3; k++) {
        const p = (t * 0.5 + k * 0.33) % 1;
        ctx.globalAlpha = Math.min(1, (1 - p) * 1.4);
        text3(ctx, 'Z', hx - 2 + p * 8 + Math.sin(p * 6) * 2, hy - 4 - p * 22, th.stroke ? '#33415c' : '#e6e9ef');
        ctx.globalAlpha = 1;
      }
    }
  },
);
