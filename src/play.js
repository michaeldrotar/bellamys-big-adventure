import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { keptClear } from './clearing.js';
import { HATS } from './hats.js';
import { aliveMotion, toon, toonGradient } from './materials.js';
import { randomDirection } from './noise.js';
import { isBlocked } from './physics.js';
import { Kit, layerMaterial, model, smiley } from './props.js';
import { seasonAt } from './seasons.js';
import { PLANET_RADIUS, arcBetween, flatten, pointAt, standUp, stepFrom, tangentAt } from './sphere.js';
import { groundAt } from './terrain.js';
import { extentFromOrigin, prepareCopyShadows, setCopy, showCopies } from './visibility.js';

// Things to play with in every season: puddles to splash in (spring), dandelions to blow (summer),
// leaf piles to kick up (autumn), snowballs to roll until they're big enough to make into a
// snowman (winter), and a hat to find in each. Whatever happens is told to `on(what, at, kind)`:
// a `splash` when the bell lands in a puddle and a `paddle` as it runs through, `fluff`, `leaves`,
// a `snowman`, or a `hat` of some kind.

// Seconds before a blown dandelion or a kicked-up pile of leaves grows back.
const REGROW = 20;
const sphere = (r, w = 12, h = 8) => new THREE.SphereGeometry(r, w, h);

const up = new THREE.Vector3();
const forward = new THREE.Vector3();
const side = new THREE.Vector3();
const push = new THREE.Vector3();
const swerve = new THREE.Vector3();
const next = new THREE.Vector3();
const point = new THREE.Vector3();
const matrix = new THREE.Matrix4();
const turn = new THREE.Quaternion();
const scale = new THREE.Vector3();

// A clear spot on dry ground in `season`, out of the games' clearings, with room `clearance` round it.
function spotIn(world, rng, season, clearance, out = new THREE.Vector3()) {
  do randomDirection(rng, out);
  while (seasonAt(out) !== season || groundAt(out).liquid || isBlocked(world.colliders, out, clearance) || keptClear(world.sites, out, clearance));
  return out;
}

