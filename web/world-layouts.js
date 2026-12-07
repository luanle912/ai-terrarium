// The hub's islands built from their owners' layouts (GĐ6b): an island frame carries the rev of the island's layout
// (0: none, the default); the page fetches that layout (GET /api/v1/islands/<id>/layout, ETag "<rev>"), brings it up
// to this version and cleans it (vet: SceneLayout.vet, as the local page does with its server's), builds it as an
// owner's own (build: { events, own: true }) and hands the Built to the island's scene (web/island-scene.js).
//   createWorldLayouts({ fetch, build, events, vet, max = 8, later, cancel }) -> wl
//     fetch(url, init) a window.fetch; build(doc, { events, own }) -> Built; events() the viewer's events now (the
//     moment's occasions); vet(doc) -> the clean document or null; later(fn, ms) / cancel(h) the retry timer
//   wl.want(id, rev)     island id is at rev (each 'island' frame): rev 0 -> the default; a rev not asked yet ->
//                        fetched with If-None-Match the rev held. 200 -> vet, build -> 'ready' (layout null:
//                        'default'); 304 -> what is held stays; 404 -> 'default'; anything else (the network, a
//                        status, vet refusing, build throwing) -> 'error', the Built held kept, tried again after 5,
//                        15, then every 60 s. An answer for a rev older than the one asked since is dropped.
//   wl.builtFor(id)      the island's Built, or null for the default (none, not loaded yet, or failed): one Map lookup
//                        a frame (a Built of id only: everything is kept by id, and by the rev asked)
//   wl.state(id)         'default' | 'loading' (the first load, nothing held yet) | 'ready' | 'error'
//   wl.onReady(fn)       fn(id) when what an island shows changed (a new Built ready, or back to the default)
//   wl.eventsChanged()   the viewer's events or season may have changed: each Built held is built again from the
//                        same document with the new events, on its next builtFor (only when the events' key changed)
//   wl.clear()           every island dropped, every retry cancelled (the world replaced)
// At most `max` islands are kept; the one viewed longest ago goes first.
const RETRY_MS = [5000, 15000, 60000];
const keyOf = list => [...new Set(list || [])].sort().join(',');

export function createWorldLayouts({ fetch, build, events, vet, max = 8, later, cancel }) {
  // id -> { want: the rev asked, rev: the rev held (its ETag), doc, built, st, first, token, timer, tries, ev, gen }
  const held = new Map(),
    ready = [];
  let gen = 0,
    evKey = null;
  const tell = id => ready.forEach(fn => fn(id));
  const stop = e => {
    if (e.timer) cancel(e.timer);
    e.timer = null;
  };
  const make = e => {
    const on = events() || [];
    e.built = build(e.doc, { events: on, own: true });
    e.ev = keyOf(on);
    e.gen = gen;
  };
  // What a failure leaves: the Built held, 'error', and a retry of the same rev.
  const failed = (id, e) => {
    e.st = 'error';
    e.first = false;
    const ms = RETRY_MS[Math.min(e.tries++, RETRY_MS.length - 1)];
    e.timer = later(() => {
      e.timer = null;
      if (held.get(id) === e) load(id, e);
    }, ms);
    tell(id);
  };
  const answer = (id, e, r, body) => {
    if (r.status === 304) {
      e.st = e.built ? 'ready' : 'default';
    } else if (r.status === 404) {
      Object.assign(e, { st: 'default', rev: 0, doc: null, built: null });
    } else if (r.status !== 200 || !body || typeof body !== 'object' || Array.isArray(body)) {
      return failed(id, e);
    } else if (body.layout === null) {
      Object.assign(e, { st: 'default', rev: body.rev, doc: null, built: null });
    } else {
      const doc = body.layout && typeof body.layout === 'object' ? vet(body.layout) : null;
      if (!doc) return failed(id, e);
      const keep = { doc: e.doc, built: e.built, ev: e.ev, gen: e.gen };
      e.doc = doc;
      try {
        make(e);
      } catch (_) {
        Object.assign(e, keep);
        return failed(id, e);
      }
      e.st = 'ready';
      e.rev = body.rev;
    }
    if (!Number.isSafeInteger(e.rev)) e.rev = 0;
    e.first = false;
    e.tries = 0;
    tell(id);
  };
  function load(id, e) {
    stop(e);
    const token = (e.token = {}),
      headers = e.rev > 0 ? { 'If-None-Match': '"' + e.rev + '"' } : {},
      live = () => held.get(id) === e && e.token === token;
    let r;
    fetch('/api/v1/islands/' + encodeURIComponent(id) + '/layout', {
      credentials: 'same-origin',
      cache: 'no-store',
      headers,
    })
      .then(res => ((r = res), res.status === 200 ? res.json() : null))
      .then(
        body => live() && answer(id, e, r, body),
        () => live() && failed(id, e),
      );
  }
  return {
    want(id, rev) {
      rev = Number.isSafeInteger(rev) && rev > 0 ? rev : 0;
      let e = held.get(id);
      if (e)
        held.delete(id); // viewed now: the most recent
      else e = { want: -1, rev: 0, doc: null, built: null, st: 'default', first: true, token: null, timer: null };
      held.set(id, e);
      for (const [old, o] of held) {
        if (held.size <= max) break;
        stop(o);
        held.delete(old);
      }
      if (rev === e.want) return;
      e.want = rev;
      e.tries = 0;
      if (rev === 0) {
        stop(e);
        const had = !!e.built;
        Object.assign(e, { rev: 0, doc: null, built: null, st: 'default', first: false, token: null });
        if (had) tell(id);
        return;
      }
      if (e.first) e.st = 'loading';
      load(id, e);
    },
    builtFor(id) {
      const e = held.get(id);
      if (!e || !e.built) return null;
      if (e.gen !== gen) {
        e.gen = gen;
        if (e.ev !== evKey)
          try {
            make(e);
          } catch (_) {
            // (the Built before stays: the events it was built with are off by one change)
          }
      }
      return e.built;
    },
    state(id) {
      const e = held.get(id);
      return e ? e.st : 'default';
    },
    onReady(fn) {
      ready.push(fn);
    },
    eventsChanged() {
      const k = keyOf(events());
      if (k !== evKey) {
        evKey = k;
        gen++;
      }
    },
    clear() {
      held.forEach(stop);
      held.clear();
    },
  };
}
