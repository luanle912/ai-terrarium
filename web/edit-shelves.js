// The inventory's zones and shelves, and its search (docs/specs/2026-12-07-build-panel-ux-design.md §1, §2): a map,
// for the panel only, from each piece the inventory offers to one shelf, each shelf in one zone. The limits still go
// by the catalogue's group (def.group: limit.<group>), untouched here. Pure: no React, no document.
//   EditShelves.ZONES        indoor, wall, outdoor, event
//   EditShelves.SHELVES      [{ id, zone, icon }] in the panel's order (icon: a web/edit-icons.js name)
//   EditShelves.ZONE_ICON    zone -> icon name
//   EditShelves.shelfOf(def) its shelf: the map's, else by what it is (an event's piece: event; hung on a wall: hung;
//                            standing on grass only: garden; else decor), so a piece added to the catalogue later
//                            still shows somewhere
//   EditShelves.zoneOf(id)   a shelf's zone
//   EditShelves.zoneOfGroup(g)  the zone an inventory group's pieces mostly sit in (a tab kept from before: office →
//                            indoor, block → outdoor...)
//   EditShelves.name(id) / zoneName(z)  the translated names
//   EditShelves.sort(cells)  [{ shelf, items }] in SHELVES order, the empty ones left out (cells: { def } and more)
//   EditShelves.find(cells, text, nameOf)  null for no text, else [{ c, rank, at, len }] best first: rank 0 the
//                            text starts a word of the piece's name (nameOf(def)), 1 a word of its id (bed.single:
//                            "bed", "single"), 2 a word of its shelf's name or keywords; in a script written without
//                            spaces (Chinese, Japanese, Thai, Korean) anywhere in the name. The keywords are the page's
//                            language's and always the English and Vietnamese ones too ("giường" finds the beds in
//                            the English page). at/len: where in the name it matched (-1 when not the name)
//   EditShelves.norm(t)      a text as searched: lower case, no marks (NFKD, the Latin combining marks dropped), the
//                            widths folded, đ as d
import { tr, I18N_STRINGS } from './i18n.js';

