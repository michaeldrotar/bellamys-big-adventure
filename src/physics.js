import * as THREE from 'three';
import { PLANET_RADIUS } from './sphere.js';

// Things on the ground the bell can't walk through: a direction from the planet's middle and a
// radius along the ground. Some are low enough to jump onto, with a `top` (a height, like the
// bell's), and a flat `reach` round about it to stand on, which can be `bouncy`.

// How far up the bell can step onto something without jumping.
const STEP_UP = 0.3;

// Anything clearly too far off (cos a >= 1 - a²/2) is passed by without working out the cosine,
// and anything to `ignore`, such as the thing that's looking for room, is passed by too.
export function isBlocked(colliders, dir, radius, ignore = null) {
  for (const c of colliders) {
    if (c === ignore) continue;
    const near = dir.dot(c.dir);
    const a = (c.r + radius) / PLANET_RADIUS;
    if (near > 1 - (a * a) / 2 && near > Math.cos(a)) return true;
  }
  return false;
}

const axis = new THREE.Vector3();

// Whether a round body at `dir`, `height` high, overlaps `c` and isn't above it.
const overlaps = (c, dir, radius, height) =>
  height <= (c.top ?? Infinity) - STEP_UP && dir.dot(c.dir) > Math.cos((c.r + radius) / PLANET_RADIUS);

// The first thing a round body at `dir`, `height` high, is bumping into, if any.
export const bumped = (colliders, dir, radius, height = -Infinity) => colliders.find((c) => overlaps(c, dir, radius, height)) ?? null;

// Slide a round body at `dir`, `height` high, out of anything it overlaps that it isn't above.
export function pushOut(dir, radius, colliders, height = -Infinity) {
  for (const c of colliders) {
    if (!overlaps(c, dir, radius, height)) continue;
    const limit = (c.r + radius) / PLANET_RADIUS;
    axis.crossVectors(c.dir, dir);
    if (axis.lengthSq() < 1e-12) axis.set(Math.abs(c.dir.x) < 0.9 ? 1 : 0, Math.abs(c.dir.x) < 0.9 ? 0 : 1, 0).cross(c.dir);
    dir.copy(c.dir).applyAxisAngle(axis.normalize(), limit);
  }
  return dir;
}

// The highest thing to stand on that the bell at `dir`, `height` high, is over and not below.
export function platformUnder(platforms, dir, height) {
  let best = null;
  for (const p of platforms) {
    if (p.top > height + STEP_UP || (best && p.top <= best.top)) continue;
    if (dir.dot(p.dir) > Math.cos(p.reach / PLANET_RADIUS)) best = p;
  }
  return best;
}
