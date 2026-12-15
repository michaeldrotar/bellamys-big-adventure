import * as THREE from 'three';
import { layout } from './clearing.js';
import { BLOSSOM, FALL, GOLD, Kit, WHITE, bellGeometry, cylinder, model, smiley, sphere, surfaceZ, torus } from './props.js';

// Things to find your way by, each in a clearing of its own, the same in every game: a giant tree in
// every season, big enough to be seen from far off.

const BARK = 0xc98f6b;
const LEAF = 0x5fbf6a;

// A trunk `high` up, `top` round at the top and `foot` round at the foot, with roots and a smile.
function trunk(kit, top, foot, high) {
  kit.add('base', cylinder(top, foot, high, 14), BARK, { at: [0, high / 2, 0] });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    kit.add('base', sphere(1, 10, 6), BARK, { at: [Math.cos(a) * foot, 0.15, Math.sin(a) * foot], rot: [0, -a, 0], scale: [foot * 0.8, 0.55, 0.5] });
  }
  const across = (y) => foot + ((top - foot) * y) / high;
  smiley(kit, { y: 2.4, depth: (x, y) => Math.sqrt(Math.max(0, across(y) ** 2 - x * x)), size: foot * 0.75 });
}

// Limbs `long` from up the trunk at `from`, leaning out `lean` from upright, `count` of them round.
function limbs(kit, count, from, long, lean, thick) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + 0.5;
    const out = Math.sin(lean) * (long / 2);
    kit.add('base', cylinder(thick * 0.6, thick, long, 8), BARK, {
      at: [Math.cos(a) * out, from + Math.cos(lean) * (long / 2), -Math.sin(a) * out], rot: [0, a, -lean], order: 'YXZ',
    });
  }
}

// Soft round puffs of leaves or blossom: [x, y, z, size], coloured in turn from `colors`.
function puffs(kit, list, colors) {
  list.forEach(([x, y, z, r], i) => kit.add('base', sphere(r, 18, 12), colors[i % colors.length], { at: [x, y, z] }));
}

// A ring of `count` puffs `size` round, `out` from the middle and `y` up.
const ring = (count, out, y, size, turn = 0) =>
  Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 + turn;
    return [Math.cos(a) * out, y, Math.sin(a) * out, size];
  });

// A huge blossom tree with golden bells hanging under it.
function bigBlossom() {
  const kit = new Kit();
  trunk(kit, 1, 1.6, 9);
  limbs(kit, 3, 7, 4.5, 0.75, 0.55);
  puffs(kit, [[0, 12.6, 0, 4.2], ...ring(5, 3.6, 10.9, 3.2), ...ring(3, 2.4, 14, 2.6, 1)], BLOSSOM);
  ring(6, 4.6, 7.4, 0, 0.4).forEach(([x, y, z]) => {
    kit.add('base', cylinder(0.03, 0.03, 1.2, 4), WHITE, { at: [x, y + 0.9, z] });
    kit.add('base', bellGeometry(0.42, 0.62, 16), GOLD, { at: [x, y - 0.3, z] });
  });
  return kit.build();
}