// Puddles lying flat on the spring grass, every edge just above the ground under it.
function puddles(world, rng, count) {
  const list = Array.from({ length: count }, () => ({ dir: spotIn(world, rng, 'spring', 2.5), r: rng.range(1.2, 2) }));
  const geometry = mergeGeometries(list.map(({ dir, r }) => {
    const disc = new THREE.CircleGeometry(r, 20).rotateX(-Math.PI / 2);
    tangentAt(dir, 0, forward);
    side.crossVectors(forward, dir);
    const { position } = disc.attributes;
    for (let i = 0; i < position.count; i++) {
      next.copy(dir).addScaledVector(forward, position.getX(i) / PLANET_RADIUS).addScaledVector(side, position.getZ(i) / PLANET_RADIUS).normalize();
      pointAt(next, groundAt(next).height + 0.05, point);
      position.setXYZ(i, point.x, point.y, point.z);
    }
    disc.computeVertexNormals();
    return disc;
  }));
  const material = new THREE.MeshToonMaterial({
    color: 0x9fdcff, emissive: 0x1a3a4a, gradientMap: toonGradient(), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  world.root.add(mesh);

  let wasGrounded = true;
  let paddle = 0;
  return (t, dt, bell, on) => {
    const puddle = bell.grounded && list.find((p) => arcBetween(p.dir, bell.dir) < p.r);
    if (puddle && !wasGrounded) on('splash', pointAt(bell.dir, bell.height, point));
    paddle -= dt;
    if (puddle && wasGrounded && paddle < 0 && bell.vel.lengthSq() > 9) {
      paddle = 0.3;
      on('paddle', pointAt(bell.dir, bell.height, point));
    }
    wasGrounded = bell.grounded;
  };
}

export function dandelion() {
  const stem = new Kit();
  stem.add('base', new THREE.CylinderGeometry(0.03, 0.04, 1, 5), 0x5fbf6a, { at: [0, 0.5, 0] });
  for (const s of [-1, 1]) stem.add('base', sphere(1, 6, 4), 0x6fcf7a, { at: [s * 0.18, 0.06, 0], rot: [0, 0, s * 0.3], scale: [0.22, 0.04, 0.08] });
  const puff = new Kit();
  puff.add('base', sphere(0.12, 8, 6), 0xfff2c0);
  for (let i = 0; i < 18; i++) {
    const y = 1 - ((i + 0.5) / 18) * 2;
    const a = i * Math.PI * (3 - Math.sqrt(5));
    const r = Math.sqrt(1 - y * y);
    puff.add('base', sphere(0.09, 5, 4), 0xffffff, { at: [Math.cos(a) * r * 0.24, y * 0.24, Math.sin(a) * r * 0.24] });
  }
  return { stay: stem.build(), pop: puff.build(), lift: 1.05 };
}

export function leafPile() {
  const pile = new Kit();
  pile.add('tint', sphere(1, 14, 8), 0xffffff, { scale: [1, 0.4, 1] });
  [[0.3, 0.36, 0.1, 0xff6f4a], [-0.35, 0.3, 0.2, 0xffcf5a], [0.1, 0.38, -0.35, 0xe0603a], [-0.1, 0.4, 0.3, 0xff9f45], [0.5, 0.2, -0.3, 0xffcf5a]]
    .forEach(([x, y, z, color], i) => pile.add('base', sphere(1, 6, 4), color, { at: [x, y, z], rot: [0.3, i, 0.2], scale: [0.3, 0.04, 0.18] }));
  return { pop: pile.build(), lift: 0 };
}

// Toys that pop when the bell runs into them, `reach` round, or rings near them, if a ring reaches
// them `ringReach` away, and grow back a while later. `alive` ones bob about.
function poppers(world, rng, { season, count, build, size, reach, ringReach = 0, palette, alive = false, what, kind }) {
  const { stay, pop, lift } = build();
  const toys = Array.from({ length: count }, () => {
    const dir = spotIn(world, rng, season, 1);
    const s = rng.range(...size);
    return { dir, size: s, turn: standUp(dir, tangentAt(dir, rng() * Math.PI * 2)), ground: groundAt(dir).height, popped: -Infinity, shown: 1 };
  });
  function part(layers, height, regrows) {
    const colors = layers.tint && toys.map(() => new THREE.Color(rng.pick(palette)));
    const meshes = Object.entries(layers).map(([layer, geometry]) => {
      const mesh = new THREE.InstancedMesh(geometry, layerMaterial(layer, { alive }), count);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (layer === 'tint') {
        colors.forEach((color, i) => mesh.setColorAt(i, color));
        mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      }
      return mesh;
    });
    world.root.add(...meshes);
    prepareCopyShadows(meshes);

    const extent = extentFromOrigin(meshes);
    const copies = toys.map((toy, i) => {
      const center = pointAt(toy.dir, toy.ground + height * toy.size);
      const radius = extent * toy.size + (alive ? aliveMotion(extent, toy.size) : 0);
      const pose = new THREE.Matrix4().compose(center, toy.turn, scale.setScalar(toy.size));
      const color = colors?.[i];
      setCopy(meshes, i, pose, color);
      return { toy, pose, bounds: new THREE.Sphere(center, radius), color };
    });
    showCopies(meshes, count, count);
    const shadowOnly = [];
    function draw(copy, slot) {
      const pose = regrows ? matrix.copy(copy.pose).scale(scale.setScalar(copy.toy.shown)) : copy.pose;
      setCopy(meshes, slot, pose, copy.color);
    }
    return (view) => {
      let visible = 0;
      shadowOnly.length = 0;
      for (const copy of copies) {
        if (regrows && copy.toy.shown === 0) continue;
        if (view.sees(copy.bounds)) draw(copy, visible++);
        else if (view.casts(copy.bounds)) shadowOnly.push(copy);
      }
      shadowOnly.forEach((copy, i) => draw(copy, visible + i));
      showCopies(meshes, visible, visible + shadowOnly.length);
    };
  }
  const cullParts = stay ? [part(stay, 0, false), part(pop, lift, true)] : [part(pop, lift, true)];

  const popIt = (toy, t, on) => {
    toy.popped = t;
    on(what, pointAt(toy.dir, toy.ground + Math.max(0, lift) * toy.size, point), kind);
  };
  const grown = (toy, t) => THREE.MathUtils.clamp(t - toy.popped - REGROW, 0, 1);
  return {
    update(t, dt, bell, on) {
      for (const toy of toys) {
        if (toy.shown === 1 && arcBetween(toy.dir, bell.dir) < reach * toy.size + bell.radius && bell.height < toy.ground + 2) popIt(toy, t, on);
        toy.shown = grown(toy, t);
      }
    },
    cull(view) {
      for (const cull of cullParts) cull(view);
    },
    ring(t, dir, on) {
      for (const toy of toys) if (toy.shown === 1 && arcBetween(toy.dir, dir) < ringReach) popIt(toy, t, on);
    },
  };
}

// A snowman for a bottom ball 1 across: a middle, a head with a happy face and a carrot nose, stick
// arms, buttons, and a scarf in its own colour.
export function snowman(scarf = SCARVES[0]) {
  const kit = new Kit();
  kit.add('base', sphere(0.72, 16, 12), 0xffffff, { at: [0, 2.45, 0] });
  kit.add('base', sphere(0.5, 16, 12), 0xffffff, { at: [0, 3.55, 0] });
  smiley(kit, { y: 3.42, depth: (x, y) => Math.sqrt(Math.max(0, 0.25 - x * x - (y - 3.55) ** 2)), size: 0.5 });
  kit.add('base', new THREE.ConeGeometry(0.07, 0.42, 8), 0xff8a2a, { at: [0, 3.55, 0.62], rot: [Math.PI / 2, 0, 0] });
  kit.add('base', new THREE.TorusGeometry(0.5, 0.11, 8, 20), scarf, { at: [0, 3.12, 0], rot: [Math.PI / 2, 0, 0] });
  for (const s of [-1, 1]) kit.add('base', new THREE.CylinderGeometry(0.035, 0.045, 0.95, 5), 0x8a5a3a, { at: [s * 0.95, 2.65, 0], rot: [0, 0, s * 1.1] });
  for (const y of [2.25, 2.6]) kit.add('base', sphere(0.06, 6, 4), 0x2b1a2f, { at: [0, y, Math.sqrt(0.72 ** 2 - (y - 2.45) ** 2)] });
  return model(kit.build(), { see: true });
}

const SCARVES = [0xff6f91, 0x5ec8ff, 0xffe156, 0xb58cff, 0x7be07b];
// How big a snowball grows for each step it rolls, and how big it gets before it's a snowman.
const GROW = 0.05;
const BIG = 1;
export const SNOWBALL_CENTER = 0.9;
export const snowmanPop = (seconds) => Math.sin(Math.min(1, seconds / 0.5) * Math.PI * 0.75) / Math.sin(Math.PI * 0.75);
// Ways a snowball can go when there's something in its way: straight on, or off to either side.
const SWERVES = [0, 0.5, -0.5, 1, -1];
const MOST_SNOWMEN = 15;

export function snowball(geometry = sphere(1, 20, 14)) {
  const mesh = new THREE.Mesh(geometry, toon(0xffffff));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// Snowballs roll along in front of the bell, growing as they go, until they're big enough to
// build into a snowman, which stays put. Then a new snowball turns up somewhere else. A snowball
// rolls round whatever's in its way, if it can, and the bell bumps into them like anything else,
// so one that's stuck, or a snowman, stops it.
function snowballs(world, rng, count) {
  const geometry = sphere(1, 20, 14);
  const balls = [];
  let snowmen = 0;
  const add = () => {
    const mesh = snowball(geometry);
    world.root.add(mesh);
    const ball = { dir: spotIn(world, rng, 'winter', 3), r: 0.45, mesh, snowman: null, built: 0 };
    balls.push(ball);
    world.colliders.push(ball);
  };
  for (let i = 0; i < count; i++) add();
  const blocked = (ball, dir) => seasonAt(dir) !== 'winter' || groundAt(dir).liquid || isBlocked(world.colliders, dir, ball.r, ball);

  const update = (t) => {
    for (const ball of balls) {
      const ground = groundAt(ball.dir).height;
      ball.mesh.position.copy(pointAt(ball.dir, ground + ball.r * SNOWBALL_CENTER, point));
      ball.mesh.scale.setScalar(ball.r);
      if (ball.snowman) {
        // Popping up, with a little bounce.
        ball.snowman.scale.setScalar(ball.r * snowmanPop(t - ball.built));
      }
    }
  };

  // Roll any snowball the bell has just walked into on ahead of it, if there's room.
  const shove = (t, bell, on) => {
    for (const ball of balls) if (!ball.snowman) roll(ball, t, bell, on);
  };
  return { update, shove };

  function roll(ball, t, bell, on) {
    const touch = ball.r + bell.radius;
    if (arcBetween(ball.dir, bell.dir) > touch || bell.height > groundAt(bell.dir).height + 1) return;
    flatten(push.subVectors(ball.dir, bell.dir), bell.dir).normalize();
    if (push.dot(bell.vel) <= 0.5) return;
    const way = SWERVES.find((angle) => !blocked(ball, stepFrom(bell.dir, swerve.copy(push).applyAxisAngle(bell.dir, angle), touch, next)));
    if (way === undefined) return;
    push.copy(swerve);
    const moved = arcBetween(ball.dir, next);
    up.copy(next);
    side.crossVectors(up, push).normalize();
    ball.mesh.quaternion.premultiply(turn.setFromAxisAngle(side, moved / ball.r));
    ball.dir.copy(next);
    ball.r = Math.min(BIG, ball.r + moved * GROW);
    if (ball.r < BIG) return;
    // Big enough: build a snowman, looking at the bell.
    ball.snowman = snowman(SCARVES[snowmen % SCARVES.length]);
    ball.built = t;
    ball.snowman.position.copy(pointAt(ball.dir, groundAt(ball.dir).height, point));
    ball.snowman.quaternion.copy(standUp(ball.dir, forward.copy(bell.dir).sub(ball.dir)));
    ball.mesh.quaternion.identity();
    world.root.add(ball.snowman);
    on('snowman', pointAt(ball.dir, groundAt(ball.dir).height + ball.r * 2, point));
    if (++snowmen < MOST_SNOWMEN) add();
  }
}

// Returns `update(t, dt, bell, on)`, with the bell's { dir, height, vel, grounded, radius },
// `shove(t, bell, on)` for each step the bell takes, before it bumps into anything, and
// `ring(t, dir, on)` for a ring at `dir`, which blows dandelions away.
export function createPlay(world, rng) {
  const splashing = puddles(world, rng, 24);
  const dandelions = poppers(world, rng, {
    season: 'summer', count: 60, build: dandelion, size: [0.9, 1.3], reach: 0.5, ringReach: 7, what: 'fluff',
  });
  const leaves = poppers(world, rng, {
    season: 'autumn', count: 40, build: leafPile, size: [0.9, 1.4], reach: 0.8, palette: [0xff9f45, 0xff6f4a, 0xffcf5a, 0xe0603a], what: 'leaves',
  });
  const rolling = snowballs(world, rng, 14);
  // Hats lie on the ground, bobbing, made to sit on a bell.
  const hats = HATS.map(({ kind, season, build }) => poppers(world, rng, {
    season, count: 6, build: () => ({ pop: build(), lift: -1.5 }), size: [1.2, 1.2], reach: 0.6, alive: true, what: 'hat', kind,
  }));
  return {
    update(t, dt, bell, on) {
      splashing(t, dt, bell, on);
      dandelions.update(t, dt, bell, on);
      leaves.update(t, dt, bell, on);
      rolling.update(t);
      for (const hat of hats) hat.update(t, dt, bell, on);
    },
    shove(t, bell, on) {
      rolling.shove(t, bell, on);
    },
    cull(view) {
      dandelions.cull(view);
      leaves.cull(view);
      for (const hat of hats) hat.cull(view);
    },
    ring(t, dir, on) {
      dandelions.ring(t, dir, on);
    },
  };
}
