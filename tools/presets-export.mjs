#!/usr/bin/env node
// Writes an island template file (spec 2026-12-09 §1.1) into web/presets/ (or $PRESETS_OUT), checked with
// PresetSchema as a shipped template first: nothing is written when the check fails. Two ways in
// (web/presets/README.md):
//   node tools/presets-export.mjs --from <id> <nameKey> <file.json>...
//     templates exported from Build (Your templates → Export), one size each or more: their sizes joined (two files
//     of one size: refused), under a shipped id (not u-) and an i18n key for its name
//   node tools/presets-export.mjs <id> <module> <export> <nameKey> [tag...]
//     a module whose export has make(size) for 'xs', 's', 'm', 'l' (null for a size it does not make)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = f => pathToFileURL(path.join(root, 'web', f)).href;
for (const c of ['office', 'pantry', 'outdoor', 'scenery', 'build', 'event']) await import(web(`catalog-${c}.js`));
const { PresetSchema } = await import(web('preset-schema.js'));
const fail = msg => {
  console.error(msg);
  process.exit(1);
};

async function fromModule([id, mod, exp, name, ...tags]) {
  if (!id || !mod || !exp || !name)
    fail('usage: node tools/presets-export.mjs <id> <module> <export> <nameKey> [tag...]');
  const src = (await import(pathToFileURL(path.resolve(mod)).href))[exp];
  const sizes = {};
  for (const s of ['xs', 's', 'm', 'l']) {
    const doc = src.make(s);
    if (doc) sizes[s] = doc;
  }
  return { v: 1, kind: 'island', id, name, ...(tags.length ? { tags } : {}), sizes };
}

function fromFiles([id, name, ...files]) {
  if (!id || !name || !files.length) fail('usage: node tools/presets-export.mjs --from <id> <nameKey> <file.json>...');
  if (id.startsWith('u-')) fail(`${id}: a shipped template's id does not start with u-`);
  const sizes = {};
  for (const f of files) {
    let r;
    try {
      r = PresetSchema.check(JSON.parse(readFileSync(f, 'utf8')));
    } catch (e) {
      fail(`${f}: ${e.message}`);
    }
    if (!r.ok) fail(`${f}: ${r.errors[0]}`);
    if (r.preset.kind !== 'island') fail(`${f}: a kit, not an island template`);
    for (const [s, doc] of Object.entries(r.preset.sizes)) {
      if (sizes[s]) fail(`${f}: a second ${s} layout`);
      sizes[s] = doc;
    }
  }
  return { v: 1, kind: 'island', id, name, sizes };
}

const args = process.argv.slice(2);
const preset = args[0] === '--from' ? fromFiles(args.slice(1)) : await fromModule(args);
const r = PresetSchema.check(preset, { builtin: true });
if (!r.ok) fail(r.errors.join('\n'));
const text = JSON.stringify(preset) + '\n';
if (PresetSchema.bytesOf(text) > PresetSchema.MAX_BYTES)
  fail(`${preset.id}: ${PresetSchema.bytesOf(text)} bytes, over ${PresetSchema.MAX_BYTES}`);
const file = path.join(process.env.PRESETS_OUT || path.join(root, 'web', 'presets'), preset.id + '.json');
writeFileSync(file, text);
console.log(file, PresetSchema.bytesOf(text), 'bytes');
