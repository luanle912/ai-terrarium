import { tr } from './i18n.js';
import { WorldLogic } from './world-logic.js';
import { PeopleLogic } from './people-logic.js';
import { RestroomLogic } from './restroom-logic.js';
import { SeasonLogic } from './season-logic.js';
import { PropUse } from './prop-use.js';
import { FateLogic } from './fate-logic.js';
import { EventIdle } from './event-idle.js';
import { TeleportLogic } from './teleport-logic.js';
import { SnowLogic } from './snow-logic.js';
import {
  CRITTER_PLACES,
  DEPT_PAL,
  DESKS,
  EVENT_IDLE,
  FATE_PLACES,
  H,
  IDLE_SPOTS,
  LAWN_WALK,
  OWN,
  SIM_DEPTS,
  W,
  onFloorAt,
} from './office-scene.js';
import { ERRS, PERM, ST, TALK, TOOLS, bfs, clock, cwdKey, pick, rnd, shortOf, startCell } from './office-util.js';
import { ClaudeOffice, mixin } from './office.js';
import './office-goals.js';
import './office-zones.js';
import './office-arrive.js';
import './office-teleport.js';
import { SceneKeys } from './office-rebuilt.js';
import { deskRot, deskX, deskY } from './desk-at.js';
import { Rot } from './rot.js';
// The lawn's cells (LAWN_WALK, 'x,y') as numbers, made again when the scene's set is another: whether a cell is lawn
// asked every frame with no key string made (GĐ5 Q18)
let lawnOf = null,
  lawnNum = null;
