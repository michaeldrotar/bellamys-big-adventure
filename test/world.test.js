import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PLANET_RADIUS } from '../src/sphere.js';
import { buildWorld } from '../src/world.js';

describe('Jinglewood', () => {
  const world = buildWorld({ hideSeed: 1 });

  it('stands nothing in the way of anything else', () => {
    const { colliders } = world;
    let overlaps = 0;
    for (let i = 0; i < colliders.length; i++) {
      for (let j = i + 1; j < colliders.length; j++) {
        if (colliders[i].dir.angleTo(colliders[j].dir) * PLANET_RADIUS < colliders[i].r + colliders[j].r) overlaps++;
      }
    }
    expect(overlaps).toBe(0);
  });

  it('draws the flowers and grass near the camera, but not over the horizon', () => {
    const eye = new THREE.Vector3(0, PLANET_RADIUS + 5, 0);
    world.cull(eye);
    const shown = (inView) => world.patches.filter((m) => m.visible && m.userData.patch.middle.y > 0 === inView).length;
    expect(shown(true)).toBeGreaterThan(0);
    expect(shown(false)).toBe(0);
  });
});
