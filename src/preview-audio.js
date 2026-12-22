import { createAudio } from './audio.js';

const VOLUME_KEY = 'bellamys-big-adventure:soundboard-volume';

export function previewAudio(slider, note) {
  const audio = createAudio({ previewOnly: true });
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
  slider.addEventListener('change', () => {
    try {
      localStorage.setItem(VOLUME_KEY, slider.value);
    } catch {
      // The slider already applied the volume for this visit.
    }
  });
  update();
  return audio;
}
