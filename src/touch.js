// Touch controls for phones and tablets: a thumbstick to move, and round buttons for the rest.
// They show up on touch screens, or as soon as the screen is touched.

const REACH = 56;
const DEAD_ZONE = 0.15;

// Whether this device is mainly used by touch, like a phone or tablet.
export const touchFirst = () => matchMedia('(pointer: coarse)').matches;

// How far the thumbstick is pushed when the finger is `dx`, `dy` pixels from its centre (down is
// positive): x to the right and y forward, each from -1 to 1, ignoring tiny nudges.
export function stickPush(dx, dy, reach = REACH) {
  const length = Math.hypot(dx, dy);
  if (length < reach * DEAD_ZONE) return { x: 0, y: 0 };
  const scale = Math.min(1, length / reach) / length;
  return { x: dx * scale, y: -dy * scale };
}

// WebKit reports pinches as gestures. Trackpads can also report them as Ctrl-wheel events.
export function preventZoom(page = window) {
  const cancelGesture = (event) => event.preventDefault();
  page.addEventListener('gesturestart', cancelGesture, { passive: false });
  page.addEventListener('gesturechange', cancelGesture, { passive: false });
  page.addEventListener('wheel', (event) => event.ctrlKey && event.preventDefault(), { passive: false });
}

export function createTouchControls({ onJump, onRing }) {
  const stick = document.getElementById('stick');
  const knob = document.getElementById('stick-knob');
  const push = { x: 0, y: 0 };
  let finger = null;

  const showTouch = () => document.body.classList.add('touch');
  if (touchFirst()) showTouch();
  window.addEventListener('pointerdown', (event) => event.pointerType === 'touch' && showTouch(), { capture: true });

  const follow = (event) => {
    const box = stick.getBoundingClientRect();
    const dx = event.clientX - (box.left + box.width / 2);
    const dy = event.clientY - (box.top + box.height / 2);
    Object.assign(push, stickPush(dx, dy));
    const pull = Math.min(1, REACH / Math.hypot(dx, dy));
    knob.style.transform = `translate(${dx * pull}px, ${dy * pull}px)`;
  };
  const letGo = (event) => {
    if (event.pointerId !== finger) return;
    finger = null;
    Object.assign(push, { x: 0, y: 0 });
    knob.style.transform = '';
  };
  stick.addEventListener('pointerdown', (event) => {
    finger = event.pointerId;
    stick.setPointerCapture(finger);
    follow(event);
  });
  stick.addEventListener('pointermove', (event) => event.pointerId === finger && follow(event));
  stick.addEventListener('pointerup', letGo);
  stick.addEventListener('pointercancel', letGo);

  // The jump and ring buttons, shown on every screen, go the moment they're pressed, not when
  // they're let go, so they work with another finger on the thumbstick too.
  const press = (id, handler) =>
    document.getElementById(id).addEventListener('pointerdown', (event) => {
      event.preventDefault();
      handler();
    });
  press('jump-btn', onJump);
  press('ring-btn', onRing);
  return { push };
}
