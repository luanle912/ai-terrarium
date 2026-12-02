import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, '..');
const HOOK = path.join(repo, 'hook', 'terrarium-hook.js');
const hook = require(HOOK);
const ipc = require(path.join(repo, 'lib', 'hooks', 'ipc.js'));

const dirs = [];
const servers = [];
function tmp() {
  const d = fs.mkdtempSync(path.join('/tmp', 'th-'));
  dirs.push(d);
  return d;
}
function fixture(rel) { return fs.readFileSync(path.join(here, 'fixtures', 'hooks', rel), 'utf8'); }

function runHook(vendor, stdin, { dir, args } = {}) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const p = spawn(process.execPath, [HOOK, ...(args || [vendor])], { env: { PATH: process.env.PATH, TERRARIUM_DIR: dir } });
    let stdout = '', stderr = '';
    p.stdout.on('data', (d) => { stdout += d; });
    p.stderr.on('data', (d) => { stderr += d; });
    p.on('close', (code) => resolve({ code, stdout, stderr, ms: Date.now() - t0 }));
    p.stdin.on('error', () => {});
    p.stdin.end(stdin);
  });
}

async function listenLines(dir) {
  fs.mkdirSync(path.join(dir, 'run'), { recursive: true });
  const lines = [], waiters = [];
  const push = (l) => { const w = waiters.shift(); if (w) w(l); else lines.push(l); };
  const server = net.createServer((c) => {
    let buf = '';
    c.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { push(buf.slice(0, i)); buf = buf.slice(i + 1); } });
    c.on('error', () => {});
  });
  servers.push(server);
  await new Promise((r) => server.listen(path.join(dir, 'run', 'hook.sock'), r));
  return {
    next: (ms = 2000) => lines.length ? Promise.resolve(lines.shift())
      : new Promise((res, rej) => { waiters.push(res); setTimeout(() => rej(new Error('no line')), ms).unref(); }),
    none: async (ms = 400) => { await new Promise((r) => setTimeout(r, ms)); return lines.length === 0; },
  };
}

test.after(async () => {
  for (const s of servers) s.close();
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
});

test('a Claude PreToolUse becomes one filtered line', async () => {
  const dir = tmp(), got = await listenLines(dir);
  const r = await runHook('claude', fixture('claude/PreToolUse.json'), { dir });
  assert.deepEqual([r.code, r.stdout, r.stderr], [0, '', '']);
  const line = JSON.parse(await got.next());
  assert.deepEqual(Object.keys(line).sort(), ['cwd', 'ev', 'sid', 'tool', 'ts', 'v', 'vendor']);
  assert.equal(line.ev, 'PreToolUse');
});

test('subagent and notification keys are carried', async () => {
  const c = hook.pick('claude', JSON.parse(fixture('claude/SubagentStart.json')));
  assert.ok(c.aid && c.atype);
  const n = hook.pick('claude', JSON.parse(fixture('claude/Notification.json')));
  assert.equal(n.ntype, 'permission_prompt');
  const x = hook.pick('codex', JSON.parse(fixture('codex/SubagentStart.json')));
  assert.ok(x.aid);
});

test('every fixture yields a line with only allowed keys, none nested', () => {
  for (const vendor of ['claude', 'codex']) {
    const d = path.join(here, 'fixtures', 'hooks', vendor);
    for (const f of fs.readdirSync(d).filter((n) => n.endsWith('.json'))) {
      const line = hook.pick(vendor, JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')));
      assert.ok(line, vendor + '/' + f);
      for (const [k, v] of Object.entries(line)) {
        assert.ok(['v', 'vendor', 'ts', ...Object.keys(hook.FIELDS[vendor])].includes(k));
        assert.ok(k === 'v' || k === 'ts' || typeof v === 'string');
      }
    }
  }
});

test('nothing secret leaves the hook process', async () => {
  const CANARY = 'CANARY_7f3a9c1e5b';
  const p = JSON.parse(fixture('claude/PreToolUse.json'));
  p.tool_input = { command: CANARY, file_path: '/x/' + CANARY, content: CANARY };
  p.prompt = CANARY; p.transcript_path = '/t/' + CANARY; p.tool_response = { out: CANARY };
  const dir = tmp(), got = await listenLines(dir);
  const r = await runHook('claude', JSON.stringify(p), { dir });
  assert.ok(!(await got.next()).includes(CANARY));
  assert.equal(r.stdout + r.stderr, '');
});

test('gemini gets exactly {} on stdout', async () => {
  const dir = tmp(), got = await listenLines(dir);
  const p = { session_id: 's1', hook_event_name: 'BeforeTool', cwd: '/x', tool_name: 'read_file', timestamp: 'now' };
  const r = await runHook('gemini', JSON.stringify(p), { dir });
  assert.deepEqual([r.code, r.stdout, r.stderr], [0, '{}', '']);
  const line = JSON.parse(await got.next());
  assert.equal(line.vendor, 'gemini');
  assert.equal(line.ev, 'BeforeTool');
});

test('no socket: exits 0 within 400 ms, prints nothing', async () => {
  const r = await runHook('claude', fixture('claude/PreToolUse.json'), { dir: tmp() });
  assert.deepEqual([r.code, r.stdout, r.stderr], [0, '', '']);
  assert.ok(r.ms < 400, 'took ' + r.ms);
});

test('a listener that never reads: exits 0 within 400 ms', async () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, 'run'));
  const server = net.createServer(() => {});
  servers.push(server);
  await new Promise((r) => server.listen(path.join(dir, 'run', 'hook.sock'), r));
  const r = await runHook('claude', fixture('claude/PreToolUse.json'), { dir });
  assert.deepEqual([r.code, r.stdout, r.stderr], [0, '', '']);
  assert.ok(r.ms < 400, 'took ' + r.ms);
});

