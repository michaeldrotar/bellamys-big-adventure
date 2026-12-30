import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createPuppet } from '../src/puppet.js';

const EVERYWHERE = { sees: () => true, casts: () => true };

// A body with an arm out to its side, and a head on top of the arm.
function doll() {
  const box = () => new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshToonMaterial());
  const object = new THREE.Group();
  const arm = new THREE.Group();
  arm.position.x = 5;
  arm.add(box());
  object.add(box(), arm);
  const { cull, follow } = createPuppet(object, [arm], 'doll');
  const hits = (x, y) => {
    object.updateMatrixWorld(true);
    return new THREE.Raycaster(new THREE.Vector3(x, y, 9), new THREE.Vector3(0, 0, -1)).intersectObject(object).length > 0;
  };
  return { object, arm, cull, follow, hits };
}

describe('a puppet', () => {
  it('has its parts wherever their joints are', () => {
    const { object, arm, cull, hits } = doll();
    cull(EVERYWHERE);
    expect([hits(0, 0), hits(5, 0), hits(5, 3)]).toEqual([true, true, false]);
    arm.position.y = 3;
    cull(EVERYWHERE);
    expect([hits(0, 0), hits(5, 0), hits(5, 3)]).toEqual([true, false, true]);
    object.position.x = 1;
    cull(EVERYWHERE);
    expect([hits(1, 0), hits(6, 3)]).toEqual([true, true]);
  });

  it('carries along whatever follows a joint', () => {
    const { object, arm, cull, follow } = doll();
    const hat = new THREE.Object3D();
    hat.position.y = 1;
    follow(arm).add(hat);
    arm.position.y = 3;
    object.position.x = 1;
    cull(EVERYWHERE);
    object.updateMatrixWorld();
    expect(hat.getWorldPosition(new THREE.Vector3())).toEqual(new THREE.Vector3(6, 4, 0));
  });

  it('is only drawn, or casts a shadow, when it, or its shadow, is in sight', () => {
    const { object, cull } = doll();
    const camera = new THREE.PerspectiveCamera();
    const [body] = object.children;
    const drawn = () => body.visible && camera.layers.test(body.layers);
    cull(EVERYWHERE);
    expect(drawn()).toBe(true);
    cull({ sees: () => false, casts: () => true });
    expect([body.visible, drawn()]).toEqual([true, false]);
    cull({ sees: () => false, casts: () => false });
    expect(body.visible).toBe(false);
  });
});
