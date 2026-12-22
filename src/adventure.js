import * as THREE from 'three';
import { bumped, moundUnder, platformUnder, pushOut, topAt } from './physics.js';
import { stepFrom, tangentAt } from './sphere.js';
import { groundAt } from './terrain.js';

const KEY = 'bellamys-big-adventure:save';
const VERSION = 1;
const LONG_BREAK = 6 * 60 * 60 * 1000;

export const longBreak = (since, now = Date.now()) => now - since >= LONG_BREAK;

export function savedVector(values) {
  if (!Array.isArray(values) || values.length !== 3 || !values.every(Number.isFinite)) return null;
  return new THREE.Vector3().fromArray(values);
}

// One adventure per browser. A tab can update the save it loaded or last wrote.
export function adventureSave() {
  let latest;
  return {
    load() {
      try {
        latest = localStorage.getItem(KEY);
        const save = JSON.parse(latest);
        if (save?.version === VERSION && Number.isFinite(save.at) && Array.isArray(save.friends)) return save;
      } catch {
        // Play also works when storage is unavailable.
      }
      return null;
    },
    write(state) {
      try {
        if (localStorage.getItem(KEY) !== latest) return;
        const next = JSON.stringify({ ...state, version: VERSION });
        localStorage.setItem(KEY, next);
        latest = next;
      } catch {
        // Keep playing if the browser can't keep a save.
      }
    },
  };
}

// Keep the saved altitude when there's room. If the ground rose or something now blocks the
// position, use the new surface or the closest clear place around the obstacle.
export function resumePosition(dir, height, { colliders, platforms }, radius, spawn, float) {
  function surface(at) {
    const ground = groundAt(at);
    const platform = platformUnder(platforms, at, height);
    const top = Math.max(platform ? topAt(platform, at) : -Infinity, moundUnder(platforms, at, radius, ground.height));
    return top > ground.height
      ? { height: top, liquid: null }
      : { height: ground.height - (ground.liquid === 'water' ? float : 0), liquid: ground.liquid };
  }

  function clear(at, high) {
    return !bumped(colliders, at, radius, high);
  }

  const floor = surface(dir);
  const high = Math.max(floor.height, height);
  if (clear(dir, high)) return { dir, height: high, floor };

  const pushed = pushOut(dir.clone(), radius + 0.01, colliders, high);
  const outside = surface(pushed);
  if (clear(pushed, outside.height)) return { dir: pushed, height: outside.height, floor: outside };

  for (const center of [dir, spawn]) {
    for (let distance = 0; distance <= 32; distance += 0.75) {
      for (let i = 0; i < 16; i++) {
        const next = stepFrom(center, tangentAt(center, i * Math.PI / 8), distance);
        const floor = surface(next);
        if (clear(next, floor.height)) return { dir: next, height: floor.height, floor };
      }
    }
  }
  const fallback = surface(spawn);
  return { dir: spawn, height: fallback.height, floor: fallback };
}