const ZONES = Object.freeze(['indoor', 'wall', 'outdoor', 'event']);
const ZONE_ICON = Object.freeze({ indoor: 'house', wall: 'brick-wall', outdoor: 'tree-palm', event: 'gift' });
const S = (id, zone, icon) => Object.freeze({ id, zone, icon });
const SHELVES = Object.freeze([
  S('work', 'indoor', 'monitor'),
  S('lounge', 'indoor', 'sofa'),
  S('kitchen', 'indoor', 'coffee'),
  S('bedroom', 'indoor', 'bed-double'),
  S('plants', 'indoor', 'sprout'),
  S('decor', 'indoor', 'lamp-floor'),
  S('openings', 'wall', 'door-open'),
  S('hung', 'wall', 'frame'),
  S('garden', 'outdoor', 'trees'),
  S('scenery', 'outdoor', 'mountain-snow'),
  S('places', 'outdoor', 'map-pin'),
  S('event', 'event', 'gift'),
]);
const ZONE = Object.fromEntries(SHELVES.map(s => [s.id, s.zone]));
// prettier-ignore
const MAP = {
  work: ['desk', 'lamp.desk', 'partition', 'meeting-table', 'whiteboard-stand', 'printer', 'server-rack',
    'filing-cabinet', 'reception-desk', 'shelf', 'trash-bin', 'coat-rack',
    // (Phase 1, 07/12/2026)
    'standing-desk', 'streaming-pod', 'gpu-cluster', 'printer-3d', 'soldering-bench', 'robot-arm', 'phone-booth',
    'podcast-desk', 'ups-battery', 'mech-kb-case', 'desk-organizer', 'ring-light', 'cable-mat', 'rubber-duck',
    // (Shinden-zukuri, 08/12/2026)
    'desk.shinden', 'shinden.fuzukue-desk', 'shinden.chabudai-meet', 'shinden.tansu-shelf'],
  lounge: ['sofa-l', 'pantry.sofa', 'pantry.armchair', 'pantry.coffeetable', 'beanbag', 'tv-stand', 'piano',
    'aquarium', 'fireplace', 'speaker-tower', 'pool-table', 'pantry.arcade', 'pantry.foosball', 'pantry.booth',
    // (Phase 1, 07/12/2026)
    'vr-stand', 'jukebox', 'espresso-bench',
    'shinden.irori-hearth', 'shinden.koto-stand'],
  kitchen: ['pantry.fridge', 'pantry.cabinet', 'pantry.drinkfridge', 'pantry.espresso', 'pantry.grinder',
    'pantry.sink', 'pantry.microwave', 'pantry.stool', 'coffee-bar', 'fridge', 'cooler', 'vending', 'island-bar',
    'table.pantry', 'table.dining', 'dining-table-home', 'stove', 'toaster-kettle', 'drink-vending',
    'water-dispenser-home', 'pantry.cafetable', 'pantry.pendant', 'sideboard',
    // (Phase 1, 07/12/2026)
    'pastry-case', 'boba-counter', 'bread-rack', 'coffee-barrel', 'cake-stand', 'pourover-set', 'waffle-maker',
    'pos-register', 'copper-pots', 'rice-cooker', 'fruit-bowl', 'bistro-table',
    'shinden.tea-bar'],
  bedroom: ['bed.single', 'bed.bunk', 'bed.double', 'wardrobe', 'nightstand', 'vanity-table', 'bathroom',
    'washing-machine', 'shoe-cabinet', 'clothes-rack', 'shinden.chodai-bed'],
  plants: ['pot', 'plant.fern', 'plant.grass', 'plant.tree', 'plant-monstera', 'plant-cactus', 'plant-bamboo',
    'plant-bonsai', 'pantry.planter', 'pantry.potplant',
    // (Phase 1, 07/12/2026)
    'mini-succulent', 'hanging-pothos', 'shinden.ikebana-stand'],
  decor: ['rug', 'rug.small', 'pantry.rug', 'standing-fan', 'ceiling-fan', 'room-divider', 'pantry.floorlamp',
    // (Phase 1, 07/12/2026)
    'persian-rug', 'braided-rug', 'cafe-doormat', 'globe-stand', 'aroma-diffuser',
    'shinden.tatami-mat', 'shinden.byobu-screen', 'shinden.kicho-curtain', 'shinden.andon-lamp',
    'shinden.koran-veranda'],
  openings: ['door.plain', 'door.glass', 'door.exit', 'wall.window-small', 'wall.window', 'wall.window-wide',
    'stairs', 'sign.zone', 'shinden.shitomido', 'shinden.shoji-door'],
  hung: ['clock', 'usage-board', 'wall.decor', 'wall.ledges', 'wall.books', 'bookshelf.one', 'aircon', 'painting',
    'wall-shelf', 'wall-tv', 'bar-shelf',
    // (Phase 1, 07/12/2026)
    'kanban-board', 'acoustic-panel', 'neon-code', 'status-wall', 'chalkboard-menu', 'cafe-awning', 'wall-tapestry',
    'window-curtains', 'wall-sconce',
    'shinden.sudare', 'shinden.kakejiku', 'shinden.ranma', 'shinden.lantern-wall'],
  garden: ['tree', 'bush', 'rock', 'mushroom', 'lamp', 'bench', 'igloo', 'fence', 'tree-sakura', 'tree-palm',
    'flower-bed', 'wooden-bridge', 'fountain', 'swing', 'lounger-umbrella', 'bbq-grill', 'mailbox', 'stone-lantern',
    'well', 'bicycle',
    // (Phase 1, 07/12/2026)
    'icecream-cart', 'popcorn-cart', 'patio-umbrella-table', 'menu-aframe', 'cafe-arch-lights',
    // (Outdoor Phase 2A, 07/12/2026)
    'tree-pine', 'tree-maple', 'tree-willow', 'hedge-trim', 'hedge-corner', 'wildflower-patch', 'veggie-patch',
    'moss-boulders', 'tree-stump', 'bamboo-grove', 'garden-pergola', 'rose-arch', 'torii-gate', 'mini-greenhouse',
    'garden-gazebo', 'stone-wall', 'wooden-signpost', 'stepping-stone-pad', 'campfire-pit', 'glamping-tent',
    'picnic-table', 'tree-hammock', 'stargaze-telescope', 'outdoor-easel', 'picnic-blanket',
    'shinden.watadono', 'shinden.tsuijibei', 'shinden.taikobashi', 'shinden.yarimizu', 'shinden.karesansui',
    'shinden.tachibana', 'shinden.tsuijibei-corner', 'shinden.chumon-ro', 'shinden.yarimizu-turn',
    'shinden.shirasu-rock'],
  scenery: ['scenery.lake.l', 'scenery.lake.s', 'scenery.mountain.l', 'scenery.mountain.s', 'scenery.falls',
    'pavilion', 'fishing-chair'],
  places: ['block.restroom', 'block.smoking', 'block.kennel', 'block.church',
    // (Places Wave 1, 07/12/2026)
    'place.coffee-kiosk', 'place.ramen-stall', 'place.night-market', 'place.onsen-ryokan', 'place.resort-pool',
    'place.amphitheater', 'place.pagoda-complex', 'place.tennis-court', 'place.ferris-fair', 'place.observatory',
    'place.tsuridono', 'place.chumon-gate', 'place.shinden-pavilion'],
};
const OF = new Map(Object.entries(MAP).flatMap(([s, ids]) => ids.map(id => [id, s])));
function shelfOf(def) {
  if (!def) return 'decor';
  if (def.event || def.group === 'event') return 'event';
  if (OF.has(def.id)) return OF.get(def.id);
  if (def.layer === 'mount') return 'hung';
  if (def.group === 'block') return 'places';
  if (def.group === 'scenery') return 'scenery';
  return def.ground === 'grass' ? 'garden' : 'decor';
}
const zoneOf = id => ZONE[id] || 'indoor';
const GROUP_ZONE = { office: 'indoor', pantry: 'indoor', outdoor: 'outdoor', scenery: 'outdoor', block: 'outdoor' };
const zoneOfGroup = g => (ZONES.includes(g) ? g : GROUP_ZONE[g] || (g === 'build' ? 'wall' : g === 'event' ? g : null));

