import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const S = require('../hub/streams.js');
const { createStreams, LIMITS, PATCH_EVERY_MS, ISLAND_EVERY_MS, MAX_BUFFERED, PATCH_MAX_ROWS } = S;
const { createLive } = require('../hub/live.js');

const T0 = 1_800_000_000_000;

// A fake clock whose setInterval only fires inside advance().
function fakeClock() {
  const c = { t: T0 };
  const timers = new Map();
  let n = 0;
  c.now = () => c.t;
  c.setInterval = (fn, ms) => {
    const id = ++n;
    timers.set(id, { fn, ms, at: c.t + ms });
    return id;
  };
  c.clearInterval = (id) => timers.delete(id);
  c.advance = (ms) => {
    const end = c.t + ms;
    for (;;) {
      let next = null;
      for (const x of timers.values()) if (x.at <= end && (!next || x.at < next.at)) next = x;
      if (!next) break;
      c.t = next.at;
      next.at += next.ms;
      next.fn();
    }
    c.t = end;
  };
  c.size = () => timers.size;
  return c;
}

function fakeRes() {
  const r = { chunks: [], ended: false, writableLength: 0, handlers: {} };
  r.write = (c) => {
    if (r.ended) throw new Error('write after end');
    r.chunks.push(c);
    return true;
  };
  r.end = () => {
    r.ended = true;
  };
  r.on = (ev, fn) => {
    (r.handlers[ev] ||= []).push(fn);
  };
  r.emit = (ev) => (r.handlers[ev] || []).forEach((fn) => fn());
  r.events = () =>
    r.chunks
      .join('')
      .split('\n\n')
      .filter((b) => b.startsWith('event: '))
      .map((b) => {
        const lines = b.split('\n');
        const ev = { name: lines[0].slice(7) };
        for (const l of lines.slice(1)) {
          if (l.startsWith('data: ')) ev.data = JSON.parse(l.slice(6));
          if (l.startsWith('retry: ')) ev.retry = Number(l.slice(7));
        }
        return ev;
      });
  r.names = () => r.events().map((e) => e.name);
  r.take = () => {
    const e = r.events();
    r.chunks = [];
    return e;
  };
  return r;
}

let users = 0;
const who = (extra = {}) => {
  users++;
  return {
    userId: 'u' + users, tokenHash: 't' + users, ip: '10.0.' + Math.floor(users / 250) + '.' + (users % 250),
    islandId: null, role: 'user', waitlist: false, ...extra,
  };
};

function mk({ islands = 3, ...opts } = {}) {
  const clock = fakeClock();
  const hold = {};
  const live = createLive({ now: clock.now, onChange: (e) => hold.s && hold.s.onLive(e) });
  for (let i = 0; i < islands; i++) live.addIsland({ id: 'i' + i, name: 'isle-' + String(i).padStart(4, '0') });
  const streams = createStreams({
    live, now: clock.now, random: () => 0.5, setInterval: clock.setInterval, clearInterval: clock.clearInterval,
    check: () => true, ...opts,
  });
  hold.s = streams;
  return { clock, live, streams };
}

test('constants', () => {
  assert.deepEqual(LIMITS, { perUser: 5, perAccount: 8, perIp: 20, total: 5000 });
  assert.equal(PATCH_EVERY_MS, 5000);
  assert.equal(ISLAND_EVERY_MS, 1000);
  assert.equal(MAX_BUFFERED, 256 * 1024);
  assert.equal(PATCH_MAX_ROWS, 200);
});

test('a new list stream gets hello then world; a new watching stream gets hello then island', () => {
  const { streams, live } = mk();
  const a = fakeRes();
  const w = who({ islandId: 'i1', role: 'admin', waitlist: true });
  const r = streams.open(a, w, null);
  assert.equal(r.ok, true);
  assert.equal(typeof r.sid, 'string');
  const ev = a.events();
  assert.deepEqual(ev.map((e) => e.name), ['hello', 'world']);
  assert.equal(ev[0].data.sid, r.sid);
  assert.equal(ev[0].data.now, T0);
  assert.equal(typeof ev[0].data.retryMs, 'number');
  assert.deepEqual(ev[0].data.you, { islandId: 'i1', role: 'admin', waitlist: true });
  assert.deepEqual(ev[1].data, { islands: live.rows() });

  const b = fakeRes();
  streams.open(b, who(), 'i2');
  const eb = b.events();
  assert.deepEqual(eb.map((e) => e.name), ['hello', 'island']);
  assert.deepEqual(eb[1].data, JSON.parse(live.frame('i2')));
});

