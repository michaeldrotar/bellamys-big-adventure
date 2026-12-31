import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glow, skipDetailShadows, toon } from './materials.js';

// Every prop is authored upright at its own origin; world.js stands copies of it all over the planet.

// Outer profile of a bell, normalised so the lip radius and the height are both 1.
const BELL_PROFILE = [
  [0, 0.1], [0.8, 0.07], [0.97, 0], [1, 0.06], [0.9, 0.16], [0.76, 0.32],
  [0.69, 0.5], [0.67, 0.67], [0.62, 0.81], [0.51, 0.92], [0.3, 0.985], [0, 1],
];

// A bell seen up close takes a `smooth` curve through that many points of its outline.
export function bellGeometry(radius = 1, height = 1, segments = 28, smooth = 0) {
  const points = BELL_PROFILE.map(([r, y]) => new THREE.Vector2(r * radius, y * height));
  return new THREE.LatheGeometry(smooth ? new THREE.SplineCurve(points).getPoints(smooth) : points, segments);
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

export const sphere = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
export const cone = (r, h, s = 10) => new THREE.ConeGeometry(r, h, s);
export const cylinder = (rt, rb, h, s = 12) => new THREE.CylinderGeometry(rt, rb, h, s);
export const torus = (r, t, arc = Math.PI * 2, s = 32) => new THREE.TorusGeometry(r, t, 8, s, arc);

export const WHITE = 0xffffff;
export const GOLD = 0xffcf3d;
const PASTELS = [0xffb3d9, 0xc9b3ff, 0x9fe3ff, 0xfff1a8, 0xffcf9e, 0xa8f0c6, 0xffc2c2];

const matrix = new THREE.Matrix4();
const quaternion = new THREE.Quaternion();
const euler = new THREE.Euler();
const position = new THREE.Vector3();
const scaling = new THREE.Vector3();

// A copy of `geometry` with nothing but its corners, which way they face and the triangles they make, ready
// to join up with others.
export function plainShape(geometry) {
  const g = geometry.clone();
  if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  return g;
}

// Join shapes up into one, with the `casters` first so that shadows can skip the `details`.
export function joinShapes(casters, details) {
  const geometry = mergeGeometries([...casters, ...details]);
  if (details.length) geometry.userData.shadowCorners = casters.reduce((sum, g) => sum + g.index.count, 0);
  return geometry;
}

// Collects coloured shapes into four merged layers: fixed colours, a layer each copy tints
// its own colour, an unlit layer that glows, and lamps that glow at night.
export class Kit {
  constructor() {
    this.layers = { base: [], tint: [], glow: [], lamp: [] };
    this.details = new WeakSet();
  }

  add(layer, geometry, color, { at = [0, 0, 0], rot = [0, 0, 0], order = 'XYZ', scale = 1, castShadow = true } = {}) {
    // Corners that triangles share are worked out once for them all.
    const g = plainShape(geometry);
    const s = Array.isArray(scale) ? scale : [scale, scale, scale];
    g.applyMatrix4(matrix.compose(position.set(...at), quaternion.setFromEuler(euler.set(...rot, order)), scaling.set(...s)));
    const c = new THREE.Color(color);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) colors.set([c.r, c.g, c.b], i);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.layers[layer].push(g);
    if (!castShadow) this.details.add(g);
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
      Object.entries(this.layers).filter(([, list]) => list.length).map(([name, list]) => {
        const isDetail = (g) => this.details.has(g);
        return [name, joinShapes(list.filter((g) => !isDetail(g)), list.filter(isDetail))];
      }),
    );
  }
}

// Base and tint layers are lit like everything else; glow layers shine on their own, and lamp
// layers shine too once it gets dark.
// Swaying ones (trees, flowers and grass in Wibblewom) bend in the wind, `alive` ones bob about
// and, being big, let the bell be seen through them, and every `flower` opens when a ring reaches it.
export const layerMaterial = (layer, { glow: intensity = 1.5, sway = false, alive = false, flower: open = false, see = alive, color = WHITE } = {}) =>
  layer === 'glow'
    ? glow(WHITE, { vertexColors: true, intensity, sway, alive, open, see })
    : toon(layer === 'tint' ? color : WHITE, { vertexColors: true, sway, alive, open, see, tint: layer === 'tint', lamp: layer === 'lamp' });

