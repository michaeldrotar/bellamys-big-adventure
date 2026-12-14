import * as THREE from 'three';

const COLORS = [0xff5d73, 0xff9f45, 0xffe156, 0x7be07b, 0x5ec8ff, 0x7a7cff, 0xc77dff, 0xffffff];

// A one-shot burst of rainbow confetti for finding the Pegasus.
export function createConfetti(scene, count = 180) {
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.22, 0.36),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
    count,
  );
  mesh.frustumCulled = false;
  mesh.visible = false;
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) mesh.setColorAt(i, color.setHex(COLORS[i % COLORS.length]));
  scene.add(mesh);

  const bits = Array.from({ length: count }, () => ({
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    spin: new THREE.Vector3(),
    rotation: new THREE.Euler(),
  }));
  const matrix = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  const down = new THREE.Vector3();
  let age = Infinity;

  return {
    // Confetti flies up from `origin` and falls back toward the ground below `up`.
    burst(origin, up) {
      age = 0;
      mesh.visible = true;
      down.copy(up).negate();
      for (const bit of bits) {
        bit.position.copy(origin).addScaledVector(up, 1.5);
        bit.velocity.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
        bit.velocity.addScaledVector(up, 8 + Math.random() * 9 - bit.velocity.dot(up));
        bit.spin.set(Math.random() * 10, Math.random() * 10, Math.random() * 10);
      }
    },
    update(dt) {
      if (age > 4) {
        mesh.visible = false;
        return;
      }
      age += dt;
      bits.forEach((bit, i) => {
        bit.velocity.addScaledVector(down, 14 * dt);
        bit.velocity.multiplyScalar(1 - dt * 0.9);
        bit.position.addScaledVector(bit.velocity, dt);
        bit.rotation.set(bit.rotation.x + bit.spin.x * dt, bit.rotation.y + bit.spin.y * dt, bit.rotation.z + bit.spin.z * dt);
        mesh.setMatrixAt(i, matrix.compose(bit.position, q.setFromEuler(bit.rotation), one));
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
