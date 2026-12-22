import { track } from './analytics.js';

const PULL_REACH = 100;

export function createRecovery({ beforeReload = () => {}, reload = () => location.reload() } = {}) {
  const overlay = document.getElementById('recovery');
  const message = document.getElementById('recovery-message');
  const status = document.getElementById('startup-status');
  const zone = document.getElementById('refresh-zone');
  const hint = document.getElementById('refresh-hint');
  const text = document.getElementById('refresh-text');
  const view = document.getElementById('game-view');
  let failed = false;
  let pull = null;
  let reloading = false;
  const slow = setTimeout(() => { status.hidden = false; }, 15000);

  // Reload the game, asked `how`: with a button, or a pull down from the top.
  const refresh = (how = 'button') => {
    if (reloading) return;
    track('reloaded', { how }, { beacon: true });
    reloading = true;
    pull = null;
    view.classList.remove('pulling');
    view.style.setProperty('--pull-distance', `${PULL_REACH}px`);
    hint.setAttribute('aria-hidden', 'false');
    hint.classList.remove('refresh-ready');
    hint.style.setProperty('--pull-progress', '1');
    hint.classList.add('refreshing');
    text.textContent = 'Reloading…';
    try {
      beforeReload();
    } finally {
      reload();
    }
  };
  for (const button of document.querySelectorAll('[data-reload]')) button.addEventListener('click', () => refresh());

  // Show what to do when the game stops because of `problem`, saying `text`.
  const fail = (problem, text = "The game couldn't finish loading. Reload to try again.") => {
    if (!failed) track('game_error', { problem: String(problem).slice(0, 200) });
    failed = true;
    clearTimeout(slow);
    status.hidden = true;
    message.textContent = text;
    overlay.hidden = false;
  };
  document.getElementById('game').addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    fail('WebGL context lost', 'The picture stopped. Reload to play again.');
  });
  window.addEventListener('error', (event) => fail(event.message, 'The game stopped. Reload to play again.'));
  window.addEventListener('unhandledrejection', (event) => fail(event.reason, 'The game stopped. Reload to play again.'));

  // A downward pull from the top edge reloads in both the browser and the installed app.
  // This strip owns the gesture, leaving the thumbstick and camera drags to the game.
  const cancel = () => {
    if (reloading) return;
    pull = null;
    view.classList.remove('pulling');
    view.style.setProperty('--pull-distance', '0px');
    hint.setAttribute('aria-hidden', 'true');
    hint.classList.remove('refresh-ready');
    hint.style.setProperty('--pull-progress', '0');
  };
  window.addEventListener('pointerdown', (event) => {
    if (pull && event.pointerId !== pull.id) cancel();
  }, { capture: true });
  zone.addEventListener('pointerdown', (event) => {
    if (reloading || event.pointerType !== 'touch' || event.isPrimary === false) return;
    pull = { id: event.pointerId, x: event.clientX, y: event.clientY, armed: false };
    text.textContent = 'Pull down to reload';
    hint.style.setProperty('--pull-progress', '0');
    hint.setAttribute('aria-hidden', 'false');
    view.classList.add('pulling');
    zone.setPointerCapture(event.pointerId);
  });
  zone.addEventListener('pointermove', (event) => {
    if (event.pointerId !== pull?.id) return;
    const down = event.clientY - pull.y;
    if (Math.abs(event.clientX - pull.x) > 40 || down < -8) return cancel();
    const distance = Math.max(0, Math.min(down, PULL_REACH) + Math.min(40, Math.max(0, down - PULL_REACH) * 0.35));
    view.style.setProperty('--pull-distance', `${distance}px`);
    pull.armed = down >= PULL_REACH;
    hint.style.setProperty('--pull-progress', String(Math.min(1, Math.max(0, down) / PULL_REACH)));
    hint.classList.toggle('refresh-ready', pull.armed);
  });
  zone.addEventListener('pointerup', (event) => {
    if (event.pointerId !== pull?.id) return;
    if (pull.armed) refresh('pull');
    else cancel();
  });
  zone.addEventListener('pointercancel', cancel);
  zone.addEventListener('lostpointercapture', cancel);

  return {
    fail,
    ready() {
      clearTimeout(slow);
      status.hidden = true;
      if (!failed) document.body.classList.remove('loading');
    },
  };
}
