// Entry of the /assets page: the wiki of every item the game draws (web/assets-ui.js).
import { AssetsApp } from './assets-ui.js';
import './catalog.js';
import './item-paint.js';

ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(AssetsApp));
