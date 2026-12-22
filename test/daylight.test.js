import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createAtmosphere } from '../src/atmosphere.js';
import { DAY_LENGTH, darkness, keepBelow, sunAt } from '../src/daylight.js';

describe('day and night', () => {
  it('starts in the morning, gets dark at night, and comes round to morning again', () => {
    const at = (share) => darkness(sunAt(DAY_LENGTH * share).height);
    expect(at(0)).toBe(0);
    expect(at(0.25)).toBe(0);
    expect(at(0.75)).toBe(1);
    expect(at(1)).toBe(0);
    const hours = Array.from({ length: 100 }, (_, i) => at(i / 100));
    expect(hours.filter((dark) => dark < 0.5).length).toBeGreaterThan(55);
  });

  it('keeps the sun and moon low enough to be seen, the same way round', () => {
    const up = new THREE.Vector3(0, 1, 0);
    const shown = keepBelow(new THREE.Vector3(1, 3, 0).normalize(), up, 0.3, new THREE.Vector3());
    expect(shown.y).toBeCloseTo(Math.sin(0.3));
    expect([shown.x, shown.z]).toEqual([Math.cos(0.3), 0]);
    const low = new THREE.Vector3(1, 0.1, 0).normalize();
    expect(keepBelow(low, up, 0.3, new THREE.Vector3())).toEqual(low);
  });

  it('shows the sun by day and the moon by night the right way up, wherever the bell stands', () => {
    const scene = new THREE.Scene();
    const sky = createAtmosphere(scene, { strength: 0 });
    // Round on the side of the planet, where the bell's up is sideways.
    const up = new THREE.Vector3(1, 0, 0);
    const camera = new THREE.PerspectiveCamera(60, 1.5, 0.1, 1000);
    camera.position.set(90, 0, 8);
    camera.up.copy(up);
    camera.lookAt(85, 0, 0);
    for (const sunHeight of [0.3, -0.3]) {
      sky.update({ camera, focus: new THREE.Vector3(80, 0, 0), up, north: new THREE.Vector3(0, 0, -1), sunAngle: 1.2, sunHeight, t: 0, dt: 0.02 });
      const [shining] = scene.children.filter((c) => c.isGroup && c.scale.x > 0.01 && c.position.distanceTo(camera.position) > 300);
      expect(new THREE.Vector3(0, 1, 0).applyQuaternion(shining.quaternion).dot(camera.up)).toBeGreaterThan(0.8);
    }
  });
});
