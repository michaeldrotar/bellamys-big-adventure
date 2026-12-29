import * as THREE from 'three';
import { createBook } from './book.js';
import { layout } from './clearing.js';
import { WIND, glow } from './materials.js';
import { BLOSSOM, FALL, GOLD, Kit, PROPS, WHITE, bellGeometry, cylinder, grimace, model, smiley, sphere, surfaceZ, torus, wobble } from './props.js';
import { flatten, stepFrom, tangentAt } from './sphere.js';
import { WATER_LEVEL, groundAt, heightAt } from './terrain.js';
import { standCopies, standOne } from './world.js';

// Things to find your way by, each in a clearing of its own, the same in every game: a giant tree in
// every season, big enough to be seen from far off, a cluster of something in every season, a
// little village of bell houses round a fountain, a windmill on a hill and a lighthouse by a pond.
// Ring near one and it answers. Whatever happens is told to `on(what, at, kind)`, as in the games.

// When a ring last reached a landmark, long ago to start with.
const NEVER = -100;

const BARK = 0xc98f6b;
const LEAF = 0x5fbf6a;

// Where the face goes on a trunk `top` round at the top, `foot` round at the foot and `high` up.
const trunkFace = (top, foot, high) => ({
  y: 2.4, size: foot * 0.75, depth: (x, y) => Math.sqrt(Math.max(0, (foot + ((top - foot) * y) / high) ** 2 - x * x)),
});

// A trunk `high` up, `top` round at the top and `foot` round at the foot, with roots and a `face`,
// a smile unless it's given another, or none.
export function trunk(kit, top, foot, high, face = smiley) {
  kit.add('base', cylinder(top, foot, high, 14), BARK, { at: [0, high / 2, 0] });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    kit.add('base', sphere(1, 10, 6), BARK, { at: [Math.cos(a) * foot, 0.15, Math.sin(a) * foot], rot: [0, -a, 0], scale: [foot * 0.8, 0.55, 0.5] });
  }
  face?.(kit, trunkFace(top, foot, high));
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

