import * as THREE from 'three';
import { Kit, model } from './props.js';

// Hats for Bellamy to find and wear, two kinds for each season, made to sit on the crown of a
// bell standing at the origin, facing along z.
const sphere = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
const dome = (r) => new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
const ring = (r, tube) => new THREE.TorusGeometry(r, tube, 8, 28);
const flat = [Math.PI / 2, 0, 0];
// A five-pointed star `r` across, facing along z.
function star(r) {
  const shape = new THREE.Shape();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI / 2 + (i / 10) * Math.PI * 2;
    const d = i % 2 ? r * 0.45 : r;
    shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d);
  }
  return new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false });
}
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

function bunnyEars() {
  const kit = new Kit();
  kit.add('base', new THREE.TorusGeometry(0.68, 0.055, 8, 28, Math.PI), 0xff8fb8, { at: [0, 1.3, 0], scale: [1, 0.95, 1] });
  for (const side of [-1, 1]) {
    const tilt = [0, 0, -side * (side > 0 ? 0.32 : 0.16)];
    kit.add('base', new THREE.CapsuleGeometry(0.12, 0.5, 4, 12), 0xfff7fb, { at: [side * 0.24, 2.28, 0], rot: tilt, scale: [1, 1, 0.6] });
    kit.add('base', new THREE.CapsuleGeometry(0.07, 0.4, 4, 10), 0xffb3cf, { at: [side * 0.24, 2.28, 0.045], rot: tilt, scale: [1, 1, 0.4] });
  }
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

function propellerCap() {
  const kit = new Kit();
  [0xff5d73, 0xffe156, 0x5ec8ff, 0x7be07b].forEach((color, i) =>
    kit.add('base', new THREE.SphereGeometry(0.66, 6, 10, (i * Math.PI) / 2, Math.PI / 2, 0, Math.PI / 2), color, { at: [0, 1.6, 0], scale: [1, 0.85, 1] }));
  kit.add('base', ring(0.65, 0.06), 0xffffff, { at: [0, 1.62, 0], rot: flat });
  kit.add('base', new THREE.CylinderGeometry(0.025, 0.025, 0.2, 6), 0xffffff, { at: [0, 2.22, 0] });
  kit.add('base', sphere(0.06, 8, 6), 0xffe156, { at: [0, 2.33, 0] });
  for (const side of [-1, 1]) kit.add('base', sphere(1, 10, 6), side > 0 ? 0xff5d73 : 0x5ec8ff, { at: [side * 0.3, 2.33, 0], rot: [side * 0.35, 0, 0], scale: [0.3, 0.025, 0.08] });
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

// Gold stars all round the wizard hat, so they show from behind too: each `a` round from the front,
// `y` up and `r` across.
const WIZARD_STARS = [
  [0.42, 2.05, 0.09], [-0.5, 2.3, 0.07], [0.21, 2.48, 0.06], [1, 2.34, 0.06], [1.5, 2, 0.08], [2.05, 2.36, 0.07],
  [2.55, 2.04, 0.09], [3.1, 2.34, 0.07], [3.3, 2.52, 0.05], [3.6, 2, 0.08], [4.15, 2.36, 0.06], [4.65, 2.02, 0.08],
];

function wizardHat() {
  const kit = new Kit();
  kit.add('base', new THREE.CylinderGeometry(0.9, 0.9, 0.04, 28), 0x6a4fc8, { at: [0, 1.7, 0] });
  kit.add('base', new THREE.CylinderGeometry(0.3, 0.56, 0.8, 24), 0x6a4fc8, { at: [0, 2.1, 0] });
  kit.add('base', new THREE.ConeGeometry(0.3, 0.6, 20), 0x6a4fc8, { at: [0.1, 2.72, -0.02], rot: [0, 0, -0.4] });
  kit.add('base', new THREE.CylinderGeometry(0.535, 0.56, 0.1, 24), 0xffcf3d, { at: [0, 1.77, 0] });
  // Each star lies on the hat's sloping side, which narrows from 0.56 round at the brim to 0.3 at
  // the top.
  for (const [a, y, r] of WIZARD_STARS) {
    const out = 0.55 - ((y - 1.7) / 0.8) * 0.26;
    kit.add('base', star(r), 0xffe156, { at: [Math.sin(a) * out, y, Math.cos(a) * out], rot: [-0.32, a, 0], order: 'YXZ' });
  }
  kit.add('base', star(0.1), 0xffe156, { at: [0.26, 2.95, -0.04], rot: [0, 0, -0.4] });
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

function topHat() {
  const kit = new Kit();
  kit.add('base', new THREE.CylinderGeometry(0.82, 0.82, 0.05, 28), 0x3a3550, { at: [0, 1.74, 0] });
  kit.add('base', new THREE.CylinderGeometry(0.52, 0.56, 0.75, 28), 0x3a3550, { at: [0, 2.14, 0] });
  kit.add('base', new THREE.CylinderGeometry(0.545, 0.565, 0.14, 28), 0xff5d73, { at: [0, 1.85, 0] });
  for (const side of [-1, 1]) kit.add('base', sphere(1, 8, 6), 0x3fa65a, { at: [0.22 + side * 0.11, 1.9, 0.5], rot: [0, 0, side * 0.5], scale: [0.13, 0.06, 0.03] });
  kit.add('base', sphere(0.05, 8, 6), 0xff3b5c, { at: [0.22, 1.86, 0.54] });
  return kit.build();
}

export const HATS = [
  { kind: 'flower crown', season: 'spring', build: flowerCrown },
  { kind: 'bunny ears', season: 'spring', build: bunnyEars },
  { kind: 'sun hat', season: 'summer', build: sunHat },
  { kind: 'propeller cap', season: 'summer', build: propellerCap },
  { kind: 'acorn cap', season: 'autumn', build: acornCap },
  { kind: 'wizard hat', season: 'autumn', build: wizardHat },
  { kind: 'woolly hat', season: 'winter', build: woollyHat },
  { kind: 'top hat', season: 'winter', build: topHat },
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
  const style = HATS.find((h) => h.kind === kind);
  if (!style) return null;
  const object = model(style.build());
  object.userData.kind = kind;
  return object;
}
