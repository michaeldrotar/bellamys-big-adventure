import * as THREE from 'three';
import { layout } from './clearing.js';
import { toon } from './materials.js';
import { Kit, WHITE, cylinder, model, sphere, torus } from './props.js';
import { pointAt } from './sphere.js';
import { CHIMES } from './waterfall.js';

// A summer meadow with a giant bubble wand standing in a tub of suds, turning slowly round and
// blowing bubbles that drift off across the meadow, sinking a little before they float up and
// away. Jump into one, or run into a low one, and it pops with a ding.

// The wand stands `foot` up in the tub, with its ring `ring` round and `high` up, and it turns
// round at `turn`.
const WAND = { foot: 0.2, ring: 1.1, high: 3.4, turn: 0.15 };
// At most `most` bubbles out at once, one blown every `every` seconds, `size` round, drifting off
// at `drift`, gone after `life` seconds. Each pops at one of the waterfall's chimes, an octave up.
const BUBBLE = { most: 14, every: 0.7, size: [0.35, 0.7], drift: 1.1, life: 14 };
const TUB = { r: 0.95, high: 0.8 };
// How far from the middle of the bell a bubble pops.
const REACH = 0.8;

export function wand() {
  const { ring, high } = WAND;
  const kit = new Kit();
  kit.add('base', cylinder(0.1, 0.13, high - ring, 10), 0xff8fb8, { at: [0, (high - ring) / 2, 0] });
  for (let y = 0.6; y < high - ring - 0.3; y += 0.5) kit.add('base', torus(0.12, 0.04, Math.PI * 2, 12), WHITE, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0] });
  kit.add('base', torus(ring, 0.13, Math.PI * 2, 36), 0xc9a0ff, { at: [0, high, 0] });
  const stick = model(kit.build());
  const film = new THREE.Mesh(new THREE.CircleGeometry(ring, 32), toon(0xffd6f0, { opacity: 0.35, side: THREE.DoubleSide }));
  film.position.y = high;
  return stick.add(film);
}

export function tub() {
  const { r, high } = TUB;
  const kit = new Kit();
  kit.add('base', cylinder(r, r * 0.85, high, 24), 0x9fe3ff, { at: [0, high / 2, 0] });
  kit.add('base', torus(r, 0.08, Math.PI * 2, 28), WHITE, { at: [0, high, 0], rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    kit.add('base', sphere(0.28, 10, 8), WHITE, { at: [Math.cos(a) * r * 0.55, high + 0.05, Math.sin(a) * r * 0.55] });
  }
  return model(kit.build());
}

// A soap bubble with a shimmer of `color`, and a shine on it.
const SHIMMER = [0xffb8e4, 0xb0ecff, 0xd4c0ff, 0xb8ffd8, 0xfff0a0];
export function bubble(color = SHIMMER[0]) {
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), toon(color, { opacity: 0.45 }));
  const shine = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), toon(WHITE, { emissive: 0xffffff }));
  shine.position.set(-0.4, 0.5, 0.55);
  return new THREE.Group().add(ball, shine);
}

export const bubbles = {
  season: 'summer',
  r: 8,
  bare: (d) => d < 1.6,

  create(world, site, rng) {
    const ground = layout(site);
    const blower = new THREE.Group().add(wand());
    world.root.add(ground.put(tub(), 0, 0, -0.05), blower);
    world.colliders.push({ dir: site.dir.clone(), r: TUB.r });

    // Each bubble, out or not, where it set off and which way, how big it is and when it was blown.
    const pool = Array.from({ length: BUBBLE.most }, (_, i) => {
      const mesh = bubble(SHIMMER[i % SHIMMER.length]);
      mesh.visible = false;
      world.root.add(mesh);
      return { mesh, way: new THREE.Vector2(), side: 0, size: 1, born: -Infinity, phase: 0 };
    });
    let blown = 0;
    const at = new THREE.Vector3();
    const middle = new THREE.Vector3();

    // Where a bubble is `age` seconds after it was blown, `x` across, `z` along and `lift` up.
    function drift(b, age) {
      const out = 0.2 + BUBBLE.drift * age;
      const wobble = Math.sin(age * 1.1 + b.phase) * 0.6 * Math.min(1, age);
      const x = b.way.x * out - b.way.y * (wobble + b.side * age);
      const z = b.way.y * out + b.way.x * (wobble + b.side * age);
      const sink = 1.3 * THREE.MathUtils.smoothstep(age, 0, 3);
      return { x, z, lift: WAND.high - sink + 0.12 * age + 0.3 * Math.sin(age * 1.7 + b.phase) };
    }

    function update(t, dt, bell, on) {
      const yaw = t * WAND.turn;
      ground.put(blower, 0, 0, WAND.foot, yaw);
      if (t - blown > BUBBLE.every) {
        const b = pool.find((p) => !p.mesh.visible);
        if (b) {
          blown = t;
          Object.assign(b, { born: t, size: THREE.MathUtils.lerp(...BUBBLE.size, rng()), side: (rng() - 0.5) * 0.3, phase: rng() * 6 });
          b.way.set(Math.sin(yaw), Math.cos(yaw));
          b.mesh.visible = true;
        }
      }
      pointAt(bell.dir, bell.height + 0.75, middle);
      for (const b of pool) {
        if (!b.mesh.visible) continue;
        const age = t - b.born;
        if (age > BUBBLE.life) {
          b.mesh.visible = false;
          continue;
        }
        const { x, z, lift } = drift(b, age);
        ground.put(b.mesh, x, z, lift + WAND.foot);
        b.mesh.scale.setScalar(b.size * Math.min(1, age * 3, (BUBBLE.life - age) * 2));
        if (b.mesh.position.distanceTo(middle) > b.size + REACH) continue;
        b.mesh.visible = false;
        on('pop', at.copy(b.mesh.position), CHIMES[Math.floor(rng() * CHIMES.length)] * 2);
      }
    }
    // Behind the tub, where the bubbles first blow away from.
    return { update, start: ground.dirAt(0, -4) };
  },
};
