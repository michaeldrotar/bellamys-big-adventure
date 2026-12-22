import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createRng, randomDirection } from '../src/noise.js';
import { bumped, moundUnder, platformUnder, pushOut, topAt } from '../src/physics.js';
import { seasonAt } from '../src/seasons.js';
import { WATER_LEVEL, groundAt, heightAt } from '../src/terrain.js';

// A spot that's under the water line or not, in winter or not.
function findSpot(wet, winter = false) {
  const rng = createRng(3);
  const dir = new THREE.Vector3();
  for (let i = 0; i < 5000; i++) {
    randomDirection(rng, dir);
    if (heightAt(dir) < WATER_LEVEL === wet && (seasonAt(dir) === 'winter') === winter) return dir;
  }
  throw new Error(`no ${wet ? 'wet' : 'dry'} spot`);
}

describe('moving around', () => {
  it('slides the bell out of things it bumps into', () => {
    const rock = { dir: new THREE.Vector3(0, 1, 0), r: 2 };
    const bell = new THREE.Vector3(0.01, 1, 0).normalize();
    pushOut(bell, 0.9, [rock]);
    expect(bell.angleTo(rock.dir) * 80).toBeCloseTo(2.9);
    expect(bell.x).toBeGreaterThan(0);
  });

  it('lets the bell over low things, and stands it on top of them', () => {
    const stump = { dir: new THREE.Vector3(0, 1, 0), r: 0.5, top: 1.5, reach: 1 };
    const over = new THREE.Vector3(0.005, 1, 0).normalize();
    expect(bumped([stump], over, 0.9, 0)).toBe(stump);
    expect(bumped([stump], over, 0.9, 2)).toBeNull();
    expect(pushOut(over.clone(), 0.9, [stump], 2).equals(over)).toBe(true);
    expect(pushOut(over.clone(), 0.9, [stump], 0).equals(over)).toBe(false);
    expect(platformUnder([stump], over, 2)).toBe(stump);
    expect(platformUnder([stump], over, 0.5)).toBeNull();
    expect(platformUnder([stump], new THREE.Vector3(0.05, 1, 0).normalize(), 2)).toBeNull();
  });

  it('stands the bell lower toward the edge of a dome, and lets it down onto the slope', () => {
    const cap = { dir: new THREE.Vector3(0, 1, 0), r: 1, top: 4, reach: 3, dome: 2 };
    const at = (arc) => new THREE.Vector3(Math.sin(arc / 80), Math.cos(arc / 80), 0);
    expect(topAt(cap, at(2.7))).toBeCloseTo(4 - 2 * 0.9 ** 2);
    expect(platformUnder([cap], at(2.7), 2.5)).toBe(cap);
    expect(bumped([cap], at(1.5), 0.9, 0)).toBe(cap);
    expect(pushOut(at(1.5), 0.9, [cap], 3.6).equals(at(1.5))).toBe(true);
  });

  it('walks the bell up and over a mound, smoothly, instead of bumping into it', () => {
    const pebble = { dir: new THREE.Vector3(0, 1, 0), r: 1, top: 0.8, reach: 0.8, mound: true };
    const at = (arc) => new THREE.Vector3(Math.sin(arc / 80), Math.cos(arc / 80), 0);
    expect(bumped([pebble], at(1), 0.9, 0)).toBeNull();
    expect(moundUnder([pebble], at(0.2), 0.9, 0)).toBeCloseTo(0.8);
    expect(moundUnder([pebble], at(1.2), 0.9, 0)).toBeGreaterThan(0);
    expect(moundUnder([pebble], at(1.2), 0.9, 0)).toBeLessThan(0.8);
    expect(moundUnder([pebble], at(2), 0.9, 0)).toBe(-Infinity);
  });

  it('stands the bell on land, in a pond, or on a pond frozen over in winter', () => {
    const dry = findSpot(false);
    expect(groundAt(dry)).toEqual({ height: heightAt(dry), liquid: null });
    expect(groundAt(findSpot(true))).toEqual({ height: WATER_LEVEL, liquid: 'water' });
    expect(groundAt(findSpot(true, true))).toEqual({ height: WATER_LEVEL, liquid: 'ice' });
  });
});
