import * as THREE from 'three';
import { addOutline, glow, softDot, toon } from './materials.js';
import { createPuppet } from './puppet.js';
import { addSnooze } from './snooze.js';
import { tangentAt } from './sphere.js';

export const RAINBOW = [0xff5d73, 0xff9f45, 0xffe156, 0x7be07b, 0x5ec8ff, 0x7a7cff, 0xc77dff];
// What each colour of the rainbow is called.
export const RAINBOW_NAMES = ['red', 'orange', 'yellow', 'green', 'blue', 'indigo', 'violet'];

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

// A light that shines up over a hiding bell friend in its own colour, or out of the Jingle Tower in
// gold, with a picture in it of who or what it's over, so little ringers can see the way from far
// off. Too far off for its top to show over the edge of the planet, it bends over toward the camera,
// high in the sky, until its top shows just `under` the top of the screen. It's `height`
// tall, `bottom` wide at the bottom and `top` wide at the top, with its bands of colour
// repeating every `band` along it, and it's drawn in `rings` of `sides`. Its `strength`, from 0 to 1,
// fades it in and out.
const BEAM = { height: 60, under: 0.05, bottom: 1.8, top: 6, band: 20, rings: 64, sides: 24 };
// The picture in the light shows this far under the top of the screen, clear of what the game says,
// and this big however far off it is, both as a share of the screen's height.
const PICTURE = { under: 0.24, size: 0.15, pixels: 256 };

const upward = new THREE.Vector3();
const over = new THREE.Vector3();
const look = new THREE.Vector3();

// The middle of the light standing at `base`, `s` of the way up it, bent over toward the camera at
// `eye` until its top shows no higher than `sky`, an angle up from the camera's level.
export function beamAt(base, eye, sky, s, out = new THREE.Vector3()) {
  upward.copy(base).normalize();
  over.copy(eye).addScaledVector(upward, -eye.dot(upward)).normalize();
  const reach = Math.acos(Math.min(1, (eye.length() * Math.cos(sky)) / (base.length() + BEAM.height))) - sky;
  const bend = Math.max(0, upward.angleTo(eye) - reach) * s ** 3;
  return out
    .copy(upward)
    .multiplyScalar(Math.cos(bend))
    .addScaledVector(over, Math.sin(bend))
    .setLength(base.length() + BEAM.height * s);
}

// The portrait at `url` on a round white badge with a rim of `color`.
function badge(url, color) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PICTURE.pixels;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const image = new Image();
  image.onload = () => {
    const c = canvas.getContext('2d');
    const middle = PICTURE.pixels / 2;
    const rim = PICTURE.pixels / 16;
    c.arc(middle, middle, middle - rim, 0, Math.PI * 2);
    c.fillStyle = '#fffaf3';
    c.fill();
    c.strokeStyle = `#${new THREE.Color(color).getHexString()}`;
    c.lineWidth = rim * 1.6;
    c.stroke();
    const size = PICTURE.pixels * 0.74;
    c.drawImage(image, middle - size / 2, middle - size / 2, size, size);
    texture.needsUpdate = true;
  };
  image.src = url;
  return texture;
}

