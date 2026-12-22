import { previewAudio } from './preview-audio.js';
import { createSoundboard } from './soundboard.js';

createSoundboard(previewAudio(document.getElementById('soundboard-volume'), document.getElementById('soundboard-volume-note')));
