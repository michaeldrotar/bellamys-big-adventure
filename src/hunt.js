import * as THREE from 'three';
import { isBlocked } from './physics.js';
import { SEASONS } from './seasons.js';
import { arcBetween, stepFrom, tangentAt } from './sphere.js';
import { WATER_LEVEL, heightAt } from './terrain.js';

// Finding things around the planet: where something can hide.

// How much room a hiding spot keeps round it, and how far out from the middle of a game or
// landmark to look for one, a step at a time, the first few steps inside its clearing.
const CLEARANCE = 1.5;
const STEP = 0.5;
const BESIDE = 6;
// The least distance along the ground between the games or landmarks any two things hide by, and
// between them and anywhere to keep `AWAY` from, if there's a way to share them out like that.
const APART = 60;
const AWAY = 40;
const TRIES = 500;

// A game or landmark for each of `count` things to hide by, a different one each, shared out
// between the seasons as evenly as they go, and as far apart, and away from every direction in
// `avoid`, as `rng` can find.
export function pickHidingSites(sites, rng, count, avoid = []) {
  let best = null;
  for (let tries = 0; tries < TRIES && !(best?.spread >= APART); tries++) {
    const picked = rng.shuffle(SEASONS).flatMap((season, k) => {
      const share = Math.floor(count / SEASONS.length) + (k < count % SEASONS.length ? 1 : 0);
      return rng.shuffle(sites.filter((site) => site.season === season)).slice(0, share);
    });
    // How far apart they are, counting each direction to avoid as if it were that much nearer.
    let spread = Infinity;
    picked.forEach((site, i) => {
      for (const other of picked.slice(i + 1)) spread = Math.min(spread, arcBetween(site.dir, other.dir));
      for (const dir of avoid) spread = Math.min(spread, (arcBetween(site.dir, dir) * APART) / AWAY);
    });
    if (!best || spread > best.spread) best = { picked, spread };
  }
  return best.picked;
}

// A dry spot with room round it right by the game or landmark at `site`, as near its middle as
// there's room.
export function findHidingSpot(world, site, rng) {
  const dir = new THREE.Vector3();
  for (let out = 0; out < site.r + BESIDE; out += STEP) {
    for (let k = 0; k < 6; k++) {
      stepFrom(site.dir, tangentAt(site.dir, rng() * Math.PI * 2), out, dir);
      const land = heightAt(dir);
      if (land < WATER_LEVEL + 0.4 || isBlocked(world.colliders, dir, CLEARANCE)) continue;
      return { dir, height: land };
    }
  }
  throw new Error('nowhere left to hide');
}
