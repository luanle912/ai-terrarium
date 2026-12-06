// No two tracked files may differ only in letter case: macOS (case-insensitive) keeps one of them silently, while
// the server (Linux, case-sensitive) builds the image from both (kham-server deploy standard, section 7).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

test('no two tracked paths differ only in letter case', () => {
  const files = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean);
  assert.ok(files.length > 100, 'git ls-files listed the repo');
  const seen = new Map();
  const clashes = [];
  for (const f of files) {
    // every prefix too: Web/x.js and web/y.js clash as folders
    const parts = f.split('/');
    for (let i = 1; i <= parts.length; i++) {
      const p = parts.slice(0, i).join('/');
      const k = p.toLowerCase();
      const had = seen.get(k);
      if (had === undefined) seen.set(k, p);
      else if (had !== p) clashes.push(`${had} <> ${p}`);
    }
  }
  assert.deepEqual([...new Set(clashes)], []);
});
