import * as THREE from 'three';
import { layout } from './clearing.js';
import { WIND, glow } from './materials.js';
import { BLOSSOM, FALL, GOLD, Kit, PROPS, WHITE, bellGeometry, cylinder, model, smiley, sphere, surfaceZ, torus } from './props.js';
import { flatten, stepFrom, tangentAt } from './sphere.js';
import { WATER_LEVEL, groundAt, heightAt } from './terrain.js';
import { standCopies, standOne } from './world.js';

// Things to find your way by, each in a clearing of its own, the same in every game: a giant tree in
// every season, big enough to be seen from far off, a cluster of something in every season, a
// little village of bell houses round a fountain, a windmill on a hill and a lighthouse by a pond.

const BARK = 0xc98f6b;
const LEAF = 0x5fbf6a;

// A trunk `high` up, `top` round at the top and `foot` round at the foot, with roots and a smile.
export function trunk(kit, top, foot, high) {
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
export function puffs(kit, list, colors) {
  list.forEach(([x, y, z, r], i) => kit.add('base', sphere(r, 18, 12), colors[i % colors.length], { at: [x, y, z] }));
}

// A ring of `count` puffs `size` round, `out` from the middle and `y` up.
export const ring = (count, out, y, size, turn = 0) =>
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

// A giant tree standing in the middle of a clearing, bumped into as far round as its trunk. It
// sways ever so slowly.
const giant = (trunkReach, build) => (world, ground, site) => {
  const { tree, strings = [] } = build();
  const sway = model(tree, { see: true });
  const lights = strings.map((geometry) => new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true })));
  for (const light of lights) sway.add(light);
  world.root.add(ground.put(new THREE.Group().add(sway), 0, 0, -0.3));
  world.colliders.push({ dir: site.dir.clone(), r: trunkReach });
  return (t) => {
    sway.rotation.set(Math.sin(t * 0.4) * 0.008, 0, Math.sin(t * 0.5) * 0.012);
    lights.forEach((light, i) => light.material.color.setScalar(1.1 + 0.8 * Math.sin(t * 2.4 + i * Math.PI)));
  };
};

const prop = (name) => PROPS.find((def) => def.name === name);

// Stand copies of a prop like those all over Wibblewom at `spots` in a clearing, each
// { x, z, yaw, size }, facing along z turned `yaw` round, coloured in turn from its palette.
function standAt(world, ground, def, spots) {
  const room = { add: (c) => world.colliders.push(c) };
  const placed = spots.map(({ x, z, yaw = 0, size = 1 }) => {
    const dir = ground.dirAt(x, z);
    const forward = flatten(ground.dirAt(x + Math.sin(yaw), z + Math.cos(yaw)).sub(dir), dir).normalize();
    return standOne(world, def, room, dir, groundAt(dir).height - (def.sink ?? 0.15) * size, forward, size);
  });
  const colors = def.palette ? spots.map((_, i) => new THREE.Color(def.palette[i % def.palette.length])) : [];
  standCopies(world, def, Object.entries(def.build()), placed, colors);
}

// `count` spots in a ring `out` from the middle, turned `turn` round, all facing in.
const facingIn = (count, out, turn = 0) =>
  Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 + turn;
    const x = Math.cos(a) * out;
    const z = Math.sin(a) * out;
    return { x, z, yaw: Math.atan2(-x, -z) };
  });

// A fairy ring of giant toadstools, with sparkles floating round inside it.
function fairyRing(world, ground) {
  standAt(world, ground, prop('mushroom'), facingIn(10, 7).map((spot, i) => ({ ...spot, size: 2.2 + (i % 3) * 0.25 })));
  const kit = new Kit();
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4;
    const out = 0.8 + (i % 4) * 1.3;
    kit.add('glow', sphere(0.12, 6, 4), i % 2 ? 0xfff3a0 : 0xffc4e1, { at: [Math.cos(a) * out, 0.7 + (i % 5) * 0.45, Math.sin(a) * out] });
  }
  const sparkles = model(kit.build());
  world.root.add(ground.put(new THREE.Group().add(sparkles), 0, 0));
  return (t) => {
    sparkles.rotation.y = t * 0.25;
    sparkles.position.y = Math.sin(t * 0.9) * 0.25;
  };
}

// A standing stone with a sleepy smile.
function standingStone() {
  const kit = new Kit();
  kit.add('tint', new THREE.CapsuleGeometry(1, 2.4, 6, 16), WHITE, { at: [0, 1.9, 0], scale: [1, 1, 0.7] });
  smiley(kit, { y: 2.1, depth: (x) => 0.7 * Math.sqrt(Math.max(0, 1 - x * x)), size: 0.65 });
  return kit.build();
}
const STONE = { build: standingStone, palette: [0xc4b5f5, 0xa8d8f0, 0xf5c4a8, 0xb0e6c8, 0xf5b8d4], radius: 1, alive: true };

