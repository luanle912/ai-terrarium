// The church's one painter (web/item-paint.js; GĐ3 Task 12, C8): the /assets page (web/item-paint-scene.js held a
// copy) and the builder's inventory (web/edit-thumb.js held another) both draw block.church so, and it is registered
// here, once. A module of its own, loaded with web/office-draw-cathedral.js (whose lights it sorts in: the office's
// cathedralItems at SITE's place), so a second instance of that module (a test loads it twice) registers nothing.
// The building and the statue as the bake stamps them (web/sky-island.js), at their bake depths among their lights,
// anchored at SITE (its definition's anchor cell moved to the origin); dressed while the look has the cathedral (the
// Christmas label), bare otherwise, as the scene's bake.
import { EventLandmark } from './event-landmark.js';
import { painter } from './island-art.js';
import { BARE, drawCathedral } from './island-art-cathedral.js';
import { drawOurLady } from './island-art-cathedral-yard.js';
import { ItemPaint } from './item-paint.js';
import { PG } from './office-scene.js';
import { DRESSED, eventTone } from './sky-island.js';

const SITE = EventLandmark.SITE;
export function paintChurch(K, inst, t, st) {
  const look = st.look,
    dressed = !!(look && look.extras && look.extras.has('cathedral')),
    level = dressed ? DRESSED : BARE,
    T = eventTone(st.df),
    pt = painter(K.ctx, PG);
  K.scene(
    SITE.x,
    SITE.y,
    0,
    () =>
      ItemPaint.drawSorted(items => {
        items.push({ z: SITE.z, f: () => drawCathedral(pt, PG, T, K.S, K.depth, level, SITE.at) });
        items.push({ z: SITE.ladyZ, f: () => drawOurLady(pt, PG, T, K.S, K.depth, level, SITE.lady) });
        K.host.cathedralItems(K.G, items, true, 'site');
      }),
    true,
  );
}
ItemPaint.register('block.church', paintChurch);
