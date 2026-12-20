export function createRecovery({ reload = () => location.reload() } = {}) {
  const overlay = document.getElementById('recovery');
  const message = document.getElementById('recovery-message');
  const status = document.getElementById('startup-status');
  const zone = document.getElementById('refresh-zone');
  const hint = document.getElementById('refresh-hint');
  let failed = false;
  let pull = null;
  let reloading = false;
  const slow = setTimeout(() => { status.hidden = false; }, 15000);

  const refresh = () => {
    if (reloading) return;
    reloading = true;
    reload();
  };
  for (const button of document.querySelectorAll('[data-reload]')) button.addEventListener('click', refresh);

  const fail = (text = "The game couldn't finish loading. Reload to try again.") => {
    failed = true;
    clearTimeout(slow);
    status.hidden = true;
    message.textContent = text;
    overlay.hidden = false;
  };
  document.getElementById('game').addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    fail('The picture stopped. Reload to play again.');
  });
  window.addEventListener('error', () => fail('The game stopped. Reload to play again.'));
  window.addEventListener('unhandledrejection', () => fail('The game stopped. Reload to play again.'));

  // A downward pull from the top edge reloads in both the browser and the installed app.
  // This strip owns the gesture, leaving the thumbstick and camera drags to the game.
  const cancel = () => {
    pull = null;
    hint.hidden = true;
  };
  window.addEventListener('pointerdown', (event) => {
    if (pull && event.pointerId !== pull.id) cancel();
  }, { capture: true });
  zone.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'touch' || event.isPrimary === false) return;
    pull = { id: event.pointerId, x: event.clientX, y: event.clientY, armed: false };
    hint.textContent = 'Pull down to reload';
    hint.hidden = false;
    zone.setPointerCapture(event.pointerId);
  });
  zone.addEventListener('pointermove', (event) => {
    if (event.pointerId !== pull?.id) return;
    const down = event.clientY - pull.y;
    if (Math.abs(event.clientX - pull.x) > 40 || down < -8) return cancel();
    pull.armed = down >= 100;
    hint.textContent = pull.armed ? 'Release to reload' : 'Pull down to reload';
  });
  zone.addEventListener('pointerup', (event) => {
    if (event.pointerId !== pull?.id) return;
    const armed = pull.armed;
    cancel();
    if (armed) refresh();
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
