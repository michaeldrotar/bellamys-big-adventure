import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FIND_REACH, WAVE_SPEED } from './choir.js';
import { layout } from './clearing.js';
import { bellyPenguin, penguin } from './critters.js';
import { toon } from './materials.js';
import { Kit, model } from './props.js';
import { arcBetween, standUp, turnToward } from './sphere.js';

// A playground on the winter snow: a little tower with icy steps up one side and a twisty slide
// down the other, onto an ice rink. Penguins take turns all day long: up the steps, a look out
// from the top, then wheee, down the slide on their bellies and right across the ice, and back
// round for another go, leaving footprints in the snow. Ring and any walking back round jump and
// twirl for joy as the ring's wave reaches them.

// The tower stands this far along x from the middle of the clearing, with its deck this high and
// this wide, and steps up to it from the side away from the slide.
const TOWER = -3.5;
const DECK = { height: 3.2, r: 1.4 };
const STEPS = { count: 7, rise: 0.4, tread: 0.45, width: 1.3 };
// The slide twists once round a pole, from high to low, `wide` across, and runs out onto the ice.
const TWIST = { x: 3, z: 0, r: 1.5, high: 2.9, low: 0.75 };
const WIDE = 0.6;
const CURL = Math.PI * 1.1;
// The rink, where the slide runs out onto it, and where a penguin's stopped sliding across it.
const RINK = { x: 5, z: -1.5, rx: 3.8, rz: 2.8 };
const OUT = { x: 1.5, z: -1.5 };
const STOP = 7.8;
// The way back round from there to the foot of the steps.
const BACK = [[STOP, -1.5], [7.6, 1.8], [4, 3.6], [-1, 3.8], [-5.5, 3], [-8.3, 1.4], [-8.5, 0]];
// How long a hop up each step takes, how fast penguins waddle, how long they look out from the
// top, how fast they go down the slide, how fast they come off it, and how long they lie there.
const HOP = 0.32;
const WADDLE = 1.4;
const WALK = 2;
const LOOK = 0.8;
const SLIDE = { from: 2.5, to: 7.5 };
const REST = 0.6;
// How long a jump for joy takes, and how high it goes.
const JOY = { time: 0.7, high: 0.9 };
// How many penguins take turns, and how near the bell has to be to hear them.
const PENGUINS = [
  { color: 0x3d4b7a, size: 1.15 },
  { color: 0x2f6a80, size: 1 },
  { color: 0x4b3d7a, size: 1.25 },
  { color: 0x3d4b7a, size: 1.05 },
  { color: 0x2f6a80, size: 1.2 },
];
const HEAR = 25;

const SLIDE_PINK = 0xff6f91;
const ICE = 0x9fd8ff;
const WHITE = 0xffffff;
const GOLD = 0xffcf3d;
const UP = new THREE.Vector3(0, 1, 0);
const v = (x, y, z) => new THREE.Vector3(x, y, z);

// Where the steps are: each one's middle along x and its top.
const steps = Array.from({ length: STEPS.count }, (_, i) => ({
  x: -DECK.r - (i + 0.5) * STEPS.tread,
  top: DECK.height - (i + 1) * STEPS.rise,
}));

// The way down the slide, in the tower's own space, from the deck to `end` on the ice.
function slidePath(end) {
  const { x, z, r, high, low } = TWIST;
  const points = [v(0.9, DECK.height - 0.02, -0.45), v(1.9, DECK.height - 0.14, -1.2)];
  for (let k = 0; k <= 16; k++) {
    const a = -Math.PI / 2 + (k / 16) * Math.PI * 2;
    points.push(v(x + Math.cos(a) * r, high - (k / 16) * (high - low), z + Math.sin(a) * r));
  }
  points.push(v((x + end.x) / 2 + 0.3, (low + end.y) / 2, end.z), end.clone());
  return new THREE.CatmullRomCurve3(points, false, 'centripetal');
}

const along = new THREE.Vector3();
// The slide's trough `u` along it: its floor, the way across it and the way up out of it.
function across(curve, u, floor, side, lift) {
  curve.getPointAt(u, floor);
  curve.getTangentAt(u, along);
  side.crossVectors(along, UP).normalize();
  lift.crossVectors(side, along).normalize();
}
// A point `a` round the trough from its floor.
const round = (a, floor, side, lift, out) =>
  out.copy(floor).addScaledVector(side, WIDE * Math.sin(a)).addScaledVector(lift, WIDE * (1 - Math.cos(a)));

