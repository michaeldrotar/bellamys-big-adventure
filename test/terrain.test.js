import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { pointAt } from '../src/sphere.js';
import { createPlanetGeometry, createPlanetTiles, groundHit } from '../src/terrain.js';

describe('tapping the ground', () => {
  const spot = new THREE.Vector3(0.3, 0.8, -0.5).normalize();

  it('finds the spot under a look straight down', () => {
    expect(groundHit(pointAt(spot, 10), spot.clone().negate()).angleTo(spot)).toBeLessThan(1e-3);
  });

  it('finds nothing looking up at the sky', () => {
    expect(groundHit(pointAt(spot, 10), spot)).toBeNull();
  });
});

it('tiles the ground with every original triangle and shared vertex normals', () => {
  const green = (_, __, out) => out.setHex(0x8fe3a3);
  const whole = createPlanetGeometry(green);
  const tiles = createPlanetTiles(green);
  const normal = tiles[0].attributes.normal;
  const id = (indices, i) => {
    const n = whole.attributes.position.count;
    return (indices[i] * n + indices[i + 1]) * n + indices[i + 2];
  };
  const remaining = new Set();
  for (let i = 0; i < whole.index.count; i += 3) remaining.add(id(whole.index.array, i));
  let matched = true;
  for (const tile of tiles) {
    expect(tile.attributes.normal).toBe(normal);
    for (let i = 0; i < tile.index.count; i += 3) matched = remaining.delete(id(tile.index.array, i)) && matched;
  }
  expect(normal.array).toEqual(whole.attributes.normal.array);
  expect(matched && remaining.size === 0).toBe(true);
});
