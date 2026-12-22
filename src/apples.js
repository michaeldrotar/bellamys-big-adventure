import * as THREE from 'three';
import { layout } from './clearing.js';
import { puffs, ring, trunk } from './landmarks.js';
import { Kit, cylinder, model, sphere, torus } from './props.js';
import { arcBetween } from './sphere.js';
import { groundAt } from './terrain.js';
import { CHIMES } from './waterfall.js';

// A big apple tree in the autumn sun, with a basket beside it. Bump the tree and it shakes, and down
// tumble a few apples, or ring nearby and down tumble all of them at once. They roll over to the
// basket and hop in, each with a note higher than the last, till it's full. A while after the last
// one's in, they've all grown back on the tree.

// The tree's trunk, bumped into this far round, and how high its leaves start.
const TREE = { reach: 0.9, top: 0.55, foot: 0.85, high: 4.4 };
const APPLE = 0.36;
// An apple for each of the waterfall's chimes, hanging round the bottom of the leaves.
const HANG = CHIMES.map((_, i) => {
  const a = (i / CHIMES.length) * Math.PI * 2 + 0.3;
  return { x: Math.cos(a) * 3.1, y: 3.4 + (i % 2) * 0.45, z: Math.sin(a) * 3.1 };
});
const BASKET = { x: 4.4, z: 0, r: 1.05, high: 0.85 };
// Where each apple sits in the basket, in the order they come: a ring, then a heap on top.
const HEAP = CHIMES.map((_, i) => {
  const a = (i / 5) * Math.PI * 2;
  return i < 5 ? { x: Math.cos(a) * 0.55, y: APPLE, z: Math.sin(a) * 0.55 } : { x: (i - 5.5) * 0.6, y: APPLE * 2.4, z: 0 };
});
// How many apples a shake brings down and how far apart they let go, how soon the tree can shake
// again and for how long it shakes; how fast apples fall, roll and hop; and how long till they grow
// back on the tree. A ring shakes every apple down, all but together.
const SHAKE = { drop: 3, gap: 0.2, wait: 1, time: 0.8 };
const RUNG = { drop: Infinity, gap: 0.06 };
const FALL = 22;
const ROLL = 3.2;
const HOP = { time: 0.45, high: 1.2 };
const REGROW = 15;

const LEAVES = [0x9fd86a, 0xc5e070, 0x7fc85a];

export function appleTree() {
  const kit = new Kit();
  trunk(kit, TREE.top, TREE.foot, TREE.high);
  puffs(kit, [[0, 5.9, 0, 2.5], ...ring(6, 2, 5, 1.8, 0.4)], LEAVES);
  return model(kit.build(), { see: true });
}

export function apple() {
  const kit = new Kit();
  kit.add('base', sphere(APPLE, 14, 10), 0xff4d5e, { scale: [1, 0.92, 1] });
  kit.add('base', cylinder(0.03, 0.04, 0.2, 5), 0x8a5a2a, { at: [0, APPLE, 0] });
  kit.add('base', sphere(1, 6, 4), 0x6fcf7a, { at: [0.1, APPLE + 0.06, 0], rot: [0, 0, -0.4], scale: [0.13, 0.03, 0.07] });
  return model(kit.build());
}

export function basket() {
  const { r, high } = BASKET;
  const kit = new Kit();
  kit.add('base', cylinder(r, r * 0.82, high, 24), 0xe0a65e, { at: [0, high / 2, 0] });
  for (const y of [0.25, 0.55]) kit.add('base', torus(r * 0.9 + y * 0.18, 0.05, Math.PI * 2, 28), 0xb8823f, { at: [0, y * high, 0], rot: [Math.PI / 2, 0, 0] });
  kit.add('base', torus(r, 0.09, Math.PI * 2, 28), 0xb8823f, { at: [0, high, 0], rot: [Math.PI / 2, 0, 0] });
  kit.add('base', torus(r * 0.95, 0.07, Math.PI, 20), 0xb8823f, { at: [0, high, 0] });
  return model(kit.build());
}

