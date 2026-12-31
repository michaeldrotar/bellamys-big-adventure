import { lookOf } from 'stubworks/look';
import { BUTTON, buttonsOf, openPads } from 'stubworks/pad';
import { padPush } from './controls.js';
import { cardOnTop, createFocus } from './focus.js';

// Playing with a controller. Whatever was used last, it or anything else, is what the game shows the
// buttons or keys for: with a controller, the page has the class `pad`.

const DPAD = { up: 12, down: 13, left: 14, right: 15 };
const STILL = { ahead: 0, turn: 0, step: 0, leftTab: 0, rightTab: 0 };

// `where()` says what's being played: 'walk', 'bells' for the friends' bells at the top, or 'book'.
// `on` has something to do for each button: `jump`, `ring`, `use`, `boop`, `photo`, `album`, `bells`
// and `menu`; `pick(by, ringing)`, `play` and `done` for the bells; and `turn(by)`, `poke` and `close`
// for the book. It also hears when the controller's `used`, and whether that's a new press, and when the
// one in use is `lost`.
export function createController({ where, on }) {
  const pads = openPads({ trigger: 0.5, standard: true });
  const focus = createFocus();
  const page = document.body.classList;
  const push = { ...STILL };
  let using = false;
  // Whether the touch controls were out, to bring back.
  let touch = false;
  // The controller the hints were last drawn for, and which of its buttons says yes and which goes back.
  let drawn = null;
  let confirm;
  let back;

  function use({ gamepad: { id } }) {
    if (!using) {
      using = true;
      touch = page.contains('touch');
      page.remove('touch');
      page.add('pad');
    }
    if (id === drawn) return;
    drawn = id;
    ({ confirm, back } = buttonsOf(id));
    const look = lookOf(id);
    const buttons = { ...BUTTON, confirm, back };
    for (const hint of document.querySelectorAll('[data-pad]')) hint.innerHTML = look[buttons[hint.dataset.pad]].picture;
  }
  function leave() {
    if (!using) return;
    using = false;
    page.remove('pad');
    if (touch) page.add('touch');
  }
  for (const type of ['pointerdown', 'keydown', 'wheel']) window.addEventListener(type, leave, { capture: true, passive: true });
  // The page also hears of the mouse when things move under it.
  window.addEventListener('pointermove', (event) => (event.movementX || event.movementY) && leave(), { capture: true });

  const PLACES = {
    walk({ down, x, y, gamepad: { axes } }, pressed) {
      const stick = padPush(x, y);
      const other = padPush(axes[2] ?? 0, axes[3] ?? 0);
      const held = (button) => Number(down[button] ?? false);
      push.ahead = stick.y || held(DPAD.up) - held(DPAD.down);
      push.turn = stick.x || other.x || held(DPAD.right) - held(DPAD.left);
      push.step = held(BUTTON.rightShoulder) - held(BUTTON.leftShoulder);
      if (pressed[BUTTON.bottom]) on.jump();
      if (pressed[BUTTON.left]) on.ring();
      if (pressed[BUTTON.right]) on.boop();
      if (pressed[BUTTON.top]) on.use();
      else if (pressed[BUTTON.rightTrigger]) on.photo();
      else if (pressed[BUTTON.view]) on.album();
      else if (pressed[BUTTON.leftTrigger]) on.bells();
    },
    // As with a finger, holding the button down rings each bell it slides across.
    bells({ down, moved }, pressed) {
      if (pressed[confirm]) on.play();
      if (moved === 'left' || moved === 'right') on.pick(moved === 'left' ? -1 : 1, down[confirm]);
      if (pressed[back] || pressed[BUTTON.leftTrigger]) on.done();
    },
    // Each stick slides the tab on its own page.
    book({ x, y, gamepad: { axes } }, pressed) {
      push.leftTab = padPush(x, y).x;
      push.rightTab = padPush(axes[2] ?? 0, axes[3] ?? 0).x;
      if (pressed[BUTTON.rightShoulder] || pressed[DPAD.right]) on.turn(1);
      else if (pressed[BUTTON.leftShoulder] || pressed[DPAD.left]) on.turn(-1);
      if (pressed[confirm]) on.poke();
      if (pressed[back]) on.close();
    },
  };

  return {
    // What it asks for now: to go `ahead`, `turn` right or `step` right, or slide the book's tabs
    // right, each from -1 to 1.
    push,
    // Whether there's one to go on asking.
    get connected() {
      return pads.connected;
    },
    // Call it once a frame.
    poll(now) {
      Object.assign(push, STILL);
      const pad = pads.read(now);
      if (!pad) {
        if (!using) return;
        leave();
        on.lost();
        return;
      }
      if (!document.hasFocus()) return;
      const fresh = !using;
      if (pad.acts || pad.way) {
        use(pad);
        on.used(pad.acts);
      }
      if (!using) return;
      // Browsers show a controller at its first press, which may be meant to do no more than that.
      const pressed = pad.first ? [] : pad.pressed;
      const card = cardOnTop();
      if (!card) {
        const place = where();
        // A direction held as a card opens, or on going up to the bells, moves nothing there.
        if (place !== 'bells') pads.settle();
        PLACES[place](pad, pressed);
        if (pressed[BUTTON.menu]) on.menu();
        return;
      }
      focus.keep(card);
      // After anything else was used, the first press just shows where the focus is.
      if (fresh) return;
      if (pad.moved) focus.go(card, pad.moved);
      if (pressed[back]) focus.back(card);
      else if (pressed[BUTTON.menu]) card.close?.();
      else if (pressed[confirm]) focus.press();
    },
  };
}
