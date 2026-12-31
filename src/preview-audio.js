import { sharedKey } from 'stubworks/keys';
import { createAudio } from './audio.js';

const VOLUME_KEY = 'bellamys-big-adventure:soundboard-volume';

export function previewAudio(slider, note) {
  const audio = createAudio({ previewOnly: true, background: () => true });
  try {
    const volume = localStorage.getItem(VOLUME_KEY);
    if (volume !== null) audio.setVolume(Number(volume));
  } catch {
    // Preview volume still works for this visit when storage is unavailable.
  }

  function update() {
    slider.value = audio.volume;
    slider.style.setProperty('--fill', `${audio.volume * 100}%`);
    note.hidden = audio.volume > 0;
  }

  slider.addEventListener('input', () => {
    audio.setVolume(Number(slider.value));
    update();
  });
  function keep() {
    try {
      localStorage.setItem(VOLUME_KEY, slider.value);
    } catch {
      // The volume's already set for this visit.
    }
  }
  slider.addEventListener('change', keep);
  window.addEventListener('keydown', (event) => {
    if (sharedKey(event) !== 'mute') return;
    audio.toggleMute();
    update();
    keep();
  });
  update();
  return audio;
}
