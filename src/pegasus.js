import * as THREE from 'three';
import { addOutline, glow, softDot, toon } from './materials.js';

export const RAINBOW = [0xff5d73, 0xff9f45, 0xffe156, 0x7be07b, 0x5ec8ff, 0x7a7cff, 0xc77dff];

const part = (geometry, material, scale) => {
  const mesh = new THREE.Mesh(geometry, material);
  if (scale) mesh.scale.set(...scale);
  mesh.castShadow = true;
  return mesh;
};

function wing(side) {
  const group = new THREE.Group();
  const shades = [0xffffff, 0xfff0f7, 0xffd6ec, 0xd9ccff, 0xc2ecff];
  shades.forEach((shade, i) => {
    const length = 2 - i * 0.2;
    const fan = 0.1 + i * 0.26;
    const feather = part(new THREE.SphereGeometry(0.5, 12, 8), toon(shade), [length, 0.1, 0.34]);
    feather.position.set(side * Math.cos(fan) * length * 0.5, 0.02 * i, -Math.sin(fan) * length * 0.5);
    feather.rotation.y = side > 0 ? fan : Math.PI - fan;
    group.add(feather);
  });
  return group;
}

// A rainbow that shines up over a hiding bell friend, so little ringers can see the way from
// far off. Its `strength`, from 0 to 1, fades it in and out.
const BEAM_HEIGHT = 60;
export function createBeam() {
  const material = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, strength: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float time;
      uniform float strength;
      varying vec2 vUv;
      void main() {
        vec3 color = 0.5 + 0.5 * cos(6.2832 * (vUv.y * 3.0 - time * 0.4 + vec3(0.0, 0.33, 0.67)));
        float fade = (1.0 - vUv.y) * smoothstep(0.0, 0.03, vUv.y);
        gl_FragColor = vec4(color, fade * strength * 0.85);
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(4, 1.5, BEAM_HEIGHT, 24, 1, true), material);
  beam.position.y = BEAM_HEIGHT / 2;
  beam.visible = false;
  return {
    object: beam,
    update(t, strength) {
      beam.visible = strength > 0;
      material.uniforms.time.value = t;
      material.uniforms.strength.value = strength;
    },
  };
}

