import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glow, toon } from './materials.js';

// Every prop is authored upright at its own origin; world.js stands copies of it all over the planet.

// Outer profile of a bell, normalised so the lip radius and the height are both 1.
const BELL_PROFILE = [
  [0, 0.1], [0.8, 0.07], [0.97, 0], [1, 0.06], [0.9, 0.16], [0.76, 0.32],
  [0.69, 0.5], [0.67, 0.67], [0.62, 0.81], [0.51, 0.92], [0.3, 0.985], [0, 1],
];

export function bellGeometry(radius = 1, height = 1, segments = 28) {
  return new THREE.LatheGeometry(BELL_PROFILE.map(([r, y]) => new THREE.Vector2(r * radius, y * height)), segments);
}

// Radius of the bell's outer wall at a normalised height t (0 = lip, 1 = crown).
export function bellRadiusAt(t) {
  const outer = BELL_PROFILE.slice(2);
  for (let i = 1; i < outer.length; i++) {
    const [r0, y0] = outer[i - 1];
    const [r1, y1] = outer[i];
    if (t <= y1) return r0 + ((t - y0) / (y1 - y0)) * (r1 - r0);
  }
  return 0;
}

// Depth of the bell's wall in front of a point x across its face, at normalised height t.
export const surfaceZ = (t, radius, x = 0) => Math.sqrt(Math.max(0, (bellRadiusAt(t) * radius) ** 2 - x * x));

const sphere = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
const cone = (r, h, s = 10) => new THREE.ConeGeometry(r, h, s);
const cylinder = (rt, rb, h, s = 12) => new THREE.CylinderGeometry(rt, rb, h, s);
const torus = (r, t, arc = Math.PI * 2, s = 32) => new THREE.TorusGeometry(r, t, 8, s, arc);

const WHITE = 0xffffff;
const GOLD = 0xffcf3d;
const PASTELS = [0xffb3d9, 0xc9b3ff, 0x9fe3ff, 0xfff1a8, 0xffcf9e, 0xa8f0c6, 0xffc2c2];

const matrix = new THREE.Matrix4();
const quaternion = new THREE.Quaternion();
const euler = new THREE.Euler();
const position = new THREE.Vector3();
const scaling = new THREE.Vector3();

// Collects coloured shapes into three merged layers: fixed colours, a layer each copy tints
// its own colour, and an unlit layer that glows.
export class Kit {
  constructor() {
    this.layers = { base: [], tint: [], glow: [] };
  }

  add(layer, geometry, color, { at = [0, 0, 0], rot = [0, 0, 0], order = 'XYZ', scale = 1 } = {}) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    const s = Array.isArray(scale) ? scale : [scale, scale, scale];
    g.applyMatrix4(matrix.compose(position.set(...at), quaternion.setFromEuler(euler.set(...rot, order)), scaling.set(...s)));
    const c = new THREE.Color(color);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) colors.set([c.r, c.g, c.b], i);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.layers[layer].push(g);
    return this;
  }

  // Turn everything added so far upside down, so its top sits on the ground at `height`.
  upend(height) {
    matrix.makeRotationX(Math.PI).setPosition(0, height, 0);
    for (const list of Object.values(this.layers)) for (const g of list) g.applyMatrix4(matrix);
    return this;
  }

  build() {
    return Object.fromEntries(
      Object.entries(this.layers).filter(([, list]) => list.length).map(([name, list]) => [name, mergeGeometries(list)]),
    );
  }
}

// Base and tint layers are lit like everything else; glow layers shine on their own.
// Swaying ones (trees, flowers and grass in Jinglewood) bend in the wind.
export const layerMaterial = (layer, glowIntensity = 1.5, sway = false) =>
  layer === 'glow'
    ? glow(WHITE, { vertexColors: true, intensity: glowIntensity, sway })
    : toon(WHITE, { vertexColors: true, sway });

