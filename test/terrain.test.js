import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { pointAt } from '../src/sphere.js';
import { groundHit } from '../src/terrain.js';

describe('tapping the ground', () => {
  const spot = new THREE.Vector3(0.3, 0.8, -0.5).normalize();

  it('finds the spot under a look straight down', () => {
    expect(groundHit(pointAt(spot, 10), spot.clone().negate()).angleTo(spot)).toBeLessThan(1e-3);
  });

  it('finds nothing looking up at the sky', () => {
    expect(groundHit(pointAt(spot, 10), spot)).toBeNull();
  });
});
