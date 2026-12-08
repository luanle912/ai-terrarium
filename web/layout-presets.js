// Curated architectural island presets (3 themes x 4 sizes = 12 layouts):
//   'classic'  Classic Office / Studio (xs, s, m canonical default, l Executive Campus)
//   'techlab'  AI Research & Maker Studio (Dev Core, Hardware/Robotics ESD Lab, Podcast & Call Pods)
//   'cafe'     Artisan Cafe, Bakery & Co-working Bistro (Co-working, Bakery/Boba Bar, Rug Lounge, Garden Patio)
import { LayoutDefault } from './layout-default.js';
import { LayoutPresetsTech } from './layout-presets-tech.js';
import { LayoutPresetsCafe } from './layout-presets-cafe.js';
import { LayoutPresetsShinden } from './layout-presets-shinden.js';

const LIST = Object.freeze(['classic', 'techlab', 'cafe', 'shinden']);
const VALID = new Set(LIST);

function make(size = 'm', preset = 'classic') {
  const sz = size === 'xs' || size === 's' || size === 'l' ? size : 'm';
  if (preset === 'techlab') return LayoutPresetsTech.make(sz);
  if (preset === 'cafe') return LayoutPresetsCafe.make(sz);
  if (preset === 'shinden') return LayoutPresetsShinden.make(sz);
  return LayoutDefault.make({ size: sz, events: [] });
}

export const LayoutPresets = { LIST, VALID, make };
