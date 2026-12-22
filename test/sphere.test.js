import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PLANET_RADIUS, facingOnMap, forwardOnMap, fromMap, onMap, stepFrom, tangentAt, travel, turnToward } from '../src/sphere.js';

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

describe('the map', () => {
  it('reads back where things stand and which way they face, to a hundredth of a degree', () => {
    const hundredth = THREE.MathUtils.degToRad(0.01);
    const dir = new THREE.Vector3(0.3, -0.8, -0.5).normalize();
    const forward = tangentAt(dir, 2.1);
    expect(fromMap(onMap(dir)).angleTo(dir)).toBeLessThan(hundredth);
    expect(forwardOnMap(dir, facingOnMap(dir, forward)).angleTo(forward)).toBeLessThan(hundredth);
  });

  it('counts round from the way Bellamy starts out, and faces 0 toward the tower and 90 round', () => {
    expect(onMap(new THREE.Vector3(0, 1, 0.22).normalize())).toEqual([12.41, 0]);
    const at = [100, 30];
    const dir = fromMap(at);
    const [nearer, same] = onMap(stepFrom(dir, forwardOnMap(dir, 0), 1));
    const [level, further] = onMap(stepFrom(dir, forwardOnMap(dir, 90), 1));
    expect([nearer < at[0], same]).toEqual([true, at[1]]);
    expect([level, further > at[1]]).toEqual([expect.closeTo(at[0], 1), true]);
  });
});