// A huge blossom tree with golden bells hanging under it, each on a string from its top.
function bigBlossom() {
  const kit = new Kit();
  trunk(kit, 1, 1.6, 9);
  limbs(kit, 3, 7, 4.5, 0.75, 0.55);
  puffs(kit, [[0, 12.6, 0, 4.2], ...ring(5, 3.6, 10.9, 3.2), ...ring(3, 2.4, 14, 2.6, 1)], BLOSSOM);
  const bell = new Kit();
  bell.add('base', cylinder(0.03, 0.03, 1.2, 4), WHITE, { at: [0, -0.6, 0] });
  bell.add('base', bellGeometry(0.42, 0.62, 16), GOLD, { at: [0, -1.8, 0] });
  const layers = bell.build();
  return { tree: kit.build(), bells: ring(6, 4.6, 8.9, 0, 0.4).map(([x, y, z]) => ({ at: [x, y, z], layers })) };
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

// A great broad oak in every colour of autumn, its trunk `top` round at the top, `foot` round at
// the foot and `high` up, with a face that can be `calm` or `cross`.
const OAK = { top: 1.3, foot: 2, high: 7.5 };
function bigOak() {
  const kit = new Kit();
  trunk(kit, OAK.top, OAK.foot, OAK.high, null);
  limbs(kit, 4, 6, 5, 0.9, 0.7);
  puffs(kit, [[0, 11.6, 0, 4.8], ...ring(7, 5, 9.8, 3.3), ...ring(4, 2.8, 13.4, 3, 0.4)], FALL);
  const [calm, cross] = [smiley, grimace].map((draw) => {
    const face = new Kit();
    draw(face, trunkFace(OAK.top, OAK.foot, OAK.high));
    return face.build();
  });
  return { tree: kit.build(), calm, cross };
}

// An acorn `r` round, standing on its middle.
export function acorn(r = ACORN.r) {
  const kit = new Kit();
  kit.add('base', sphere(r, 12, 10), 0xd99b52, { scale: [1, 1.2, 1] });
  kit.add('base', new THREE.SphereGeometry(r * 1.1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0x8a5a3a, { at: [0, r * 0.35, 0], scale: [1, 0.8, 1] });
  kit.add('base', cylinder(0.04, 0.05, 0.18, 5), 0x6b4226, { at: [0, r * 1.3, 0] });
  return model(kit.build());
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

// A giant `tree` standing in the middle of a clearing, bumped into as far round as its trunk,
// `trunkReach`. Returns it, to sway.
function plant(world, ground, site, tree, trunkReach) {
  const sway = model(tree, { see: true });
  world.root.add(ground.put(new THREE.Group().add(sway), 0, 0, -0.3));
  world.colliders.push({ dir: site.dir.clone(), r: trunkReach });
  return sway;
}

// A giant tree sways ever so slowly at `t`, and turns further by `x`, `y` and `z` as it shakes.
const swayAt = (tree, t, x = 0, y = 0, z = 0) => tree.rotation.set(Math.sin(t * 0.4) * 0.008 + x, y, Math.sin(t * 0.5) * 0.012 + z);

// A tune to answer a ring with: its `notes`, `gap` seconds apart, with a rest for a 0, and `gain`
// loud.
const tune = (notes, gap = 0.15, gain = 0.2) => ({ notes, gap, gain });

// A giant tree that dances, when a ring reaches it, hops up `high` and twirls round, all in `time`
// seconds, before it sings, so its tune isn't lost under the ring.
const DANCE = { time: 0.9, high: 1.5 };

// A giant tree in the middle of a clearing. When a ring reaches it, it shakes for joy and sings
// back its `answer`, a tune, any bells hanging under it swing, and its fairy lights, if it has any,
// all light up at once. If it `dances`, it dances first.
const giant = (trunkReach, build, answer, dances) => (world, ground, site) => {
  const { tree, strings = [], bells = [] } = build();
  const sway = plant(world, ground, site, tree, trunkReach);
  const lights = strings.map((geometry) => new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true })));
  const swings = bells.map(({ at, layers }) => {
    const swing = model(layers, { see: true });
    swing.position.set(...at);
    return swing;
  });
  for (const part of [...lights, ...swings]) sway.add(part);
  let [rang, sang] = [NEVER, NEVER];
  return {
    move(t, dt, bell, on) {
      const dance = dances ? THREE.MathUtils.clamp((t - rang) / DANCE.time, 0, 1) : 1;
      if (sang < rang && dance === 1) {
        sang = t;
        on('answer', ground.spot(0, 0, 10), answer);
      }
      const since = t - sang;
      const shake = Math.max(0, 1 - since / 1.2) * 0.02;
      sway.position.y = 4 * DANCE.high * dance * (1 - dance);
      swayAt(sway, t, Math.sin(t * 31) * shake, THREE.MathUtils.smootherstep(dance, 0, 1) * Math.PI * 2, Math.sin(t * 27) * shake);
      const swing = Math.exp(-since * 0.8) * 0.5;
      swings.forEach((bell, i) => bell.rotation.set(Math.sin(since * 5 + i) * swing, 0, Math.cos(since * 4 + i * 2) * swing));
      const flash = Math.exp(-since * 1.2);
      lights.forEach((light, i) => light.material.color.setScalar(1.1 + 0.8 * Math.sin(t * 2.4 + i * Math.PI) * (1 - flash) + 2.4 * flash));
    },
    ring(t) {
      rang = t;
    },
  };
};