test('bad JSON, empty stdin, unknown vendor: exit 0, no line', async () => {
  const dir = tmp(), got = await listenLines(dir);
  const good = fixture('claude/PreToolUse.json');
  for (const [v, input] of [['claude', '{not json'], ['claude', ''], ['bogus', good], ['opencode', good], ['claude', '[]'], ['claude', '{"session_id":"s"}']]) {
    const r = await runHook(v, input, { dir });
    assert.deepEqual([r.code, r.stdout, r.stderr], [0, '', ''], v + ' ' + input.slice(0, 10));
  }
  const r = await runHook(undefined, good, { dir, args: [] });
  assert.equal(r.code, 0);
  assert.ok(await got.none());
});

test('a 1 MB tool_input still yields a line under 2048 bytes', async () => {
  const p = JSON.parse(fixture('claude/PreToolUse.json'));
  p.tool_input = { content: 'x'.repeat(1024 * 1024) };
  const dir = tmp(), got = await listenLines(dir);
  const r = await runHook('claude', JSON.stringify(p), { dir });
  assert.equal(r.code, 0);
  const text = await got.next();
  assert.ok(Buffer.byteLength(text) < 2048);
});

test('long ids are cut: sid and aid to 128, tool to 64, cwd to 1024', () => {
  const line = hook.pick('claude', {
    hook_event_name: 'PreToolUse', session_id: 's'.repeat(500), agent_id: 'a'.repeat(500),
    tool_name: 't'.repeat(500), cwd: '/'.repeat(5000),
  });
  assert.deepEqual([line.sid.length, line.aid.length, line.tool.length, line.cwd.length], [128, 128, 64, 1024]);
});

test('worst case multibyte line is dropped or trimmed under the limit', async () => {
  const dir = tmp(), got = await listenLines(dir);
  const p = { hook_event_name: 'PreToolUse', session_id: '€'.repeat(128), agent_id: '€'.repeat(128), agent_type: 'x', tool_name: '€'.repeat(64), cwd: '€'.repeat(1024) };
  await runHook('claude', JSON.stringify(p), { dir });
  const text = await got.next();
  assert.ok(Buffer.byteLength(text) + 1 <= 2048);
});

test('constants equal those in lib/hooks/ipc.js', () => {
  assert.equal(hook.IPC_VERSION, ipc.IPC_VERSION);
  assert.equal(hook.MAX_LINE, ipc.MAX_LINE);
  assert.equal(hook.SOCK, ipc.SOCK);
  assert.equal(hook.SEND_TIMEOUT_MS, 150);
});

test('a line the hook writes is accepted by the ipc listener', async () => {
  const dir = tmp();
  const seen = [];
  const srv = await ipc.listen(dir, (l) => seen.push(l));
  try {
    for (const [v, f] of [['claude', 'claude/SubagentStart.json'], ['codex', 'codex/PreToolUse.json']]) {
      const r = await runHook(v, fixture(f), { dir });
      assert.equal(r.code, 0);
    }
    for (let i = 0; i < 40 && seen.length < 2; i++) await new Promise((r) => setTimeout(r, 50));
    assert.equal(seen.length, 2);
    assert.deepEqual(seen.map((l) => l.vendor).sort(), ['claude', 'codex']);
    assert.ok(seen[0].ev && seen[0].sid);
  } finally { await srv.close(); }
});

test('a closed stdout pipe stays silent and exits 0', async () => {
  const dir = tmp();
  const p = { session_id: 's1', hook_event_name: 'BeforeTool', cwd: '/x', tool_name: 'read_file' };
  const r = await new Promise((resolve) => {
    const c = spawn(process.execPath, [HOOK, 'gemini'], { env: { PATH: process.env.PATH, TERRARIUM_DIR: dir } });
    let stderr = '';
    c.stderr.on('data', (d) => { stderr += d; });
    c.on('close', (code) => resolve({ code, stderr }));
    c.stdout.destroy();
    setTimeout(() => c.stdin.end(JSON.stringify(p)), 300);
  });
  assert.deepEqual([r.code, r.stderr], [0, '']);
});
