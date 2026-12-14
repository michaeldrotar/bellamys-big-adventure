import { fbm, smoothstep } from './noise.js';

// Jinglewood goes round the seasons as you go round the Jingle Tower: spring, summer, autumn and
// winter each fill a quarter of the planet, from the tower right round to the far pole, and blend
// into the next where they meet along a wiggly edge.
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
// How wide the blend between two seasons is, as a share of a quarter.
const BLEND = 0.3;

// How far round the tower `dir` is, in quarters: 0 in the middle of spring, 1 of summer, and so on.
function around(dir) {
  const wobble = fbm(dir.x * 3, dir.y * 3, dir.z * 3, 41) * 0.35;
  const quarters = Math.atan2(dir.x, dir.z) / (Math.PI / 2) + wobble;
  return ((quarters % 4) + 4) % 4;
}

// The season at `dir`, by name.
export const seasonAt = (dir) => SEASONS[Math.round(around(dir)) % 4];

// How much of each season there is at `dir`, in SEASONS order, adding up to 1.
export function seasonWeights(dir, out = [0, 0, 0, 0]) {
  const q = around(dir);
  let total = 0;
  for (let k = 0; k < 4; k++) {
    const apart = Math.abs(q - k);
    const distance = Math.min(apart, 4 - apart);
    out[k] = smoothstep(0.5 + BLEND / 2, 0.5 - BLEND / 2, distance);
    total += out[k];
  }
  for (let k = 0; k < 4; k++) out[k] /= total;
  return out;
}