test('a row change reaches list streams in one patch after 5 s and never reaches watching streams', () => {
  const { streams, live, clock } = mk();
  const a = fakeRes();
  const b = fakeRes();
  streams.open(a, who(), null);
  streams.open(b, who(), 'i0');
  a.take();
  b.take();
  live.setName('i1', 'isle-renamed');
  live.addIsland({ id: 'i9', name: 'isle-new' });
  clock.advance(PATCH_EVERY_MS - 1);
  assert.deepEqual(a.names(), []);
  clock.advance(1);
  const ev = a.take();
  assert.deepEqual(ev.map((e) => e.name), ['world.patch']);
  assert.deepEqual(ev[0].data.rm, []);
  assert.deepEqual(ev[0].data.up.sort(), [live.row('i1'), live.row('i9')].sort());
  clock.advance(PATCH_EVERY_MS * 3);
  assert.deepEqual(a.names(), [], 'nothing changed, nothing sent');
  assert.equal(b.names().includes('world.patch'), false);
  assert.equal(b.names().includes('world'), false);
});

test('an id re-added and then removed in one window ends as rm; removed then re-added ends as up', () => {
  const { streams, live, clock } = mk();
  const a = fakeRes();
  streams.open(a, who(), null);
  a.take();
  live.addIsland({ id: 'x', name: 'isle-x' });
  live.removeIsland('x');
  live.setHidden('i0', true);
  live.setHidden('i0', false);
  clock.advance(PATCH_EVERY_MS);
  const [p] = a.take();
  assert.deepEqual(p.data.rm, ['x']);
  assert.deepEqual(p.data.up, [live.row('i0')]);
});

test('300 changed rows in one window become one world frame, not a patch', () => {
  const { streams, live, clock } = mk();
  const a = fakeRes();
  streams.open(a, who(), null);
  a.take();
  for (let i = 0; i < 300; i++) live.addIsland({ id: 'n' + i, name: 'new-' + i });
  clock.advance(PATCH_EVERY_MS);
  const ev = a.take();
  assert.deepEqual(ev.map((e) => e.name), ['world']);
  assert.equal(ev[0].data.islands.length, 303);
});

test('island frames are at most one a second; the first is immediate; the last state always arrives', () => {
  const { streams, live, clock } = mk();
  const b = fakeRes();
  streams.open(b, who(), 'i0');
  b.take();
  live.setRev('i0', 1);
  assert.deepEqual(b.take().map((e) => e.data.rev), [1], 'first change goes at once');
  clock.advance(100);
  live.setRev('i0', 2);
  clock.advance(100);
  live.setRev('i0', 3);
  assert.deepEqual(b.names(), [], 'held inside the window');
  clock.advance(ISLAND_EVERY_MS - 201);
  assert.deepEqual(b.names(), []);
  clock.advance(1);
  assert.deepEqual(b.take().map((e) => e.data.rev), [3], 'one trailing send with the last state');
  clock.advance(ISLAND_EVERY_MS * 5);
  assert.deepEqual(b.names(), []);
  live.setRev('i0', 4);
  assert.deepEqual(b.take().map((e) => e.data.rev), [4]);
});

test('everyone watching one island is written the same string object', () => {
  const { streams, live } = mk();
  const rs = [fakeRes(), fakeRes(), fakeRes()];
  for (const r of rs) streams.open(r, who(), 'i1');
  for (const r of rs) r.chunks = [];
  live.setRev('i1', 7);
  assert.equal(rs[0].chunks.length, 1);
  assert.equal(rs[1].chunks[0], rs[0].chunks[0]);
  assert.equal(rs[2].chunks[0], rs[0].chunks[0]);
  // and every list stream shares one world string
  const l1 = fakeRes();
  const l2 = fakeRes();
  streams.open(l1, who(), null);
  streams.open(l2, who(), null);
  assert.ok(l1.chunks.some((c) => l2.chunks.includes(c) && c.startsWith('event: world\n')));
});