// The oak is grumpy when a ring wakes it: it screws up its face for `cross` seconds, and in the
// middle of that, from `shake[0]` to `shake[1]`, shakes itself all over, grumbling, twisting
// `twist` either way and rocking `rock`. Down drop a few acorns.
const GRUMPY = { cross: 1.6, shake: [0.25, 1.45], twist: 0.12, rock: 0.03 };
// Acorns `r` round, a few of the `most` up in the oak, between `drops[0]` and `drops[1]` of them,
// drop as it shakes, from `high` up among its leaves `from` out from its middle, `fall`ing as fast
// as apples. They bounce back up `bounce` as fast as they land, roll on `kick` times as fast as
// Bellamy kicks them, at least `least`, slowing by `roll`, and are gone `stay` seconds after they
// drop.
const ACORN = { r: 0.42, most: 8, drops: [2, 4], high: 7.5, from: [2.4, 4.6], fall: 22, bounce: 0.4, kick: 1.2, least: 3, roll: 2.5, stay: 40 };
function grumpyOak(world, ground, site) {
  const { tree, calm, cross } = bigOak();
  const sway = plant(world, ground, site, tree, OAK.foot);
  const [smile, scowl] = [calm, cross].map((layers) => model(layers, { see: true }));
  sway.add(smile, scowl);
  const acorns = Array.from({ length: ACORN.most }, () => {
    const mesh = new THREE.Group().add(acorn(ACORN.r));
    mesh.visible = false;
    world.root.add(mesh);
    return { mesh, up: true, at: Infinity, x: 0, z: 0, lift: 0, vx: 0, vz: 0, vy: 0, yaw: 0, landed: false, kicked: -Infinity };
  });
  const foot = new THREE.Vector2();
  const away = new THREE.Vector2();
  let rang = NEVER;

  // An acorn falls, bounces and rolls to a stop, rolls off again when it's kicked by a `kick`, if
  // there is one, from the bell's `foot`, bounces off the trunk, and in the end shrinks away.
  function roll(a, t, dt, kick, on) {
    const age = t - a.at;
    a.mesh.visible = !a.up && age >= 0;
    if (!a.mesh.visible) return;
    if (age > ACORN.stay) {
      Object.assign(a, { up: true, at: Infinity });
      return;
    }
    away.set(a.x - foot.x, a.z - foot.y);
    if (kick && a.lift < ACORN.r + 0.5 && t - a.kicked > 0.3 && away.length() < kick.reach) {
      away.normalize().multiplyScalar(kick.speed);
      Object.assign(a, { vx: away.x, vz: away.y, vy: 3, kicked: t });
      on('kick', ground.spot(a.x, a.z, a.lift));
    }
    a.vy -= ACORN.fall * dt;
    a.lift += a.vy * dt;
    if (a.lift <= ACORN.r) {
      a.lift = ACORN.r;
      if (!a.landed) on('thud', ground.spot(a.x, a.z, a.lift));
      a.landed = true;
      a.vy = a.vy < -3 ? -a.vy * ACORN.bounce : 0;
      const slow = Math.exp(-ACORN.roll * dt);
      a.vx *= slow;
      a.vz *= slow;
    }
    a.x += a.vx * dt;
    a.z += a.vz * dt;
    const out = Math.hypot(a.x, a.z);
    const wall = OAK.foot + ACORN.r;
    if (out < wall) {
      const [nx, nz] = [a.x / out, a.z / out];
      const into = Math.min(0, a.vx * nx + a.vz * nz);
      Object.assign(a, { x: nx * wall, z: nz * wall, vx: a.vx - 2 * into * nx, vz: a.vz - 2 * into * nz });
    }
    const speed = Math.hypot(a.vx, a.vz);
    if (speed > 0.05) a.yaw = Math.atan2(a.vx, a.vz);
    a.mesh.children[0].rotation.x += (speed * dt) / ACORN.r;
    ground.put(a.mesh, a.x, a.z, a.lift, a.yaw);
    a.mesh.scale.setScalar(Math.min(1, ACORN.stay - age));
  }

  return {
    move(t, dt, bell, on) {
      const since = t - rang;
      const [from, to] = GRUMPY.shake;
      const wag = Math.sin(since * Math.PI * 7) * THREE.MathUtils.smoothstep(since, from, from + 0.15) * (1 - THREE.MathUtils.smoothstep(since, to - 0.2, to));
      swayAt(sway, t, 0, wag * GRUMPY.twist, wag * GRUMPY.rock);
      scowl.visible = since < GRUMPY.cross;
      smile.visible = !scowl.visible;
      // The bell kicks any acorn it walks into, but not from up in the air.
      const kick = bell.height < groundAt(bell.dir).height + 0.6 && { reach: bell.radius + ACORN.r, speed: ACORN.kick * Math.max(bell.vel.length(), ACORN.least) };
      if (kick) ground.xz(bell.dir, foot);
      for (const a of acorns) roll(a, t, dt, kick, on);
    },
    ring(t, dir, on) {
      rang = t;
      on('grumble', ground.spot(0, 0, OAK.high));
      const drops = ACORN.drops[0] + Math.floor(Math.random() * (ACORN.drops[1] - ACORN.drops[0] + 1));
      acorns.filter((a) => a.up).slice(0, drops).forEach((a) => {
        const angle = Math.random() * Math.PI * 2;
        const out = THREE.MathUtils.lerp(...ACORN.from, Math.random());
        Object.assign(a, {
          up: false, at: t + THREE.MathUtils.lerp(...GRUMPY.shake, Math.random()), x: Math.cos(angle) * out, z: Math.sin(angle) * out, lift: ACORN.high,
          vx: 0, vz: 0, vy: 0, landed: false,
        });
      });
    },
  };
}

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

