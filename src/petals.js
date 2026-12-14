import * as THREE from 'three';
import { toon } from './materials.js';

// Whatever the season lets fall, riding the wind around the bell: blossom in spring, a few leaves
// in summer, lots of leaves in autumn and snow in winter. `share` is how many of them are out at
// once, and `fall` how fast they come down.

const COUNT = 200;
const RANGE = 26;
const FALLING = {
  spring: { colors: [0xffb3d9, 0xffffff, 0xffd6ec, 0xc9b3ff, 0xff9fd0], share: 0.25, fall: 0.3 },
  summer: { colors: [0x8fe39a, 0xa8f0c6, 0xfff1a8], share: 0.1, fall: 0.2 },
  autumn: { colors: [0xff9f45, 0xff6f4a, 0xffcf5a, 0xe0603a], share: 0.45, fall: 0.7 },
  winter: { colors: [0xffffff, 0xf0f6ff, 0xe4eeff], share: 1, fall: 1.6 },
};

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
    mesh.setColorAt(i, color.setHex(0xffffff));
    mesh.setMatrixAt(i, hidden);
    return {
      position: new THREE.Vector3(), velocity: new THREE.Vector3(), alive: false, fall: 0,
      phase: Math.random() * 10, spin: new THREE.Vector3(Math.random() * 6 - 3, Math.random() * 4 - 2, Math.random() * 6 - 3),
    };
  });
  parent.add(mesh);

  // Somewhere around the bell, mostly upwind so it blows on past, and higher the faster it falls.
  function launch(petal, i, center, up, wind, falling) {
    offset.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
    offset.addScaledVector(up, -offset.dot(up)).setLength(Math.random() * RANGE).addScaledVector(wind, -RANGE * 0.5);
    petal.position.copy(center).add(offset).setLength(center.length() + 0.4 + Math.random() * (6 + falling.fall * 8));
    petal.velocity.copy(wind);
    petal.fall = falling.fall;
    petal.alive = true;
    mesh.setColorAt(i, color.setHex(falling.colors[i % falling.colors.length]));
    mesh.instanceColor.needsUpdate = true;
  }

  return {
    // `center` is the bell, `up` its up, `wind` the way the wind blows along the ground there,
    // `strength` how hard, and `season` the season the bell is in.
    update({ t, dt, center, up, wind, strength, season }) {
      const falling = FALLING[season];
      const wanted = Math.round(COUNT * Math.min(1, falling.share + strength));
      const speed = 1.5 + strength * 16;
      const floor = center.length() + 0.2;
      across.crossVectors(up, wind);
      petals.forEach((petal, i) => {
        if (!petal.alive && i < wanted) launch(petal, i, center, up, wind, falling);
        if (!petal.alive) return;
        const flutter = Math.sin(t * 2.1 + petal.phase);
        target.copy(wind).multiplyScalar(speed).addScaledVector(up, flutter * 0.8 - petal.fall).addScaledVector(across, Math.cos(t * 1.3 + petal.phase));
        petal.velocity.lerp(target, 1 - Math.exp(-2 * dt));
        petal.position.addScaledVector(petal.velocity, dt);
        if (petal.position.length() < floor) petal.position.setLength(floor);
        // Ones that have come down settle and melt away, so fresh ones keep falling.
        const settled = petal.fall > 0.5 && petal.position.length() <= floor + 0.01;
        if (settled || petal.position.distanceTo(center) > RANGE * 1.3) {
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
