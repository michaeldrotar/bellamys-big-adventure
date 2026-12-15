import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { reach } from '../src/camera.js';

// A wall across the camera's way back, from `start` to `end` along x.
const wall = (start, end) => (point) => point.x >= start && point.x <= end;
const back = (blocked) => reach(new THREE.Vector3(), new THREE.Vector3(1, 0, 0), 11, blocked);

describe('the camera backing away from the bell', () => {
  it('goes all the way back past a wall in between', () => {
    expect(back(wall(4, 7))).toBe(11);
  });

  it('goes on past a wall it would end up inside, if that is nearer', () => {
    expect(back(wall(9, 12))).toBeGreaterThan(12);
  });

  it('stops short of a wall too thick to get past', () => {
    expect(back(wall(5, 30))).toBeLessThan(5);
  });
});
