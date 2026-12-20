import * as THREE from 'three';
import { expect, it } from 'vitest';
import { SEE } from '../src/materials.js';
import { createVisibility } from '../src/visibility.js';

it('culls full occlusion while keeping objects at a silhouette or frame edge', () => {
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 300);
  camera.position.set(0, 85, 0);
  camera.lookAt(0, 84, -10);
  const sphere = (x, y, z, radius = 1) => new THREE.Sphere(new THREE.Vector3(x, y, z), radius);
  const view = createVisibility([sphere(0, 84, -10, 2)]);
  const original = SEE.at.value.clone();
  try {
    SEE.at.value.set(20, 84, -18);
    view.update(camera);
    expect(view.sees(sphere(0, 84, -18))).toBe(false);
    expect(view.sees(sphere(5, 84, -18))).toBe(true);
    expect(view.sees(sphere(20, 84, -18))).toBe(false);
    expect(view.sees(sphere(11, 84, -18))).toBe(true);

    SEE.at.value.set(0, 84, -18);
    view.update(camera);
    expect(view.sees(sphere(0, 84, -18))).toBe(true);

    camera.lookAt(0, 0, -1);
    view.update(camera);
    expect(view.sees(sphere(0, -80, 0))).toBe(false);
  } finally {
    SEE.at.value.copy(original);
  }
});