// How squashed something is `since` seconds after it's rung, as it wobbles for `time` seconds, as
// much as `amount` at first.
export function wobble(since, time, amount) {
  const k = Math.min(1, since / time);
  return Math.sin(k * Math.PI * 3) * (1 - k) * amount;
}

// One of something built from a kit's layers, standing on its own.
export function model(layers, options) {
  const group = new THREE.Group();
  for (const [layer, geometry] of Object.entries(layers)) {
    const mesh = new THREE.Mesh(geometry, layerMaterial(layer, options));
    mesh.castShadow = layer !== 'glow';
    if (mesh.castShadow) skipDetailShadows(mesh);
    group.add(mesh);
  }
  return group;
}

const INK = 0x2b1a2f;
const BLUSH = 0xff8fb8;

// Where a face's features go, `x` across, `h` up and `out` in front of a surface `depth(x, h)` out
// from its middle at `x`, looking out along +z, or -z if it faces the `back`.
const faceOn = ({ x: middle = 0, depth, back = false }) => (x, h, out = 0) => [middle + x, h, (back ? -1 : 1) * (depth(x, h) + out)];

// A happy face looking out along +z, or -z if it faces the `back`, on a surface `depth(x, y)` out
// from its middle at `x`, with its mouth at height `y`.
export function smiley(kit, face) {
  const { y, size = 1 } = face;
  const on = faceOn(face);
  for (const side of [-1, 1]) {
    const x = side * 0.36 * size;
    const h = y + 0.38 * size;
    kit.add('base', sphere(0.13 * size, 8, 6), INK, { at: on(x, h), scale: [1, 1.35, 0.5], castShadow: false });
    kit.add('base', sphere(0.045 * size, 5, 3), WHITE, { at: on(x + 0.04 * size, h + 0.06 * size, 0.06 * size), castShadow: false });
    kit.add('base', sphere(0.15 * size, 8, 5), BLUSH, { at: on(side * 0.66 * size, y + 0.06 * size), scale: [1.3, 0.8, 0.4], castShadow: false });
  }
  kit.add('base', torus(0.2 * size, 0.045 * size, Math.PI, 10), INK, { at: on(0, y + 0.12 * size), rot: [0, 0, Math.PI], castShadow: false });
}

// A grumpy face where `smiley` would put a happy one, cross but still sweet: eyes squeezed shut,
// > <, brows tipped in, cheeks puffed up pink and a little pout.
export function grimace(kit, face) {
  const { y, size = 1 } = face;
  const on = faceOn(face);
  const stroke = (x, h, tilt, long) =>
    kit.add('base', sphere(1, 8, 4), INK, { at: on(x, h), rot: [0, 0, tilt], scale: [long * size, 0.04 * size, 0.05 * size], castShadow: false });
  for (const side of [-1, 1]) {
    const x = side * 0.36 * size;
    const h = y + 0.38 * size;
    for (const half of [-1, 1]) stroke(x, h + half * 0.04 * size, side * half * 0.35, 0.1);
    stroke(x, h + 0.22 * size, side * 0.2, 0.12);
    kit.add('base', sphere(0.17 * size, 8, 5), BLUSH, { at: on(side * 0.62 * size, y + 0.06 * size), scale: [1.3, 0.9, 0.5], castShadow: false });
  }
  kit.add('base', torus(0.11 * size, 0.04 * size, Math.PI, 8), INK, { at: on(0, y - 0.02 * size), castShadow: false });
}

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
  kit.add('base', door, 0x8a4f7d, { at: [0, doorY, doorZ], scale: [1, 1, 0.4], castShadow: false });
  kit.add('base', sphere(0.09), GOLD, { at: [0.26, doorY, doorZ + 0.2], castShadow: false });
  const windowT = topsy ? 0.42 : 0.62;
  for (const side of [-1, 1]) {
    const a = side * 0.75;
    const r = bellRadiusAt(windowT) * R;
    const at = [Math.sin(a) * r, windowT * H, Math.cos(a) * r];
    kit.add('glow', cylinder(0.42, 0.42, 0.14, 16), 0xfff0b0, { at, rot: [Math.PI / 2, a, 0], order: 'YXZ' });
    kit.add('base', torus(0.45, 0.09, Math.PI * 2, 20), WHITE, { at, rot: [0, a, 0], castShadow: false });
  }
  if (topsy) {
    kit.upend(H + 0.5);
    PASTELS.forEach((color, i) => {
      const a = (i / PASTELS.length) * Math.PI * 2;
      kit.add('base', sphere(0.75), color, { at: [Math.cos(a) * R * 0.62, H + 0.9, Math.sin(a) * R * 0.62] });
    });
    kit.add('base', sphere(1), 0xfff6c9, { at: [0, H + 1.1, 0] });
    smiley(kit, { y: 2.75, depth: (x, y) => surfaceZ((H + 0.5 - y) / H, R, x), size: 1.3, back: true });
  } else {
    smiley(kit, { y: 2.3, depth: (x, y) => surfaceZ(y / H, R, x), size: 1.3 });
  }
  return kit.build();
}