test('watch null returns the stream to the list and sends world', () => {
  const { streams, live, clock } = mk();
  const b = fakeRes();
  const w = who();
  const { sid } = streams.open(b, w, 'i0');
  b.take();
  assert.equal(streams.watch(sid, w.tokenHash, null), 'ok');
  const ev = b.take();
  assert.deepEqual(ev.map((e) => e.name), ['world']);
  live.setRev('i0', 5);
  assert.deepEqual(b.names(), [], 'no longer watching');
  live.setName('i2', 'isle-zzz');
  clock.advance(PATCH_EVERY_MS);
  assert.deepEqual(b.names(), ['world.patch']);
  b.take();
  assert.equal(streams.watch(sid, w.tokenHash, 'i2'), 'ok');
  assert.deepEqual(b.take().map((e) => [e.name, e.data.id]), [['island', 'i2']]);
  assert.equal(streams.watch(sid, w.tokenHash, 'nope'), 'not_found');
  assert.equal(streams.watch('no-such-sid', w.tokenHash, 'i1'), 'no_stream');
});

test('watch with another session’s sid is refused', () => {
  const { streams } = mk();
  const a = fakeRes();
  const w = who();
  const { sid } = streams.open(a, w, null);
  a.take();
  assert.equal(streams.watch(sid, 'someone-else', 'i1'), 'not_yours');
  assert.deepEqual(a.names(), []);
});

test('a gone island sends unavailable to its watchers and rm to the list', () => {
  const { streams, live, clock } = mk();
  const a = fakeRes();
  const b = fakeRes();
  streams.open(a, who(), null);
  streams.open(b, who(), 'i1');
  a.take();
  b.take();
  live.setHidden('i1', true);
  const eb = b.take();
  assert.deepEqual(eb.map((e) => e.name), ['island', 'world'], 'unavailable, then a fresh list');
  assert.equal(eb[0].data.state, 'unavailable');
  assert.ok(!eb[1].data.islands.some((r) => r[0] === 'i1'), 'the fresh list no longer has it');
  live.setRev('i1', 9);
  live.setHidden('i1', false);
  clock.advance(PATCH_EVERY_MS);
  // b was taken off the island: it now gets list patches, not island frames
  assert.deepEqual(b.names(), ['world.patch']);
  const [p] = a.take();
  assert.equal(p.name, 'world.patch');
  assert.deepEqual(p.data.up, [live.row('i1')]);

  // a removed island
  const c = fakeRes();
  streams.open(c, who(), 'i2');
  c.take();
  a.take();
  live.removeIsland('i2');
  assert.deepEqual(c.take().map((e) => [e.name, e.data.state]), [['island', 'unavailable'], ['world', undefined]]);
  clock.advance(PATCH_EVERY_MS);
  const [q] = a.take();
  assert.deepEqual(q.data, { up: [], rm: ['i2'] });
});

test('the 6th stream of a user, the 21st of an IP and the 5001st overall are refused', () => {
  const { streams } = mk();
  const u = who({ ip: '1.1.1.1' });
  for (let i = 0; i < 5; i++) assert.equal(streams.open(fakeRes(), { ...u, tokenHash: 'h' + i }, null).ok, true);
  assert.deepEqual(streams.open(fakeRes(), u, null), { ok: false, reason: 'user_cap' });
  // view-only streams have their own per-device cap (2); they count toward the account total (8), not the 5 tabs
  const v = { ...u, own: 'i0', deviceId: 'd1' };
  assert.equal(streams.open(fakeRes(), v, null).ok, true);
  assert.equal(streams.open(fakeRes(), v, null).ok, true);
  assert.deepEqual(streams.open(fakeRes(), v, null), { ok: false, reason: 'device_cap' });

  for (let i = 0; i < 20; i++) assert.equal(streams.open(fakeRes(), who({ ip: '2.2.2.2' }), null).ok, true);
  assert.deepEqual(streams.open(fakeRes(), who({ ip: '2.2.2.2' }), null), { ok: false, reason: 'ip_cap' });

  const n = streams.count();
  for (let i = n; i < 5000; i++) assert.equal(streams.open(fakeRes(), who({ ip: 'ip' + i }), null).ok, true);
  assert.equal(streams.count(), 5000);
  assert.deepEqual(streams.open(fakeRes(), who({ ip: 'last' }), null), { ok: false, reason: 'hub_cap' });
});