// A circle of standing stones round a flat one to hop up on.
function standingStones(world, ground) {
  standAt(world, ground, STONE, facingIn(10, 7).map((spot, i) => ({ ...spot, size: 1 + (i % 3) * 0.15 })));
  standAt(world, ground, prop('pebble'), [{ x: 0, z: 0, size: 1.6 }]);
}

// A candy cane taller than Bellamy, striped in its own colour.
function candyCane() {
  const kit = new Kit();
  for (let i = 0; i < 8; i++) kit.add(i % 2 ? 'base' : 'tint', cylinder(0.28, 0.28, 0.5, 12), WHITE, { at: [0, 0.25 + i * 0.5, 0] });
  for (let k = 0; k < 6; k++) kit.add(k % 2 ? 'base' : 'tint', torus(0.8, 0.28, Math.PI / 6, 6), WHITE, { at: [0.8, 4, 0], rot: [0, 0, (k * Math.PI) / 6] });
  kit.add('tint', cylinder(0.28, 0.28, 0.5, 12), WHITE, { at: [1.6, 3.75, 0] });
  kit.add('tint', sphere(0.28, 12, 6), WHITE, { at: [1.6, 3.5, 0] });
  return kit.build();
}
const CANE = { build: candyCane, palette: [0xff5d73, 0xff8fb8, 0x7be07b, 0x5ec8ff], radius: 0.3, alive: true, giggle: false };

// A grove of candy canes, every which way.
function caneGrove(world, ground) {
  standAt(world, ground, CANE, Array.from({ length: 12 }, (_, i) => {
    const a = i * 2.4;
    const out = 1.6 * Math.sqrt(i + 0.5);
    return { x: Math.cos(a) * out, z: Math.sin(a) * out, yaw: i * 1.7, size: 1.1 + (i % 3) * 0.2 };
  }));
}

// An arch of flowers wide and tall enough to walk under, all in its own colour.
const ARCH_REACH = 2.6;
function flowerArch() {
  const kit = new Kit();
  kit.add('base', torus(ARCH_REACH, 0.2, Math.PI, 28), LEAF);
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * Math.PI;
    const side = i % 2 ? 1 : -1;
    const [x, y] = [Math.cos(a) * ARCH_REACH, Math.sin(a) * ARCH_REACH];
    kit.add('tint', sphere(0.38, 10, 8), WHITE, { at: [x, y, side * 0.12] });
    kit.add('base', sphere(0.14, 8, 6), 0xfff08a, { at: [x, y, side * 0.44] });
    kit.add('base', sphere(1, 6, 4), 0x6fcf7a, { at: [x * 1.12, y * 1.12, -side * 0.1], rot: [0, 0, a], scale: [0.12, 0.3, 0.08] });
  }
  return kit.build();
}
const ARCH = {
  build: flowerArch, palette: [0xff8fb8, 0xffe156, 0xc9a0ff, 0xfff4fa, 0xff9f45], alive: true, giggle: false,
  colliders: [{ x: -ARCH_REACH, z: 0, r: 0.35 }, { x: ARCH_REACH, z: 0, r: 0.35 }],
};

// A winding garden walk under a row of flower arches.
function flowerArches(world, ground) {
  const wind = (z) => Math.sin(z * 0.35) * 1.6;
  standAt(world, ground, ARCH, [-6, -3, 0, 3, 6].map((z) => ({ x: wind(z), z, yaw: Math.atan(0.56 * Math.cos(z * 0.35)), size: 1.25 })));
}

