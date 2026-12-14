import * as THREE from 'three';
import { toon } from './materials.js';
import { randomDirection } from './noise.js';
import { isBlocked } from './physics.js';
import { Kit, bellGeometry, layerMaterial } from './props.js';
import { seasonAt } from './seasons.js';
import { arcBetween, flatten, pointAt, standUp, tangentAt, travel } from './sphere.js';
import { groundAt } from './terrain.js';

// Little creatures that wander the planet so it feels alive.

const sphere = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);

function dinglet() {
  const kit = new Kit();
  kit.add('tint', bellGeometry(0.5, 0.8, 16), 0xffffff, { at: [0, 0.12, 0] });
  kit.add('base', sphere(0.1), 0xc9952a, { at: [0, 0.1, 0] });
  kit.add('base', new THREE.TorusGeometry(0.09, 0.035, 6, 12), 0xffcf3d, { at: [0, 0.98, 0] });
  for (const side of [-1, 1]) {
    kit.add('base', sphere(0.065), 0x2b1a2f, { at: [side * 0.13, 0.52, 0.34], scale: [1, 1.3, 0.6] });
    kit.add('base', sphere(0.02, 6, 4), 0xffffff, { at: [side * 0.13 + 0.02, 0.56, 0.38] });
    kit.add('base', sphere(0.05), 0xff8fb8, { at: [side * 0.23, 0.43, 0.32], scale: [1.3, 0.8, 0.5] });
  }
  return kit.build();
}

function butterfly() {
  const body = new Kit().add('base', new THREE.CapsuleGeometry(0.05, 0.4, 4, 6), 0x3a2147, { rot: [Math.PI / 2, 0, 0] }).build();
  const wing = new Kit()
    .add('tint', sphere(1, 10, 6), 0xffffff, { at: [0.32, 0, 0.1], scale: [0.32, 0.02, 0.26] })
    .add('tint', sphere(1, 10, 6), 0xffffff, { at: [0.24, 0, -0.16], scale: [0.22, 0.02, 0.16] })
    .build();
  return { body, wing };
}

export function balloon() {
  return new Kit()
    .add('tint', bellGeometry(0.8, 1.2, 20), 0xffffff, { at: [0, 0, 0] })
    .add('base', new THREE.TorusGeometry(0.12, 0.04, 6, 12), 0xffcf3d, { at: [0, 1.28, 0] })
    .add('base', new THREE.CylinderGeometry(0.015, 0.015, 2.2, 4), 0xffffff, { at: [0, -1.05, 0] })
    .add('base', sphere(0.14), 0xc9952a, { at: [0, 0.1, 0] })
    .build();
}

// A glowing bug.
function wisp(outer, inner) {
  return new Kit()
    .add('glow', sphere(0.22, 10, 8), outer)
    .add('glow', sphere(0.12, 8, 6), inner, { at: [0, 0.05, 0.08] })
    .build();
}

// Swarms that only come out at `night` grow in as it gets dark.
const SWARMS = [
  { name: 'dinglets', body: dinglet(), count: 70, speed: 2.4, size: [0.8, 1.2], hop: 0.9, mood: 'shy',
    palette: [0xfff1a8, 0xffb3d9, 0xc9b3ff, 0x9fe3ff, 0xa8f0c6] },
  { name: 'butterflies', ...butterfly(), season: ['spring', 'summer'], count: 90, speed: 3, size: [0.8, 1.3], fly: [1.2, 4], flap: [13, 0.9],
    palette: [0xff8fb8, 0xfff08a, 0x9fd8ff, 0xc9a0ff, 0xffb37a] },
  { name: 'fireflies', body: wisp(0xd8ff6a, 0xfffcc0), night: true, count: 160, speed: 1.2, size: [0.4, 0.7], fly: [0.8, 3.5], shadow: false },
  { name: 'balloons', body: balloon(), count: 28, speed: 0.7, size: [0.9, 1.4], fly: [7, 14],
    palette: [0xff6f91, 0xffe156, 0x5ec8ff, 0xb58cff, 0x7be07b] },
];

const matrix = new THREE.Matrix4();
const wingMatrix = new THREE.Matrix4();
const flapMatrix = new THREE.Matrix4();
const mirror = new THREE.Matrix4().makeScale(-1, 1, 1);
const quaternion = new THREE.Quaternion();
const position = new THREE.Vector3();
const scale = new THREE.Vector3();
const up = new THREE.Vector3();
const toward = new THREE.Vector3();
const step = new THREE.Vector3();
const before = new THREE.Vector3();

function instanced(group, layers, count, { colors, shadow, doubleSided = false }) {
  return Object.entries(layers).map(([layer, geometry]) => {
    const material = doubleSided && layer !== 'glow'
      ? toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide })
      : layerMaterial(layer);
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.castShadow = shadow !== false && layer !== 'glow';
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (layer === 'tint') colors.forEach((color, i) => mesh.setColorAt(i, color));
    group.add(mesh);
    return mesh;
  });
}

