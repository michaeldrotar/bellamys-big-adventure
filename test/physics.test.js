import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createRng, randomDirection } from '../src/noise.js';
import { pushOut } from '../src/physics.js';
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

  it('stands the bell on land, in a pond, or on a pond frozen over in winter', () => {
    const dry = findSpot(false);
    expect(groundAt(dry)).toEqual({ height: heightAt(dry), liquid: null });
    expect(groundAt(findSpot(true))).toEqual({ height: WATER_LEVEL, liquid: 'water' });
    expect(groundAt(findSpot(true, true))).toEqual({ height: WATER_LEVEL, liquid: 'ice' });
  });
});
