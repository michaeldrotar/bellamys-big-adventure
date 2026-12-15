import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { beamAt } from '../src/pegasus.js';
import { PLANET_RADIUS, pointAt } from '../src/sphere.js';

const base = pointAt(new THREE.Vector3(0, 1, 0), 2);
const eyeAt = (angle) => pointAt(new THREE.Vector3(Math.sin(angle), Math.cos(angle), 0), 6);

// How far up `point` is from the level of a camera at `eye`, as an angle.
const elevation = (eye, point) => Math.asin(point.clone().sub(eye).normalize().dot(eye.clone().normalize()));

// Whether `point` shows over the edge of the planet to a camera at `eye`.
function inSight(eye, point) {
  const look = point.clone().sub(eye);
  const nearest = THREE.MathUtils.clamp(-eye.dot(look) / look.lengthSq(), 0, 1);
  return eye.clone().addScaledVector(look, nearest).length() > PLANET_RADIUS + 3;
}

describe('the rainbow over a hiding friend', () => {
  it('shines straight up when its top shows high enough', () => {
    const eye = eyeAt(0.5);
    const top = beamAt(base, eye, 0.1, 1);
    expect(top.angleTo(base)).toBeLessThan(1e-9);
    expect(top.length()).toBeGreaterThan(base.length() + 40);
    expect(elevation(eye, top)).toBeGreaterThan(0.1);
  });

  it('shines up and bends over toward a camera far round the planet, till its top shows just as high as asked', () => {
    const eye = eyeAt(2.5);
    expect(beamAt(base, eye, 0.1, 0.2).angleTo(base)).toBeLessThan(0.05);
    for (const sky of [0.1, -0.2]) {
      const top = beamAt(base, eye, sky, 1);
      expect(elevation(eye, top)).toBeCloseTo(sky);
      expect(inSight(eye, top)).toBe(true);
    }
  });
});
