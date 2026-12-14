// What the movement keys or thumbstick ask for, each direction from 0 to 1. The camera stays
// behind the bell, so left and right turn the bell (positive turns left), and stepping left or
// right steps sideways.
export function readIntent({ forward, back, left, right, stepLeft = 0, stepRight = 0 }) {
  return { ahead: forward - back, strafe: stepRight - stepLeft, turn: left - right };
}