const SHELF_NAME = {
  work: () => tr('build.shelf.work'),
  lounge: () => tr('build.shelf.lounge'),
  kitchen: () => tr('build.shelf.kitchen'),
  bedroom: () => tr('build.shelf.bedroom'),
  plants: () => tr('build.shelf.plants'),
  decor: () => tr('build.shelf.decor'),
  openings: () => tr('build.shelf.openings'),
  hung: () => tr('build.shelf.hung'),
  garden: () => tr('build.shelf.garden'),
  scenery: () => tr('build.shelf.scenery'),
  places: () => tr('build.shelf.places'),
  event: () => tr('build.zone.event'),
};
const ZONE_NAME = {
  indoor: () => tr('build.zone.indoor'),
  wall: () => tr('build.zone.wall'),
  outdoor: () => tr('build.zone.outdoor'),
  event: () => tr('build.zone.event'),
};
const name = id => (SHELF_NAME[id] ? SHELF_NAME[id]() : id);
const zoneName = z => (ZONE_NAME[z] ? ZONE_NAME[z]() : z);
// Each shelf's keywords in the page's language (a comma list), through tr() so the tables keep them
const KW = {
  work: () => tr('build.shelf.kw.work'),
  lounge: () => tr('build.shelf.kw.lounge'),
  kitchen: () => tr('build.shelf.kw.kitchen'),
  bedroom: () => tr('build.shelf.kw.bedroom'),
  plants: () => tr('build.shelf.kw.plants'),
  decor: () => tr('build.shelf.kw.decor'),
  openings: () => tr('build.shelf.kw.openings'),
  hung: () => tr('build.shelf.kw.hung'),
  garden: () => tr('build.shelf.kw.garden'),
  scenery: () => tr('build.shelf.kw.scenery'),
  places: () => tr('build.shelf.kw.places'),
  event: () => tr('build.zone.event'),
};