// The one and only Pegasus: a small white winged horse with a big chibi head and a rainbow mane.
export function createPegasus() {
  const root = new THREE.Group();
  root.userData.kind = 'pegasus';
  const body = new THREE.Group();
  root.add(body);
  const coat = toon(0xffffff);
  const sphere = new THREE.SphereGeometry(1, 20, 14);

  const torso = part(sphere, coat, [0.75, 0.7, 1.25]);
  torso.position.y = 1.7;
  addOutline(torso, 1.05);
  const chest = part(sphere, coat, [0.65, 0.65, 0.65]);
  chest.position.set(0, 1.85, 0.75);
  const neck = part(new THREE.CylinderGeometry(0.32, 0.42, 1.2, 14), coat);
  neck.position.set(0, 2.45, 1.0);
  neck.rotation.x = 0.55;
  body.add(torso, chest, neck);

  const head = new THREE.Group();
  head.position.set(0, 3.1, 1.45);
  head.rotation.x = 0.3;
  head.scale.setScalar(1.3);
  const skull = part(sphere, coat, [0.45, 0.48, 0.62]);
  addOutline(skull, 1.06);
  const snout = part(sphere, toon(0xffe0ec), [0.36, 0.3, 0.36]);
  snout.position.set(0, -0.15, 0.5);
  head.add(skull, snout);
  for (const side of [-1, 1]) {
    const eye = part(new THREE.SphereGeometry(0.15, 14, 10), toon(0x2b1a2f), [1, 1.3, 0.6]);
    eye.position.set(side * 0.28, 0.08, 0.4);
    const sparkle = part(new THREE.SphereGeometry(0.05, 8, 6), glow(0xffffff));
    sparkle.position.set(0.04, 0.06, 0.12);
    eye.add(sparkle);
    const cheek = part(new THREE.SphereGeometry(0.09, 10, 6), glow(0xff8fb8), [1.3, 0.8, 0.5]);
    cheek.position.set(side * 0.34, -0.1, 0.3);
    const ear = part(new THREE.ConeGeometry(0.12, 0.38, 8), coat);
    ear.position.set(side * 0.2, 0.5, -0.05);
    ear.rotation.z = -side * 0.2;
    const nostril = part(new THREE.SphereGeometry(0.035, 6, 4), toon(0x8a4f7d));
    nostril.position.set(side * 0.12, -0.12, 0.84);
    head.add(eye, cheek, ear, nostril);
  }
  body.add(head);

  // Rainbow mane down the neck and a rainbow tail that swishes.
  RAINBOW.forEach((color, i) => {
    const k = i / (RAINBOW.length - 1);
    const tuft = part(new THREE.SphereGeometry(0.22, 10, 8), toon(color));
    tuft.position.set(0, THREE.MathUtils.lerp(3.45, 2.2, k), THREE.MathUtils.lerp(1.2, 0.35, k));
    body.add(tuft);
  });
  const tail = new THREE.Group();
  tail.position.set(0, 1.95, -1.15);
  RAINBOW.forEach((color, i) => {
    const tuft = part(new THREE.SphereGeometry(0.24 - i * 0.015, 10, 8), toon(color));
    tuft.position.set(0, -i * 0.14 + Math.sin(i * 0.6) * 0.1, -i * 0.2);
    tail.add(tuft);
  });
  body.add(tail);

  const legs = [];
  for (const [x, z] of [[-0.42, 0.75], [0.42, 0.75], [-0.42, -0.75], [0.42, -0.75]]) {
    const hip = new THREE.Group();
    hip.position.set(x, 1.45, z);
    const leg = part(new THREE.CylinderGeometry(0.13, 0.11, 1.15, 10), coat);
    leg.position.y = -0.575;
    const hoof = part(new THREE.CylinderGeometry(0.15, 0.16, 0.18, 10), toon(0xffd34d));
    hoof.position.y = -1.2;
    hip.add(leg, hoof);
    body.add(hip);
    legs.push(hip);
  }

  const wings = [-1, 1].map((side) => {
    const w = wing(side);
    w.position.set(side * 0.55, 2.15, 0.3);
    body.add(w);
    return { group: w, side };
  });

  // A soft glow and a cloud of sparkles around it.
  const aura = new THREE.PointLight(0xffc4e1, 1.5, 10, 1.5);
  aura.position.y = 2.5;
  body.add(aura);
  const sparkleCount = 40;
  const sparklePositions = new Float32Array(sparkleCount * 3);
  const sparkles = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(sparklePositions, 3)),
    new THREE.PointsMaterial({
      size: 0.35, map: softDot(), color: 0xfff3a0, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending,
    }),
  );
  sparkles.frustumCulled = false;
  body.add(sparkles);

  return {
    object: root,
    animate(t, { excited = false } = {}) {
      const speed = excited ? 14 : 6;
      body.position.y = 0.8 + Math.sin(t * 2) * 0.3;
      for (const { group, side } of wings) group.rotation.z = side * (Math.sin(t * speed) * 0.6 + 0.25);
      tail.rotation.y = Math.sin(t * 3) * 0.4;
      head.rotation.x = 0.3 + Math.sin(t * 1.3) * 0.08;
      legs.forEach((hip, i) => (hip.rotation.x = Math.sin(t * 3 + i * 1.7) * 0.25));
      for (let i = 0; i < sparkleCount; i++) {
        const a = t * 0.6 + i * 2.4;
        const r = 1.6 + Math.sin(t + i) * 0.5;
        sparklePositions.set([Math.cos(a) * r, 1.8 + Math.sin(t * 1.5 + i * 0.7) * 1.2, Math.sin(a) * r], i * 3);
      }
      sparkles.geometry.attributes.position.needsUpdate = true;
    },
  };
}
