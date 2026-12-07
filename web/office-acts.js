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
  get pool() {
    return tr('office.act.pool');
  },
  get piano() {
    return tr('office.act.piano');
  },
  get aquarium() {
    return tr('office.act.aquarium');
  },
  get fireplace() {
    return tr('office.act.fireplace');
  },
  get meeting() {
    return tr('office.act.meeting');
  },
  get whiteboard() {
    return tr('office.act.whiteboard');
  },
  get printer() {
    return tr('office.act.printer');
  },
  get sofa() {
    return tr('office.act.sofa');
  },
  get tv() {
    return tr('office.act.tv');
  },
  get bbq() {
    return tr('office.act.bbq');
  },
  get fountain() {
    return tr('office.act.fountain');
  },
  get lounger() {
    return tr('office.act.lounger');
  },
  get swing() {
    return tr('office.act.swing');
  },
  get stream() {
    return tr('office.act.stream');
  },
  get tinker() {
    return tr('office.act.tinker');
  },
  get call() {
    return tr('office.act.call');
  },
  get podcast() {
    return tr('office.act.podcast');
  },
  get vr() {
    return tr('office.act.vr');
  },
  get music() {
    return tr('office.act.music');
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
