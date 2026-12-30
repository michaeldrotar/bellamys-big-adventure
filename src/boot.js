import './moved.js';
import './style.css';
import { track } from './analytics.js';
import { createRecovery } from './recovery.js';
import { colorTitle } from './title.js';
import { preventZoom } from './touch.js';

track('$pageview');
preventZoom();
const title = document.querySelector('.title');
colorTitle(title, title.textContent);
// The way back to the homepage, on the website even from a copy of the game opened from a file.
const home = new URL('/', document.querySelector('link[rel=canonical]').href);
for (const link of document.querySelectorAll('[data-home]')) link.href = location.protocol === 'file:' ? home.href : `/${location.search}`;
// Keep reload and recovery working while the game builds its world and prepares its graphics.
let checkpoint;
const recovery = createRecovery({ beforeReload: () => checkpoint?.() });
import('./main.js').then((game) => {
  checkpoint = game.checkpoint;
  recovery.ready();
}).catch((error) => {
  console.error(error);
  recovery.fail(error);
});