// A sunflower taller than a house, smiling down.
function bigSunflower() {
  const kit = new Kit();
  kit.add('base', cylinder(0.32, 0.5, 12.6, 10), LEAF, { at: [0, 6.3, 0] });
  [[4.5, 0], [8, Math.PI / 2]].forEach(([y, a]) => {
    for (const side of [-1, 1]) {
      kit.add('base', sphere(1, 12, 6), 0x6fcf7a, { at: [side * 1.9 * Math.cos(a), y, -side * 1.9 * Math.sin(a)], rot: [0, a, side * 0.45], order: 'YXZ', scale: [2.2, 0.18, 1] });
    }
  });
  const face = 13;
  kit.add('base', cylinder(1.7, 1.7, 0.4, 24), LEAF, { at: [0, face, 0.35], rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    for (const [out, z, color, turn] of [[2.7, 0.5, 0xffb31a, Math.PI / 16], [2.5, 0.65, 0xffd23f, 0]]) {
      kit.add('base', sphere(1, 10, 6), color, { at: [Math.cos(a + turn) * out, face + Math.sin(a + turn) * out, z], rot: [0, 0, a + turn], scale: [1.4, 0.55, 0.16] });
    }
  }
  kit.add('base', cylinder(1.9, 1.9, 0.5, 28), 0xc0813a, { at: [0, face, 0.75], rot: [Math.PI / 2, 0, 0] });
  smiley(kit, { y: face - 0.45, depth: () => 1, size: 1.5 });
  return kit.build();
}

// A great broad oak in every colour of autumn.
function bigOak() {
  const kit = new Kit();
  trunk(kit, 1.3, 2, 7.5);
  limbs(kit, 4, 6, 5, 0.9, 0.7);
  puffs(kit, [[0, 11.6, 0, 4.8], ...ring(7, 5, 9.8, 3.3), ...ring(4, 2.8, 13.4, 3, 0.4)], FALL);
  return kit.build();
}

// A tall snowy pine, with a star on top and fairy lights strung round it: two strings that take
// turns to twinkle.
const LIGHTS = [0xff5d73, 0xffe156, 0x5ec8ff, 0x7be07b, 0xc77dff];
const TIERS = [[6, 4.2, 3.6], [5, 3.9, 6.4], [4, 3.6, 9], [3, 3.2, 11.4], [2, 2.8, 13.5], [1.1, 2.2, 15.4]];
function bigPine() {
  const kit = new Kit();
  kit.add('base', cylinder(0.6, 0.9, 5, 10), BARK, { at: [0, 2.5, 0] });
  for (const [r, h, y] of TIERS) {
    kit.add('base', bellGeometry(r, h, 32), 0x5fc49a, { at: [0, y, 0] });
    kit.add('base', torus(r * 0.97, 0.24, Math.PI * 2, 40), WHITE, { at: [0, y + 0.06, 0], rot: [Math.PI / 2, 0, 0] });
    kit.add('base', sphere(r * 0.62, 18, 10), WHITE, { at: [0, y + h * 0.78, 0], scale: [1, 0.45, 1] });
  }
  kit.add('glow', new THREE.OctahedronGeometry(1), 0xfff3a0, { at: [0, 18, 0], scale: [1, 1.3, 0.6] });
  smiley(kit, { y: 4.8, depth: (x, y) => surfaceZ((y - 3.6) / 4.2, 6, x), size: 1.8 });
  const strings = [new Kit(), new Kit()];
  TIERS.forEach(([r, h, y], tier) => {
    const count = Math.round(r * 3);
    for (let i = 0; i < count; i++) {
      const a = ((i + tier * 0.5) / count) * Math.PI * 2;
      const out = r * 1.02;
      strings[i % 2].add('glow', sphere(0.2, 8, 6), LIGHTS[(i + tier) % LIGHTS.length], { at: [Math.cos(a) * out, y + 0.35, Math.sin(a) * out] });
    }
  });
  return { tree: kit.build(), strings: strings.map((s) => s.build().glow) };
}

// A landmark in `season` a clearing `r` round, with a giant tree standing in the middle, bumped
// into as far round as its trunk. It sways ever so slowly.
function giant(season, r, trunkReach, build) {
  return {
    season,
    r,
    bare: (d) => d < trunkReach + 0.5,
    create(world, site) {
      const ground = layout(site);
      const { tree, strings = [] } = build();
      const sway = model(tree, { see: true });
      const lights = strings.map((geometry) => new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true })));
      for (const light of lights) sway.add(light);
      world.root.add(ground.put(new THREE.Group().add(sway), 0, 0, -0.3));
      world.colliders.push({ dir: site.dir.clone(), r: trunkReach });
      return {
        update(t) {
          sway.rotation.set(Math.sin(t * 0.4) * 0.008, 0, Math.sin(t * 0.5) * 0.012);
          lights.forEach((light, i) => light.material.color.setScalar(1.1 + 0.8 * Math.sin(t * 2.4 + i * Math.PI)));
        },
      };
    },
  };
}

export const LANDMARKS = [
  giant('spring', 8, 1.6, () => ({ tree: bigBlossom() })),
  giant('summer', 4.5, 0.6, () => ({ tree: bigSunflower() })),
  giant('autumn', 9, 2, () => ({ tree: bigOak() })),
  giant('winter', 7, 1, bigPine),
];