const cellNum = (x, y) => (x + 4096) * 8192 + (y + 4096);
const ON_LAWN = (x, y) => {
  if (lawnOf !== LAWN_WALK || lawnNum.size !== LAWN_WALK.size) {
    lawnNum = new Set();
    for (const k of LAWN_WALK) lawnNum.add(cellNum(+k.slice(0, k.indexOf(',')), +k.slice(k.indexOf(',') + 1)));
    lawnOf = LAWN_WALK;
  }
  return lawnNum.has(cellNum(Math.floor(x), Math.floor(y)));
};
// a cell's middle, a step of a new walk (pathTo)
const cellMid = p => [p[0] + 0.5, p[1] + 0.5];
// One person as the dogs see them (stepDogs: kept, filled in each frame)
const seenBy = () => ({ id: 0, x: 0, y: 0, act: null, at: false });
// Agents: the simulated office and the live feed, desks and departments (where each goes next: office-goals.js).
mixin(
  ClaudeOffice,
  class {
    startSource() {
      if (this.ownMode && this.isLive) return void this.ownSource(); // (the hub's stream: web/own-boot.js)
      if (this.viewMode && this.isLive) return void this.viewSource(); // (the view port's stream: web/view-boot.js)
      this.es && this.es.close();
      this.es = null;
      this.agents = [];
      this.goneSids = new Map();
      this.depts = new Map();
      this.firstSnap = true;
      if (this.isLive) {
        const url = this.state.endpoint || 'http://localhost:4317/events';
        this.setState({ live: 'connecting', sel: null });
        try {
          const es = new EventSource(url);
          this.es = es;
          es.onopen = () => this.setState({ live: 'ok', authNeeded: false });
          es.onerror = () => {
            this.setState({ live: 'error' });
            // Closed for good (the server answered, but not with a stream: no retry follows): asked once with a plain
            // GET whether this page has no web session (401, SEC-12); then it shows how to open the page again.
            if (es.readyState === 2 && this.es === es)
              fetch(new URL('/snapshot', new URL(url, location.href)).href, { cache: 'no-store' }).then(
                r => r.status === 401 && this.es === es && this.setState({ authNeeded: true }),
                () => {},
              );
          };
          es.onmessage = e => {
            try {
              const snap = JSON.parse(e.data);
              // what the local server shares with its pages, the settings and the layout (ClaudeOffice.fromServer)
              this.fromServer(snap, url);
              // (the page still waits for its first layout, FW3 M6: the newest snapshot seats them once it comes)
              if (this.layoutSync && this.layoutSync.held) return void (this.heldSnap = snap);
              this.syncLive(snap);
              this.state.live !== 'ok' && this.setState({ live: 'ok' });
            } catch (err) {}
          };
        } catch (e) {
          this.setState({ live: 'error' });
        }
      } else {
        this.setState({ live: 'off', sel: null });
        const n = this.state.agentCount;
        for (let i = 0; i < n; i++) this.addAgent({ seated: true });
      }
    }

    // The first layout has come (or the wait is over, FW3 M6, LayoutSync.boot): the newest snapshot held back while
    // the page waited seats its sessions now, on the island they belong to.
    layoutReleased() {
      const snap = this.heldSnap;
      this.heldSnap = null;
      if (snap && this.isLive) this.syncLive(snap);
    }

    dept(key, label) {
      if (!this.depts.has(key))
        this.depts.set(key, {
          key,
          label: label || shortOf(key),
          color: DEPT_PAL[this.depts.size % DEPT_PAL.length],
          n: 0,
        });
      return this.depts.get(key);
    }
    // (colOwners, freeDeskFor: by zone and project, web/office-zones.js)
    freeDesk() {
      const used = new Set(this.agents.filter(a => !a.gone).map(a => a.desk));
      for (let i = 0; i < DESKS.length; i++) if (!used.has(i)) return i;
      return -1;
    }

    addAgent({ seated, parent, live, deptKey }) {
      let dk;
      if (parent) dk = parent.dept;
      else if (live) {
        const p = live.parentId && this.agents.find(x => x.sid === live.parentId);
        const own = live.project || cwdKey(live.cwd) || live.name;
        dk = p ? p.dept : (own ? this.dept(own) : this.dept(tr('office.dept.other'), tr('office.dept.otherShort'))).key;
      } else {
        dk = deptKey;
        if (!dk) {
          const c = SIM_DEPTS.map(([k, l]) => [
            this.dept(k, l),
            this.agents.filter(a => a.dept === k && !a.leaving && !a.parent).length,
          ]);
          const min = Math.min(...c.map(x => x[1]));
          const pool = c.filter(x => x[1] <= min + 1);
          dk = pick(pool)[0].key;
        }
      }
      const Dp = this.dept(dk);
      // no desk free: they stand and work (web/office-rebuilt.js standGoal), never turned away; a sub-agent at the free
      // desk nearest its parent's in the zone, else beside its parent (GĐ5 Q6, web/office-zones.js nearDeskFor)
      const own = parent ? this.nearDeskFor(parent) : -1,
        desk = parent ? (own >= 0 ? own : parent.desk) : this.freeDeskFor(dk);
      const num = parent ? 0 : ++Dp.n;
      const d = DESKS[desk],
        at = !!(seated && !parent && d),
        id = ++this.seq,
        now = Date.now();
      // Man or woman and the whole look come from the session id (PeopleLogic), so a reload never changes anyone.
      const sid = live ? live.id : 'sess_' + Math.random().toString(36).slice(2, 10),
        look = PeopleLogic.look(sid);
      const a = {
        id,
        desk,
        deskId: parent && own < 0 ? (parent.deskId ?? null) : SceneKeys.deskId(desk),
        parent: parent ? parent.id : null,
        subDesk: own >= 0,
        dept: dk,
        name: live
          ? (live.name || dk) + (parent || live.parentId ? ' · sub-agent' : '')
          : parent
            ? parent.short.toLowerCase() + '-subagent'
            : dk + ' #' + num,
        short: parent ? parent.short.slice(0, 3) + '·' : Dp.label + (num || ''),
        gender: look.gender,
        look,
        skin: look.skin,
        hair: look.hair,
        acc: look.acc,
        pants: look.legs,
        shirt: Dp.color,
        sid,
        model: live ? live.model || '—' : Math.random() < 0.6 ? 'claude-sonnet' : 'claude-opus',
        cwd: live ? live.cwd || '—' : '~/code/' + dk,
        status: seated && !parent ? 'working' : 'entering',
        tool: pick(TOOLS),
        msg: '',
        target: null,
        tokens: Math.floor(rnd(2000, 40000)),
        hist: [],
        until: now + rnd(500, 4000),
        jobs: parent ? Math.floor(rnd(2, 5)) : 0,
        leaving: false,
        sleeping: false,
        x: at ? deskX(d, 1, 1.45) : 0,
        y: at ? deskY(d, 1, 1.45) : 0,
        path: [],
        goalKey: at ? 'seat' : null,
        moving: false,
        dirFront: true,
        seated: at,
        seatFront: at && Rot.isBack(deskRot(d), 'sw'),
        idleSpot: null,
        spotKey: null,
        idleT: 0,
        stool: false,
        actNow: null,
        // (the teleport, web/teleport-logic.js: set at a goal change; here from the start, so every person keeps one
        // shape and updateAgent's numbers stay unboxed, GĐ5 Q18)
        tp: null,
      };
      // not seated: a new session arrives (web/office-arrive.js: by the dock or a lawn cell, a scene playing; on the
      // hub by the door); one of the first snapshot with no desk stands at their place at once (GĐ5 Q3); a sub-agent
      // comes in by the door of its desk's building (entryFor), its first route from its inner cell (a.from, while it
      // still stands where it came in)
      if (!at) {
        const g = seated && !parent ? this.goalFor(a) : null;
        if (g && g.key.startsWith('stand:')) {
          [a.x, a.y] = g.pt;
          a.goalKey = g.key;
          if (g.spot) a.dirFront = g.spot.front; // (facing as their half of the group does, GĐ5 Q5)
        } else if (!parent && !seated) this.arriveStart(a);
        else {
          a.from = this.entryFor(a);
          [a.x, a.y] = a.from.pt;
        }
      }
      this.agents.push(a);
      this.log(
        a,
        parent
          ? tr('office.log.spawnedBy', { parent: parent.short })
          : seated
            ? tr('office.log.running')
            : tr('office.log.sessionStarted'),
      );
      return a;
    }
    log(a, text) {
      a.hist.unshift({ t: clock(), text });
      if (a.hist.length > 7) a.hist.pop();
    }
    byId(id) {
      const list = this.agents;
      for (let i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
      return undefined;
    }
    leave(a, why = 'missing') {
      if (a.leaving) return;
      a.leaving = true;
      EventIdle.offRink(a, EVENT_IDLE, CRITTER_PLACES.water);
      a.leftWhy = why;
      a.status = 'leaving';
      this.standLeave(a); // their place to stand is free for the next (web/office-rebuilt.js)
      this.log(a, tr('office.log.sessionEnded'));
      if (WorldLogic.leaveGone(document.visibilityState)) return void (a.gone = true);
      // the door nearest to where they stand, or the dock (web/office-zones.js exitFor, GĐ5 Q4)
      a.exitAt = this.exitFor(a);
      this.pickFate(a);
    }
    // How they go (web/fate-logic.js): out of the door nearest to them (a.exitAt), or some other way that suits the
    // weather, at a spot on the lawn, in the lake or a few steps along the way. A spot nobody can walk to falls back to
    // the door.
    pickFate(a) {
      const way = bfs(startCell(a.x, a.y), (a.exitAt || this.exitFor(a)).tile);
      a.fate = FateLogic.pick(this.fateCtx(), Math.random, this.lastFate, this.forceFate);
      a.fateGoal = FateLogic.goal(a.fate, FATE_PLACES, way, Math.random);
      if (a.fateGoal && !bfs(startCell(a.x, a.y), a.fateGoal.tile).length) a.fateGoal = null;
      if (!a.fateGoal) a.fate = 'exit';
      this.lastFate = a.fate;
    }
    // Finished sub-agents walk out 3 s after their 'done' (called from frame and from the hidden-tab timer).
    doneSweep(now) {
      // (an indexed loop: run every frame, GĐ5 Q18; leave() takes nobody out of the list)
      for (let i = 0, L = this.agents; i < L.length; i++) if (WorldLogic.doneDue(L[i], now)) this.leave(L[i], 'done');
    }
    setWork(a) {
      a.status = 'working';
      a.target = null;
      a.tool = pick(TOOLS);
      a.until = Date.now() + rnd(2500, 6500) / this.speed;
      this.log(a, a.tool[0] + ' · ' + a.tool[1]);
    }

    simTick() {
      if (this.state.paused || this.isLive || this.building) return;
      const now = Date.now(),
        sp = this.speed;
      for (const a of [...this.agents]) {
        if (a.leaving) continue;
        if (a.status === 'working') a.tokens += Math.floor(rnd(20, 120));
        if (a.status === 'entering') {
          // (one with no desk starts once at the place they stand: office-rebuilt.js)
          if (a.seated || (a.desk < 0 && !a.parent && !a.moving && (a.goalKey || '').startsWith('stand:')))
            this.setWork(a);
          continue;
        }
        if (a.waitSub) {
          const s = this.byId(a.waitSub);
          if (!s || s.leaving) {
            a.waitSub = null;
            this.log(a, tr('office.log.subagentReturned'));
            this.setWork(a);
          }
          continue;
        }
        if (now < a.until) continue;
        const s = a.status;
        if (s === 'talking' || s === 'waiting') {
          this.log(a, tr('office.log.backToDesk'));
          this.setWork(a);
          continue;
        }
        if (s === 'permission') {
          this.log(a, this.state.autoApprove ? tr('office.log.autoApproved') : tr('office.log.approvalTimedOut'));
          this.setWork(a);
          continue;
        }
        if (s === 'error') {
          this.log(a, tr('office.log.fixAndRetry'));
          this.setWork(a);
          continue;
        }
        if (a.parent) {
          if (s === 'done') {
            this.leave(a);
            continue;
          }
          if (--a.jobs <= 0) {
            a.status = 'done';
            a.until = now + 2200 / sp;
            this.log(a, tr('office.log.doneReportTo', { parent: (this.byId(a.parent) || {}).short }));
            continue;
          }
        }
        const all = this.agents.filter(o => o !== a && !o.leaving && o.status !== 'entering'),
          mates = all.filter(o => o.dept === a.dept);
        const others = mates.length && Math.random() < 0.55 ? mates : all;
        const r = Math.random();
        if (r < 0.36) this.setWork(a);
        else if (r < 0.48) {
          a.status = 'thinking';
          a.until = now + rnd(2000, 4000) / sp;
        } else if (r < 0.61 && others.length && !a.parent) {
          const t = pick(others);
          a.status = 'talking';
          a.target = t.id;
          a.msg = pick(TALK);
          a.until = now + rnd(7000, 10000) / sp;
          this.log(a, tr('office.log.visitDesk', { name: t.short, topic: a.msg }));
        } else if (r < 0.68 && others.length && !a.parent) {
          const t = pick(others);
          a.status = 'waiting';
          a.target = t.id;
          a.msg = tr('office.sim.waitOutput', { name: t.short });
          a.until = now + rnd(8000, 12000) / sp;
          this.log(a, tr('office.log.goWait', { name: t.short }));
        } else if (r < 0.75) {
          a.status = 'permission';
          a.msg = pick(PERM);
          a.until = now + (this.state.autoApprove ? 2500 : 14000) / sp;
          this.log(a, tr('office.log.askPermission', { request: a.msg }));
        } else if (r < 0.81) {
          a.status = 'error';
          a.msg = pick(ERRS);
          a.until = now + 2600 / sp;
          this.log(a, tr('office.log.error', { error: a.msg }));
        } else if (r < 0.87) {
          a.status = 'idle';
          a.until = now + rnd(9000, 15000) / sp;
        } else if (r < 0.92) {
          a.status = 'done';
          a.until = now + 2500 / sp;
          this.log(a, tr('office.log.taskDone'));
        } else if (!a.parent && this.agents.filter(o => o.parent && !o.leaving).length < 3 && this.freeDesk() >= 0)
          this.spawnSub(a);
        else this.setWork(a);
      }
    }
    spawnSub(a) {
      const sub = this.addAgent({ parent: a });
      if (!sub) return this.setWork(a);
      a.status = 'waiting';
      a.target = sub.id;
      a.waitSub = sub.id;
      a.msg = tr('office.sim.waitSubagent', { name: sub.short });
      a.tool = ['Task', 'spawn sub-agent'];
      this.log(a, 'Task → spawn sub-agent');
    }

    syncLive(snap) {
      // the server's recent project names (the Zone tool lists them with no session open), kept while building too
      if (Array.isArray(snap.recentProjects)) this.recentProjects = snap.recentProjects;
      // while building the island stands still: the newest snapshot waits, leaveBuild applies it (web/office-build.js);
      // the zone panel's projects follow it (web/office-build-ui.js buildUi, asked on the builder's tick)
      if (this.building) return void (this.pendingSnap = snap);
      if (snap.usage) this.usage = snap.usage;
      // The 5H / 7D limits exist only with a claude.ai plan: the server says whether one is known (lib/usage.js).
      // An older server sends no usagePlan, and the board shows as before.
      if ('usagePlan' in snap) this.usagePlan = snap.usagePlan;
      if (snap.version) this.serverVersion = snap.version;
      const list = ((snap && snap.sessions) || [])
        .slice()
        .sort((a, b) => (!a.parentId ? 0 : 1) - (!b.parentId ? 0 : 1));
      // Who walked out and why (WorldLogic.goneStep): a finished sub-agent stays out while still listed; one that left
      // because its session vanished (island offline or private) comes back when listed again.
      // A hidden tab never runs frame, so agents marked gone there are dropped here, remembering why they left.
      if (this.agents.some(a => a.gone)) {
        for (const a of this.agents) if (a.gone) this.goneSids.set(a.sid, a.leftWhy || 'missing');
        this.agents = this.agents.filter(a => !a.gone);
      }
      const listed = new Set(list.map(s => s.id));
      const { skip, gone } = WorldLogic.goneStep(this.goneSids, listed);
      // Unlisted agents leave first, so in a hidden tab (where leaving frees the desk at once) a snapshot that swaps
      // every session still finds desks for the new ones.
      this.agents.forEach(a => {
        if (!listed.has(a.sid)) this.leave(a);
      });
      for (const s of list) {
        if (skip.has(s.id)) continue;
        let a = this.agents.find(x => x.sid === s.id && !x.leaving);
        const back = !a && this.agents.find(x => x.sid === s.id && x.leaving && !x.gone);
        if (back) {
          // still on the way out: back to the desk
          if (back.leftWhy !== 'missing') continue;
          back.leaving = false;
          back.goalKey = null;
          back.exitAt = null;
          a = back;
        }
        if (!a) {
          let par = null;
          if (s.parentId) {
            par = this.agents.find(x => x.sid === s.parentId && !x.leaving && !x.gone);
          }
          a = this.addAgent({ seated: this.firstSnap && !par, parent: par, live: s });
          if (!a) continue;
          if (this.firstSnap && a.subDesk) {
            // (of the first snapshot at a desk of its own: seated there at once, as anyone of it with a desk)
            const d = DESKS[a.desk];
            Object.assign(a, {
              x: deskX(d, 1, 1.45),
              y: deskY(d, 1, 1.45),
              seated: true,
              seatFront: Rot.isBack(deskRot(d), 'sw'),
              moving: false,
              path: [],
            });
            a.goalKey = 'seat';
          } else if (this.firstSnap && par && DESKS[par.desk]) {
            const d = DESKS[par.desk];
            a.x = deskX(d, 2.45, 0.55);
            a.y = deskY(d, 2.45, 0.55);
            a.moving = false;
            a.path = [];
            a.goalKey = 'sub' + a.parent + '-0';
          }
        }
        if (s.parentId) {
          const p = this.agents.find(x => x.sid === s.parentId && !x.gone);
          if (p) {
            a.parent = p.id;
            // (its own desk, or beside its parent at theirs: subSeat, web/office-zones.js)
            if (!a.subDesk && a.desk !== p.desk) this.subSeat(a, p);
          }
        }
        // (while their arrival plays they are entering: web/office-arrive.js)
        if (!a.arrive) a.status = ST[s.status] ? s.status : 'working';
        a.tool = [s.tool || '', s.detail || ''];
        a.msg = s.detail || '';
        a.tokens = s.tokens || 0;
        a.model = s.model || a.model;
        a.cwd = s.cwd || a.cwd;
        a.name = s.name || a.name;
        a.liveHist = s.recent || null;
        const t = s.waitingOn && this.agents.find(x => x.sid === s.waitingOn && !x.gone);
        a.target = t ? t.id : null;
        if (a.status === 'talking' && s.talkingTo) {
          const tgt = this.agents.find(
            x => !x.leaving && (x.name === s.talkingTo || x.short === s.talkingTo || x.sid === s.talkingTo),
          );
          if (tgt) a.target = tgt.id;
        }
        // (the local page's waiting is on another session: with none found it is at work; the hub's is on the
        // human, a question or input, and stays waiting: web/own-boot.js ownSessions, WorldLogic.clientAgents)
        a.waitHuman = !!s.waitHuman && a.status === 'waiting';
        if (a.status === 'waiting' && !a.target && !a.waitHuman) a.status = 'working';
        if (a.parent && s.status === 'done') {
          if (!a.doneAt) a.doneAt = Date.now();
        } else a.doneAt = 0;
      }
      this.goneSids = gone;
      this.firstSnap = false;
    }

    updateAgent(a, dt) {
      // arriving (web/office-arrive.js): they stand still in the scene until it is over
      if (a.arrive && this.arriveStep(a, dt)) return;
      if (a.status !== 'idle' && a.sleeping) {
        // woken: back in the chair; with no desk (B14, a layout took it) up on their feet, to find their place
        const d = DESKS[a.desk];
        a.sleeping = false;
        a.seated = !!d;
        a.seatFront = !!d && Rot.isBack(deskRot(d), 'sw');
        a.moving = false;
        a.path = [];
        a.goalKey = d ? 'seat' : null;
        if (d) (a.x = deskX(d, 1, 1.45)), (a.y = deskY(d, 1, 1.45));
      }
      if (a.sleeping) return;
      const g = this.goalFor(a);
      if (g.key !== a.goalKey) {
        // A skater steps off the ice first; a bather going back to work (or mid-teleport) leaves from the pond.
        if (a.actNow === 'skate' || !(a.tp || g.key === 'seat' || g.key.startsWith('visit')))
          EventIdle.offRink(a, EVENT_IDLE, CRITTER_PLACES.water);
        const prev = { was: a.goalKey, hid: a.wcIn, stool: a.stool, act: a.actNow };
        a.goalKey = g.key;
        a.seated = false;
        a.seatFront = false;
        a.sleeping = false;
        a.stool = false;
        a.actNow = null;
        a.mir = false;
        a.fishDir = null;
        a.wcIn = false;
        if (!g.keepWc) a.wcT = 0;
        this.pathTo(a, g);
        a.tp = this.tpPlan(a, g.key, prev);
      }
      if (a.actNow && !a.path.length) a.idleT += dt * this.speed; // the stay at an idle spot, walking not counted
      if (a.linger > 0) a.linger -= dt * this.speed;
      if (a.hold > 0) a.hold -= dt * this.speed;
      if (a.tp && TeleportLogic.step(a, dt)) return; // held still while a teleport plays (web/teleport-logic.js)
      if (a.path.length) this.walkAlong(a, dt, g);
      // At a stall or the vanity: count the visit along (RestroomLogic.visit); while inside the stall, the person is
      // not drawn.
      else if (a.actNow === 'skate') EventIdle.skate(a, EVENT_IDLE.rink, dt * this.speed);
      else if (a.actNow === 'wc') {
        a.wcT = (a.wcT || 0) + dt * this.speed;
        a.wcIn = RestroomLogic.visit(a.wcT) === 'inside';
      }
    }

    // A step along a's path to goal g, this frame's dt (the walk apart from updateAgent: the engine keeps it compiled
    // as a whole, nothing made a frame, GĐ5 Q18)
    walkAlong(a, dt, g) {
      a.moving = true;
      let step = 2.6 * this.speed * dt;
      while (step > 0 && a.path.length) {
        const tx = a.path[0][0],
          ty = a.path[0][1],
          dx = tx - a.x,
          dy = ty - a.y,
          dist = Math.hypot(dx, dy);
        if (dist > 0.001) a.dirFront = dx + dy > 0.0001 ? true : dx + dy < -0.0001 ? false : a.dirFront;
        if (dist <= step) {
          a.x = tx;
          a.y = ty;
          a.path.shift();
          step -= dist;
        } else {
          a.x += (dx / dist) * step;
          a.y += (dy / dist) * step;
          step = 0;
        }
      }
      if (!a.path.length) {
        a.moving = false;
        if (g.key === 'seat') {
          a.seated = true;
          a.seatFront = !!g.seatFront;
        }
        if (g.key === 'sleep') a.sleeping = true;
        if (g.stool) a.stool = g.stool;
        if (g.key === 'exit') a.gone = a.exited = true;
        if (g.key === 'fate') a.gone = a.fated = true;
        a.dirFront = g.spot ? g.spot.front : false;
        if (g.spot) a.actNow = g.spot.act;
        a.fishDir = g.spot && g.spot.fishDir ? g.spot.fishDir : null;
        // (at a turned piece's spot that says mir, web/build-spots.js placed: drawn mirrored round their own column)
        a.mir = !!(g.mir || (g.spot && g.spot.mir));
      }
    }
    // The walk to a new goal g (run only when it changes): out on the lawn (the rest corner too) or in the restroom
    // block an agent paths from where it stands; anywhere else (e.g. just in through the door) it starts inside.
    pathTo(a, g) {
      const f = a.from,
        from = f && a.x === f.pt[0] && a.y === f.pt[1] ? f.tile : startCell(a.x, a.y);
      a.path = (g.via ? this.viaPath(from, g) : bfs(from, g.tile)).map(cellMid).concat([[g.pt[0], g.pt[1]]]);
      if (g.key === 'seat' && a.path.length > 1) a.path.splice(a.path.length - 2, 1);
      a.from = null;
    }

    // Which props are in use (web/prop-use.js) and how lit each one is, stepped with the simulation: two arrays per
    // scene, made again only when the number of desks changes, so the draw reads this.propLit[PropUse.ID.x] with
    // nothing allocated per frame.
    stepProps(dt) {
      const n = PropUse.size(DESKS.length);
      if (!this.propLit || this.propLit.length !== n) {
        const was = this.propLit;
        this.propOn = new Uint8Array(n);
        this.propLit = new Float32Array(n);
        if (was) this.propLit.set(was.subarray(0, Math.min(n, was.length)));
      }
      PropUse.mark(this.propOn, this.agents, IDLE_SPOTS);
      PropUse.ease(this.propLit, this.propOn, dt);
    }

    stepDogs(dt) {
      this.critterScene();
      const w = this.dogWorld,
        now = new Date();
      w.now += dt;
      w.hour = now.getHours() + now.getMinutes() / 60;
      w.snow = this.snowShown || 0;
      w.calm = !!(this.env && this.env.reduced);
      // In the rain or a storm they go into their houses: in once it is really raining, out once it has nearly
      // stopped, so a passing blend does not send them in and out.
      const fx = this.env && this.env.fx,
        wet = fx ? Math.max(fx.rain, fx.storm) : 0;
      w.wet = w.wet ? wet > 0.2 : wet > 0.4;
      w.frozen = SeasonLogic.look(this.seasonNow()).frozen;
      // People out on the lawn (down the stairs, bathing in the pond) are who the dogs run over to greet: on the user's
      // own island anyone on the lawn walked, off every floor (GĐ5 FW1 L1); on any other, as ever, in front of the
      // office (past the box W x H from the origin).
      // `act` is what they are doing, or the idle spot they are walking to, so a smoker is left alone on the way too.
      // People going to or at the restroom are left out altogether: the dogs leave them be.
      // (a list kept from frame to frame, as an array is read: length and [i]; its people kept and filled in, GĐ5 Q18)
      const seen = this.dogSeen || (this.dogSeen = { length: 0, [Symbol.iterator]: Array.prototype.values }),
        list = this.agents;
      let n = 0;
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        if (!((OWN ? !onFloorAt(a.x, a.y) : a.x >= W || a.y >= H) && !a.wcIn && !a.arrive && ON_LAWN(a.x, a.y)))
          continue;
        const act =
          a.actNow ||
          (a.status === 'idle' && a.idleSpot != null && IDLE_SPOTS[a.idleSpot] ? IDLE_SPOTS[a.idleSpot].act : null);
        if (act === 'wc') continue;
        const s = seen[n] || (seen[n] = seenBy());
        (s.id = a.id), (s.x = a.x), (s.y = a.y), (s.act = act);
        // arrived and doing it (the bench sitter gets a dog lying beside the bench, DogLogic 'company')
        s.at = !!a.actNow;
        n++;
      }
      seen.length = n;
      w.agents = seen;
      // (with a kennel or without: web/office-critters-sync.js)
      this.dogsStep(w, dt);
      this.stepPrints(dt, w);
    }
    // Footprints in lying snow (SnowLogic): whoever walks the lawn (off every floor: onFloorAt), person or dog, leaves
    // one every half tile.
    stepPrints(dt, w) {
      this.printNow = (this.printNow || 0) + dt;
      if (SnowLogic.depth(this.snowShown || 0) < 2 || w.calm) return;
      if (!this.prints) this.prints = SnowLogic.prints();
      for (const a of this.agents)
        if (!onFloorAt(a.x, a.y)) SnowLogic.walkPrint(this.prints, a, ON_LAWN, this.printNow);
      for (const d of this.dogs) if (d.act !== 'inside') SnowLogic.walkPrint(this.prints, d, ON_LAWN, this.printNow);
    }
  },
);
