import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PLANET_RADIUS, tangentAt, travel, turnToward } from '../src/sphere.js';

describe('walking around the planet', () => {
  it('runs straight around, through the far side and back to the start', () => {
    const start = new THREE.Vector3(0.3, 0.8, -0.5).normalize();
    const dir = start.clone();
    const heading = tangentAt(dir, 0.7);
    const lap = 2 * Math.PI * PLANET_RADIUS;
    const steps = 400;
    let halfway;
    for (let i = 0; i < steps; i++) {
      travel(dir, heading.clone().multiplyScalar(lap / steps), [heading]);
      if (i === steps / 2 - 1) halfway = dir.clone();
    }

    expect(halfway.distanceTo(start.clone().negate())).toBeLessThan(1e-6);
    expect(dir.distanceTo(start)).toBeLessThan(1e-6);
  });
});

describe('turning toward a direction', () => {
  it('turns the short way round, by the fraction asked for, but no further than allowed', () => {
    const up = new THREE.Vector3(0, 1, 0);
    const v = turnToward(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), up, 0.5);
    expect(v.distanceTo(new THREE.Vector3(1, 0, -1).normalize())).toBeLessThan(1e-9);
    const slow = turnToward(new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0.01), up, 1, 0.1);
    expect(slow.angleTo(new THREE.Vector3(1, 0, 0))).toBeCloseTo(0.1);
  });
});
