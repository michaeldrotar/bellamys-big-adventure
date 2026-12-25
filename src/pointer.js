import * as THREE from 'three';
import { arcBetween, flatten } from './sphere.js';

// An arrow going round Bellamy that points the way to go, on a ring this far `out` from a spot this
// `high` over Bellamy's feet, `tilt`ed up at the front to face the camera, bobbing along the way it
// points. Closer than `near` to where it points, there's no need for it.
const ARROW = { out: 2.7, high: 1.9, tilt: 0.6, bob: 0.2, near: 5 };
const outline = (points) => new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))));

export function createPointer() {
  // Drawn over everything, so nothing hides it, with its inked edge first.
  const look = (color) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false });
  const fill = new THREE.Mesh(outline([[0, 1.1], [0.8, 0.1], [0.32, 0.1], [0.32, -0.8], [-0.32, -0.8], [-0.32, 0.1], [-0.8, 0.1]]), look(0xffffff));
  const edge = new THREE.Mesh(outline([[0, 1.32], [1.1, -0.04], [0.46, -0.04], [0.46, -0.94], [-0.46, -0.94], [-0.46, -0.04], [-1.1, -0.04]]), look(0x3a2147));
  edge.renderOrder = 10;
  fill.renderOrder = 11;
  const arrow = new THREE.Group().add(edge, fill);
  arrow.visible = false;

  const way = new THREE.Vector3();
  const right = new THREE.Vector3();
  const front = new THREE.Vector3();
  const across = new THREE.Vector3();
  const facing = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  return {
    object: arrow,
    // Point from the bell, standing at `at` with the camera looking along `ahead`, to `target`, a
    // direction, in `color`, as big as `strength` from 0 to 1.
    update(t, strength, bell, at, ahead, target, color) {
      arrow.visible = strength > 0.01 && arcBetween(bell.dir, target) > ARROW.near;
      if (!arrow.visible) return;
      flatten(way.subVectors(target, bell.dir), bell.dir).normalize();
      right.crossVectors(ahead, bell.dir);
      front.copy(ahead).multiplyScalar(Math.cos(ARROW.tilt)).addScaledVector(bell.dir, Math.sin(ARROW.tilt));
      facing.crossVectors(right, front);
      const [forward, sideways] = [way.dot(ahead), way.dot(right)];
      way.copy(front).multiplyScalar(forward).addScaledVector(right, sideways);
      across.crossVectors(way, facing);
      arrow.quaternion.setFromRotationMatrix(basis.makeBasis(across, way, facing));
      arrow.position.copy(at).addScaledVector(bell.dir, ARROW.high).addScaledVector(way, ARROW.out + Math.sin(t * 5) * ARROW.bob);
      arrow.scale.setScalar(strength);
      fill.material.color.set(color);
    },
  };
}