// Critters with a `season` or seasons keep to them.
function swarm(world, def, rng) {
  const seasons = def.season && [def.season].flat();
  const offSeason = (dir) => seasons && !seasons.includes(seasonAt(dir));
  const group = new THREE.Group();
  const critters = [];
  for (let i = 0; i < def.count; i++) {
    const dir = new THREE.Vector3();
    do randomDirection(rng, dir);
    while (groundAt(dir).liquid || isBlocked(world.colliders, dir, 0.6) || offSeason(dir));
    critters.push({
      dir,
      heading: tangentAt(dir, rng() * Math.PI * 2),
      turn: 0,
      phase: rng() * 10,
      size: rng.range(...def.size),
      altitude: def.fly ? rng.range(...def.fly) : 0,
      speed: def.speed * rng.range(0.7, 1.3),
      lag: 0,
    });
  }
  const colors = critters.map(() => new THREE.Color(rng.pick(def.palette ?? [0xffffff])));
  const options = { colors, shadow: def.shadow };
  const bodies = instanced(group, def.body, def.count, options);
  const wings = def.wing ? [0, 1].map(() => instanced(group, def.wing, def.count, { ...options, doubleSided: true })) : [];
  world.root.add(group);

  const { colliders } = world;
  let frame = 0;
  return (t, dt, player, dark) => {
    frame++;
    const shown = def.night ? dark : 1;
    group.visible = shown > 0.01;
    if (!group.visible) return;
    critters.forEach((c, i) => {
      // Critters far from the bell move in occasional bigger steps to save time.
      c.lag += dt;
      const far = c.dir.dot(player.dir) < 0.8;
      if (far && (frame + i) % 6) return;
      const elapsed = c.lag;
      c.lag = 0;
      up.copy(c.dir);

      c.turn = THREE.MathUtils.clamp(c.turn + (Math.random() - 0.5) * elapsed * 6, -1.5, 1.5);
      c.heading.applyAxisAngle(up, c.turn * elapsed);
      let speed = c.speed;
      if (def.mood) {
        const distance = arcBetween(c.dir, player.dir);
        if (distance < 7) {
          flatten(toward.copy(player.dir).sub(c.dir), up).normalize();
          if (def.mood === 'shy') c.heading.lerp(toward.negate(), 0.2);
          else if (distance > 2.5) c.heading.lerp(toward, 0.1);
          speed *= def.mood === 'shy' ? 2 : 1.4;
        }
      }
      flatten(c.heading, up).normalize();
      before.copy(c.dir);
      travel(c.dir, step.copy(c.heading).multiplyScalar(speed * elapsed), [c.heading]);
      const ground = groundAt(c.dir);
      if (offSeason(c.dir) || (!def.fly && (ground.liquid || isBlocked(colliders, c.dir, 0.4)))) {
        c.dir.copy(before);
        c.heading.negate();
        c.turn = -c.turn;
      }
      up.copy(c.dir);
      flatten(c.heading, up).normalize();

      c.phase += elapsed * (def.hop ? 7 : 1);
      let height = Math.max(ground.height, groundAt(c.dir).height);
      let squash = 1;
      if (def.hop) {
        const bounce = Math.abs(Math.sin(c.phase));
        height += bounce * def.hop;
        squash = 0.75 + 0.25 * Math.min(1, bounce * 4);
      } else {
        height += c.altitude + Math.sin(t * 1.5 + c.phase) * 0.6;
      }
      pointAt(c.dir, height, position);
      standUp(up, c.heading, quaternion);
      const size = c.size * shown;
      scale.set(size * (2 - squash), size * squash, size * (2 - squash));
      matrix.compose(position, quaternion, scale);
      for (const mesh of bodies) mesh.setMatrixAt(i, matrix);
      if (def.wing) {
        const flap = Math.sin(t * def.flap[0] + c.phase) * def.flap[1];
        wings.forEach((meshes, w) => {
          flapMatrix.makeRotationZ(w ? flap : -flap);
          wingMatrix.multiplyMatrices(matrix, flapMatrix);
          if (!w) wingMatrix.multiply(mirror);
          for (const mesh of meshes) mesh.setMatrixAt(i, wingMatrix);
        });
      }
    });
    for (const mesh of group.children) mesh.instanceMatrix.needsUpdate = true;
  };
}

// Returns an update function that moves every swarm, with the bell at `player` ({ dir }) and it
// `dark` from 0 by day to 1 at night.
export function createCritters(world, rng) {
  const updates = SWARMS.map((def) => swarm(world, def, rng));
  return (t, dt, player, dark) => {
    for (const update of updates) update(t, dt, player, dark);
  };
}