test('an account holds at most perAccount (8) streams, browser and view-only together (review H2)', () => {
  const { streams } = mk();
  // 5 browser tabs, then its machines' view-only streams (who.userId = the island's owner) up to 8 in all
  const u = who();
  for (let i = 0; i < 5; i++) assert.equal(streams.open(fakeRes(), { ...u, tokenHash: 'h' + i }, null).ok, true);
  const v = (d) => ({ ...u, tokenHash: 'v' + d, own: 'i0', deviceId: d });
  assert.equal(streams.open(fakeRes(), v('d1'), null).ok, true);
  assert.equal(streams.open(fakeRes(), v('d1'), null).ok, true);
  const last = fakeRes();
  assert.equal(streams.open(last, v('d2'), null).ok, true);
  assert.deepEqual(streams.open(fakeRes(), v('d3'), null), { ok: false, reason: 'user_cap' });
  last.emit('close'); // a closed stream frees its place in the account total
  assert.equal(streams.open(fakeRes(), v('d3'), null).ok, true);

  // view-only streams first: they use up the account's browser tabs as well
  const o = who();
  for (let d = 0; d < 4; d++) {
    for (let k = 0; k < 2; k++) assert.equal(streams.open(fakeRes(), { ...o, own: 'i1', deviceId: 'e' + d }, null).ok, true);
  }
  assert.deepEqual(streams.open(fakeRes(), o, null), { ok: false, reason: 'user_cap' });
  assert.deepEqual(streams.open(fakeRes(), { ...o, own: 'i1', deviceId: 'e9' }, null), { ok: false, reason: 'user_cap' });
});

test('a closed res frees its slot; limits can be overridden', () => {
  const { streams } = mk({ limits: { perUser: 1 } });
  const u = who();
  const r = fakeRes();
  assert.equal(streams.open(r, u, null).ok, true);
  assert.deepEqual(streams.open(fakeRes(), u, null), { ok: false, reason: 'user_cap' });
  r.emit('close');
  assert.equal(streams.count(), 0);
  assert.equal(streams.open(fakeRes(), u, null).ok, true);
});

test('check() false on a ping closes the stream', () => {
  let allowed = true;
  const seen = [];
  const { streams, clock } = mk({
    check: (w) => {
      seen.push(w.userId);
      return allowed || w.userId !== bad.userId;
    },
  });
  const bad = who();
  const good = who();
  const a = fakeRes();
  const b = fakeRes();
  streams.open(a, bad, 'i0');
  streams.open(b, good, null);
  a.take();
  b.take();
  clock.advance(25_000);
  assert.deepEqual(a.events().map((e) => e.name), ['ping']);
  assert.equal(typeof a.events()[0].data.t, 'number');
  allowed = false;
  clock.advance(25_000);
  assert.equal(a.ended, true);
  assert.equal(b.ended, false);
  assert.equal(streams.count(), 1);
  assert.ok(seen.includes(bad.userId));
});

test('a check() that throws closes the stream too', () => {
  const { streams, clock } = mk({ check: () => { throw new Error('db down'); } });
  const a = fakeRes();
  streams.open(a, who(), null);
  clock.advance(25_000);
  assert.equal(a.ended, true);
  assert.equal(streams.count(), 0);
});

test('endUser, endSession and endDevice close those streams at once; notice reaches only that user', () => {
  const { streams } = mk();
  const u = who();
  const a = fakeRes();
  const b = fakeRes();
  const c = fakeRes();
  const d = fakeRes();
  streams.open(a, u, null);
  streams.open(b, { ...u, tokenHash: 'other' }, null);
  streams.open(c, who(), null);
  streams.open(d, who({ own: 'i0', deviceId: 'dev' }), null);
  streams.notice(u.userId, { kind: 'removed' });
  assert.deepEqual(a.events().at(-1), { name: 'notice', data: { kind: 'removed' } });
  assert.equal(c.names().includes('notice'), false);
  streams.endSession(u.tokenHash);
  assert.equal(a.ended, true);
  assert.equal(b.ended, false);
  streams.endUser(u.userId);
  assert.equal(b.ended, true);
  assert.equal(c.ended, false);
  streams.endDevice('dev');
  assert.equal(d.ended, true);
  assert.equal(streams.count(), 1);
});

