// The painters by item id (docs/specs/2026-11-20-island-builder-design.md §3.1): the function that draws a catalogue
// definition, registered by the module that draws the item, beside the code that draws it, so the catalogue stays
// pure data the server can load. Pure: no canvas, no React, no document.
//   register(id, fn)  fn draws the item; a second registration of the same id throws
//   get(id)           the painter, or undefined
//   missing(ids)      the ids that have no painter
const PAINTERS = new Map(); // id -> fn

function register(id, fn) {
  if (typeof fn !== 'function') throw new Error(`ItemPaint: ${id} needs a function`);
  if (PAINTERS.has(id)) throw new Error(`ItemPaint: ${id} already has a painter`);
  PAINTERS.set(id, fn);
}

const get = id => PAINTERS.get(id);
const missing = ids => ids.filter(id => !PAINTERS.has(id));

export const ItemPaint = { register, get, missing };
