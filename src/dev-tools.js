// What the pages for developers, the soundboard and the model gallery, share.
import { sharedKey } from 'stubworks/keys';
import { createAudio } from './audio.js';

const VOLUME_KEY = 'bellamys-big-adventure:soundboard-volume';
// How long a sound that never ends by itself is played, in milliseconds.
const SAMPLE = 5000;

export const $ = (id) => document.getElementById(id);
export const modelId = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
export const modelHref = (id) => `./models.html?model=${encodeURIComponent(id)}`;
export const modelFromUrl = () => new URLSearchParams(location.search).get('model');

export function element(tag, properties, ...children) {
  const made = Object.assign(document.createElement(tag), properties);
  made.append(...children);
  return made;
}
export const group = (name, items) => element('section', { className: 'group' }, element('h3', {}, name), ...items);

// Show only what's in the groups in `#list` with a `data-name` like what's typed in `#search`.
export function searchList() {
  $('search').addEventListener('input', () => {
    const query = $('search').value.trim().toLowerCase();
    for (const item of $('list').querySelectorAll('[data-name]')) item.hidden = !item.dataset.name.toLowerCase().includes(query);
    for (const section of $('list').children) section.hidden = !section.querySelector('[data-name]:not([hidden])');
    $('empty').hidden = Boolean($('list').querySelector('[data-name]:not([hidden])'));
  });
}

// Sound as loud as the slider `#preview-volume` says, which is remembered.
export function previewAudio() {
  const audio = createAudio({ previewOnly: true, background: () => true });
  const slider = $('preview-volume');
  function show() {
    slider.value = audio.volume;
    slider.style.setProperty('--fill', `${audio.volume * 100}%`);
    $('volume-note').hidden = audio.volume > 0;
    localStorage.setItem(VOLUME_KEY, audio.volume);
  }
  audio.setVolume(localStorage.getItem(VOLUME_KEY) ?? audio.volume);
  show();
  slider.addEventListener('input', () => {
    audio.setVolume(slider.value);
    show();
  });
  window.addEventListener('keydown', (event) => {
    if (sharedKey(event) !== 'mute') return;
    audio.toggleMute();
    show();
  });
  return audio;
}

// A row with `details` under its `name`, to `start(loop)` and `stop()` something with. `setMode` says what
// it's doing, if anything.
export function previewRow(name, start, stop, ...details) {
  const state = element('output');
  const button = (what, onclick) => element('button', { ariaLabel: `${what} ${name}`, onclick }, what);
  const loop = button('Loop', () => (loop.ariaPressed === 'true' ? stop() : start(true)));
  const stopper = button('Stop', stop);
  const row = element('article', {}, element('div', {}, name, ...details, state), button('Play', () => start(false)), loop, stopper);
  row.dataset.name = name;
  function setMode(mode) {
    state.value = mode;
    loop.ariaPressed = mode === 'Looping';
    stopper.disabled = !mode;
  }
  setMode('');
  return { row, setMode };
}

// A row to play one of the catalog's sounds with, and `stop()`.
export function soundRow(audio, sound, ...details) {
  let hush = () => {};
  function stop() {
    hush();
    hush = () => {};
    setMode('');
  }
  function start(loop) {
    stop();
    if (!audio.volume) return;
    audio.start();
    const channel = audio.preview();
    const cleanup = sound.play(channel.out);
    const length = channel.duration === null ? SAMPLE : channel.duration * 1000;
    const again = loop && channel.duration !== null && setInterval(() => sound.play(channel.out), sound.every ?? length + 400);
    const end = !loop && setTimeout(stop, length + 850);
    hush = () => {
      clearInterval(again);
      clearTimeout(end);
      channel.stop(cleanup);
    };
    setMode(loop ? 'Looping' : 'Playing');
  }
  const { row, setMode } = previewRow(sound.name, start, stop, element('small', {}, sound.description ?? ''), ...details);
  return { row, stop };
}
