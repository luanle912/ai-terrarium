// For whoever reviews the island-name word lists (hub/names-adj.txt, names-noun.txt, names-banned.txt): prints the
// pool's size, name lengths, and every problem — two names with one key (hub/names.js nameKey), a name that fails
// checkName (format or banned word), a word outside 4..10 letters. Writes nothing; exit code 1 when a problem is found.
//
//   node tools/make-name-pool.mjs [dir]     dir defaults to hub/
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { nameKey, checkName, loadPool } = require('../hub/names.js');

const dir = process.argv[2] ?? path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'hub');
const words = (file) => fs.readFileSync(path.join(dir, file), 'utf8').split(/\r?\n/).map((l) => l.trim())
  .filter((l) => l && !l.startsWith('#'));
const adjectives = words('names-adj.txt');
const nouns = words('names-noun.txt');
const { names, banned } = loadPool(dir);
let problems = 0;
const problem = (msg) => { problems++; console.log('  ' + msg); };

const lengths = names.map((n) => [...n].length);
console.log(`adjectives ${adjectives.length}, nouns ${nouns.length}, names ${names.length}, banned ${banned.length}`);
console.log(`name length: min ${Math.min(...lengths)}, max ${Math.max(...lengths)}, ` +
  `mean ${(lengths.reduce((a, b) => a + b, 0) / (lengths.length || 1)).toFixed(1)}`);

console.log('words outside 4..10 letters A-Z / a-z:');
for (const w of [...adjectives, ...nouns]) if (!/^[A-Z][a-z]{3,9}$/.test(w)) problem(w);

console.log('duplicate keys:');
const byKey = new Map();
for (const n of names) {
  const k = nameKey(n);
  byKey.set(k, [...(byKey.get(k) ?? []), n]);
}
for (const [k, list] of byKey) if (list.length > 1) problem(`${k}: ${list.join(' | ')}`);

console.log('names refused by checkName:');
for (const n of names) {
  const r = checkName(n, { banned });
  if (!r.ok) problem(`${n}: ${r.reason}${r.reason === 'banned_word'
    ? ' (' + banned.filter((b) => nameKey(n).replace(/[ ._-]/g, '').includes(b)).join(', ') + ')' : ''}`);
}

console.log(problems ? `${problems} problem(s)` : 'no problems');
process.exitCode = problems ? 1 : 0;
