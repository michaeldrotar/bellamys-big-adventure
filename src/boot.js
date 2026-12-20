import './style.css';
import { createRecovery } from './recovery.js';

// Keep reload and recovery working while the game builds its world and prepares its graphics.
const recovery = createRecovery();
import('./main.js').then(() => recovery.ready()).catch((error) => {
  console.error(error);
  recovery.fail();
});