function bellHouse(topsy) {
  const R = 3;
  const H = 4.8;
  const kit = new Kit();
  kit.add('tint', bellGeometry(R, H, 32), WHITE);
  kit.add('base', torus(bellRadiusAt(0.33) * R + 0.05, 0.2), WHITE, { at: [0, 0.33 * H, 0], rot: [Math.PI / 2, 0, 0] });
  kit.add('base', torus(R * 0.96, 0.24), WHITE, { at: [0, 0.12, 0], rot: [Math.PI / 2, 0, 0] });
  kit.add('base', torus(R * 0.22, 0.14), GOLD, { at: [0, H + R * 0.18, 0] });
  const doorY = topsy ? H - 1.2 : 1.1;
  const doorZ = surfaceZ(doorY / H, R) - 0.05;
  const door = new THREE.CapsuleGeometry(0.5, 0.7, 6, 12);
  kit.add('base', door, 0x8a4f7d, { at: [0, doorY, doorZ], scale: [1, 1, 0.4] });
  kit.add('base', sphere(0.09), GOLD, { at: [0.26, doorY, doorZ + 0.2] });
  const windowT = topsy ? 0.42 : 0.56;
  for (const side of [-1, 1]) {
    const a = side * 0.62;
    const r = bellRadiusAt(windowT) * R;
    const at = [Math.sin(a) * r, windowT * H, Math.cos(a) * r];
    kit.add('glow', cylinder(0.42, 0.42, 0.14, 16), 0xfff0b0, { at, rot: [Math.PI / 2, a, 0], order: 'YXZ' });
    kit.add('base', torus(0.45, 0.09, Math.PI * 2, 20), WHITE, { at, rot: [0, a, 0] });
  }
  if (topsy) {
    kit.upend(H + 0.5);
    PASTELS.forEach((color, i) => {
      const a = (i / PASTELS.length) * Math.PI * 2;
      kit.add('base', sphere(0.75), color, { at: [Math.cos(a) * R * 0.62, H + 0.9, Math.sin(a) * R * 0.62] });
    });
    kit.add('base', sphere(1), 0xfff6c9, { at: [0, H + 1.1, 0] });
  }
  return kit.build();
}

