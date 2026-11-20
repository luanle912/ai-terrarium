// Brings a saved layout document up to LayoutSchema.VERSION, one version at a time (web/layout-schema.js). Pure.
//   up(doc)  { doc, from } (from: the version it was saved at; doc the same object when nothing changed)
//            | { error }  not a document, an unknown version, or one newer than this page knows
// STEPS[n] turns a version-n document into a version-(n + 1) one; none yet, version 1 is the first.
import { LayoutSchema } from './layout-schema.js';

const STEPS = {};

function up(doc) {
  if (doc === null || typeof doc !== 'object' || Array.isArray(doc)) return { error: 'not a layout document' };
  const from = doc.v;
  if (!Number.isInteger(from) || from < 1) return { error: `unknown version ${JSON.stringify(from)}` };
  if (from > LayoutSchema.VERSION) return { error: `version ${from} is newer than ${LayoutSchema.VERSION}` };
  let out = doc;
  for (let v = from; v < LayoutSchema.VERSION; v++) {
    if (!STEPS[v]) return { error: `no step from version ${v}` };
    out = { ...STEPS[v](out), v: v + 1 };
  }
  return { doc: out, from };
}

export const LayoutMigrate = { up };