function sort(cells) {
  const by = new Map(SHELVES.map(s => [s.id, []]));
  for (const c of cells) by.get(shelfOf(c.def)).push(c);
  return SHELVES.filter(s => by.get(s.id).length).map(s => ({ shelf: s.id, items: by.get(s.id) }));
}

// ---- search ----
const MARKS = /[\u0300-\u036f]/g;
const norm = t =>
  String(t || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(MARKS, '')
    .replace(/\u0111/g, 'd'); // (the d with a stroke)
// the name normalized, and for each of its letters the index in the name it came from (to mark the match)
function normMap(s) {
  let t = '';
  const src = [];
  let i = 0;
  for (const ch of String(s || '')) {
    const n = norm(ch);
    for (let k = 0; k < n.length; k++) src.push(i);
    t += n;
    i += ch.length;
  }
  src.push(i);
  return { t, src };
}
// scripts written without spaces between words: a match anywhere
const SPACELESS = /[฀-๿぀-ヿ㐀-鿿가-힯豈-﫿]/;
const LETTER = /[\p{L}\p{N}]/u;
// where q starts a word of t (-1: nowhere)
function wordAt(t, q, any) {
  for (let at = t.indexOf(q); at >= 0; at = t.indexOf(q, at + 1)) if (any || !at || !LETTER.test(t[at - 1])) return at;
  return -1;
}
const SEARCH_LANGS = ['en', 'vi'];
const KW_KEY = id => (id === 'event' ? 'build.zone.event' : 'build.shelf.kw.' + id);
const NAME_KEY = id => (id === 'event' ? 'build.zone.event' : 'build.shelf.' + id);
const kwMemo = new Map();
// every word a shelf answers to: its name and keywords in the page's language, in English and in Vietnamese
function words(id) {
  const lang = KW[id] ? KW[id]() + '|' + name(id) : id;
  if (kwMemo.has(id) && kwMemo.get(id).lang === lang) return kwMemo.get(id).list;
  const raw = [KW[id] ? KW[id]() : '', name(id)];
  for (const l of SEARCH_LANGS) {
    const tb = I18N_STRINGS[l] || {};
    raw.push(tb[KW_KEY(id)] || '', tb[NAME_KEY(id)] || '');
  }
  const list = [
    ...new Set(
      raw
        .join(',')
        .split(',')
        .map(norm)
        .map(w => w.trim())
        .filter(Boolean),
    ),
  ];
  kwMemo.set(id, { lang, list });
  return list;
}
function find(cells, text, nameOf) {
  const q = norm(text).trim();
  if (!q) return null;
  const any = SPACELESS.test(q),
    out = [];
  cells.forEach((c, i) => {
    const m = normMap(nameOf(c.def)),
      at = wordAt(m.t, q, any);
    if (at >= 0) return out.push({ c, rank: 0, at: m.src[at], len: m.src[at + q.length] - m.src[at], i });
    if (wordAt(norm(String(c.def.id).replace(/[.\-_]/g, ' ')), q, false) >= 0)
      return out.push({ c, rank: 1, at: -1, len: 0, i });
    if (words(shelfOf(c.def)).some(w => wordAt(w, q, any) >= 0)) out.push({ c, rank: 2, at: -1, len: 0, i });
  });
  return out.sort((a, b) => a.rank - b.rank || a.i - b.i);
}

export const EditShelves = {
  ...{ ZONES, SHELVES, ZONE_ICON, shelfOf, zoneOf, zoneOfGroup, name, zoneName, sort, find, norm },
};
