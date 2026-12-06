'use strict';
// Health and metrics for uptime monitors and Prometheus.
//   GET /healthz   {ok: true, db: 'ok'}; 503 {ok: false, db: 'error'} when the database does not answer. No numbers
//                  (spec C7): uptime and stream counts are /metrics' business.
//                  Public, no-store, under the general rate limit. HEAD works too (the router reuses the GET route).
//   GET /version   {commit: '<short sha>', built: '<UTC time>'} from the VERSION file the deploy kit writes next to
//                  hub/ (deploy/deploy.sh: commit=, short=, built=, ref=); only the short commit and the build time
//                  leave, never the full sha or the ref. {commit: 'dev', built: null} when there is no such file.
//                  Public, no-store: the deploy checks that the running release is the one it shipped.
//   GET /metrics   Prometheus text 0.0.4, only with HUB_METRICS_TOKEN: 404 when unset, 401 unless `Bearer <token>`.
//                  Counters and gauges only: never a token, email, name or id.
//     terrarium_uptime_seconds, terrarium_islands / _islands_online / _agents (visible islands, from RAM),
//     terrarium_waitlist (waiters without a grant), terrarium_signups_total (accounts created since the start, auth.js;
//     the alert on sign-ups per hour is its rate), terrarium_streams{kind="list|island|view"} (streams.kinds()),
//     terrarium_ingest_total{result}, terrarium_stream_refused_total{reason} (browser streams),
//     terrarium_view_stream_refused_total{reason} (view-only streams, view.js),
//     terrarium_layout_queue (layout checks waiting or running), terrarium_layout_saves_total{result="ok|conflict|
//     invalid|limited|overloaded|error"} (PUT /api/v1/me/layout, layouts.js),
//     terrarium_http_responses_total{class="2xx|3xx|4xx|5xx|429"} (429 is its own class, not also in 4xx; 1xx is not
//     counted), terrarium_requests_without_client_ip_total (HUB_TRUST_PROXY=cloudflare only: requests without a valid
//     CF-Connecting-IP, the loopback /healthz and /version excepted; http.js withoutClientIp; 0 in other modes), terrarium_event_loop_lag_ms{q="p50|p99"}, terrarium_rss_bytes, terrarium_open_fds,
//     terrarium_backup_age_seconds.
//   Event-loop lag: perf_hooks.monitorEventLoopDelay (10 ms resolution) read in fixed LAG_WINDOW_MS windows; /metrics
//   shows the last finished window (the running one until the first window ends), so any number of scrapers see the
//   same values. Open fds: entries of /proc/self/fd (Linux) or /dev/fd (macOS), minus the listing's own; absent when
//   neither can be read. Backup age: seconds since the mtime of config.backupMark (HUB_BACKUP_MARK, touched by the
//   backup script after each good run), wall clock; the metric is ABSENT when HUB_BACKUP_MARK is unset or the file
//   cannot be read, so the alert is `absent(terrarium_backup_age_seconds) or terrarium_backup_age_seconds > 7200`.

const crypto = require('node:crypto');
const { monitorEventLoopDelay } = require('node:perf_hooks');
const fs = require('node:fs');
const path = require('node:path');

const NO_STORE = { 'Cache-Control': 'no-store' };
const LAG_WINDOW_MS = 10_000;
const CLASSES = ['2xx', '3xx', '4xx', '5xx', '429'];

function openFds() {
  for (const dir of ['/proc/self/fd', '/dev/fd']) {
    try { return Math.max(0, fs.readdirSync(dir).length - 1); } catch { /* try the next */ }
  }
  return null;
}

function backupAge(file) {
  if (!file) return null;
  try { return Math.max(0, Math.floor((Date.now() - fs.statSync(file).mtimeMs) / 1000)); } catch { return null; }
}

// The event-loop delay of the last finished window, in ms: {p50, p99}. stop() ends the monitor and its timer.
function createLag(windowMs = LAG_WINDOW_MS) {
  const h = monitorEventLoopDelay({ resolution: 10 });
  h.enable();
  const read = () => ({ p50: h.percentile(50) / 1e6, p99: h.percentile(99) / 1e6 });
  let last = null;
  const t = setInterval(() => { last = read(); h.reset(); }, windowMs);
  t.unref();
  return { get: () => last || read(), stop() { clearInterval(t); h.disable(); } };
}

const SHORT_RE = /^[0-9a-f]{7,12}$/;
const BUILT_RE = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/;
// Reads the deploy kit's VERSION file once: {commit, built}, each kept only when it has the expected shape.
function readVersion(file) {
  let text = '';
  try { text = fs.readFileSync(file, 'utf8'); } catch { return { commit: 'dev', built: null }; }
  const field = (k) => (new RegExp('^' + k + '=(.*)$', 'm').exec(text) || [])[1] || '';
  const short = field('short').trim();
  const built = field('built').trim();
  return { commit: SHORT_RE.test(short) ? short : 'dev', built: BUILT_RE.test(built) ? built : null };
}