// A fountain: a gold bell, mouth up, spilling water all round into a basin.
const FOUNTAIN = { reach: 2.5, bowl: 3.9, lip: 0.95, spill: 1.9, rim: 0.8, streams: 8, drops: 4, fall: 0.9 };
function fountain(world, ground) {
  const { bowl, lip, rim } = FOUNTAIN;
  const kit = new Kit();
  kit.add('base', cylinder(FOUNTAIN.reach - 0.2, FOUNTAIN.reach, rim, 36), 0xe9dcff, { at: [0, rim / 2, 0] });
  kit.add('base', torus(FOUNTAIN.reach - 0.2, 0.18, Math.PI * 2, 40), WHITE, { at: [0, rim, 0], rot: [Math.PI / 2, 0, 0] });
  kit.add('glow', cylinder(FOUNTAIN.reach - 0.35, FOUNTAIN.reach - 0.35, 0.1, 36), 0x9fe8ff, { at: [0, rim - 0.05, 0] });
  kit.add('base', cylinder(0.3, 0.45, bowl - 0.9 - rim, 14), 0xe9dcff, { at: [0, (bowl - 0.9 + rim) / 2, 0] });
  kit.add('base', bellGeometry(lip, 0.9, 24), GOLD, { at: [0, bowl, 0], rot: [Math.PI, 0, 0] });
  kit.add('glow', cylinder(lip - 0.08, lip - 0.08, 0.08, 24), 0x9fe8ff, { at: [0, bowl - 0.1, 0] });
  const middle = new THREE.Group().add(model(kit.build(), { see: true }));
  world.root.add(ground.put(middle, 0, 0, -0.1));
  world.colliders.push({ dir: ground.dirAt(0, 0), r: FOUNTAIN.reach });
  const drop = new THREE.SphereGeometry(0.12, 8, 6);
  const drops = Array.from({ length: FOUNTAIN.streams * FOUNTAIN.drops }, () => middle.add(new THREE.Mesh(drop, glow(0xbff4ff, { intensity: 1.2 }))).children.at(-1));
  return (t) => drops.forEach((d, i) => {
    const a = (Math.floor(i / FOUNTAIN.drops) / FOUNTAIN.streams) * Math.PI * 2;
    const k = (t / FOUNTAIN.fall + (i % FOUNTAIN.drops) / FOUNTAIN.drops) % 1;
    const out = lip + (FOUNTAIN.spill - lip) * k;
    d.position.set(Math.cos(a) * out, bowl + 1.2 * k - (bowl - rim + 1.2) * k * k, Math.sin(a) * out);
  });
}

// A ring of bell houses all looking in at a fountain on a round square, with lamps between them.
function village(world, ground) {
  world.root.add(ground.decal(new THREE.CircleGeometry(6.5, 48).rotateX(-Math.PI / 2), 0xe9dcff));
  const houses = facingIn(6, 10);
  standAt(world, ground, prop('house'), houses.filter((_, i) => i % 3));
  standAt(world, ground, prop('topsy house'), houses.filter((_, i) => !(i % 3)));
  standAt(world, ground, prop('lamp'), facingIn(6, 7, Math.PI / 6));
  return fountain(world, ground);
}

// A windmill with a pinwheel for sails, which spin faster the harder the wind blows.
const SAILS = [0xff8fb8, 0xffe156, 0x7be07b, 0x5ec8ff];
const MILL = { high: 6, hub: 6.2, front: 1.75 };
function windmill(world, ground) {
  const kit = new Kit();
  kit.add('base', cylinder(1.35, 2, MILL.high, 16), 0xfff1d6, { at: [0, MILL.high / 2, 0] });
  kit.add('base', new THREE.ConeGeometry(1.8, 2.4, 16), 0xff8fb8, { at: [0, MILL.high + 1.2, 0] });
  kit.add('base', torus(1.4, 0.16, Math.PI * 2, 32), WHITE, { at: [0, MILL.high, 0], rot: [Math.PI / 2, 0, 0] });
  kit.add('base', new THREE.CapsuleGeometry(0.5, 0.7, 6, 12), 0x8a4f7d, { at: [0, 1.1, 1.98], scale: [1, 1, 0.4] });
  kit.add('glow', cylinder(0.38, 0.38, 0.12, 16), 0xfff0b0, { at: [0, 4.2, 1.6], rot: [Math.PI / 2 - 0.1, 0, 0] });
  const across = (y) => 2 - (0.65 * y) / MILL.high;
  smiley(kit, { y: 2.6, depth: (x, y) => Math.sqrt(Math.max(0, across(y) ** 2 - x * x)), size: 0.8 });
  const mill = model(kit.build(), { see: true });
  const pinwheel = new Kit();
  SAILS.forEach((color, i) => {
    const a = (i / SAILS.length) * Math.PI * 2;
    const out = 1.7;
    pinwheel.add('base', sphere(1, 14, 8), color, { at: [Math.cos(a) * out, Math.sin(a) * out, 0], rot: [0.5, 0, a + 0.35], order: 'ZYX', scale: [1.9, 0.85, 0.08] });
  });
  pinwheel.add('base', sphere(0.4, 12, 8), GOLD);
  const sails = model(pinwheel.build());
  sails.position.set(0, MILL.hub, MILL.front);
  mill.add(sails);
  world.root.add(ground.put(new THREE.Group().add(mill), 0, 0, -0.2));
  world.colliders.push({ dir: ground.dirAt(0, 0), r: 2 });
  return (t, dt) => (sails.rotation.z -= dt * (0.5 + WIND.strength.value * 4));
}

