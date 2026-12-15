import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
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
});
