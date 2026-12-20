import * as THREE from 'three';
import { pointAt, stepFrom, tangentAt } from './sphere.js';
import { groundAt } from './terrain.js';

// A ring's wave: a band of light washing out over the ground from where it rang, rising into a low
// wall at its edge. All round, the edge is the same way along the ground from where it rang, up
// hills, down dips and across ponds, so it's plain to see whether it reached something.
const SPOKES = 96;
// Each spoke goes from the back of the band, to the edge on the ground, to the top of the wall:
// this far back from the edge, this high up, and this bright.
const ROWS = [[1.2, 0, 0], [0, 0, 1], [0, 0.7, 0]];
// Just above the ground, so the ground doesn't cover it.
const LIFT = 0.15;

const at = new THREE.Vector3();
const point = new THREE.Vector3();

// A wave in `color` from where a ring rang at `dir`, to spread out with draw().
export function createWave(dir, color) {
  const spokes = Array.from({ length: SPOKES + 1 }, (_, i) => tangentAt(dir, (i / SPOKES) * Math.PI * 2));
  const position = new THREE.BufferAttribute(new Float32Array(spokes.length * ROWS.length * 3), 3);
  const { r, g, b } = new THREE.Color(color);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(spokes.flatMap(() => ROWS.flatMap(([, , bright]) => [r, g, b, bright])), 4));
  const index = [];
  for (let i = 0; i < SPOKES; i++) {
    for (let row = 0; row < ROWS.length - 1; row++) {
      const a = i * ROWS.length + row;
      const next = a + ROWS.length;
      index.push(a, next, a + 1, next, next + 1, a + 1);
    }
  }
  geometry.setIndex(index);
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const object = new THREE.Mesh(geometry, material);
  object.frustumCulled = false;

  return {
    object,
    // Spread the wave `reach` along the ground, its wall `rise` of the way up and `opacity` bright.
    draw(reach, rise, opacity) {
      spokes.forEach((spoke, i) => ROWS.forEach(([back, high], row) => {
        stepFrom(dir, spoke, Math.max(0, reach - back), at);
        pointAt(at, groundAt(at).height + LIFT + high * rise, point);
        position.setXYZ(i * ROWS.length + row, point.x, point.y, point.z);
      }));
      position.needsUpdate = true;
      material.opacity = opacity;
    },
    dispose() {
      object.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