function bellTree(topsy) {
  const kit = new Kit();
  const segments = 20;
  const canopy = bellGeometry(1.8, 2.7, segments);
  const trim = torus(1.75, 0.22, Math.PI * 2, segments);
  kit.add('base', cylinder(0.25, 0.38, 2.6, 8), 0xc98f6b, { at: [0, 1.3, 0] });
  if (topsy) {
    kit.add('tint', canopy, WHITE, { at: [0, 5.1, 0], rot: [Math.PI, 0, 0] });
    kit.add('base', trim, WHITE, { at: [0, 5.05, 0], rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      kit.add('base', sphere(0.5, 8, 6), i % 2 ? 0xffc4e1 : WHITE, { at: [Math.cos(a) * 1.1, 5.3, Math.sin(a) * 1.1] });
    }
    smiley(kit, { y: 3.55, depth: (x, y) => surfaceZ((5.1 - y) / 2.7, 1.8, x), size: 0.85 });
  } else {
    kit.add('tint', canopy, WHITE, { at: [0, 2.3, 0] });
    kit.add('base', trim, WHITE, { at: [0, 2.38, 0], rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      kit.add('base', sphere(0.22, 8, 6), GOLD, { at: [Math.cos(a) * 1.25, 2.05, Math.sin(a) * 1.25] });
    }
    smiley(kit, { y: 3.2, depth: (x, y) => surfaceZ((y - 2.3) / 2.7, 1.8, x), size: 0.85 });
  }
  return kit.build();
}

// A pine of stacked bells, with snow on every tier.
function bellPine() {
  const kit = new Kit();
  kit.add('base', cylinder(0.22, 0.34, 3.4, 8), 0xc98f6b, { at: [0, 1.7, 0] });
  const tierSegments = 20;
  [[2.1, 2.1, 1.6], [1.65, 1.8, 3.0], [1.2, 1.5, 4.2]].forEach(([r, h, y]) => {
    kit.add('tint', bellGeometry(r, h, tierSegments), WHITE, { at: [0, y, 0] });
    kit.add('base', torus(r * 0.97, 0.16, Math.PI * 2, tierSegments), WHITE, { at: [0, y + 0.06, 0], rot: [Math.PI / 2, 0, 0] });
    kit.add('base', sphere(r * 0.62, 12, 6), WHITE, { at: [0, y + h * 0.78, 0], scale: [1, 0.45, 1] });
  });
  kit.add('glow', new THREE.OctahedronGeometry(0.35), 0xfff3a0, { at: [0, 5.95, 0] });
  smiley(kit, { y: 2.2, depth: (x, y) => surfaceZ((y - 1.6) / 2.1, 2.1, x), size: 0.8 });
  return kit.build();
}

function mushroom() {
  const kit = new Kit();
  const capSegments = 16;
  const spot = sphere(1, 6, 4);
  kit.add('base', cylinder(0.36, 0.46, 1.2, 14), 0xfff3e0, { at: [0, 0.6, 0] });
  kit.add('tint', new THREE.SphereGeometry(1.1, capSegments, 7, 0, Math.PI * 2, 0, Math.PI / 2), WHITE, { at: [0, 1.05, 0], scale: [1, 0.75, 1] });
  kit.add('base', new THREE.CircleGeometry(1.1, capSegments), 0xffe6d0, { at: [0, 1.05, 0], rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const tilt = i % 2 ? 0.5 : 0.95;
    kit.add('base', spot, WHITE, {
      at: [Math.cos(a) * Math.sin(tilt) * 1.05, 1.05 + Math.cos(tilt) * 0.8, Math.sin(a) * Math.sin(tilt) * 1.05],
      scale: 0.17,
    });
  }
  kit.add('base', spot, WHITE, { at: [0, 1.85, 0], scale: 0.2 });
  // A shy little face on the stem.
  for (const side of [-1, 1]) {
    kit.add('base', sphere(0.075, 8, 6), INK, { at: [side * 0.13, 0.72, 0.36], scale: [1, 1.3, 0.6], castShadow: false });
    kit.add('base', sphere(0.07, 8, 6), BLUSH, { at: [side * 0.26, 0.6, 0.33], scale: [1.3, 0.8, 0.5], castShadow: false });
  }
  return kit.build();
}

function pebble() {
  return new Kit().add('tint', sphere(1, 10, 8), WHITE, { at: [0, 0.3, 0], scale: [1.2, 0.7, 1] }).build();
}

// A lamp post, stood by `post(kit)`, with a hook over the top in `hook` colour and a light hung
// from the hook's end by `light(kit, x, y)`.
function lamp(post, hook, light) {
  const kit = new Kit();
  post(kit);
  kit.add('base', torus(0.3, 0.07, Math.PI, 8), hook, { at: [0.3, 2.7, 0] });
  light(kit, 0.6, 2.7);
  return kit.build();
}

// Lamps in each season's style: a candy cane with a bell in winter, a bellflower on its stalk in
// spring, a paper lantern on a bamboo pole in summer and a pumpkin on a wooden post in autumn.
const candyLamp = () => lamp(
  (kit) => {
    for (let i = 0; i < 6; i++) kit.add('base', cylinder(0.12, 0.12, 0.45, 8), i % 2 ? 0xff8fb8 : WHITE, { at: [0, 0.225 + i * 0.45, 0] });
  },
  0xff8fb8,
  (kit, x, y) => {
    kit.add('lamp', bellGeometry(0.32, 0.45, 12), 0xfff0b0, { at: [x, y - 0.5, 0] });
    kit.add('base', sphere(0.08), GOLD, { at: [x, y - 0.02, 0] });
  },
);
const flowerLamp = () => lamp(
  (kit) => {
    kit.add('base', cylinder(0.08, 0.1, 2.7, 6), 0x5fbf6a, { at: [0, 1.35, 0] });
    for (const side of [-1, 1]) {
      kit.add('base', sphere(1, 6, 4), 0x6fcf7a, { at: [side * 0.25, 0.3, 0], rot: [0, 0, side * 0.5], scale: [0.4, 0.06, 0.18] });
    }
  },
  0x5fbf6a,
  (kit, x, y) => {
    kit.add('lamp', flowerBell(0.36, 0.5), 0xffa8dc, { at: [x, y - 0.5, 0] });
    kit.add('base', sphere(0.08, 6, 4), 0x6fcf7a, { at: [x, y - 0.02, 0] });
  },
);
const paperLantern = () => lamp(
  (kit) => {
    kit.add('base', cylinder(0.08, 0.09, 2.7, 6), 0xe6c77a, { at: [0, 1.35, 0] });
    for (const y of [0.9, 1.8]) kit.add('base', cylinder(0.1, 0.1, 0.06, 6), 0xc9a65a, { at: [0, y, 0] });
  },
  0xe6c77a,
  (kit, x, y) => {
    kit.add('lamp', sphere(0.32, 8, 6), 0xffc36b, { at: [x, y - 0.37, 0], scale: [1, 0.85, 1] });
    for (const end of [-1, 1]) kit.add('base', cylinder(0.15, 0.15, 0.08, 6), 0xff6f61, { at: [x, y - 0.37 + end * 0.28, 0] });
  },
);
const pumpkinLantern = () => lamp(
  (kit) => kit.add('base', cylinder(0.09, 0.11, 2.7, 6), 0x9a6a44, { at: [0, 1.35, 0] }),
  0x7a5236,
  (kit, x, y) => {
    for (const side of [-1, 1]) kit.add('lamp', sphere(0.24, 8, 5), 0xffa040, { at: [x + side * 0.09, y - 0.4, 0], scale: [1, 0.8, 1] });
    kit.add('base', cylinder(0.035, 0.05, 0.2, 5), 0x5f8f3a, { at: [x, y - 0.12, 0] });
  },
);

// A bellflower's bell, `radius` across at its lip and `height` tall, keeping the lip and crown of
// the bell profile with fewer points along its sides.
const flowerBell = (radius, height) =>
  new THREE.LatheGeometry([0, 2, 3, 5, 7, 9, 10, 11].map((i) => new THREE.Vector2(BELL_PROFILE[i][0] * radius, BELL_PROFILE[i][1] * height)), 8);

function bellflower() {
  const kit = new Kit();
  kit.add('base', cylinder(0.035, 0.045, 0.8, 5), 0x5fbf6a, { at: [0, 0.4, 0] });
  kit.add('base', sphere(1, 6, 4), 0x6fcf7a, { at: [0.12, 0.25, 0], rot: [0, 0, -0.5], scale: [0.18, 0.04, 0.09] });
  kit.add('tint', flowerBell(0.22, 0.32), WHITE, { at: [0.06, 0.72, 0], rot: [0, 0, -0.35] });
  return kit.build();
}

// A sunflower as tall as the bell, turning its big face to the sky.
function sunflower() {
  const kit = new Kit();
  kit.add('base', cylinder(0.06, 0.09, 2.3, 6), 0x5fbf6a, { at: [0, 1.15, 0] });
  for (const side of [-1, 1]) {
    kit.add('base', sphere(1, 8, 5), 0x6fcf7a, { at: [side * 0.3, 0.9, 0], rot: [0, 0, side * 0.5], scale: [0.36, 0.06, 0.16] });
  }
  const face = [0, 2.35, 0.08];
  const petal = sphere(1, 6, 4);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    kit.add('tint', petal, WHITE, {
      at: [face[0] + Math.cos(a) * 0.45, face[1] + Math.sin(a) * 0.45, face[2]], rot: [0, 0, a], scale: [0.3, 0.13, 0.05],
    });
  }
  kit.add('base', cylinder(0.3, 0.3, 0.14, 16), 0x8a5a2a, { at: face, rot: [Math.PI / 2 - 0.35, 0, 0] });
  return kit.build();
}

// A round, ribbed pumpkin with a curly stem, in `color`, or else tinted for each copy.
export function pumpkin(color) {
  const kit = new Kit();
  const rib = sphere(1, 12, 8);
  for (let i = 0; i < 6; i++) {
    kit.add(color ? 'base' : 'tint', rib, color ?? WHITE, { at: [0, 0.55, 0], rot: [0, (i / 6) * Math.PI, 0], scale: [0.78, 0.6, 0.42] });
  }
  kit.add('base', cylinder(0.07, 0.11, 0.35, 6), 0x6a8a3a, { at: [0.03, 1.22, 0], rot: [0, 0, -0.3] });
  kit.add('base', sphere(1, 8, 5), 0x7bc06a, { at: [0.25, 1.12, 0.1], rot: [0, 0.6, 0.3], scale: [0.26, 0.04, 0.14] });
  smiley(kit, { y: 0.45, depth: (x, y) => Math.sqrt(Math.max(0, 0.78 ** 2 * (1 - ((y - 0.55) / 0.6) ** 2) - x * x)), size: 0.55 });
  return kit.build();
}

// A few fallen leaves, lying where they dropped.
function fallenLeaves() {
  const kit = new Kit();
  const leaf = sphere(1, 6, 3);
  // Keep the original rings on top and at the widest point. The underside needs only a fan.
  const { position, normal } = leaf.attributes;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    if (Math.abs(y) > 0.9) continue;
    const height = y > 0 ? Math.SQRT1_2 : 0;
    const width = Math.sqrt((1 - height ** 2) / (1 - y ** 2));
    const x = position.getX(i) * width;
    const z = position.getZ(i) * width;
    position.setXYZ(i, x, height, z);
    normal.setXYZ(i, x, height, z);
  }
  [[0, 0, 0], [0.35, 0.18, 1.7], [-0.28, 0.3, 3.4], [0.1, -0.32, 4.6]].forEach(([x, z, a]) => {
    kit.add('tint', leaf, WHITE, { at: [x, 0.05, z], rot: [0, a, 0], scale: [0.22, 0.03, 0.12] });
  });
  return kit.build();
}

function tuft(colors) {
  const kit = new Kit();
  [[-0.5, 0.6], [0, 0.75], [0.5, 0.55]].forEach(([tilt, h], i) => {
    kit.add('base', cone(0.07, h, 4), colors[i % colors.length], { at: [tilt * 0.2, h / 2, 0], rot: [0, i, tilt * 0.6] });
  });
  return kit.build();
}

// A rainbow stands on a cloud at each foot, `feet` out either side of its middle, and reaches
// `long` out either side.
const RAINBOW_SPAN = { feet: 8.3, long: 11.5 };
function rainbow() {
  const kit = new Kit();
  [0xff5d73, 0xff9f45, 0xffe156, 0x7be07b, 0x5ec8ff, 0x7a7cff, 0xc77dff].forEach((color, i) => {
    kit.add('glow', torus(11 - i * 0.9, 0.46, Math.PI, 48), color);
  });
  for (const side of [-1, 1]) {
    const x = side * RAINBOW_SPAN.feet;
    [[0, 0, 2.1], [1.7, -0.5, 1.5], [-1.7, -0.5, 1.5]].forEach(([dx, dy, r]) => kit.add('base', sphere(r, 14, 10), WHITE, { at: [x + dx, 1.6 + dy, 0] }));
    smiley(kit, { x, y: 1.3, depth: (dx, y) => Math.sqrt(Math.max(0, 2.1 ** 2 - dx ** 2 - (y - 1.6) ** 2)), size: 1.1 });
  }
  return kit.build();
}

function cloud() {
  const kit = new Kit();
  [[0, 0, 0, 2.4], [2.4, -0.4, 0.4, 1.8], [-2.3, -0.3, -0.2, 1.9], [1, 0.9, -0.5, 1.6], [-1, 0.8, 0.6, 1.5], [3.8, -0.8, -0.3, 1.2], [-3.7, -0.7, 0.3, 1.2]]
    .forEach(([x, y, z, r]) => kit.add('base', sphere(r, 14, 10), WHITE, { at: [x, y, z] }));
  return kit.build();
}

// What grows in Wibblewom and how much of it: everywhere, or only in its `season` or seasons. `radius`, or
// the `colliders` round about it, is what the bell bumps into, up to its `top`, if it has one,
// which may be a `platform` to stand on that far round, a `dome` that falls that far toward its
// edge, and `bouncy`; `altitude` lifts a prop off the ground, copies kept `apart` stand at least
// that far from each other, and nothing else big stands on the ground a prop keeps `clear`.
// `alive` ones bob about and giggle when booped, unless they don't `giggle`; ones that `peal` ring
// like bells when a ring reaches them, instead of singing back; and every `flower` plays a note
// when the bell runs through it. Once a kind of thing is on the map, the map alone says how many
// there are and where.
export const BLOSSOM = [0xffb3d9, 0xffd6ec, 0xfff4fa, 0xc9b3ff];
const LEAFY = [0x7fe0b0, 0x5fcf8a, 0xa8f0c6, 0x9fe37a];
export const FALL = [0xff9f45, 0xff6f4a, 0xffcf5a, 0xe0603a];
const FROSTY = [0xf4f8ff, 0xdfeeff, 0xcfe8f0];
export const PROPS = [
  // Rainbows go first, so nothing big stands under one, and the bell bumps into the clouds at
  // their feet.
  {
    name: 'rainbow', season: ['spring', 'summer'], build: rainbow, count: 14, scale: [0.8, 1.3], sink: 1.2, gap: 6, apart: 32, shadow: false, glow: 1.15, alive: true,
    colliders: [-1, 1].map((side) => ({ x: side * RAINBOW_SPAN.feet, z: 0, r: 2.4 })),
    clear: Array.from({ length: 9 }, (_, i) => ({ x: ((i - 4) / 4) * (RAINBOW_SPAN.long - 2.4), z: 0, r: 2.4 })),
  },
  { name: 'house', build: () => bellHouse(false), count: 22, radius: 2.9, scale: [0.9, 1.15], palette: PASTELS, gap: 4, alive: true, peal: true, occluder: [1.9, 1.45] },
  { name: 'topsy house', build: () => bellHouse(true), count: 12, radius: 2.9, scale: [0.9, 1.1], palette: PASTELS, gap: 4, alive: true, peal: true, occluder: [3.4, 1.45] },
  { name: 'candy lamp', season: 'winter', build: candyLamp, count: 27, radius: 0.3, scale: [1, 1.2], gap: 2, alive: true },
  { name: 'flower lamp', season: 'spring', build: flowerLamp, count: 27, radius: 0.3, scale: [1, 1.2], gap: 2, alive: true },
  { name: 'paper lantern', season: 'summer', build: paperLantern, count: 27, radius: 0.3, scale: [1, 1.2], gap: 2, alive: true },
  { name: 'pumpkin lantern', season: 'autumn', build: pumpkinLantern, count: 27, radius: 0.3, scale: [1, 1.2], gap: 2, alive: true },
  { name: 'cloud', build: cloud, count: 45, scale: [0.8, 1.6], altitude: [20, 32] },

  { name: 'blossom tree', season: 'spring', build: () => bellTree(false), count: 80, radius: 0.6, scale: [0.8, 1.3], palette: BLOSSOM, gap: 1.5, sway: true, alive: true },
  { name: 'topsy blossom tree', season: 'spring', build: () => bellTree(true), count: 28, radius: 0.6, scale: [0.8, 1.2], palette: BLOSSOM, gap: 1.5, sway: true, alive: true },
  { name: 'pebble', season: ['spring', 'summer', 'autumn'], build: pebble, count: 300, radius: 1, top: 0.95, platform: 0.8, scale: [0.6, 1.4], palette: [0xe9dcff, 0xffe0cc, 0xd6f5ff, 0xe8d0b8], gap: 1 },
  { name: 'bellflower', season: 'spring', build: bellflower, count: 22500, scale: [0.8, 1.5], palette: [0x8fa8ff, 0xc9a0ff, 0xff9fd0, 0xffd6e6, 0xfff08a], shadow: false, gap: 0, sway: true, flower: true },
  { name: 'spring grass', season: 'spring', build: () => tuft([0x6fd07a, 0x8fe39a, 0x5cbf68]), count: 25000, scale: [0.8, 1.6], shadow: false, gap: 0, sway: true },

  { name: 'green tree', season: 'summer', build: () => bellTree(false), count: 80, radius: 0.6, scale: [0.9, 1.4], palette: LEAFY, gap: 1.5, sway: true, alive: true },
  { name: 'topsy green tree', season: 'summer', build: () => bellTree(true), count: 28, radius: 0.6, scale: [0.8, 1.2], palette: LEAFY, gap: 1.5, sway: true, alive: true },
  { name: 'sunflower', season: 'summer', build: sunflower, count: 700, radius: 0.15, scale: [0.8, 1.2], palette: [0xffd23f, 0xffc21a, 0xffe46a], gap: 0.6, sway: true, flower: true },
  { name: 'summer flower', season: 'summer', build: bellflower, count: 15000, scale: [0.8, 1.5], palette: [0xff6f91, 0xffe156, 0xff9f45, 0x5ec8ff], shadow: false, gap: 0, sway: true, flower: true },
  { name: 'summer grass', season: 'summer', build: () => tuft([0x5cc85a, 0x7ed957, 0x4fb84f]), count: 30000, scale: [0.9, 1.8], shadow: false, gap: 0, sway: true },

  { name: 'autumn tree', season: 'autumn', build: () => bellTree(false), count: 90, radius: 0.6, scale: [0.8, 1.3], palette: FALL, gap: 1.5, sway: true, alive: true },
  { name: 'topsy autumn tree', season: 'autumn', build: () => bellTree(true), count: 24, radius: 0.6, scale: [0.8, 1.2], palette: FALL, gap: 1.5, sway: true, alive: true },
  { name: 'mushroom', season: 'autumn', build: mushroom, count: 400, radius: 0.45, top: 1.85, platform: 1.3, dome: 0.8, bouncy: true, scale: [0.6, 1.1], palette: [0xff6f91, 0xff9f45, 0xb58cff, 0x5ec8ff], gap: 1, sway: true, alive: true },
  { name: 'pumpkin', season: 'autumn', build: pumpkin, count: 250, radius: 0.7, top: 1.15, platform: 0.5, scale: [0.7, 1.3], palette: [0xff8a2a, 0xff9f45, 0xffb347], gap: 1, alive: true, giggle: false },
  { name: 'fallen leaves', season: 'autumn', build: fallenLeaves, count: 22500, scale: [0.8, 1.5], palette: FALL, shadow: false, gap: 0 },
  { name: 'autumn grass', season: 'autumn', build: () => tuft([0xd9b45a, 0xc99a4a, 0xe8c46a]), count: 20000, scale: [0.8, 1.5], shadow: false, gap: 0, sway: true },

  { name: 'snowy pine', season: 'winter', build: bellPine, count: 140, radius: 0.7, scale: [0.9, 1.4], palette: [0x6fd6a0, 0x9fe3c0, 0x8fd0d8], gap: 1.5, sway: true, alive: true },
  { name: 'snow lump', season: 'winter', build: pebble, count: 200, radius: 1, top: 0.95, platform: 0.8, scale: [0.7, 1.6], palette: FROSTY, gap: 1 },
  { name: 'snowdrop', season: 'winter', build: bellflower, count: 12500, scale: [0.8, 1.3], palette: [0xffffff, 0xf0f4ff, 0xdff0ff], shadow: false, gap: 0, sway: true, flower: true },
  { name: 'frosty grass', season: 'winter', build: () => tuft([0xc8e0e8, 0xd8eaf0, 0xb8d4e0]), count: 10000, scale: [0.6, 1.2], shadow: false, gap: 0, sway: true },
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
    const tier = solid(cylinder(r - 0.2, r, 1.6, 28), toon(color, { see: true }));
    tier.position.y = 0.8 + i * 1.6;
    tower.add(tier);
    const trim = solid(torus(r - 0.1, 0.14, Math.PI * 2, 40), toon(GOLD, { see: true }));
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 1.6 + i * 1.6;
    tower.add(trim);
  });
  // The Great Bell sits mouth-up on top: topsy-turvy since the day it was cast.
  const bigBell = solid(bellGeometry(3.4, 4.6, 40), toon(GOLD, { emissive: 0x332000 }));
  bigBell.rotation.x = Math.PI;
  bigBell.position.y = 8 + 4.6;
  tower.add(bigBell);
  const fountain = new THREE.Mesh(rainbow().glow, layerMaterial('glow', { glow: 1.2 }));
  fountain.position.y = 12.4;
  fountain.scale.setScalar(0.42);
  tower.add(fountain);
  tower.userData.animate = (t) => (fountain.rotation.y = t * 0.4);
  return { object: tower, radius: 4.2, height: 14 };
}
