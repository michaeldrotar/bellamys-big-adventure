export function createPreviewRow(name, { play, loop, stop }) {
  const row = document.createElement('article');
  row.className = 'sound-row';
  const label = document.createElement('span');
  label.className = 'sound-name';
  label.textContent = name;
  const state = document.createElement('span');
  state.className = 'sound-state';
  state.setAttribute('aria-live', 'polite');
  const controls = document.createElement('span');
  controls.className = 'sound-actions';
  controls.innerHTML = '<button class="sound-action" data-action="play">Play</button><button class="sound-action" data-action="loop" aria-pressed="false">Loop</button><button class="sound-action stop" data-action="stop" disabled>Stop</button>';
  const [playButton, loopButton, stopButton] = controls.querySelectorAll('button');
  playButton.setAttribute('aria-label', `Play ${name}`);
  loopButton.setAttribute('aria-label', `Loop ${name}`);
  stopButton.setAttribute('aria-label', `Stop ${name}`);
  playButton.addEventListener('click', play);
  loopButton.addEventListener('click', () => {
    if (loopButton.getAttribute('aria-pressed') === 'true') stop();
    else loop();
  });
  stopButton.addEventListener('click', stop);
  row.append(label, state, controls);

  return { row, label, setMode(mode) {
    row.classList.toggle('is-playing', Boolean(mode));
    state.textContent = mode;
    loopButton.setAttribute('aria-pressed', String(mode === 'Looping'));
    stopButton.disabled = !mode;
  } };
}
