import * as THREE from 'three';
import { keptClear } from './clearing.js';
import { isBlocked } from './physics.js';
import { stepFrom, tangentAt } from './sphere.js';
import { WATER_LEVEL, heightAt } from './terrain.js';

// Finding things around the planet: where something can hide.

const CLEARANCE = 3;
// How far beyond the edge of a clearing something can hide by it.
const BESIDE = 3;
// The least angle around the planet between any two things hidden, and between them and the bell.
const SPREAD = 0.5;

// A dry, uncluttered spot just outside the clearing of one of the world's games or landmarks, well
// away from every direction in `avoid`.
export function findHidingSpot(world, rng, avoid = []) {
  const dir = new THREE.Vector3();
  for (let attempt = 0; attempt < 500; attempt++) {
    const site = rng.pick(world.sites);
    stepFrom(site.dir, tangentAt(site.dir, rng() * Math.PI * 2), site.r + CLEARANCE + rng() * BESIDE, dir);
    const land = heightAt(dir);
    if (land < WATER_LEVEL + 0.4) continue;
    if (isBlocked(world.colliders, dir, CLEARANCE) || keptClear(world.sites, dir, CLEARANCE)) continue;
    if (avoid.some((other) => other.angleTo(dir) < SPREAD)) continue;
    return { dir, height: land };
  }
  throw new Error('nowhere left to hide');
}