test('a stream with more than 256 KB buffered is closed on the next write', () => {
  const { streams, live, clock } = mk();
  const a = fakeRes();
  const b = fakeRes();
  streams.open(a, who(), 'i0');
  streams.open(b, who(), 'i0');
  a.take();
  b.take();
  a.writableLength = MAX_BUFFERED + 1;
  live.setRev('i0', 1);
  assert.equal(a.ended, true);
  assert.deepEqual(a.names(), []);
  assert.equal(b.names().length, 1);
  assert.equal(streams.count(), 1);
  // also on the ping, even with nothing else to send
  const c = fakeRes();
  streams.open(c, who(), null);
  c.writableLength = MAX_BUFFERED + 1;
  clock.advance(25_000);
  assert.equal(c.ended, true);
});

test('a stream that dies while opening is refused and never left watching', () => {
  const { streams, live } = mk();
  const a = fakeRes();
  a.destroyed = true;
  assert.deepEqual(streams.open(a, who(), 'i0'), { ok: false, reason: 'closed' });
  const b = fakeRes();
  b.write = () => {
    throw new Error('EPIPE');
  };
  assert.deepEqual(streams.open(b, who({ own: 'i0', deviceId: 'dv' }), null), { ok: false, reason: 'closed' });
  const c = fakeRes();
  let n = 0;
  c.write = (x) => {
    if (++n === 2) throw new Error('EPIPE'); // the hello write fails
    c.chunks.push(x);
  };
  assert.deepEqual(streams.open(c, who(), 'i0'), { ok: false, reason: 'closed' });
  assert.equal(streams.count(), 0);
  assert.deepEqual(streams.stats(), { streams: 0, watched: 0 });
  a.write = b.write = c.write = () => assert.fail('a dead stream was written');
  live.setRev('i0', 1);
  live.setRev('i0', 2);
});

test('a write that throws removes the stream', () => {
  const { streams, live } = mk();
  const a = fakeRes();
  streams.open(a, who(), 'i0');
  a.write = () => {
    throw new Error('EPIPE');
  };
  live.setRev('i0', 1);
  assert.equal(streams.count(), 0);
});

test('a view-only stream gets only its own island and ping', () => {
  const { streams, live, clock } = mk();
  const v = fakeRes();
  const w = who({ own: 'i1', deviceId: 'dev1' });
  const r = streams.open(v, w, 'i2');
  assert.equal(r.ok, true);
  live.setRev('i1', 3);
  live.setRev('i2', 3);
  live.setName('i0', 'isle-moved');
  streams.notice(w.userId, { kind: 'x' });
  clock.advance(25_000);
  assert.equal(streams.watch(r.sid, w.tokenHash, 'i0'), 'not_yours');
  assert.equal(streams.watch(r.sid, w.tokenHash, null), 'not_yours');
  const ev = v.events();
  assert.deepEqual([...new Set(ev.map((e) => e.name))].sort(), ['island', 'ping']);
  for (const e of ev) if (e.name === 'island') assert.equal(e.data.id, 'i1');
  assert.deepEqual(ev.filter((e) => e.name === 'island').map((e) => e.data.rev), [0, 3]);
});

test('closeAll writes restarting with a retry between 5 and 20 seconds', () => {
  for (const [rnd, want] of [[0, 5000], [0.5, 12500], [0.999999, 19999]]) {
    const { streams, clock } = mk({ random: () => rnd });
    const a = fakeRes();
    const b = fakeRes();
    streams.open(a, who(), null);
    streams.open(b, who(), 'i0');
    streams.closeAll();
    for (const r of [a, b]) {
      const last = r.events().at(-1);
      assert.equal(last.name, 'restarting');
      assert.equal(last.retry, want);
      assert.ok(last.retry >= 5000 && last.retry <= 20000);
      assert.equal(r.ended, true);
    }
    assert.equal(streams.count(), 0);
    assert.equal(clock.size(), 0, 'every timer is stopped');
    assert.equal(streams.open(fakeRes(), who(), null).ok, false);
  }
});

test('no frame contains the word viewers', () => {
  const { streams, live, clock } = mk();
  const rs = [];
  for (let i = 0; i < 4; i++) {
    const r = fakeRes();
    rs.push(r);
    streams.open(r, who(), i % 2 ? 'i0' : null);
  }
  live.setRev('i0', 1);
  live.setName('i1', 'isle-b');
  clock.advance(30_000);
  streams.closeAll();
  for (const r of rs) {
    assert.ok(r.chunks.length > 2);
    for (const c of r.chunks) assert.equal(/viewers/i.test(c), false);
  }
});

