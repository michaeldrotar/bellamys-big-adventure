import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createCrowd } from '../src/crowd.js';
import { PLANET_RADIUS } from '../src/sphere.js';

// One at the top of the planet, one a quarter of the way round and one at the bottom.
const SPOTS = [[0, 1, 0], [1, 0, 0], [0, -1, 0]].map((at) => new THREE.Vector3(...at).multiplyScalar(PLANET_RADIUS));
const COLORS = [0xff0000, 0x00ff00, 0x0000ff].map((color) => new THREE.Color(color));
const EYE = new THREE.Vector3(1, 1, 0).multiplyScalar(PLANET_RADIUS * 3);

function crowd() {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 0);
  mesh.castShadow = true;
  const placed = SPOTS.map((at) => new THREE.Matrix4().setPosition(at));
  const made = createCrowd([mesh], [mesh], placed, COLORS, { high: 1, motion: 0, drifts: false });
  // Where each one that's drawn stands, by which it is, and its colour.
  const drawn = () => new Map(Array.from({ length: mesh.count }, (_, i) => {
    const color = new THREE.Color();
    mesh.getColorAt(i, color);
    return [made.which(i), [new THREE.Vector3().setFromMatrixPosition(mesh.getMatrixAt(i, new THREE.Matrix4())), color]];
  }));
  return { ...made, mesh, drawn };
}
const sees = (...spots) => ({ center }) => spots.some((k) => center.distanceTo(SPOTS[k]) < 5);

describe('a crowd', () => {
  it('draws just the copies in sight, each where it stands in its own colour', () => {
    const { cull, drawn } = crowd();
    cull({ sees: sees(1), casts: () => false }, EYE);
    expect(drawn()).toEqual(new Map([[1, [SPOTS[1], COLORS[1]]]]));
    cull({ sees: sees(0, 1), casts: () => false }, EYE);
    expect(drawn()).toEqual(new Map([[0, [SPOTS[0], COLORS[0]]], [1, [SPOTS[1], COLORS[1]]]]));
  });

  it('casts shadows from copies out of sight, but none from over the horizon', () => {
    const { cull, mesh, drawn } = crowd();
    cull({ sees: sees(0), casts: () => true }, EYE);
    expect([...drawn().keys()]).toEqual([0]);
    mesh.onBeforeShadow();
    expect([...drawn().keys()].sort()).toEqual([0, 1]);
    mesh.onAfterShadow();
    expect([...drawn().keys()]).toEqual([0]);
  });

  it('draws a copy wherever it was last moved to, even while it was out of sight', () => {
    const { cull, move, drawn } = crowd();
    cull({ sees: sees(0), casts: () => false }, EYE);
    const up = SPOTS[1].clone().setY(2);
    move(1, new THREE.Matrix4().setPosition(up));
    cull({ sees: sees(0, 1), casts: () => false }, EYE);
    expect(drawn().get(1)[0]).toEqual(up);
  });
});
