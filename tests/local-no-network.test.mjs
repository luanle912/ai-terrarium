import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

// US-15 AC1: a server that is not linked to a hub talks to nothing outside this machine.
const SERVER = path.join(import.meta.dirname, '..', 'server.js');

const PRELOAD = `
const fs = require('fs'), net = require('net'), tls = require('tls'), http = require('http'), https = require('https');
const out = process.env.NET_LOG;
const note = (what) => { try { fs.appendFileSync(out, what + '\\n'); } catch {} };
note('loaded');
const sc = net.Socket.prototype.connect;   // net.connect, http agents and tls all end up here
net.Socket.prototype.connect = function (...a) {
  if (Array.isArray(a[0])) a = a[0];
  const o = a[0];
  if (o && typeof o === 'object') note('net ' + (o.path && !o.host ? 'unix:' + o.path : (o.host || o.hostname || 'localhost')));
  else if (typeof o === 'string' && isNaN(+o)) note('net unix:' + o);
  else note('net ' + (typeof a[1] === 'string' ? a[1] : 'localhost'));
  return sc.apply(this, a);
};
const tc = tls.connect; tls.connect = function (...a) { const o = typeof a[0] === 'object' ? a[0] : (a[1] || {}); note('tls ' + (o.host || o.servername || 'localhost')); return tc.apply(this, a); };
const dg = require('dgram').Socket.prototype.send; require('dgram').Socket.prototype.send = function (...a) { note('dgram ' + (a.find(x => typeof x === 'string' && isNaN(+x)) || 'localhost')); return dg.apply(this, a); };
if (process.env.NET_SELF) net.connect(process.env.NET_SELF).on('error', () => {}).end();   // proof the wrapper sees a connection
for (const m of [http, https]) {
  const rq = m.request;
  m.request = function (...a) {
    const o = typeof a[0] === 'string' || a[0] instanceof URL ? new URL(a[0]).hostname : (a[0].hostname || a[0].host || 'localhost');
    note((m === https ? 'https ' : 'http ') + o); return rq.apply(this, a);
  };
}
const f = globalThis.fetch;
if (f) globalThis.fetch = function (u, ...r) { try { note('fetch ' + new URL(typeof u === 'string' ? u : u.url || String(u)).hostname); } catch { note('fetch ?'); } return f.call(this, u, ...r); };
`;

function freePort() {
  return new Promise(r => { const s = http.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
}
const local = (d) => /^(localhost|127\.0\.0\.1|\[?::1\]?|unix:.+)$/.test(d);

test('a server not linked to a hub opens no connection to another machine', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'nn-'));
  const log = path.join(home, 'net.log');
  const preload = path.join(home, 'preload.cjs');
  fs.writeFileSync(preload, PRELOAD);
  // a sample Claude session transcript
  const proj = path.join(home, '.claude', 'projects', '-tmp-sampleproj');
  fs.mkdirSync(proj, { recursive: true });
  const now = new Date().toISOString();
  fs.writeFileSync(path.join(proj, 'sess-1.jsonl'), [
    { type: 'user', cwd: '/tmp/sampleproj', sessionId: 'sess-1', timestamp: now, message: { role: 'user', content: 'hello' } },
    { type: 'assistant', cwd: '/tmp/sampleproj', sessionId: 'sess-1', timestamp: now, message: { role: 'assistant', model: 'claude-sonnet-4', content: [{ type: 'text', text: 'hi' }], usage: { input_tokens: 1, output_tokens: 1 } } },
  ].map(o => JSON.stringify(o)).join('\n') + '\n');
  const selfSock = path.join(home, 'self.sock');
  const selfServer = net.createServer(c => c.on('error', () => {}).resume());
  await new Promise(r => selfServer.listen(selfSock, r));
  const port = await freePort();
  assert.notEqual(port, 4317);
  const child = spawn(process.execPath, ['--require', preload, SERVER], {
    env: { ...process.env, HOME: home, PORT: String(port), NET_LOG: log, NET_SELF: selfSock }, stdio: 'ignore',
  });
  try {
    const sock = path.join(home, '.claude-terrarium', 'run', 'hook.sock');
    for (let i = 0; i < 50 && !fs.existsSync(sock); i++) await new Promise(r => setTimeout(r, 100));
    assert.ok(fs.existsSync(sock), 'the hook socket is up');
    // one Codex hook line
    await new Promise((resolve, reject) => {
      const c = net.connect(sock, () => c.end(JSON.stringify({ v: 1, vendor: 'codex', ev: 'PreToolUse', sid: 'thr_nn', tool: 'Bash', cwd: '/tmp/sampleproj', ts: Date.now() }) + '\n'));
      c.on('close', resolve); c.on('error', reject);
    });
    await new Promise(r => setTimeout(r, 3000));
    const seen = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n').filter(Boolean) : [];
    assert.equal(seen[0], 'loaded', 'the preload ran in the server: ' + JSON.stringify(seen));
    const dests = seen.slice(1).map(l => l.split(' ').slice(1).join(' '));
    assert.ok(dests.some(d => d === 'unix:' + selfSock), 'the wrapper recorded a known local connection: ' + JSON.stringify(seen));
    const foreign = dests.filter(d => !local(d));
    assert.deepEqual(foreign, [], 'destinations seen: ' + JSON.stringify(seen));
  } finally {
    if (child.exitCode === null) { const exited = new Promise(r => child.once('exit', r)); child.kill(); await exited; }
    selfServer.close();
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 });
  }
});
