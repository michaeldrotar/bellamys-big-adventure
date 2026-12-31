// What the movement keys, thumbstick or controller ask for, each direction from 0 to 1. The camera stays
// behind the bell, so left and right turn the bell (positive turns left), and stepping left or
// right steps sideways.
export function readIntent({ forward, back, left, right, stepLeft = 0, stepRight = 0 }) {
  return { ahead: forward - back, strafe: stepRight - stepLeft, turn: left - right };
}

// A controller's stick is never quite in the middle at rest, and few reach the very end.
const REST = 0.2;
const FULL = 0.92;
// Pushed no more than this share as far one way as the other, a stick goes only that other way.
const STRAIGHT = 0.3;

// How far a controller's stick at `x`, `y` (down is positive) is pushed: x to the right and y forward,
// each from -1 to 1. A thumb never pushes quite straight, so one that's close to it goes straight. Pushed
// into a corner it goes all the way both ways, as with two keys held, so turning doesn't slow it down.
export function padPush(x, y) {
  const length = Math.hypot(x, y);
  if (length < REST) return { x: 0, y: 0 };
  const scale = Math.min(1, (length - REST) / (FULL - REST)) / Math.max(Math.abs(x), Math.abs(y));
  const across = Math.sign(x) * Math.max(0, Math.abs(x) - STRAIGHT * Math.abs(y));
  return { x: across * scale || 0, y: Math.abs(y) < STRAIGHT * Math.abs(x) ? 0 : -y * scale || 0 };
}
