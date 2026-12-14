import { smoothstep } from './noise.js';

// One day in Jinglewood, from sunrise round to sunrise again, lasts this many seconds. Days run
// longer than nights.
export const DAY_LENGTH = 240;
const LONGER_DAYS = 0.3;

// Where the sun is `time` seconds into the day: `angle` round the sky from the eastern horizon,
// and `height` from 1 near noon through 0 at sunrise and sunset to -1 near midnight.
export function sunAt(time) {
  const angle = ((time / DAY_LENGTH) % 1) * Math.PI * 2;
  return { angle, height: Math.max(-1, Math.min(1, Math.sin(angle) + LONGER_DAYS)) };
}

// How dark it is with the sun `height` high, from 0 by day to 1 at night.
export const darkness = (height) => smoothstep(0.05, -0.35, height);