function sameToken(header, token) {
  const m = /^Bearer (\S{1,300})$/.exec(String(header || ''));
  if (!m) return false;
  const a = crypto.createHash('sha256').update(m[1]).digest();
  const b = crypto.createHash('sha256').update(token).digest();
  return crypto.timingSafeEqual(a, b); // equal-length digests, so the length of the token is not leaked
}

function routes(ctx) {
  const { config, db, deps, live, helpers } = ctx;
  const startedAt = deps.now();
  const uptime = () => Math.max(0, Math.floor((deps.now() - startedAt) / 1000));
  const lag = config.metricsToken ? createLag() : null;
  if (lag) ctx.closers.push(() => lag.stop());
  const list = [];
  const version = readVersion(deps.versionFile || path.join(__dirname, '..', 'VERSION'));

  list.push({
    method: 'GET', path: '/version',
    handler(req, res) { helpers.sendJson(res, 200, version, NO_STORE); },
  });

  list.push({
    method: 'GET', path: '/healthz',
    handler(req, res) {
      let dbOk = true;
      try { db.countIslands(); } catch { dbOk = false; }
      if (!dbOk) return helpers.sendJson(res, 503, { ok: false, db: 'error' });
      helpers.sendJson(res, 200, { ok: true, db: 'ok' }); // no numbers here (spec C7): they live in /metrics
    },
  });

  list.push({
    method: 'GET', path: '/metrics',
    handler(req, res) {
      if (!config.metricsToken) throw new helpers.HttpError(404, 'not found');
      if (!sameToken(req.headers.authorization, config.metricsToken)) {
        throw new helpers.HttpError(401, 'unauthorized', { 'WWW-Authenticate': 'Bearer' });
      }
      const st = ctx.stats;
      const lines = [];
      const metric = (name, type, help, samples) => {
        lines.push(`# HELP ${name} ${help}`, `# TYPE ${name} ${type}`);
        for (const [labels, v] of samples) lines.push(`${name}${labels} ${v}`);
      };
      const one = (v) => [['', v]];
      const labelled = (key, obj) => Object.entries(obj).map(([k, v]) => [`{${key}="${k}"}`, v]);
      const ls = live.stats(); // visible islands only, from RAM
      const kinds = ctx.streams ? ctx.streams.kinds() : { list: 0, island: 0, view: 0 };
      const l = lag.get();
      const round = (v) => Math.round(v * 100) / 100;
      metric('terrarium_uptime_seconds', 'gauge', 'Seconds since the hub started.', one(uptime()));
      metric('terrarium_islands', 'gauge', 'Islands that are not hidden.', one(ls.islands));
      metric('terrarium_islands_online', 'gauge', 'Islands with a machine heard from lately.', one(ls.online));
      metric('terrarium_signups_total', 'counter', 'New accounts created.', one(st.signups || 0));
      metric('terrarium_waitlist', 'gauge', 'People waiting for an island, not yet granted one.', one(db.ungrantedWaiters()));
      metric('terrarium_agents', 'gauge', 'Agents shown on all islands.', one(ls.agents));
      metric('terrarium_streams', 'gauge', 'Open viewer streams by kind.', labelled('kind', kinds));
      metric('terrarium_ingest_total', 'counter', 'Machine packets by result.', labelled('result', st.ingest));
      metric('terrarium_stream_refused_total', 'counter', 'Viewer streams refused by a cap.', labelled('reason', st.streamRefused));
      metric('terrarium_view_stream_refused_total', 'counter', 'View-only streams refused by a cap.',
        labelled('reason', st.viewRefused || {}));
      const lq = ctx.layouts ? ctx.layouts.stats() : { queue: 0, checking: 0 };
      metric('terrarium_layout_queue', 'gauge', 'Layout checks waiting or running.', one(lq.queue + lq.checking));
      metric('terrarium_layout_saves_total', 'counter', 'Layout saves (Done) by result.',
        labelled('result', st.layoutSaves || {}));
      metric('terrarium_http_responses_total', 'counter', 'HTTP responses by status class (429 apart from 4xx).',
        CLASSES.map((c) => [`{class="${c}"}`, st.http[c]]));
      metric('terrarium_requests_without_client_ip_total', 'counter',
        'Requests behind Cloudflare without a valid CF-Connecting-IP.', one(st.withoutClientIp || 0));
      metric('terrarium_event_loop_lag_ms', 'gauge', 'Event-loop delay over the last 10 s window.',
        [['{q="p50"}', round(l.p50)], ['{q="p99"}', round(l.p99)]]);
      metric('terrarium_rss_bytes', 'gauge', 'Resident memory of the hub process.', one(process.memoryUsage.rss()));
      const fds = openFds();
      if (fds !== null) metric('terrarium_open_fds', 'gauge', 'Open file descriptors.', one(fds));
      const age = backupAge(config.backupMark);
      if (age !== null) metric('terrarium_backup_age_seconds', 'gauge', 'Seconds since the last good backup.', one(age));
      helpers.send(res, 200, lines.join('\n') + '\n', { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8', ...NO_STORE });
    },
  });

  return list;
}

module.exports = { routes, readVersion };