// A fairy ring of giant toadstools, far enough apart to walk between, with little ones inside to
// bounce up onto their tops from, and sparkles floating round in the middle.
function fairyRing(world, ground) {
  standAt(world, ground, prop('mushroom'), [
    ...facingIn(8, 7.5).map((spot, i) => ({ ...spot, size: 2.2 + (i % 3) * 0.25 })),
    ...facingIn(4, 4).map((spot) => ({ ...spot, size: 0.8 })),
  ]);
  const kit = new Kit();
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4;
    const out = 0.6 + (i % 4) * 0.8;
    kit.add('glow', sphere(0.12, 6, 4), i % 2 ? 0xfff3a0 : 0xffc4e1, { at: [Math.cos(a) * out, 0.7 + (i % 5) * 0.45, Math.sin(a) * out] });
  }
  const sparkles = model(kit.build());
  world.root.add(ground.put(new THREE.Group().add(sparkles), 0, 0));
  return {
    move(t) {
      sparkles.rotation.y = t * 0.25;
      sparkles.position.y = Math.sin(t * 0.9) * 0.25;
    },
  };
}

// A standing stone with a sleepy smile.
export function standingStone() {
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
export function candyCane() {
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
export function flowerArch() {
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

// A fountain: a gold bell, mouth up, spilling water all round into a basin. Each of its `streams`
// throws a drop up `spout` fast every `every` seconds, no more than `most` at once, and each flies
// on as it was thrown, falling at `gravity` and landing `spill` out. When a ring reaches it, the
// water shoots up `high` above the bell, faster and faster for `rise` seconds, with `more` times as
// many drops, then slower again from `hold` till `fade`. So it climbs bit by bit, and comes back
// down on itself.
const FOUNTAIN = { reach: 2.5, bowl: 3.9, lip: 0.95, spill: 1.9, rim: 0.8, streams: 8, every: 0.225, spout: 1.33, gravity: 10.6, most: 320 };
const SPURT = { high: 6, rise: 0.6, hold: 2, fade: 3.5, more: 3 };
const SPLASHY = tune([783.99, 1046.5, 1318.51, 1567.98]);
function fountain(world, ground) {
  const { bowl, lip, spill, rim, streams, every, spout, gravity, most } = FOUNTAIN;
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
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 8, 6), glow(0xbff4ff, { intensity: 1.2 }), most);
  drops.frustumCulled = false;
  drops.count = 0;
  middle.add(drops);
  // Every drop in the air: when it was thrown, how fast, how long till it lands, and which way.
  const flying = [];
  const flight = (speed) => (speed + Math.sqrt(speed ** 2 + 2 * gravity * (bowl - rim))) / gravity;
  const place = new THREE.Matrix4();
  let due = 0;
  let rang = NEVER;
  return {
    move(t, dt) {
      const since = t - rang;
      const spurt = THREE.MathUtils.smoothstep(since, 0, SPURT.rise) * (1 - THREE.MathUtils.smoothstep(since, SPURT.hold, SPURT.fade));
      const speed = THREE.MathUtils.lerp(spout, Math.sqrt(2 * gravity * SPURT.high), spurt);
      for (due += (dt / every) * (1 + (SPURT.more - 1) * spurt); due >= 1; due--) {
        for (let k = 0; k < streams && flying.length < most; k++) flying.push({ from: t, speed, time: flight(speed), a: (k / streams) * Math.PI * 2 });
      }
      let n = 0;
      for (const d of flying) {
        const s = t - d.from;
        if (s >= d.time) continue;
        const out = lip + ((spill - lip) * s) / d.time;
        drops.setMatrixAt(n, place.makeTranslation(Math.cos(d.a) * out, bowl + d.speed * s - (gravity / 2) * s * s, Math.sin(d.a) * out));
        flying[n++] = d;
      }
      flying.length = n;
      drops.count = n;
      drops.instanceMatrix.needsUpdate = true;
    },
    ring(t, dir, on) {
      rang = t;
      on('spurt', ground.spot(0, 0, bowl + 2), SPLASHY);
    },
  };
}

// A ring of bell houses all looking in at a fountain on a round square, with lamps between them.
// When a ring reaches the village, every house rings in turn.
function village(world, ground, site) {
  world.root.add(ground.decal(new THREE.CircleGeometry(6.5, 48).rotateX(-Math.PI / 2), 0xe9dcff));
  const houses = facingIn(6, 10);
  standAt(world, ground, prop('house'), houses.filter((_, i) => i % 3));
  standAt(world, ground, prop('topsy house'), houses.filter((_, i) => !(i % 3)));
  standAt(world, ground, prop('candy lamp'), facingIn(6, 7, Math.PI / 6));
  const water = fountain(world, ground);
  return {
    move: water.move,
    ring(t, dir, on) {
      water.ring(t, dir, on);
      world.peal.ring(t, dir, on, site.dir, site.r);
    },
  };
}

// A windmill with a pinwheel for sails, which spin faster the harder the wind blows, and whirl
// round `whirl` times faster for a while when a ring reaches it, to a tune running up.
const SAILS = [0xff8fb8, 0xffe156, 0x7be07b, 0x5ec8ff];
const MILL = { high: 6, hub: 6.2, front: 1.75, whirl: 12 };
const WHIRL = tune([523.25, 659.25, 783.99, 1046.5, 1318.51]);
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
  let rang = NEVER;
  return {
    move: (t, dt) => (sails.rotation.z -= dt * (0.5 + WIND.strength.value * 4 + MILL.whirl * Math.exp(-(t - rang) * 0.7))),
    ring(t, dir, on) {
      rang = t;
      on('answer', ground.spot(0, MILL.front, MILL.hub), WHIRL);
    },
  };
}

