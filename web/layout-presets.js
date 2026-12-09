// The island templates (docs/specs/2026-12-09-island-presets-foundation-design.md): files in web/presets/, held by
// PresetStore (web/preset-store.js) once Build has loaded them. classic is the island default (LayoutDefault.make),
// there before any file is loaded.
//   LIST()             the island template ids, gallery order
//   has(id, size)      whether id is a loaded island template (with a layout of that size, when size is given)
//   make(size, preset)  that template's layout of that size; classic's when the template or that size is not there
import { PresetStore } from './preset-store.js';

const SIZES = new Set(['xs', 's', 'm', 'l']);
const LIST = () => PresetStore.list('island').map(p => p.id);
const has = (id, size) => {
  const p = PresetStore.get(id);
  return !!p && p.kind === 'island' && (size === undefined || !!PresetStore.layout(id, size));
};
function make(size = 'm', preset = 'classic') {
  const sz = SIZES.has(size) ? size : 'm';
  return PresetStore.layout(has(preset, sz) ? preset : 'classic', sz);
}

export const LayoutPresets = { LIST, has, make };
