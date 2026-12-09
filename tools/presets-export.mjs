#!/usr/bin/env node
// Writes a template's layouts (one per island size) as a template file (contract v0.1 §1) in web/presets/.
//   node tools/presets-export.mjs <id> <module> <export> <nameKey> [tag...]
//     e.g. node tools/presets-export.mjs mytheme ./my-builder.mjs MyTheme build.preset.mytheme work
//     The module's export has make(size) for 'xs', 's', 'm', 'l' (a size it does not make: make returns null).
// The file is checked with PresetSchema (as a shipped template) before it is written; nothing is written if it fails.
import { writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const [id, mod, exp, name, ...tags] = process.argv.slice(2);
if (!id || !mod || !exp || !name) {
  console.error('usage: node tools/presets-export.mjs <id> <module> <export> <nameKey> [tag...]');
  process.exit(2);
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = f => pathToFileURL(path.join(root, 'web', f)).href;
for (const c of ['office', 'pantry', 'outdoor', 'scenery', 'build', 'event']) await import(web(`catalog-${c}.js`));
const { PresetSchema } = await import(web('preset-schema.js'));
const src = (await import(pathToFileURL(path.resolve(mod)).href))[exp];
const sizes = {};
for (const s of ['xs', 's', 'm', 'l']) {
  const doc = src.make(s);
  if (doc) sizes[s] = doc;
}
const preset = { v: 1, kind: 'island', id, name, ...(tags.length ? { tags } : {}), sizes };
const r = PresetSchema.check(preset, { builtin: true });
if (!r.ok) {
  console.error(r.errors.join('\n'));
  process.exit(1);
}
const text = JSON.stringify(preset) + '\n';
if (PresetSchema.bytesOf(text) > PresetSchema.MAX_BYTES) {
  console.error(`${id}: ${PresetSchema.bytesOf(text)} bytes, over ${PresetSchema.MAX_BYTES}`);
  process.exit(1);
}
const file = path.join(root, 'web', 'presets', id + '.json');
writeFileSync(file, text);
console.log(file, PresetSchema.bytesOf(text), 'bytes');