// A lighthouse striped red and white, with a bell for a roof, sweeping its light round and round.
// When a ring reaches it, it rings its roof back, wobbling, and its light flashes bright and sweeps
// round fast for a while.
const LIGHTHOUSE = { bands: 5, band: 1.8, foot: 1.7, top: 1.1, lamp: 9.9 };
const FOGHORN = tune([392, 523.25, 392, 523.25]);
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
  let rang = NEVER;
  return {
    move(t, dt) {
      const flash = Math.exp(-(t - rang) * 1.2);
      beam.rotation.y += dt * (0.8 + 8 * flash);
      beam.material.opacity = 0.22 + 0.5 * flash;
      const squash = wobble(t - rang, 0.8, 0.06);
      tower.scale.set(1 + squash, 1 - squash, 1 + squash);
    },
    ring(t, dir, on) {
      rang = t;
      on('answer', ground.spot(0, 0, lamp + 1.5), FOGHORN);
    },
  };
}

// A giant pop-up book lying open on a tree stump, tipped up to look at, its paper friends moving
// about, looking out toward the Jingle Tower. When a ring reaches it, they all hop. It's the world's
// `book`, on its `stand`, for Bellamy to read.
const BOOK = { size: 2.9, high: 1.1, tip: 0.3, reach: 3.3 };
const STORY = tune([523.25, 659.25, 587.33, 783.99]);
function popupBook(world, ground) {
  const kit = new Kit();
  kit.add('base', cylinder(1.7, 2, BOOK.high, 24), BARK, { at: [0, BOOK.high / 2 - 0.65, 0] });
  kit.add('base', cylinder(3.1, 2.8, 0.2, 36), 0xff8fb8, { at: [0, BOOK.high - 0.12, 0], rot: [BOOK.tip, 0, 0] });
  for (const [x, z, size] of [[-2.9, 1.1, 0.5], [2.95, 0.9, 0.55], [-2.5, 1.8, 0.32], [2.5, 1.75, 0.38]]) {
    kit.add('base', cylinder(size * 0.35, size * 0.45, size, 10), WHITE, { at: [x, size / 2, z] });
    kit.add('base', sphere(size * 0.8, 14, 8), 0xffe156, { at: [x, size, z], scale: [1, 0.6, 1] });
  }
  const stand = new THREE.Group();
  stand.position.y = BOOK.high + 0.02;
  stand.rotation.x = BOOK.tip;
  stand.scale.setScalar(BOOK.size);
  const book = createBook();
  stand.add(book.object);
  world.root.add(ground.put(new THREE.Group().add(model(kit.build()), stand), 0, 0, -0.1, Math.PI / 2));
  world.colliders.push({ dir: ground.dirAt(0, 0), r: BOOK.reach });
  Object.assign(world, { book, stand });
  return {
    move: (t, dt) => book.update(t, dt),
    start: ground.dirAt(6, 0),
    ring(t, dir, on) {
      book.cheer();
      on('answer', ground.spot(0, 0, 2), STORY);
    },
  };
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
// to `bare`, where `build(world, ground, site)` stands everything there and returns how it `move`s,
// with the bell about, and answers a `ring`, if it does, telling `on` what happens, as the games do.
// It may `rate` the spots it could go, as a clearing does, and stand `high` enough that the camera
// backs away to take it all in.
const landmark = (name, season, r, bare, build, { rate, high } = {}) => ({
  name,
  season,
  r,
  bare: (d) => d < bare,
  rate,
  high,
  create(world, site) {
    const ground = layout(site);
    // The bell starts at the edge of the clearing, in front, where faces and doors look out.
    const { move, ring: answer, start = ground.dirAt(0, r) } = build(world, ground, site) ?? {};
    return { update: (t, dt, bell, on) => move?.(t, dt, bell, on), ring: answer, start, animated: Boolean(move) };
  },
});

export const LANDMARKS = [
  // Its golden bells chime softly down the scale.
  landmark('blossom_tree', 'spring', 8, 2.1, giant(1.6, bigBlossom, tune([783.99, 659.25, 587.33, 523.25, 440, 392], 0.18, 0.1)), { high: 17 }),
  landmark('sunflower', 'summer', 4.5, 1.1, giant(0.6, () => ({ tree: bigSunflower() }), tune([523.25, 659.25, 783.99])), { high: 17 }),
  landmark('oak', 'autumn', 9, 5, grumpyOak, { high: 16.5 }),
  // It dances, then its fairy lights twinkle to Jingle Bells.
  landmark('pine', 'winter', 7, 1.5, giant(1, bigPine, tune([659.25, 659.25, 659.25, 0, 659.25, 659.25, 659.25, 0, 659.25, 783.99, 523.25, 587.33, 659.25], 0.18, 0.1), true), { high: 19.5 }),
  landmark('fairy_ring', 'autumn', 10.5, 6, fairyRing),
  landmark('standing_stones', 'summer', 9, 6, standingStones),
  landmark('candy_canes', 'winter', 8, 0, caneGrove),
  landmark('flower_arches', 'spring', 9, 0, flowerArches),
  landmark('village', 'winter', 13.5, 6.7, village),
  landmark('popup_book', 'spring', 6, 4.2, popupBook),
  // Up on a hill: the higher the better, so long as the top's flat enough.
  landmark('windmill', 'spring', 4.5, 2.5, windmill, { high: 10, rate: (dir, bumps) => bumps - 1.5 * heightAt(dir) }),
  // Right by a pond, the bigger the better.
  landmark('lighthouse', 'summer', 4, 2.6, lighthouse, { high: 12.5, rate: (dir, bumps) => bumps - 4 * wetAround(dir, 4) }),
];
