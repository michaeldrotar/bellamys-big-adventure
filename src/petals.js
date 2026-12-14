import * as THREE from 'three';
import { toon } from './materials.js';

// Petals and leaves riding Jinglewood's wind around the bell: a few drifting on the breeze, and a
// rush of them when a gust blows.

const COUNT = 160;
const RANGE = 26;
const PALETTE = [0xffb3d9, 0xffffff, 0xfff1a8, 0xc9b3ff, 0xa8f0c6, 0xff9fd0, 0x8fe39a];

const offset = new THREE.Vector3();
const target = new THREE.Vector3();
const across = new THREE.Vector3();
const turn = new THREE.Euler();
const quaternion = new THREE.Quaternion();
const matrix = new THREE.Matrix4();
const one = new THREE.Vector3(1, 1, 1);
const hidden = new THREE.Matrix4().makeScale(0, 0, 0);

export function createPetals(parent) {
  const geometry = new THREE.SphereGeometry(0.2, 6, 4).scale(1, 0.2, 0.7);
  const mesh = new THREE.InstancedMesh(geometry, toon(0xffffff, { side: THREE.DoubleSide, rim: false }), COUNT);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const color = new THREE.Color();
  const petals = Array.from({ length: COUNT }, (_, i) => {
    mesh.setColorAt(i, color.setHex(PALETTE[i % PALETTE.length]));
    mesh.setMatrixAt(i, hidden);
    return {
      position: new THREE.Vector3(), velocity: new THREE.Vector3(), alive: false,
      phase: Math.random() * 10, spin: new THREE.Vector3(Math.random() * 6 - 3, Math.random() * 4 - 2, Math.random() * 6 - 3),
    };
  });
  parent.add(mesh);

  // Somewhere around the bell, mostly upwind so it blows on past.
  function launch(petal, center, up, wind) {
    offset.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
    offset.addScaledVector(up, -offset.dot(up)).setLength(Math.random() * RANGE).addScaledVector(wind, -RANGE * 0.5);
    petal.position.copy(center).add(offset).setLength(center.length() + 0.4 + Math.random() * 6);
    petal.velocity.copy(wind);
    petal.alive = true;
  }

  return {
    // `center` is the bell, `up` its up, `wind` the way the wind blows along the ground there,
    // and `strength` how hard, from a breeze (about 0.1) to a gust (1).
    update({ t, dt, center, up, wind, strength }) {
      const wanted = Math.round(COUNT * Math.min(1, 0.12 + strength * 0.9));
      const speed = 1.5 + strength * 16;
      const floor = center.length() + 0.2;
      across.crossVectors(up, wind);
      petals.forEach((petal, i) => {
        if (!petal.alive && i < wanted) launch(petal, center, up, wind);
        if (!petal.alive) return;
        const flutter = Math.sin(t * 2.1 + petal.phase);
        target.copy(wind).multiplyScalar(speed).addScaledVector(up, flutter * 0.8).addScaledVector(across, Math.cos(t * 1.3 + petal.phase));
        petal.velocity.lerp(target, 1 - Math.exp(-2 * dt));
        petal.position.addScaledVector(petal.velocity, dt);
        if (petal.position.length() < floor) petal.position.setLength(floor);
        if (petal.position.distanceTo(center) > RANGE * 1.3) {
          petal.alive = false;
          mesh.setMatrixAt(i, hidden);
          return;
        }
        quaternion.setFromEuler(turn.set(t * petal.spin.x + petal.phase, t * petal.spin.y, t * petal.spin.z));
        mesh.setMatrixAt(i, matrix.compose(petal.position, quaternion, one));
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
