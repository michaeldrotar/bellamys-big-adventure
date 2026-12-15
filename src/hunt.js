import * as THREE from 'three';
import { keptClear } from './clearing.js';
import { randomDirection } from './noise.js';
import { isBlocked } from './physics.js';
import { pointAt, standUp, tangentAt } from './sphere.js';
import { WATER_LEVEL, heightAt } from './terrain.js';

// Finding things around the planet: where something can hide, and how far a ring can hear it.

const CLEARANCE = 3;
// The least angle around the planet between any two things hidden, and between them and the bell.
const SPREAD = 0.5;

const forward = new THREE.Vector3();

// A dry, uncluttered spot, well away from every direction in `avoid`.
export function findHidingSpot(world, rng, avoid = []) {
  const dir = new THREE.Vector3();
  for (let attempt = 0; attempt < 500; attempt++) {
    randomDirection(rng, dir);
    const land = heightAt(dir);
    if (land < WATER_LEVEL + 0.4) continue;
    if (isBlocked(world.colliders, dir, CLEARANCE) || keptClear(world.sites, dir, CLEARANCE)) continue;
    if (avoid.some((other) => other.angleTo(dir) < SPREAD)) continue;
    return { dir, height: land };
  }
  throw new Error('nowhere left to hide');
}

// Stand a hidden thing's object at its spot, turned by `yaw`.
export function settle(world, target, yaw = 0) {
  world.root.add(target.object);
  pointAt(target.dir, target.height, target.object.position);
  standUp(target.dir, tangentAt(target.dir, yaw, forward), target.object.quaternion);
}

// What the bell hears after it rings for the nearest thing it's after, `distance` away along the
// ground: how loud, and how close, from right here (band 0) to far away (band 3).
export function ringHint(distance) {
  const band = distance < 15 ? 0 : distance < 40 ? 1 : distance < 80 ? 2 : 3;
  return { volume: Math.min(1, Math.max(0.15, 1 - distance / 120)), band };
}
