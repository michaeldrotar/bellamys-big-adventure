import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createPointer } from '../src/pointer.js';
import { pointAt, stepFrom } from '../src/sphere.js';

describe('the arrow pointing the way', () => {
  const dir = new THREE.Vector3(0, 1, 0);
  const ahead = new THREE.Vector3(0, 0, -1);
  const right = new THREE.Vector3(1, 0, 0);
  // Which way its tip points, with somewhere to go `distance` off along `toward`.
  const pointing = (toward, distance = 40, strength = 1) => {
    const pointer = createPointer();
    pointer.update(0, strength, { dir }, pointAt(dir, 0), ahead, stepFrom(dir, toward, distance), 0xffffff);
    return pointer.object.visible ? new THREE.Vector3(0, 1, 0).applyQuaternion(pointer.object.quaternion) : null;
  };

  it('points toward where to go, ahead, behind or to either side', () => {
    expect(pointing(ahead).dot(ahead)).toBeGreaterThan(0.7);
    expect(pointing(ahead.clone().negate()).dot(ahead)).toBeLessThan(-0.7);
    expect(pointing(right).dot(right)).toBeCloseTo(1);
    expect(pointing(right.clone().negate()).dot(right)).toBeCloseTo(-1);
  });

  it('goes away once it is right there, or there is nowhere to go', () => {
    expect(pointing(ahead, 3)).toBeNull();
    expect(pointing(ahead, 40, 0)).toBeNull();
  });
});
