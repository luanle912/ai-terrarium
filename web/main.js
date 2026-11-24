// Entry point. Imports every module in the order the page used to load them, so start-up side effects (the
// mixins that complete ClaudeOffice, IslandScene borrowing its methods) happen in the same order, then mounts.
import './i18n.js';
import './season-tree.js';
import './season-logic.js';
import './theme.js';
import './moment.js';
import './office-decor.js';
import './pantry-items.js';
import './island-grid.js';
import './island-lake.js';
import './island-land.js';
import './sky-logic.js';
import './layout-frame.js';
import './camera-logic.js';
import './bubble-logic.js';
import './world-logic.js';
import './island-art.js';
import './island-art-mountain.js';
import './island-art-lake.js';
import './sky-render.js';
import './island-lake-life.js';
import './island-life.js';
import './dog-logic.js';
import './dog-sprites.js';
import './smoke-logic.js';
import './snow-logic.js';
import './event-logic.js';
import './fate-logic.js';
import './arrive-logic.js';
import './people-logic.js';
import './restroom-logic.js';
import './office-scene.js';
import './office-people.js';
import './office-util.js';
import './office.js';
import './office-agents.js';
import './office-look.js';
import './office-draw.js';
import './office-draw-furniture.js';
import './office-draw-restroom.js';
import './office-draw-smoking.js';
import './office-draw-doghouse.js';
import './office-draw-fall.js';
import './office-draw-fate.js';
import './office-draw-fate-more.js';
import './office-draw-fate-xmas.js';
import './office-draw-winter.js';
import './office-draw-xmas.js';
import './office-draw-festive.js';
import './office-draw-cathedral.js';
import './office-draw-critters.js';
import './office-draw-bears.js';
import './office-draw-idle-xmas.js';
import './office-draw-people.js';
import './office-render.js';
import './office-render-header.js';
import './office-render-panels.js';
import './office-render-settings.js';
import './island-scene.js';
import './world-ui.js';
import './world-local.js';
import './world-machine.js';
import './world-state.js';
import './world-link-ui.js';
import './world-draw.js';
import './world-render.js';
import './world-panel.js';
import './world-legend.js';
// The layout document and today's island written as one, and the scene built from a document (web/layout-build.js);
// web/scene-layout.js uses them, the import here keeps the migration on the page too (tests/i18n.test.mjs: every
// web/ module is reachable). The editor's edits of a document (web/layout-ops.js) and the rules it keeps
// (web/layout-rules.js, with the flood of web/layout-reach.js) are loaded here until it is built, and so are the
// builder's reducer, picking and overlay (web/edit-state.js, web/edit-pick.js, web/edit-overlay.js), which the
// builder's shell (web/office-build.js, its mixin on ClaudeOffice) uses.
import './layout-migrate.js';
import './layout-default.js';
import './layout-build.js';
import './layout-ops.js';
import './layout-rules.js';
import './edit-state.js';
import './edit-pick.js';
import './edit-overlay.js';
import './office-build.js';
import { h } from './office-scene.js';
import { ClaudeOffice } from './office.js';

ReactDOM.createRoot(document.getElementById('root')).render(h(ClaudeOffice));
