// Entry of the /assets page: the wiki of every item the game draws (web/assets-ui.js).
import './trusted.js';
import { AssetsApp } from './assets-ui.js';
import './catalog.js';
import './catalog-office.js';
import './catalog-pantry.js';
import './catalog-outdoor.js';
import './catalog-blocks.js';
import './catalog-scenery.js';
import './catalog-event.js';
import './catalog-build.js';
import './item-paint.js';
import './item-paint-scene.js';

ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(AssetsApp));
