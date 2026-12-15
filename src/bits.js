import * as THREE from 'three';

// Bursts of little bits that fly out and fall back: confetti, water drops, leaves, dandelion fluff,
// bubbles and snow. A style says how many bits there are, their `colors` and `size`, how far above the
// ground they start (`from`), how hard they fly out every way (`spread`) and up (`rise`), how fast
// they `fall` back (or float off, if it's below 0), how much the air slows them (`drag`), and how
// many seconds they last (`life`).
export const CONFETTI = {
  count: 180, colors: [0xff5d73, 0xff9f45, 0xffe156, 0x7be07b, 0x5ec8ff, 0x7a7cff, 0xc77dff, 0xffffff],
  size: 1, from: 1.5, spread: 12, rise: [8, 17], fall: 14, drag: 0.9, life: 4,
};
export const SPARKLE = { ...CONFETTI, count: 60, spread: 8, rise: [5, 10], life: 2.5 };
export const SPLASH = { count: 30, colors: [0xbfeeff, 0xffffff, 0x9fe8ff], size: 0.55, from: 0.2, spread: 5, rise: [4, 7], fall: 20, drag: 0.5, life: 1.2 };
export const PADDLE = { ...SPLASH, count: 10, rise: [2.5, 4] };
export const LEAVES = { count: 40, colors: [0xff9f45, 0xff6f4a, 0xffcf5a, 0xe0603a], size: 1, from: 0.3, spread: 6, rise: [5, 9], fall: 5, drag: 2.2, life: 3 };
export const FLUFF = { count: 30, colors: [0xffffff, 0xfffbe8], size: 0.7, from: 1, spread: 2.5, rise: [1.5, 3], fall: -0.6, drag: 1.2, life: 5 };
export const SUDS = { ...FLUFF, count: 40, colors: [0xffffff, 0xd6f6ff, 0xffe6f7], from: 0.4, spread: 4, rise: [2, 4], life: 2.5 };
export const SNOW = { count: 50, colors: [0xffffff, 0xeaf4ff], size: 0.6, from: 1, spread: 7, rise: [3, 7], fall: 12, drag: 1, life: 1.6 };

export function createBits(scene, count = 500) {
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.22, 0.36),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
    count,
  );
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const color = new THREE.Color(0xffffff);
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < count; i++) {
    mesh.setColorAt(i, color);
    mesh.setMatrixAt(i, hidden);
  }
  scene.add(mesh);

  const bits = Array.from({ length: count }, () => ({
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    down: new THREE.Vector3(),
    spin: new THREE.Vector3(),
    rotation: new THREE.Euler(),
    age: Infinity,
    life: 0,
    style: CONFETTI,
  }));
  const matrix = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  let next = 0;
  let busy = 0;

  return {
    // Bits fly up from `origin` and fall back toward the ground below `up`.
    burst(origin, up, style) {
      const [low, high] = style.rise;
      for (let k = 0; k < style.count; k++) {
        const bit = bits[next];
        bit.position.copy(origin).addScaledVector(up, style.from);
        bit.velocity.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(style.spread);
        bit.velocity.addScaledVector(up, low + Math.random() * (high - low) - bit.velocity.dot(up));
        bit.down.copy(up).negate();
        bit.spin.set(Math.random() * 10, Math.random() * 10, Math.random() * 10);
        Object.assign(bit, { age: 0, life: style.life * (0.7 + Math.random() * 0.3), style });
        mesh.setColorAt(next, color.setHex(style.colors[k % style.colors.length]));
        next = (next + 1) % count;
      }
      mesh.instanceColor.needsUpdate = true;
      busy = Math.max(busy, style.life);
    },
    update(dt) {
      if (busy <= 0) return;
      busy -= dt;
      bits.forEach((bit, i) => {
        if (bit.age > bit.life) return;
        bit.age += dt;
        const { fall, drag, size } = bit.style;
        bit.velocity.addScaledVector(bit.down, fall * dt);
        bit.velocity.multiplyScalar(1 - Math.min(1, dt * drag));
        bit.position.addScaledVector(bit.velocity, dt);
        bit.rotation.set(bit.rotation.x + bit.spin.x * dt, bit.rotation.y + bit.spin.y * dt, bit.rotation.z + bit.spin.z * dt);
        // Shrinking away at the end.
        scale.setScalar(size * THREE.MathUtils.clamp((bit.life - bit.age) * 3, 0, 1));
        mesh.setMatrixAt(i, matrix.compose(bit.position, q.setFromEuler(bit.rotation), scale));
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
