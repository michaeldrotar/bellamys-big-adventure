import './moved.js';
import './style.css';
import { track } from './analytics.js';
import { createRecovery } from './recovery.js';
import { preventZoom } from './touch.js';

track('$pageview');
preventZoom();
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