export const apples = {
  season: 'autumn',
  r: 7,
  bare: (d) => d < 5.8,

  create(world, site) {
    const ground = layout(site);
    const floor = groundAt(site.dir).height;
    const tree = appleTree();
    world.root.add(ground.put(new THREE.Group().add(tree), 0, 0, -0.2), ground.put(basket(), BASKET.x, BASKET.z, -0.05));
    world.colliders.push({ dir: site.dir.clone(), r: TREE.reach }, { dir: ground.dirAt(BASKET.x, BASKET.z), r: BASKET.r });

    // Each apple is `hanging`, `falling`, `rolling`, `hopping` into the basket, `in` it, or
    // `growing` back on the tree, `x` across, `z` along and `lift` above the ground.
    const fruit = HANG.map((hang) => {
      const mesh = new THREE.Group().add(apple());
      world.root.add(mesh);
      // Up off the ground under it, as high as it hangs from the tree.
      const lift = hang.y + floor - groundAt(ground.dirAt(hang.x, hang.z)).height;
      return { mesh, hang: { ...hang, lift }, state: 'hanging', x: hang.x, z: hang.z, lift, vy: 0, at: 0, bounced: false, slot: 0, from: new THREE.Vector3() };
    });
    let shook = -Infinity;
    let filled = 0;
    let last = -Infinity;
    const toward = new THREE.Vector2();

    function fall(a, t, dt, on) {
      if (t < a.at) return;
      a.vy -= FALL * dt;
      a.lift += a.vy * dt;
      if (a.lift > APPLE) return;
      a.lift = APPLE;
      if (a.bounced) {
        a.state = 'rolling';
        return;
      }
      a.bounced = true;
      a.vy *= -0.3;
      on('thud', ground.spot(a.x, a.z, APPLE));
    }

    // Over to the basket, round the trunk, and then a hop in.
    function roll(a, t, dt) {
      toward.set(BASKET.x - a.x, BASKET.z - a.z);
      if (toward.length() < BASKET.r + APPLE + 0.1) {
        Object.assign(a, { state: 'hopping', at: t, slot: filled++, from: new THREE.Vector3(a.x, a.lift, a.z) });
        return;
      }
      toward.normalize();
      const out = Math.hypot(a.x, a.z);
      if (out < TREE.foot + APPLE + 0.6) toward.addScaledVector(new THREE.Vector2(a.x, a.z).divideScalar(out), 1.5).normalize();
      a.x += toward.x * ROLL * dt;
      a.z += toward.y * ROLL * dt;
      a.mesh.children[0].rotation.x += (ROLL * dt) / APPLE;
    }

    function hop(a, t, on) {
      const k = Math.min(1, (t - a.at) / HOP.time);
      const heap = HEAP[a.slot];
      a.x = THREE.MathUtils.lerp(a.from.x, BASKET.x + heap.x, k);
      a.z = THREE.MathUtils.lerp(a.from.z, BASKET.z + heap.z, k);
      a.lift = THREE.MathUtils.lerp(a.from.y, BASKET.high + heap.y, k) + HOP.high * 4 * k * (1 - k);
      if (k < 1) return;
      a.state = 'in';
      last = t;
      const at = ground.spot(a.x, a.z, a.lift);
      on('plop', at, CHIMES[a.slot]);
      if (filled === fruit.length) on('cheer', at);
    }

    // The tree shakes, and down come `drop` of the apples still on it, `gap` seconds apart.
    function shake(t, on, { drop, gap }) {
      shook = t;
      on('leaves', ground.spot(0, 0, TREE.high));
      fruit.filter((a) => a.state === 'hanging').slice(0, drop).forEach((a, k) => Object.assign(a, { state: 'falling', vy: 0, at: t + k * gap, bounced: false }));
    }

    function update(t, dt, bell, on) {
      if (t - shook > SHAKE.wait && arcBetween(bell.dir, site.dir) < bell.radius + TREE.reach + 0.3 && bell.height < floor + 2) shake(t, on, SHAKE);
      const shaking = Math.max(0, 1 - (t - shook) / SHAKE.time);
      tree.rotation.set(Math.sin(t * 40) * 0.03 * shaking, 0, Math.sin(t * 33) * 0.03 * shaking);

      // A while after the last one's in the basket, they've grown back on the tree.
      if (filled && t - last > REGROW && fruit.every((a) => a.state === 'hanging' || a.state === 'in')) {
        for (const a of fruit) if (a.state === 'in') Object.assign(a, { state: 'growing', at: t, x: a.hang.x, z: a.hang.z, lift: a.hang.lift });
        filled = 0;
      }
      for (const a of fruit) {
        if (a.state === 'falling') fall(a, t, dt, on);
        else if (a.state === 'rolling') roll(a, t, dt);
        else if (a.state === 'hopping') hop(a, t, on);
        else if (a.state === 'growing' && t - a.at > 1) a.state = 'hanging';
        const swing = a.state === 'hanging' ? Math.sin(t * 37 + a.hang.x) * 0.06 * shaking : 0;
        ground.put(a.mesh, a.x + swing, a.z, a.lift);
        a.mesh.scale.setScalar(a.state === 'growing' ? Math.min(1, t - a.at) : 1);
      }
    }
    // A ring shakes every apple down. The bell starts in front of the tree, across from the basket.
    return { update, ring: (t, dir, on) => shake(t, on, RUNG), start: ground.dirAt(0, -3.5) };
  },
};