// A lighthouse striped red and white, with a bell for a roof, sweeping its light round and round.
const LIGHTHOUSE = { bands: 5, band: 1.8, foot: 1.7, top: 1.1, lamp: 9.9 };
function lighthouse(world, ground) {
  const { bands, band, foot, top, lamp } = LIGHTHOUSE;
  const across = (y) => foot + ((top - foot) * y) / (bands * band);
  const kit = new Kit();
  kit.add('base', cylinder(foot + 0.5, foot + 0.7, 0.6, 24), 0xe9dcff, { at: [0, 0.3, 0] });
  for (let i = 0; i < bands; i++) {
    kit.add('base', cylinder(across((i + 1) * band), across(i * band), band, 24), i % 2 ? WHITE : 0xff5d73, { at: [0, (i + 0.5) * band, 0] });
  }
  kit.add('base', new THREE.CapsuleGeometry(0.45, 0.6, 6, 12), 0x8a4f7d, { at: [0, 1.1, across(1.1) - 0.05], scale: [1, 1, 0.4] });
  smiley(kit, { y: 3, depth: (x, y) => Math.sqrt(Math.max(0, across(y) ** 2 - x * x)), size: 0.75 });
  kit.add('base', cylinder(top + 0.5, top + 0.3, 0.3, 24), WHITE, { at: [0, lamp - 0.85, 0] });
  kit.add('base', torus(top + 0.45, 0.07, Math.PI * 2, 32), 0xff5d73, { at: [0, lamp - 0.2, 0], rot: [Math.PI / 2, 0, 0] });
  kit.add('glow', cylinder(top - 0.2, top - 0.2, 1.3, 16), 0xfff6c0, { at: [0, lamp, 0] });
  kit.add('base', bellGeometry(top + 0.15, 1.5, 24), GOLD, { at: [0, lamp + 0.6, 0] });
  kit.add('base', torus(0.25, 0.08), GOLD, { at: [0, lamp + 2.25, 0] });
  const tower = model(kit.build(), { see: true });
  // The light: a long soft cone out from the lamp, turning slowly.
  const cone = new THREE.ConeGeometry(1.6, 14, 20, 1, true).translate(0, -7, 0).rotateZ(Math.PI / 2);
  const beam = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({
    color: 0xfff6c0, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  }));
  beam.position.y = lamp;
  tower.add(beam);
  world.root.add(ground.put(new THREE.Group().add(tower), 0, 0, -0.2));
  world.colliders.push({ dir: ground.dirAt(0, 0), r: foot + 0.6 });
  return (t) => (beam.rotation.y = t * 0.8);
}

// How much of the ground round `dir`, from just outside a clearing `r` round to twice as far, is
// under water, from 0 to 1.
function wetAround(dir, r) {
  let wet = 0;
  for (let k = 0; k < 24; k++) {
    for (let ring = 1; ring <= 4; ring++) {
      if (heightAt(stepFrom(dir, tangentAt(dir, (k / 24) * Math.PI * 2), r * (1 + ring / 4) + 1)) < WATER_LEVEL) wet++;
    }
  }
  return wet / 96;
}

// A landmark known by its `name`, in `season`, a clearing `r` round with nothing growing in it out
// to `bare`, where `build(world, ground, site)` stands everything there and returns how it moves,
// if it does. It may `rate` the spots it could go, as a clearing does.
const landmark = (name, season, r, bare, build, rate) => ({
  name,
  season,
  r,
  bare: (d) => d < bare,
  rate,
  create(world, site) {
    const move = build(world, layout(site), site);
    return { update: (t, dt) => move?.(t, dt) };
  },
});

export const LANDMARKS = [
  landmark('blossom_tree', 'spring', 8, 2.1, giant(1.6, () => ({ tree: bigBlossom() }))),
  landmark('sunflower', 'summer', 4.5, 1.1, giant(0.6, () => ({ tree: bigSunflower() }))),
  landmark('oak', 'autumn', 9, 2.5, giant(2, () => ({ tree: bigOak() }))),
  landmark('pine', 'winter', 7, 1.5, giant(1, bigPine)),
  landmark('fairy_ring', 'autumn', 10.5, 6, fairyRing),
  landmark('standing_stones', 'summer', 9, 6, standingStones),
  landmark('candy_canes', 'winter', 8, 0, caneGrove),
  landmark('flower_arches', 'spring', 9, 0, flowerArches),
  landmark('village', 'winter', 13.5, 6.7, village),
  // Up on a hill: the higher the better, so long as the top's flat enough.
  landmark('windmill', 'spring', 4.5, 2.5, windmill, (dir, bumps) => bumps - 1.5 * heightAt(dir)),
  // Right by a pond, the bigger the better.
  landmark('lighthouse', 'summer', 4, 2.6, lighthouse, (dir, bumps) => bumps - 4 * wetAround(dir, 4)),
];
