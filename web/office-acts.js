// What someone is doing, in words (web/office-scene.js re-exports these). Pure: it reads i18n only.
import { tr } from './i18n.js';

// Each entry reads tr() when it is read, so a language switch shows at once.
export const ACT_TXT = {
  get table() {
    return tr('office.act.table');
  },
  get meal() {
    return tr('office.act.meal');
  },
  get arcade() {
    return tr('office.act.arcade');
  },
  get foosball() {
    return tr('office.act.foosball');
  },
  get coffee() {
    return tr('office.act.coffee');
  },
  get fridge() {
    return tr('office.act.fridge');
  },
  get water() {
    return tr('office.act.water');
  },
  get microwave() {
    return tr('office.act.microwave');
  },
  get snack() {
    return tr('office.act.snack');
  },
  get smoke() {
    return tr('office.act.smoke');
  },
  get wc() {
    return tr('office.act.wc');
  },
  get phone() {
    return tr('office.act.phone');
  },
  get stretch() {
    return tr('office.act.stretch');
  },
  get bath() {
    return tr('office.act.bath');
  },
  get bench() {
    return tr('office.act.bench');
  },
  get fish() {
    return tr('office.act.fish');
  },
  get snowball() {
    return tr('office.act.snowball');
  },
  get snowman() {
    return tr('office.act.snowman');
  },
  get skate() {
    return tr('office.act.skate');
  },
  get gift() {
    return tr('office.act.gift');
  },
  get cocoa() {
    return tr('office.act.cocoa');
  },
};
// The look (web/theme.js) may name an act's words by another key (Christmas: the coffee is hot cocoa,
// look.text('office.act.coffee') === 'office.act.cocoa').
const ACT_KEY = {};
for (const k in ACT_TXT) ACT_KEY[k] = 'office.act.' + k;
export const actLabel = (act, look) => {
  const k = look && look.text(ACT_KEY[act]);
  return (k && k !== ACT_KEY[act] && Object.hasOwn(ACT_TXT, k.slice(11)) && ACT_TXT[k.slice(11)]) || ACT_TXT[act];
};
