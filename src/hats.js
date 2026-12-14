import * as THREE from 'three';
import { Kit, layerMaterial } from './props.js';

// Hats for Bellamy to find and wear, one kind for each season, made to sit on the crown of a
// bell standing at the origin.
const sphere = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
const dome = (r) => new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
const ring = (r, tube) => new THREE.TorusGeometry(r, tube, 8, 28);
const flat = [Math.PI / 2, 0, 0];
const around = (count, r, y, add) => {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    add([Math.cos(a) * r, y, Math.sin(a) * r], i);
  }
};

function flowerCrown() {
  const kit = new Kit();
  kit.add('base', ring(0.6, 0.05), 0x5fbf6a, { at: [0, 1.64, 0], rot: flat });
  around(7, 0.62, 1.69, (at, i) => {
    kit.add('base', sphere(0.12), [0xff9fd0, 0xc9a0ff, 0x9fd8ff, 0xfff08a][i % 4], { at, scale: [1, 0.6, 1] });
    kit.add('base', sphere(0.05, 6, 4), 0xffd23f, { at: [at[0], at[1] + 0.07, at[2]] });
  });
  return kit.build();
}

function sunHat() {
  const kit = new Kit();
  kit.add('base', new THREE.CylinderGeometry(0.95, 0.95, 0.04, 28), 0xf6d98a, { at: [0, 1.72, 0] });
  kit.add('base', new THREE.CylinderGeometry(0.42, 0.52, 0.34, 24), 0xf6d98a, { at: [0, 1.9, 0] });
  kit.add('base', new THREE.CylinderGeometry(0.53, 0.53, 0.09, 24), 0xff8fb8, { at: [0, 1.79, 0] });
  kit.add('base', sphere(0.1), 0xffffff, { at: [0.42, 1.82, 0.3], scale: [1, 1, 0.5] });
  kit.add('base', sphere(0.045, 6, 4), 0xffd23f, { at: [0.44, 1.83, 0.34] });
  return kit.build();
}

function acornCap() {
  const kit = new Kit();
  kit.add('base', dome(0.68), 0xa8743a, { at: [0, 1.62, 0], scale: [1, 0.7, 1] });
  kit.add('base', ring(0.66, 0.07), 0x8a5a2a, { at: [0, 1.63, 0], rot: flat });
  [[0.6, 1.76], [0.45, 1.92]].forEach(([r, y], k) => around(10, r, y, ([x, , z]) => kit.add('base', sphere(0.06, 5, 4), 0x8a5a2a, { at: [x, y + k * 0.01, z] })));
  kit.add('base', new THREE.CylinderGeometry(0.05, 0.07, 0.24, 6), 0x7a4a24, { at: [0.03, 2.18, 0], rot: [0, 0, -0.25] });
  return kit.build();
}

function woollyHat() {
  const kit = new Kit();
  kit.add('base', dome(0.66), 0xff6f91, { at: [0, 1.6, 0], scale: [1, 0.95, 1] });
  kit.add('base', ring(0.66, 0.11), 0xffffff, { at: [0, 1.66, 0], rot: flat });
  kit.add('base', ring(0.55, 0.035), 0xffffff, { at: [0, 1.95, 0], rot: flat });
  kit.add('base', sphere(0.17, 12, 10), 0xffffff, { at: [0, 2.3, 0] });
  return kit.build();
}

export const HATS = [
  { kind: 'flower crown', season: 'spring', build: flowerCrown },
  { kind: 'sun hat', season: 'summer', build: sunHat },
  { kind: 'acorn cap', season: 'autumn', build: acornCap },
  { kind: 'woolly hat', season: 'winter', build: woollyHat },
];

// Put the hat `next` on the first of `wearers`, who hands the hat it had on to the next, and so on
// down the line until one had no hat to hand on. Returns the hat left over at the end, if any.
export function passDown(wearers, next) {
  let passing = next;
  for (const wearer of wearers) {
    if (!passing) break;
    passing = wearer.wear(passing);
  }
  return passing;
}

// A hat of this `kind` to wear.
export function hat(kind) {
  const group = new THREE.Group();
  for (const [layer, geometry] of Object.entries(HATS.find((h) => h.kind === kind).build())) {
    const mesh = new THREE.Mesh(geometry, layerMaterial(layer));
    mesh.castShadow = true;
    group.add(mesh);
  }
  return group;
}
