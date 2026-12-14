import * as THREE from 'three';
import { PLANET_RADIUS } from './sphere.js';

// Things on the ground the bell can't pass through: a direction from the core and a radius along the ground.

export function isBlocked(colliders, dir, radius) {
  return colliders.some((c) => dir.dot(c.dir) > Math.cos((c.r + radius) / PLANET_RADIUS));
}

const axis = new THREE.Vector3();

// Slide a round body at `dir` out of anything it overlaps.
export function pushOut(dir, radius, colliders) {
  for (const c of colliders) {
    const limit = (c.r + radius) / PLANET_RADIUS;
    if (dir.dot(c.dir) <= Math.cos(limit)) continue;
    axis.crossVectors(c.dir, dir);
    if (axis.lengthSq() < 1e-12) axis.set(Math.abs(c.dir.x) < 0.9 ? 1 : 0, Math.abs(c.dir.x) < 0.9 ? 0 : 1, 0).cross(c.dir);
    dir.copy(c.dir).applyAxisAngle(axis.normalize(), limit);
  }
  return dir;
}