test('the owner keeps watching a hidden island; everyone else gets unavailable once and goes back to the list', () => {
  const { streams, live, clock } = mk();
  const o = fakeRes();
  const ow = who({ islandId: 'i1' });
  streams.open(o, ow, 'i1');
  const b = fakeRes();
  const c = fakeRes();
  streams.open(b, who(), 'i1');
  streams.open(c, who(), 'i1');
  o.take();
  b.chunks = [];
  c.chunks = [];
  live.setHidden('i1', true);
  assert.deepEqual(o.take(), []); // nothing changed for the owner
  assert.deepEqual(b.events().map((e) => [e.name, e.data.state]), [['island', 'unavailable'], ['world', undefined]]);
  assert.ok(Object.is(b.chunks[0], c.chunks[0])); // same string object to every non-owner
  b.chunks = [];
  live.setRev('i1', 5);
  clock.advance(1000);
  const oe = o.take();
  assert.deepEqual(oe.map((e) => [e.name, e.data.state, e.data.rev]), [['island', 'offline', 5]]);
  assert.deepEqual(b.names(), []); // b is off the island
  // a new owner stream and the owner's view-only stream get the real frame; a stranger gets unavailable
  const o2 = fakeRes();
  streams.open(o2, { ...who(), userId: ow.userId, islandId: 'i1' }, 'i1');
  assert.deepEqual(o2.events().filter((e) => e.name === 'island').map((e) => [e.data.state, e.data.rev]),
    [['offline', 5]]);
  const v = fakeRes();
  streams.open(v, who({ own: 'i1', deviceId: 'dev9' }), null);
  assert.deepEqual(v.events().map((e) => [e.name, e.data.state]), [['island', 'offline']]);
  const d = fakeRes();
  streams.open(d, who(), 'i1');
  assert.deepEqual(d.events().filter((e) => e.name === 'island').map((e) => e.data.state), ['unavailable']);
  assert.deepEqual(d.names(), ['hello', 'island', 'world'], 'left on the list, with the list');
  d.take();
  live.setRev('i1', 6);
  clock.advance(1000);
  assert.deepEqual(d.names(), []); // a stranger is never subscribed
  // the island is removed: the owner gets unavailable and goes back to the list; the view-only stream stays
  o.take();
  v.take();
  live.removeIsland('i1');
  assert.deepEqual(o.take().map((e) => [e.name, e.data.state]), [['island', 'unavailable'], ['world', undefined]]);
  assert.deepEqual(v.take().map((e) => [e.name, e.data.state]), [['island', 'unavailable']], 'view-only: no list');
  assert.equal(streams.stats().watched, 1); // only the view-only stream is still attached
});

test('the owner can switch to a hidden island with watch()', () => {
  const { streams, live } = mk();
  live.setHidden('i2', true);
  const o = fakeRes();
  const w = who({ islandId: 'i2' });
  const r = streams.open(o, w, null);
  o.take();
  assert.equal(streams.watch(r.sid, w.tokenHash, 'i2'), 'ok');
  assert.deepEqual(o.take().map((e) => [e.name, e.data.state]), [['island', 'offline']]);
  assert.equal(streams.stats().watched, 1);
});

test('kinds() counts streams on the list, watching an island and view-only', () => {
  const { streams, live } = mk();
  assert.deepEqual(streams.kinds(), { list: 0, island: 0, view: 0 });
  const a = who();
  const ra = streams.open(fakeRes(), a, null);
  streams.open(fakeRes(), who(), 'i1');
  streams.open(fakeRes(), who(), 'i2');
  const v = fakeRes();
  streams.open(v, who({ own: 'i0', deviceId: 'd1' }), null);
  assert.deepEqual(streams.kinds(), { list: 1, island: 2, view: 1 });
  assert.equal(streams.watch(ra.sid, a.tokenHash, 'i0'), 'ok');
  assert.deepEqual(streams.kinds(), { list: 0, island: 3, view: 1 });
  live.removeIsland('i1'); // its watcher goes back to the list
  assert.deepEqual(streams.kinds(), { list: 1, island: 2, view: 1 });
  v.emit('close');
  assert.deepEqual(streams.kinds(), { list: 1, island: 2, view: 0 });
});

test('a view-only stream without a device id is refused (it could not be counted per device)', () => {
  const { streams } = mk();
  const r = streams.open(fakeRes(), who({ own: 'i1' }), null);
  assert.deepEqual(r, { ok: false, reason: 'device_cap' });
  assert.equal(streams.count(), 0);
});
