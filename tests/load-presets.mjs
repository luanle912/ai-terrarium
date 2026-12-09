// Fills the page's template store (web/preset-store.js) from web/presets/ as the page's fetch would: the tests have
// no server. Load the catalogue first (catalog-*.js), as the page does.
import { readFileSync } from 'node:fs';
import { loadWeb } from './web.mjs';

const dir = new URL('../web/presets/', import.meta.url);
export const readPreset = name => JSON.parse(readFileSync(new URL(name + '.json', dir), 'utf8'));
export function loadPresets() {
  const { PresetStore } = loadWeb('preset-store');
  const index = readPreset('index');
  PresetStore.use(index, [...index.islands, ...index.kits].map(readPreset));
  return PresetStore;
}