function bellTree(topsy) {
  const kit = new Kit();
  kit.add('base', cylinder(0.25, 0.38, 2.6, 8), 0xc98f6b, { at: [0, 1.3, 0] });
  if (topsy) {
    kit.add('tint', bellGeometry(1.8, 2.7), WHITE, { at: [0, 5.1, 0], rot: [Math.PI, 0, 0] });
    kit.add('base', torus(1.75, 0.22), WHITE, { at: [0, 5.05, 0], rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      kit.add('base', sphere(0.5), i % 2 ? 0xffc4e1 : WHITE, { at: [Math.cos(a) * 1.1, 5.3, Math.sin(a) * 1.1] });
    }
  } else {
    kit.add('tint', bellGeometry(1.8, 2.7), WHITE, { at: [0, 2.3, 0] });
    kit.add('base', torus(1.75, 0.22), WHITE, { at: [0, 2.38, 0], rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      kit.add('base', sphere(0.22), GOLD, { at: [Math.cos(a) * 1.25, 2.05, Math.sin(a) * 1.25] });
    }
  }
  return kit.build();
}

function bellPine() {
  const kit = new Kit();
  kit.add('base', cylinder(0.22, 0.34, 3.4, 8), 0xc98f6b, { at: [0, 1.7, 0] });
  [[2.1, 2.1, 1.6], [1.65, 1.8, 3.0], [1.2, 1.5, 4.2]].forEach(([r, h, y]) => {
    kit.add('tint', bellGeometry(r, h), WHITE, { at: [0, y, 0] });
    kit.add('base', torus(r * 0.97, 0.16), WHITE, { at: [0, y + 0.06, 0], rot: [Math.PI / 2, 0, 0] });
  });
  kit.add('glow', new THREE.OctahedronGeometry(0.35), 0xfff3a0, { at: [0, 5.95, 0] });
  return kit.build();
}

function mushroom() {
  const kit = new Kit();
  kit.add('base', cylinder(0.36, 0.46, 1.2, 14), 0xfff3e0, { at: [0, 0.6, 0] });
  kit.add('tint', new THREE.SphereGeometry(1.1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), WHITE, { at: [0, 1.05, 0], scale: [1, 0.75, 1] });
  kit.add('base', new THREE.CircleGeometry(1.1, 18), 0xffe6d0, { at: [0, 1.05, 0], rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const tilt = i % 2 ? 0.5 : 0.95;
    kit.add('base', sphere(0.17, 8, 6), WHITE, {
      at: [Math.cos(a) * Math.sin(tilt) * 1.05, 1.05 + Math.cos(tilt) * 0.8, Math.sin(a) * Math.sin(tilt) * 1.05],
    });
  }
  kit.add('base', sphere(0.2, 8, 6), WHITE, { at: [0, 1.85, 0] });
  // A shy little face on the stem.
  for (const side of [-1, 1]) {
    kit.add('base', sphere(0.075, 8, 6), 0x2b1a2f, { at: [side * 0.13, 0.72, 0.36], scale: [1, 1.3, 0.6] });
    kit.add('base', sphere(0.07, 8, 6), 0xff8fb8, { at: [side * 0.26, 0.6, 0.33], scale: [1.3, 0.8, 0.5] });
  }
  return kit.build();
}

function pebble() {
  return new Kit().add('tint', sphere(1, 10, 8), WHITE, { at: [0, 0.3, 0], scale: [1.2, 0.7, 1] }).build();
}

function candyLamp() {
  const kit = new Kit();
  for (let i = 0; i < 6; i++) kit.add('base', cylinder(0.12, 0.12, 0.45, 8), i % 2 ? 0xff8fb8 : WHITE, { at: [0, 0.225 + i * 0.45, 0] });
  kit.add('base', torus(0.3, 0.07, Math.PI, 12), 0xff8fb8, { at: [0.3, 2.7, 0] });
  kit.add('glow', bellGeometry(0.32, 0.45, 12), 0xfff0b0, { at: [0.6, 2.2, 0] });
  kit.add('base', sphere(0.08), GOLD, { at: [0.6, 2.68, 0] });
  return kit.build();
}

function bellflower() {
  const kit = new Kit();
  kit.add('base', cylinder(0.035, 0.045, 0.8, 5), 0x5fbf6a, { at: [0, 0.4, 0] });
  kit.add('base', sphere(1, 6, 4), 0x6fcf7a, { at: [0.12, 0.25, 0], rot: [0, 0, -0.5], scale: [0.18, 0.04, 0.09] });
  kit.add('tint', bellGeometry(0.22, 0.32, 10), WHITE, { at: [0.06, 0.72, 0], rot: [0, 0, -0.35] });
  return kit.build();
}

function tuft(colors) {
  const kit = new Kit();
  [[-0.5, 0.6], [0, 0.75], [0.5, 0.55]].forEach(([tilt, h], i) => {
    kit.add('base', cone(0.07, h, 4), colors[i % colors.length], { at: [tilt * 0.2, h / 2, 0], rot: [0, i, tilt * 0.6] });
  });
  return kit.build();
}

function rainbow() {
  const kit = new Kit();
  [0xff5d73, 0xff9f45, 0xffe156, 0x7be07b, 0x5ec8ff, 0x7a7cff, 0xc77dff].forEach((color, i) => {
    kit.add('glow', torus(11 - i * 0.9, 0.46, Math.PI, 48), color);
  });
  return kit.build();
}

function cloud() {
  const kit = new Kit();
  [[0, 0, 0, 2.4], [2.4, -0.4, 0.4, 1.8], [-2.3, -0.3, -0.2, 1.9], [1, 0.9, -0.5, 1.6], [-1, 0.8, 0.6, 1.5], [3.8, -0.8, -0.3, 1.2], [-3.7, -0.7, 0.3, 1.2]]
    .forEach(([x, y, z, r]) => kit.add('base', sphere(r, 14, 10), WHITE, { at: [x, y, z] }));
  return kit.build();
}

// What grows all over Jinglewood and how much of it. `radius` is what the bell bumps into;
// `altitude` lifts a prop off the ground.
export const PROPS = [
  { name: 'house', build: () => bellHouse(false), count: 22, radius: 2.9, scale: [0.9, 1.15], palette: PASTELS, gap: 4, door: true },
  { name: 'topsy house', build: () => bellHouse(true), count: 12, radius: 2.9, scale: [0.9, 1.1], palette: PASTELS, gap: 4 },
  { name: 'tree', build: () => bellTree(false), count: 110, radius: 0.6, scale: [0.8, 1.3], palette: [0x7fe0b0, 0xa8f0c6, 0xffb3d9, 0xc9b3ff], gap: 1.5, sway: true },
  { name: 'topsy tree', build: () => bellTree(true), count: 40, radius: 0.6, scale: [0.8, 1.2], palette: [0x7fe0b0, 0xffcf9e, 0xffb3d9], gap: 1.5, sway: true },
  { name: 'pine', build: bellPine, count: 50, radius: 0.7, scale: [0.9, 1.4], palette: [0x6fd6a0, 0x9fe3c0, 0xb7e88a], gap: 1.5, sway: true },
  { name: 'mushroom', build: mushroom, count: 70, radius: 0.6, scale: [0.6, 1.3], palette: [0xff6f91, 0xff9f45, 0xb58cff, 0x5ec8ff], gap: 1, sway: true },
  { name: 'pebble', build: pebble, count: 60, radius: 1, scale: [0.6, 1.4], palette: [0xe9dcff, 0xffe0cc, 0xd6f5ff], gap: 1 },
  { name: 'lamp', build: candyLamp, count: 36, radius: 0.3, scale: [1, 1.2], gap: 2 },
  { name: 'rainbow', build: rainbow, count: 16, scale: [0.8, 1.3], sink: 1.2, gap: 6, shadow: false, glow: 1.15 },
  { name: 'cloud', build: cloud, count: 45, scale: [0.8, 1.6], altitude: [20, 32] },
  { name: 'flower', build: bellflower, count: 2600, scale: [0.8, 1.5], palette: [0x8fa8ff, 0xc9a0ff, 0xff9fd0, 0xffd6e6, 0xfff08a], shadow: false, gap: 0, sway: true },
  { name: 'grass', build: () => tuft([0x6fd07a, 0x8fe39a, 0x5cbf68]), count: 3500, scale: [0.8, 1.6], shadow: false, gap: 0, sway: true },
];

/* ---------- Landmarks ---------- */

const solid = (geometry, material, { cast = true } = {}) => {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
};

export function jingleTower() {
  const tower = new THREE.Group();
  const layers = [0xffb3d9, WHITE, 0xc9b3ff, WHITE, 0x9fe3ff];
  layers.forEach((color, i) => {
    const r = 3.6 - i * 0.35;
    const tier = solid(cylinder(r - 0.2, r, 1.6, 28), toon(color));
    tier.position.y = 0.8 + i * 1.6;
    tower.add(tier);
    const trim = solid(torus(r - 0.1, 0.14, Math.PI * 2, 40), toon(GOLD));
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 1.6 + i * 1.6;
    tower.add(trim);
  });
  // The Great Bell sits mouth-up on top: topsy-turvy since the day it was cast.
  const bigBell = solid(bellGeometry(3.4, 4.6, 40), toon(GOLD, { emissive: 0x332000 }));
  bigBell.rotation.x = Math.PI;
  bigBell.position.y = 8 + 4.6;
  tower.add(bigBell);
  const fountain = new THREE.Mesh(rainbow().glow, layerMaterial('glow', 1.2));
  fountain.position.y = 12.4;
  fountain.scale.setScalar(0.42);
  tower.add(fountain);
  tower.userData.animate = (t) => (fountain.rotation.y = t * 0.4);
  return { object: tower, radius: 4.2 };
}
