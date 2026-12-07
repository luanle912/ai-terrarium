import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createRecentProjects } = require('../lib/recent-projects.js');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'terr-recent-'));
const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'terr-outside-'));
function session(base, dir, cwd, mtimeSec, name = 's.jsonl') {
  const d = path.join(base, dir); fs.mkdirSync(d, { recursive: true });
  const f = path.join(d, name);
  fs.writeFileSync(f, JSON.stringify({ type: 'user', cwd }) + '\n');
  fs.utimesSync(f, mtimeSec, mtimeSec);
  return f;
}
const feed = (r, items) => { r.begin(); for (const [f, t] of items) r.note(f, t * 1000); r.end(); };

test('recent projects: names only, newest first, once each, worktrees fold into their repo', () => {
  const a = session(root, '-w-alpha', '/w/alpha', 100), b = session(root, '-w-beta', '/w/beta', 300);
  const c = session(root, '-w-alpha-wt', '/w/alpha/.claude/worktrees/x', 200);
  const r = createRecentProjects({ root });
  feed(r, [[a, 100], [b, 300], [c, 200]]);
  assert.deepEqual(r.list(), ['beta', 'alpha']);
  assert.ok(r.list().every(n => !n.includes('/')), 'no path');
});

test('at most max, and a name over 64 characters is left out', () => {
  const items = [];
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'terr-recent-'));
  const r2 = createRecentProjects({ root: base, max: 3 });
  for (let i = 0; i < 5; i++) items.push([session(base, 'd' + i, '/w/p' + i, 10 + i), 10 + i]);
  feed(r2, items);
  assert.deepEqual(r2.list(), ['p4', 'p3', 'p2']);
  const long = session(base, 'dl', '/w/' + 'x'.repeat(65), 999);
  feed(r2, [...items, [long, 999]]);
  assert.deepEqual(r2.list(), ['p4', 'p3', 'p2'], 'the long one is not offered');
});

test('nothing from outside the root, or loose in it, is listed', () => {
  const o = session(outside, 'd', '/w/secret', 500), loose = path.join(root, 'loose.jsonl');
  fs.writeFileSync(loose, JSON.stringify({ cwd: '/w/loose' }) + '\n');
  const r = createRecentProjects({ root });
  feed(r, [[o, 500], [loose, 500], [path.join(root, '..', 'x', 'y.jsonl'), 500]]);
  assert.deepEqual(r.list(), []);
});

test('a name is read once from the newest transcript of a folder, and again when a newer one appears', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'terr-recent-'));
  let reads = 0;
  const r = createRecentProjects({ root: base, readCwd: f => (reads++, f.endsWith('new.jsonl') ? '/w/renamed' : '/w/first') });
  const a = session(base, 'd', '/w/first', 10, 'old.jsonl');
  feed(r, [[a, 10]]); feed(r, [[a, 10]]); feed(r, [[a, 10]]);
  assert.equal(reads, 1);
  assert.deepEqual(r.list(), ['first']);
  const b = session(base, 'd', '/w/renamed', 20, 'new.jsonl');
  feed(r, [[a, 10], [b, 20]]);
  assert.deepEqual(r.list(), ['renamed']);
});

test('a folder with no readable cwd is skipped', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'terr-recent-'));
  const d = path.join(base, 'd'); fs.mkdirSync(d);
  const f = path.join(d, 'e.jsonl'); fs.writeFileSync(f, 'not json\n{"a":1}\n');
  const r = createRecentProjects({ root: base });
  feed(r, [[f, 5]]);
  assert.deepEqual(r.list(), []);
});
