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
import { BEARS, DESKS, DOG_HOUSES, ISLAND, PG, currentScene } from './office-scene.js';
import { POTS, SHELF } from './office-instances.js';
import { EventLogic } from './event-logic.js';
import { IslandLife } from './island-life.js';
import { text3 } from './office-util.js';
import { ClaudeOffice, mixin } from './office.js';
import { ShellPaint } from './shell-paint.js';

const walker = a => !a.sleeping && !a.seated && !a.wcIn;

mixin(
  ClaudeOffice,
  class {
    // The walk's state for the current scene, its bake's props and holiday tree (hv, held(d); plant paints one at
    // dusk); the frame's list of entries, emptied, for its loops to push to.
    walkBegin(G, props, hv, held, plant, dusk) {
      const of = currentScene();
      let w = this.walkState;
      if (!w || w.of !== of || w.props !== props || w.hv !== hv) {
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
            pavilion: ISLAND.pavilion,
          });
        w = this.walkState = {
          ...{ of, props, hv, S, draw, grid, items: (w && w.items) || [], actors: [], m: 0 },
          ...{
            entryOf: new Int32Array(n),
            head: new Int32Array(n),
            next: new Int32Array(64),
          },
          looseSlot: S.loose.map(l => SceneLayout.order.actorSlot(draw, grid, l.x, l.y, l.z)),
        };
        w.drawNode = (node, i) => this.walkNode(node, i);
        // what lies flat with no loop of its own, pushed each frame for the flat pass (entries made once)
        w.flat = S.flat.map(e => ({ flat: true, z: e.z, node: e.id, f: () => e.o.draw(w.G, this) }));
        w.drawActor = a => this.walkActor(a);
      }
      w.G = G;
      w.plant = plant;
      w.dusk = dusk;
      w.items.length = 0;
      for (const e of w.flat) w.items.push(e);
      return w.items;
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
      for (const d of this.dogs) {
        const z = d.x + d.y;
        this.walkPut('dog', d, this.walkSlot(d.x, d.y, z), z);
      }
      for (const a of this.agents) {
        // a sleeper's desk by its id (a draft may have taken it away, or renumbered DESKS: web/office-zones.js deskIx)
        const ix = a.sleeping ? this.deskIx(a) : -1;
        if (ix >= 0) {
          const d = DESKS[ix],
            z = d.gx + d.gy + 0.5,
            i = S.at.get(d);
          this.walkPut('sleeper', a, SceneLayout.order.actorSlot(draw, grid, d.gx, d.gy, z), z);
          this.walkPut('zzz', a, i === undefined ? 0 : i + 1, z + 1.5);
        } else if (walker(a)) {
          const z = a.x + a.y + (a.stool ? 0.1 : 0);
          this.walkPut('person', a, this.walkSlot(a.x, a.y, z), z);
        }
      }
      for (let j = 0; j < S.loose.length; j++) this.walkPut('prop', S.loose[j], w.looseSlot[j], S.loose[j].z);
      SceneLayout.order.walk(draw, w.actors, w.m, w.drawNode, w.drawActor);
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
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(p.img, p.dx, p.dy);
      ctx.setTransform(k, 0, 0, k, 0, 0);
      if (p.lamp >= 0 && env) IslandLife.drawLampLight(ctx, ISLAND, PG, p.lamp, t, env);
      // the pavilion's lantern glows over its own sprite (web/island-life.js, when it draws one)
      if (p.lantern && env && IslandLife.drawLanternLight) IslandLife.drawLanternLight(ctx, ISLAND, PG, t, env);
    }
    walkActor(a) {
      const { G, t, dfB, snB } = this.walkState;
      if (a.kind === 'person') this.drawPerson(G, a.ref);
      else if (a.kind === 'dog') this.drawDog(G, a.ref, t, dfB, snB);
      else if (a.kind === 'entry') a.ref.f();
      else if (a.kind === 'sleeper') this.drawSleeper(G, a.ref);
      else if (a.kind === 'zzz') this.drawZzz(G, a.ref);
      else this.walkStamp(a.ref.o);
    }
    // A sleeper's Z's rising off the head.
    drawZzz(G, a) {
      const { ctx, th, t } = G,
        [hx, hy] = this.headPos(a);
      for (let k = 0; k < 3; k++) {
        const p = (t * 0.5 + k * 0.33) % 1;
        ctx.globalAlpha = Math.min(1, (1 - p) * 1.4);
        text3(ctx, 'Z', hx - 2 + p * 8 + Math.sin(p * 6) * 2, hy - 4 - p * 22, th.stroke ? '#33415c' : '#e6e9ef');
        ctx.globalAlpha = 1;
      }
    }
  },
);