// The light, to show the pictures in `portraits`, image URLs by name.
export function createBeam(portraits = {}) {
  const around = BEAM.sides + 1;
  const positions = new Float32Array((BEAM.rings + 1) * around * 3);
  const uvs = new Float32Array((BEAM.rings + 1) * around * 2);
  const indices = [];
  for (let i = 0; i <= BEAM.rings; i++) {
    for (let j = 0; j <= BEAM.sides; j++) {
      uvs.set([j / BEAM.sides, i / BEAM.rings], (i * around + j) * 2);
      const a = i * around + j;
      if (i < BEAM.rings && j < BEAM.sides) indices.push(a, a + around, a + 1, a + 1, a + around, a + around + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  // Straight up, it fades away toward its top. Bent over, it stays bright to its very end.
  const material = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, strength: { value: 0 }, bands: { value: 3 }, bent: { value: 0 }, tint: { value: new THREE.Color() } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float time;
      uniform float strength;
      uniform float bands;
      uniform float bent;
      uniform vec3 tint;
      varying vec2 vUv;
      void main() {
        float along = vUv.y * bands - time * 0.4;
        // Pale bands climb it.
        vec3 color = mix(tint, vec3(1.0), 0.4 * smoothstep(0.7, 0.95, 0.5 + 0.5 * cos(6.2832 * along)));
        float fade = mix(smoothstep(1.0, 0.7, vUv.y), smoothstep(1.0, 0.99, vUv.y), bent) * smoothstep(0.0, 0.03, vUv.y);
        gl_FragColor = vec4(color, fade * strength * 0.95);
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(geometry, material);
  beam.frustumCulled = false;
  // The picture shows over everything, so no house or tree hides it.
  const picture = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false, fog: false }));
  picture.renderOrder = 10;
  const badges = new Map();
  const badgeOf = (name, color) => {
    if (!badges.has(name)) badges.set(name, badge(portraits[name], color));
    return badges.get(name);
  };
  const object = new THREE.Group().add(beam, picture);
  object.visible = false;

  const middles = Array.from({ length: BEAM.rings + 1 }, () => new THREE.Vector3());
  const ahead = new THREE.Vector3();
  const flat = new THREE.Vector3();
  const across = new THREE.Vector3();
  const point = new THREE.Vector3();
  return {
    object,
    // Shine up from `base`, bending over toward the `camera` if need be, in `color`, with
    // the portrait called `name` in it.
    update(t, strength, base, camera, { color, name }) {
      object.visible = strength > 0.001;
      if (!object.visible) return;
      const eye = camera.position;
      const level = Math.asin(camera.getWorldDirection(look).dot(upward.copy(eye).normalize()));
      const sky = level + THREE.MathUtils.degToRad(camera.fov / 2) - BEAM.under;
      middles.forEach((middle, i) => beamAt(base, eye, sky, i / BEAM.rings, middle));
      // It only ever bends one way, so it goes round its middle out of the way it bends.
      flat.crossVectors(base, eye).normalize();
      if (flat.lengthSq() < 0.5) tangentAt(upward.copy(base).normalize(), 0, flat);
      let length = 0;
      middles.forEach((middle, i) => {
        if (i) length += middle.distanceTo(middles[i - 1]);
        ahead.subVectors(middles[Math.min(i + 1, BEAM.rings)], middles[Math.max(i - 1, 0)]);
        across.crossVectors(ahead, flat).normalize();
        const wide = THREE.MathUtils.lerp(BEAM.bottom, BEAM.top, i / BEAM.rings);
        for (let j = 0; j <= BEAM.sides; j++) {
          const turn = (j / BEAM.sides) * Math.PI * 2;
          point.copy(middle).addScaledVector(flat, Math.cos(turn) * wide).addScaledVector(across, Math.sin(turn) * wide);
          positions.set([point.x, point.y, point.z], (i * around + j) * 3);
        }
      });
      geometry.attributes.position.needsUpdate = true;
      material.uniforms.time.value = t;
      material.uniforms.tint.value.set(color).offsetHSL(0, 0, -0.06);
      material.uniforms.strength.value = strength;
      material.uniforms.bands.value = length / BEAM.band;
      material.uniforms.bent.value = Math.min(1, length / BEAM.height - 1);

      picture.visible = Boolean(portraits[name]);
      if (!picture.visible) return;
      const tall = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const most = level + Math.atan(tall * (0.5 - PICTURE.under));
      const up = upward.copy(eye).normalize();
      const rise = (point) => Math.asin(look.subVectors(point, eye).normalize().dot(up));
      const past = Math.max(1, middles.findIndex((middle) => rise(middle) > most));
      const [from, to] = [middles[past - 1], middles[past]];
      const share = THREE.MathUtils.clamp((most - rise(from)) / (rise(to) - rise(from)), 0, 1);
      picture.position.lerpVectors(from, to, share);
      picture.scale.setScalar(PICTURE.size * tall);
      picture.material.map = badgeOf(name, color);
      picture.material.opacity = strength;
    },
  };
}

// The one and only Pegasus: a small white winged horse with a big chibi head and a rainbow mane.
// Asleep, it lies down with its legs tucked in, its wings folded and its eyes shut, breathing
// slowly; awake, it stands with its back `BACK` high, trotting about, or flies, flapping its wings.
export const BACK = 2.25;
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
  const eyes = [];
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
    for (const detail of [eye, sparkle, cheek, nostril]) detail.castShadow = false;
    head.add(eye, cheek, ear, nostril);
    eyes.push(eye);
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

  const figure = new THREE.Group().add(...body.children);
  body.add(figure);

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

  const snooze = addSnooze(body, [0.3, 3.6, 1.5], { size: 1.4 });

  return {
    object: root,
    // Draw it all at once from here on, but for its glow and sparkles. Returns `cull(view)`, to call
    // before each time it's drawn.
    combine: () => createPuppet(figure, [head, tail, ...eyes, ...legs, ...wings.map(({ group }) => group)], 'pegasus').cull,
    // From asleep (`awake` 0), through opening its eyes, to up on its feet (1), and from there to
    // flying (`fly` 1). On its feet, it trots as far as it's gone, `stride`, at `pace` from 0 to 1.
    animate(t, { awake, fly = 0, stride = 0, pace = 0 }) {
      const eyesOpen = THREE.MathUtils.smoothstep(awake, 0, 0.15);
      const up = THREE.MathUtils.smoothstep(awake, 0.15, 1);
      const stand = (asleep, standing) => THREE.MathUtils.lerp(asleep, standing, up);
      const air = (standing, flying) => THREE.MathUtils.lerp(standing, flying, fly);
      body.position.y = stand(-0.95 + Math.sin(t * 1.2) * 0.03, -0.16);
      for (const { group, side } of wings) group.rotation.set(0, side * air(1.3, 0), side * air(-0.15, Math.sin(t * 9) * 0.6 + 0.25));
      tail.rotation.y = Math.sin(t * stand(0.8, air(1.6, 3))) * stand(0.1, air(0.25, 0.4));
      head.rotation.x = stand(0.75, 0.3 + Math.sin(t * 1.3) * 0.08);
      // Trotting, each leg swings with the one across from it.
      legs.forEach((hip, i) => (hip.rotation.x = stand(-1.4, air(Math.sin(stride + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.5 * pace, Math.sin(t * 3 + i * 1.7) * 0.25))));
      for (const eye of eyes) eye.scale.y = THREE.MathUtils.lerp(0.12, 1.3, eyesOpen);
      snooze(t, awake === 0);
      for (let i = 0; i < sparkleCount; i++) {
        const a = t * 0.6 + i * 2.4;
        const r = 1.6 + Math.sin(t + i) * 0.5;
        sparklePositions.set([Math.cos(a) * r, 1.8 + Math.sin(t * 1.5 + i * 0.7) * 1.2, Math.sin(a) * r], i * 3);
      }
      sparkles.geometry.attributes.position.needsUpdate = true;
    },
  };
}