// The trough itself, seen from inside and out.
function chute(curve) {
  const LENGTH = 160;
  const AROUND = 12;
  const [floor, side, lift, point] = [v(), v(), v(), v()];
  const positions = [];
  const indices = [];
  for (let i = 0; i <= LENGTH; i++) {
    across(curve, i / LENGTH, floor, side, lift);
    for (let j = 0; j <= AROUND; j++) positions.push(...round((j / AROUND - 0.5) * CURL, floor, side, lift, point).toArray());
  }
  for (let i = 0; i < LENGTH; i++) {
    for (let j = 0; j < AROUND; j++) {
      const a = i * (AROUND + 1) + j;
      const b = a + AROUND + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, toon(SLIDE_PINK, { side: THREE.DoubleSide }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// A rail along `points`.
const rail = (points, r = 0.06) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), points.length * 4, r, 6);
// A post `r` round from `from` up to `to` high, at x, z.
const post = (kit, x, z, from, to, r, color = WHITE) =>
  kit.add('base', new THREE.CylinderGeometry(r, r, to - from, 10), color, { at: [x, (from + to) / 2, z] });

// The tower, its steps and the pole and rims of the slide `curve`, in the tower's own space.
function frame(curve) {
  const kit = new Kit();
  const { height, r } = DECK;
  // Icy steps, each topped with snow, with a rail up each side.
  steps.forEach(({ x, top }, i) => {
    kit.add('base', new THREE.BoxGeometry(STEPS.tread, top + 0.5, STEPS.width), i % 2 ? ICE : 0xc4e8ff, { at: [x, (top - 0.5) / 2, 0] });
    kit.add('base', new THREE.BoxGeometry(STEPS.tread + 0.02, 0.07, STEPS.width + 0.02), WHITE, { at: [x, top + 0.02, 0] });
  });
  for (const side of [-1, 1]) {
    const z = side * (STEPS.width / 2 + 0.06);
    for (const { x, top } of steps.filter((_, i) => i % 2 === 0)) post(kit, x, z, top, top + 0.8, 0.045);
    kit.add('base', rail(steps.map(({ x, top }) => v(x, top + 0.8, z)).reverse()), SLIDE_PINK);
  }
  // The deck on its legs, with a rail round it but for the way in and the way out, and a snowy roof.
  kit.add('base', new THREE.CylinderGeometry(r, r, 0.25, 28), GOLD, { at: [0, height - 0.125, 0] });
  for (let k = 0; k < 4; k++) post(kit, Math.cos(Math.PI / 4 + (k * Math.PI) / 2), Math.sin(Math.PI / 4 + (k * Math.PI) / 2), -0.5, height - 0.25, 0.11);
  const ring = (from, to) => Array.from({ length: 9 }, (_, i) => {
    const a = from + ((to - from) * i) / 8;
    return v(Math.cos(a) * (r - 0.08), height + 0.55, Math.sin(a) * (r - 0.08));
  });
  for (const [from, to] of [[0.15, Math.PI - 0.5], [Math.PI + 0.5, 5.2]]) {
    kit.add('base', rail(ring(from, to)), SLIDE_PINK);
    for (const { x, z } of [ring(from, to)[0], ring(from, to)[8]]) post(kit, x, z, height, height + 0.55, 0.045);
  }
  for (const a of [1, 2, 4, 5].map((k) => (k * Math.PI) / 3)) post(kit, Math.cos(a) * 1.2, Math.sin(a) * 1.2, height, height + 1.5, 0.07);
  kit.add('base', new THREE.ConeGeometry(1.75, 1.1, 28), 0x5ec8ff, { at: [0, height + 2.05, 0] });
  kit.add('base', new THREE.ConeGeometry(1.03, 0.65, 28), WHITE, { at: [0, height + 2.28, 0] });
  kit.add('base', new THREE.SphereGeometry(0.2, 12, 8), GOLD, { at: [0, height + 2.65, 0] });
  // The slide's pole and the posts holding it up, and its rims.
  const { x, z, high, low } = TWIST;
  post(kit, x, z, -0.5, high + 0.7, 0.14, ICE);
  kit.add('base', new THREE.SphereGeometry(0.22, 12, 8), GOLD, { at: [x, high + 0.85, z] });
  [[TWIST.r, 0, 0.25], [0, TWIST.r, 0.5], [-TWIST.r, 0, 0.75]].forEach(([dx, dz, k]) => post(kit, x + dx, z + dz, -0.5, high - k * (high - low) - 0.05, 0.08));
  const [floor, side, lift] = [v(), v(), v()];
  for (const edge of [-1, 1]) {
    const points = Array.from({ length: 81 }, (_, i) => {
      across(curve, i / 80, floor, side, lift);
      return round((edge * CURL) / 2, floor, side, lift, v());
    });
    kit.add('base', rail(points, 0.07), WHITE);
  }
  return kit.build();
}

// A penguin `color`, its dark parts painted in.
function painted(layers, color) {
  const c = new THREE.Color(color);
  const tint = layers.tint.clone();
  const colors = tint.attributes.color;
  for (let i = 0; i < colors.count; i++) colors.setXYZ(i, c.r, c.g, c.b);
  const base = mergeGeometries([tint, layers.base]);
  const { shadowVertices } = layers.base.userData;
  if (shadowVertices !== undefined) base.userData.shadowVertices = tint.attributes.position.count + shadowVertices;
  return model({ base });
}

export const slide = {
  season: 'winter',
  r: 9.5,
  bare: (d) => d < 9.5,

  create(world, site) {
    const ground = layout(site);
    const tower = new THREE.Group();
    world.root.add(ground.put(tower, TOWER, 0));
    tower.updateMatrixWorld(true);
    const towerUp = UP.clone().applyQuaternion(tower.quaternion);
    const inTower = (x, z, lift = 0) => tower.worldToLocal(ground.spot(x, z, lift));
    const curve = slidePath(inTower(OUT.x, OUT.z, 0.08));
    tower.add(model(frame(curve)), chute(curve));

    // The rink, with a rim round it and a shine or two on it.
    const ellipse = (inner, outer, rings) => new THREE.RingGeometry(inner, outer, 64, rings).rotateX(-Math.PI / 2).scale(RINK.rx, 1, RINK.rz).translate(RINK.x, 0, RINK.z);
    world.root.add(ground.decal(ellipse(0, 1, 12), 0xb8e4ff), ground.decal(ellipse(0.97, 1.05, 1), 0x7cc4f0, 0.06));
    [[4, -2.4, 0.4, 1.4], [5.6, -0.6, 0.5, 1], [6.4, -2.6, 0.35, 0.8]].forEach(([x, z, yaw, length]) =>
      world.root.add(ground.decal(new THREE.PlaneGeometry(length, 0.08).rotateX(-Math.PI / 2).rotateY(yaw).translate(x, 0, z), WHITE, 0.07)));

    // The tower, its steps, the slide and where it runs out are in the bell's way.
    const solid = (x, z, r) => world.colliders.push({ dir: ground.dirAt(TOWER + x, z), r });
    solid(0, 0, 1.6);
    for (const x of [-1.9, -2.8, -3.7, -4.5]) solid(x, 0, 0.75);
    solid(TWIST.x, TWIST.z, 2.1);
    solid(4.2, OUT.z, 0.45);

    // One go round, a leg at a time: each how long it takes, and where along it a penguin is, a
    // share `f` of the way, in the tower's space or out on the ground, on its belly or not, and how
    // high it's hopping.
    const foot = inTower(...BACK.at(-1));
    const climb = [foot, ...steps.map(({ x, top }) => v(x, top, 0)).reverse(), v(-DECK.r + 0.3, DECK.height, 0)];
    const top = curve.getPointAt(0);
    const slideLength = curve.getLength();
    const slideTime = (2 * slideLength) / (SLIDE.from + SLIDE.to);
    const rinkTime = (2 * (STOP - OUT.x)) / SLIDE.to;
    const back = BACK.map(([x, z]) => new THREE.Vector2(x, z));
    const backLength = back.slice(1).reduce((sum, p, i) => sum + p.distanceTo(back[i]), 0);
    const flat = new THREE.Vector2();
    const legs = [
      { time: HOP * (climb.length - 1), place(f, out) {
        const i = Math.min(climb.length - 2, Math.floor(f * (climb.length - 1)));
        const g = f * (climb.length - 1) - i;
        out.lerpVectors(climb[i], climb[i + 1], g);
        return { inside: true, lift: Math.sin(Math.PI * g) * 0.35 };
      } },
      { time: top.distanceTo(climb.at(-1)) / WADDLE, place: (f, out) => (out.lerpVectors(climb.at(-1), top, f), { inside: true, waddle: true }) },
      { time: LOOK, place: (f, out) => (out.copy(top), { inside: true, lift: Math.abs(Math.sin(f * Math.PI * 3)) * 0.12 }) },
      { name: 'whee', time: slideTime, place(f, out) {
        const t = f * slideTime;
        const s = SLIDE.from * t + ((SLIDE.to - SLIDE.from) / slideTime) * t * t * 0.5;
        curve.getPointAt(Math.min(1, s / slideLength), out);
        return { inside: true, belly: true, lift: t < 0.25 ? Math.sin((Math.PI * t) / 0.25) * 0.3 : 0 };
      } },
      { name: 'swoosh', time: rinkTime, place: (f, out) => (ground.spot(OUT.x + (STOP - OUT.x) * (1 - (1 - f) ** 2), OUT.z, 0.02, out), { belly: true }) },
      { time: REST, place: (f, out) => (ground.spot(STOP, OUT.z, 0.02, out), { belly: f < 0.6 }) },
      { time: backLength / WALK, place(f, out) {
        let left = f * backLength;
        let i = 0;
        while (i < back.length - 2 && left > back[i].distanceTo(back[i + 1])) {
          left -= back[i].distanceTo(back[i + 1]);
          i++;
        }
        flat.lerpVectors(back[i], back[i + 1], Math.min(1, left / back[i].distanceTo(back[i + 1])));
        return (ground.spot(flat.x, flat.y, 0, out), { waddle: true });
      } },
    ];
    const LOOP = legs.reduce((sum, leg) => sum + leg.time, 0);
    // Where a penguin is `time` into its go round, in the world, which leg it's on and how it's
    // getting along.
    function where(time, out) {
      let left = ((time % LOOP) + LOOP) % LOOP;
      let leg = 0;
      while (leg < legs.length - 1 && left > legs[leg].time) left -= legs[leg++].time;
      const how = legs[leg].place(Math.min(1, left / legs[leg].time), out);
      if (how.inside) tower.localToWorld(out);
      return { ...how, leg };
    }

    const models = { standing: penguin(), lying: bellyPenguin() };
    const penguins = PENGUINS.map(({ color, size }, i) => {
      const standing = painted(models.standing, color);
      const lying = painted(models.lying, color);
      const object = new THREE.Group().add(standing, lying);
      object.scale.setScalar(size);
      world.root.add(object);
      const offset = (i * LOOP) / PENGUINS.length;
      return { object, standing, lying, offset, size, leg: where(offset, v()).leg, facing: v(1, 0, 0).applyQuaternion(tower.quaternion), up: v(), joy: Infinity, jumping: false };
    });
    // The way back round, from the rink to the foot of the steps, walking on the snow.
    const homeward = legs.at(-1);
    const [at, next, ahead, x, y, dir] = [v(), v(), v(), v(), v(), v()];
    const basis = new THREE.Matrix4();
    const twirl = new THREE.Quaternion();

    function update(t, dt, bell, on) {
      const near = arcBetween(bell.dir, site.dir) < HEAR;
      for (const p of penguins) {
        const time = t + p.offset;
        const how = where(time, at);
        where(time + 0.05, next);
        if (how.leg !== p.leg && legs[how.leg].name && near) on(legs[how.leg].name, at.clone());
        p.leg = how.leg;
        p.up.copy(how.inside ? towerUp : at).normalize();
        ahead.subVectors(next, at);
        if (how.belly && ahead.lengthSq() > 1e-8) {
          // On its belly, it lies along the way it's going, downhill and all.
          p.facing.copy(ahead).normalize();
          x.crossVectors(p.up, p.facing).normalize();
          y.crossVectors(p.facing, x);
          p.object.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, p.facing));
        } else {
          if (ahead.lengthSq() > 1e-8) turnToward(p.facing, ahead.normalize(), p.up, 1 - Math.exp(-10 * dt));
          standUp(p.up, p.facing, p.object.quaternion);
        }
        const bob = how.waddle ? Math.abs(Math.sin(time * 9)) * 0.1 : 0;
        // Jumping for joy, it giggles and twirls right round.
        const joy = THREE.MathUtils.clamp((t - p.joy) / JOY.time, 0, 1);
        if (joy > 0 && !p.jumping && near) on('whee', at.clone());
        p.jumping = joy > 0 && joy < 1;
        if (p.jumping) p.object.quaternion.multiply(twirl.setFromAxisAngle(UP, joy * Math.PI * 2));
        if (joy === 1) p.joy = Infinity;
        p.object.position.copy(at).addScaledVector(p.up, (how.lift ?? 0) + bob + Math.sin(joy * Math.PI) * JOY.high);
        p.standing.visible = !how.belly;
        p.lying.visible = Boolean(how.belly);
        if (legs[how.leg] === homeward) world.prints.walk(p, dir.copy(at).normalize(), p.facing, 0.45 * p.size);
      }
    }
    // A ring at `dir`: its wave gets to each penguin walking back round out to its reach.
    function ring(t, ringDir) {
      for (const p of penguins) {
        const far = arcBetween(dir.copy(p.object.position).normalize(), ringDir);
        if (legs[p.leg] === homeward && p.joy === Infinity && far < FIND_REACH) p.joy = t + far / WAVE_SPEED;
      }
    }
    // A spot to watch from, across the rink from the tower.
    return { update, ring, start: ground.dirAt(0, 6) };
  },
};
