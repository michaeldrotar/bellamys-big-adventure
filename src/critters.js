import * as THREE from 'three';
import { FIND_REACH, WAVE_SPEED } from './choir.js';
import { toon } from './materials.js';
import { randomDirection } from './noise.js';
import { isBlocked } from './physics.js';
import { Kit, bellGeometry, layerMaterial, smiley } from './props.js';
import { seasonAt } from './seasons.js';
import { PLANET_RADIUS, arcBetween, flatten, pointAt, standUp, stepFrom, tangentAt, travel, turnToward } from './sphere.js';
import { WATER_LEVEL, groundAt } from './terrain.js';
import { extentFromOrigin, prepareCopyShadows, setCopy, showCopies } from './visibility.js';

// Little creatures that wander the planet so it feels alive.

const sphere = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);

function dinglet() {
  const kit = new Kit();
  kit.add('tint', bellGeometry(0.5, 0.8, 16), 0xffffff, { at: [0, 0.12, 0] });
  kit.add('base', sphere(0.1), 0xc9952a, { at: [0, 0.1, 0] });
  kit.add('base', new THREE.TorusGeometry(0.09, 0.035, 6, 12), 0xffcf3d, { at: [0, 0.98, 0] });
  for (const side of [-1, 1]) {
    kit.add('base', sphere(0.065), 0x2b1a2f, { at: [side * 0.13, 0.52, 0.34], scale: [1, 1.3, 0.6], castShadow: false });
    kit.add('base', sphere(0.02, 6, 4), 0xffffff, { at: [side * 0.13 + 0.02, 0.56, 0.38], castShadow: false });
    kit.add('base', sphere(0.05), 0xff8fb8, { at: [side * 0.23, 0.43, 0.32], scale: [1.3, 0.8, 0.5], castShadow: false });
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

// A bell balloon on a string, `color` all over, or white to tint.
export function balloon(color = 0xffffff) {
  return new Kit()
    .add('tint', bellGeometry(0.8, 1.2, 20), color, { at: [0, 0, 0] })
    .add('base', new THREE.TorusGeometry(0.12, 0.04, 6, 12), 0xffcf3d, { at: [0, 1.28, 0] })
    .add('base', new THREE.CylinderGeometry(0.015, 0.015, 2.2, 4), 0xffffff, { at: [0, -1.05, 0] })
    .add('base', sphere(0.14), 0xc9952a, { at: [0, 0.1, 0] })
    .build();
}

const INK = 0x2b1a2f;
const PINK = 0xff9fc0;
const ORANGE = 0xffa53d;
// A face on the front of a round head `r` across at `at`, squashed by `scale`.
const faceOn = (kit, at, r, size, scale = [1, 1, 1]) =>
  smiley(kit, {
    y: at[1] - r * 0.2,
    size,
    depth: (x, y) => at[2] + scale[2] * r * Math.sqrt(Math.max(0, 1 - (x / (r * scale[0])) ** 2 - ((y - at[1]) / (r * scale[1])) ** 2)),
  });

export function bunny() {
  const kit = new Kit();
  kit.add('tint', sphere(0.38, 14, 10), 0xffffff, { at: [0, 0.38, -0.08], scale: [1, 0.95, 1.15] });
  kit.add('tint', sphere(0.3, 14, 10), 0xffffff, { at: [0, 0.8, 0.18] });
  for (const side of [-1, 1]) {
    kit.add('tint', new THREE.CapsuleGeometry(0.08, 0.42, 4, 8), 0xffffff, { at: [side * 0.12, 1.24, 0.1], rot: [-0.2, 0, -side * 0.18] });
    kit.add('base', new THREE.CapsuleGeometry(0.045, 0.32, 4, 6), PINK, { at: [side * 0.12, 1.24, 0.16], rot: [-0.2, 0, -side * 0.18], scale: [1, 1, 0.5] });
    kit.add('tint', sphere(0.1, 8, 6), 0xffffff, { at: [side * 0.17, 0.06, 0.18], scale: [1, 0.55, 1.6] });
  }
  kit.add('base', sphere(0.13, 8, 6), 0xffffff, { at: [0, 0.38, -0.52] });
  faceOn(kit, [0, 0.8, 0.18], 0.3, 0.32);
  kit.add('base', sphere(0.04, 6, 4), PINK, { at: [0, 0.79, 0.48], castShadow: false });
  return kit.build();
}

function duck() {
  const kit = new Kit();
  kit.add('tint', sphere(0.4, 14, 10), 0xffffff, { at: [0, 0.35, 0], scale: [1, 0.8, 1.3] });
  kit.add('tint', new THREE.ConeGeometry(0.16, 0.3, 8), 0xffffff, { at: [0, 0.5, -0.5], rot: [-1, 0, 0] });
  for (const side of [-1, 1]) kit.add('tint', sphere(0.3, 10, 6), 0xffffff, { at: [side * 0.34, 0.4, -0.05], scale: [0.35, 0.6, 1] });
  kit.add('tint', sphere(0.26, 14, 10), 0xffffff, { at: [0, 0.82, 0.3] });
  faceOn(kit, [0, 0.82, 0.3], 0.26, 0.3);
  kit.add('base', sphere(0.13, 10, 6), ORANGE, { at: [0, 0.76, 0.56], scale: [1, 0.4, 1.2] });
  return kit.build();
}

function bird() {
  const kit = new Kit();
  kit.add('tint', sphere(0.3, 14, 10), 0xffffff, { at: [0, 0.38, 0], scale: [1, 1, 1.15] });
  kit.add('base', sphere(0.22, 10, 8), 0xfff3e0, { at: [0, 0.3, 0.13] });
  for (const side of [-1, 1]) {
    kit.add('tint', sphere(0.2, 8, 6), 0xffffff, { at: [side * 0.28, 0.38, -0.05], rot: [0.3, 0, 0], scale: [0.3, 0.7, 1.1] });
    kit.add('base', new THREE.CylinderGeometry(0.02, 0.02, 0.14, 4), ORANGE, { at: [side * 0.08, 0.07, 0] });
  }
  kit.add('tint', sphere(0.22, 8, 6), 0xffffff, { at: [0, 0.48, -0.38], rot: [-0.6, 0, 0], scale: [0.5, 0.15, 1] });
  faceOn(kit, [0, 0.42, 0], 0.3, 0.28, [1, 1, 1.15]);
  kit.add('base', new THREE.ConeGeometry(0.06, 0.16, 6), ORANGE, { at: [0, 0.44, 0.4], rot: [Math.PI / 2, 0, 0] });
  return kit.build();
}

export function penguin() {
  const kit = new Kit();
  kit.add('tint', sphere(0.4, 14, 10), 0xffffff, { at: [0, 0.52, 0], scale: [1, 1.3, 0.95] });
  kit.add('base', sphere(0.32, 12, 10), 0xffffff, { at: [0, 0.46, 0.1], scale: [1, 1.3, 0.95] });
  kit.add('base', sphere(0.24, 12, 8), 0xffffff, { at: [0, 0.84, 0.16], scale: [1.1, 0.9, 1] });
  for (const side of [-1, 1]) {
    kit.add('tint', sphere(1, 8, 6), 0xffffff, { at: [side * 0.4, 0.5, 0], rot: [0, 0, side * 0.4], scale: [0.09, 0.3, 0.18] });
    kit.add('base', sphere(1, 8, 4), ORANGE, { at: [side * 0.14, 0.03, 0.16], scale: [0.11, 0.04, 0.17] });
  }
  faceOn(kit, [0, 0.84, 0.16], 0.24, 0.3, [1.1, 0.9, 1]);
  kit.add('base', new THREE.ConeGeometry(0.06, 0.16, 6), ORANGE, { at: [0, 0.8, 0.44], rot: [Math.PI / 2, 0, 0] });
  return kit.build();
}

// A penguin sliding along on its belly, head up, flippers out and feet trailing behind.
export function bellyPenguin() {
  const kit = new Kit();
  kit.add('tint', sphere(0.4, 14, 10), 0xffffff, { at: [0, 0.36, -0.1], scale: [1, 0.9, 1.35] });
  kit.add('base', sphere(0.32, 12, 10), 0xffffff, { at: [0, 0.26, -0.05], scale: [1.05, 0.85, 1.35] });
  kit.add('tint', sphere(0.26, 12, 8), 0xffffff, { at: [0, 0.6, 0.36] });
  kit.add('base', sphere(0.24, 12, 8), 0xffffff, { at: [0, 0.6, 0.44], scale: [1.1, 0.9, 1] });
  for (const side of [-1, 1]) {
    kit.add('tint', sphere(1, 8, 6), 0xffffff, { at: [side * 0.5, 0.36, -0.15], rot: [0, 0, -side * 1.25], scale: [0.09, 0.3, 0.18] });
    kit.add('base', sphere(1, 8, 4), ORANGE, { at: [side * 0.13, 0.2, -0.64], rot: [-1, 0, 0], scale: [0.11, 0.04, 0.17] });
  }
  faceOn(kit, [0, 0.6, 0.44], 0.24, 0.3, [1.1, 0.9, 1]);
  kit.add('base', new THREE.ConeGeometry(0.06, 0.16, 6), ORANGE, { at: [0, 0.57, 0.72], rot: [Math.PI / 2, 0, 0] });
  return kit.build();
}

// A glowing bug.
function wisp(outer, inner) {
  return new Kit()
    .add('glow', sphere(0.22, 10, 8), outer)
    .add('glow', sphere(0.12, 8, 6), inner, { at: [0, 0.05, 0.08] })
    .build();
}

// Swarms that only come out at `night` grow in as it gets dark. `pal`s come and play with the bell.
// Critters with a `voice` call out in it, and spin round and giggle when they're booped; some can go
// on water or ice, if it's where they `swim`, and ducks keep to their `pond` till they make friends.
// Critters with a `belly` to slide on dive onto it and slide across the ice. A ring's wave reaching
// critters sets them twirling and hopping for joy and looking round at the bell, and ones that
// `flutter` fly up that high and back down. Ones with `feet` leave footprints in the snow, that
// many times the size of Bellamy's for each one of their own size.
export const SWARMS = [
  { name: 'bunnies', body: bunny(), season: 'spring', count: 30, speed: 2.6, size: [1.2, 1.5], hop: 0.7, mood: 'pal', voice: 'bunny', feet: 0.45,
    palette: [0xffffff, 0xf3e3d3, 0xe0d6f0, 0xffe0ec] },
  { name: 'ducks', body: duck(), season: 'summer', count: 30, speed: 1.8, size: [1.1, 1.4], hop: 0.25, mood: 'pal', voice: 'duck', swim: 'water', pond: true, feet: 0.4,
    palette: [0xffe156, 0xfff3b0, 0xffffff] },
  { name: 'birds', body: bird(), count: 50, speed: 2.2, size: [0.9, 1.2], hop: 0.35, mood: 'pal', voice: 'bird', flutter: 2.5, feet: 0.22,
    palette: [0x5ec8ff, 0xff6f91, 0xffb347, 0xb58cff] },
  { name: 'penguins', body: penguin(), belly: bellyPenguin(), season: 'winter', count: 30, speed: 1.6, size: [1.2, 1.5], hop: 0.2, mood: 'pal', voice: 'penguin', swim: 'ice', feet: 0.45,
    palette: [0x3d4b7a, 0x4b3d7a, 0x2f6a80] },
  { name: 'dinglets', body: dinglet(), count: 70, speed: 2.4, size: [0.8, 1.2], hop: 0.9, mood: 'shy', voice: 'dinglet', feet: 0.35,
    palette: [0xfff1a8, 0xffb3d9, 0xc9b3ff, 0x9fe3ff, 0xa8f0c6] },
  { name: 'butterflies', ...butterfly(), season: ['spring', 'summer'], count: 90, speed: 3, size: [0.8, 1.3], fly: [1.2, 4], flap: [13, 0.9], flutter: 2,
    palette: [0xff8fb8, 0xfff08a, 0x9fd8ff, 0xc9a0ff, 0xffb37a] },
  { name: 'fireflies', body: wisp(0xd8ff6a, 0xfffcc0), night: true, count: 160, speed: 1.2, size: [0.4, 0.7], fly: [0.8, 3.5], shadow: false, flutter: 1.5 },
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
const probe = new THREE.Vector3();
const lean = new THREE.Quaternion();
const SIDEWAYS = new THREE.Vector3(1, 0, 0);

// A happy critter twirls once round, and hops higher for a while.
export function cheer(c, joy) {
  c.joy = joy;
  c.spin = Math.PI * 2;
}

export const HOP_RATE = 7;
export const hopSquash = (bounce) => 0.75 + 0.25 * Math.min(1, bounce * 4);
export const wingFlap = ([speed, amplitude], t, phase) => Math.sin(t * speed + phase) * amplitude;

// Pals spot the bell and come over to say hello, then tag along for a while. Run at one and it
// dashes off for a game of chase, giggling when it's caught, and catches its breath before the next.
// In the end it wanders off, and after a rest, it'll come and say hello again. Returns how fast it
// goes, for a `distance` from the bell that's `toward` it, and steers its `heading`, the way it
// wants to go.
const PAL = { notice: 9, hello: 2.4, close: 1.5, caught: 1, lost: 24, stay: 18, dash: 2.2, breath: 1.5, rest: 20 };
export function befriend(c, distance, toward, elapsed, say) {
  c.timer -= elapsed;
  c.dash -= elapsed;
  if (c.state && distance > PAL.lost) c.state = null;
  switch (c.state) {
    case 'hello':
      c.heading.lerp(toward, 0.3);
      if (distance > PAL.hello) return 2;
      c.state = 'follow';
      c.timer = PAL.stay;
      cheer(c, 1);
      say('hello');
      return 1;
    case 'follow':
      if (c.timer < 0) {
        c.state = null;
        c.timer = PAL.rest;
        return 1;
      }
      if (distance < PAL.close && c.dash < -PAL.breath) {
        c.state = 'dash';
        c.dash = PAL.dash;
        say('giggle');
        return 1;
      }
      if (distance < 3.5) return 0.3;
      c.heading.lerp(toward, 0.25);
      return THREE.MathUtils.clamp(distance / 2.5, 1.5, 4.5);
    case 'dash':
      c.heading.lerp(toward.negate(), 0.35);
      if (distance < PAL.caught) {
        cheer(c, 1.5);
        c.dash = 0;
        say('giggle');
      } else if (c.dash > 0) {
        return 2.6;
      }
      c.state = 'follow';
      return 1;
    default:
      if (c.timer < 0 && distance < PAL.notice) {
        c.state = 'hello';
        say('hi');
      }
      return 1;
  }
}

// Penguins run at the ice, dive onto their bellies and slide across it, slowing a little at a time,
// and get back up once they're slow or off the ice, for a rest before the next go.
const SLIDE = { look: 3, reach: 1.2, runUp: 0.5, run: 2.6, dive: 0.4, push: 7, ice: 0.25, land: 4, up: 1.2, rest: [1.5, 4] };

// How fast a penguin goes, walking at `walk`, with ice `ahead` this far along the way it's facing
// (0 right under it, Infinity nowhere near): walking, running up, diving or sliding on its belly.
export function bellySlide(c, walk, ahead, elapsed) {
  c.dive = Math.max(0, c.dive - elapsed);
  if (c.glide > 0) {
    if (c.dive <= 0) c.glide *= Math.exp(-(ahead === 0 ? SLIDE.ice : SLIDE.land) * elapsed);
    if (c.glide > walk * SLIDE.up) return c.glide;
    c.glide = 0;
    c.rest = SLIDE.rest[0] + Math.random() * (SLIDE.rest[1] - SLIDE.rest[0]);
  }
  c.rest -= elapsed;
  if (c.rest > 0 || ahead > SLIDE.look) {
    c.run = 0;
    return walk;
  }
  c.run += elapsed;
  if (c.run > SLIDE.runUp && ahead < SLIDE.reach) Object.assign(c, { glide: SLIDE.push, dive: SLIDE.dive, run: 0 });
  return walk * SLIDE.run;
}

// How far along the way a critter's facing the nearest ice is, as `bellySlide` wants it.
function iceAhead(c) {
  for (let s = 0; s <= SLIDE.look; s++) if (groundAt(s ? stepFrom(c.dir, c.facing, s, probe) : c.dir).liquid === 'ice') return s;
  return Infinity;
}

const CHATTER_REACH = 18;
// How fast critters turn, in radians a second, and how fast they twirl when they're happy, so
// they always turn smoothly and never flip round.
const TURN_SPEED = 4;
const TWIRL_SPEED = 9;

// `count` of something built from a kit's `layers`, drawn together in `group`, each with its tint in
// its own one of `colors`.
export function instanced(group, layers, count, { colors, shadow, doubleSided = false }) {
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
    while (groundAt(dir).liquid !== (def.pond ? def.swim : null) || isBlocked(world.colliders, dir, 0.6) || offSeason(dir));
    const heading = tangentAt(dir, rng() * Math.PI * 2);
    critters.push({
      dir,
      heading,
      // The way it's facing and going, turning toward its heading.
      facing: heading.clone(),
      // Which way to go round something in the way, and for how much longer.
      away: new THREE.Vector3(),
      detour: 0,
      side: 1,
      spin: 0,
      turn: 0,
      phase: rng() * 10,
      size: rng.range(...def.size),
      altitude: def.fly ? rng.range(...def.fly) : 0,
      speed: def.speed * rng.range(0.7, 1.3),
      lag: 0,
      state: null,
      timer: 0,
      dash: 0,
      joy: 0,
      bounds: new THREE.Sphere(),
      pose: new THREE.Matrix4(),
      flap: 0,
      lying: false,
      // Sliding on its belly: how far it's run up, how fast it's sliding, what's left of its dive,
      // how long till the next go, and how far down on its belly it is, from 0 up to 1 lying down.
      run: 0,
      glide: 0,
      dive: 0,
      rest: 0,
      belly: 0,
      // When a ring's wave gets to it, and how much of its flutter up is left, from 1 down to 0.
      heard: Infinity,
      flutter: 0,
    });
  }
  const colors = critters.map((c) => (c.color = new THREE.Color(rng.pick(def.palette ?? [0xffffff]))));
  const options = { colors, shadow: def.shadow };
  const bodies = instanced(group, def.body, def.count, options);
  const bellies = def.belly ? instanced(group, def.belly, def.count, options) : [];
  const wings = def.wing ? [0, 1].map(() => instanced(group, def.wing, def.count, { ...options, doubleSided: true })) : [];
  const standing = [];
  const sliding = [];
  const shadowOnly = [];
  // Measure from the feet so this includes either wing at any flap angle.
  const bodyExtent = extentFromOrigin([...bodies, ...wings.flat()]);
  const bellyExtent = extentFromOrigin(bellies);
  const casts = group.children.some((mesh) => mesh.castShadow);
  if (def.voice) {
    for (const mesh of [...bodies, ...bellies]) {
      // They wander everywhere, so a tap could find them anywhere.
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), PLANET_RADIUS + 20);
      const slots = bodies.includes(mesh) ? standing : sliding;
      mesh.userData.boop = (i) => {
        cheer(slots[i], 1.5);
        return { at: new THREE.Vector3().setFromMatrixPosition(mesh.getMatrixAt(i, matrix)), voice: def.voice };
      };
      world.boopables.push(mesh);
    }
  }
  prepareCopyShadows(group.children);
  world.root.add(group);

  let frame = 0;
  // Every few seconds by day, one near the bell chatters away.
  let chatter = 3;
  // Whether one has said hi to the last ring yet.
  let greeted = true;
  function update(t, dt, player, dark, say) {
    frame++;
    const shown = def.night ? dark : 1;
    group.visible = shown > 0.01;
    if (!group.visible) return;
    chatter -= dt;
    if (def.voice && chatter < 0) {
      chatter = 2 + Math.random() * 5;
      const near = dark < 0.5 && critters.find((c) => arcBetween(c.dir, player.dir) < CHATTER_REACH);
      if (near) say(def.voice, 'chatter', near.dir);
    }
    critters.forEach((c, i) => {
      // Critters far from the bell move in occasional bigger steps to save time.
      c.lag += dt;
      const far = c.dir.dot(player.dir) < 0.8;
      if (far && (frame + i) % 6) return;
      const elapsed = c.lag;
      c.lag = 0;
      up.copy(c.dir);

      // Wandering about, it turns this way and that, but sliding on its belly, it keeps straight on.
      if (!c.glide) {
        c.turn = THREE.MathUtils.clamp(c.turn + (Math.random() - 0.5) * elapsed * 6, -1.5, 1.5);
        c.heading.applyAxisAngle(up, c.turn * elapsed);
      }
      let speed = c.speed;
      const distance = arcBetween(c.dir, player.dir);
      flatten(toward.copy(player.dir).sub(c.dir), up).normalize();
      if (t >= c.heard) {
        c.heard = Infinity;
        cheer(c, 1.5);
        c.heading.copy(toward);
        c.flutter = 1;
        if (def.voice && !greeted) say(def.voice, 'hi', c.dir);
        greeted = true;
      }
      c.flutter = Math.max(0, c.flutter - elapsed * 0.5);
      if (def.mood === 'pal') {
        speed *= befriend(c, distance, toward, elapsed, (what) => say(def.voice, what, c.dir));
      } else if (def.mood === 'shy' && distance < 7) {
        c.heading.lerp(toward.negate(), 0.2);
        speed *= 2;
      }
      if (def.belly) speed = bellySlide(c, speed, iceAhead(c), elapsed);
      c.joy = Math.max(0, c.joy - elapsed);
      if (c.detour > 0) {
        c.detour -= elapsed;
        c.heading.copy(c.away);
      }
      flatten(c.heading, up).normalize();
      // Turn smoothly to face the way it wants to go, or twirl round when it's happy.
      if (c.spin > 0) {
        const twirl = Math.min(c.spin, TWIRL_SPEED * elapsed);
        c.spin -= twirl;
        c.facing.applyAxisAngle(up, twirl);
      } else {
        // Sliding along, it hardly turns at all.
        turnToward(c.facing, c.heading, up, 1 - Math.exp(-6 * elapsed), TURN_SPEED * elapsed * (c.glide > 0 ? 0.15 : 1));
      }
      flatten(c.facing, up).normalize();
      const wasWet = groundAt(c.dir).liquid;
      before.copy(c.dir);
      travel(c.dir, step.copy(c.facing).multiplyScalar(speed * elapsed), [c.heading, c.facing, c.away]);
      const ground = groundAt(c.dir);
      const keepOut = ground.liquid ? ground.liquid !== def.swim : def.pond && wasWet && !c.state;
      if (offSeason(c.dir) || (!def.fly && (keepOut || isBlocked(world.near(c.dir), c.dir, 0.4)))) {
        // Something's in the way: stay put and go round it, always turning the same way, rather
        // than turning straight back into it.
        c.dir.copy(before);
        c.glide = 0;
        if (c.detour <= 0) c.side = c.turn < 0 ? -1 : 1;
        c.away.copy(c.facing).applyAxisAngle(up, c.side * 1.9);
        c.detour = 1 + Math.random();
      }
      up.copy(c.dir);
      for (const v of [c.heading, c.facing, c.away]) flatten(v, up).normalize();

      c.phase += elapsed * (def.hop ? HOP_RATE : 1);
      const under = groundAt(c.dir);
      let height = Math.max(ground.height, under.height);
      let squash = 1;
      if (under.liquid === 'water' && !def.fly) {
        // Paddling along, bobbing on the ripples.
        height = WATER_LEVEL - 0.12 * c.size + Math.sin(t * 3 + c.phase) * 0.04;
      } else if (def.hop && under.liquid !== 'ice' && !c.glide) {
        // Sliding along on the ice, or hopping, higher when happy.
        const bounce = Math.abs(Math.sin(c.phase));
        height += bounce * def.hop * (1 + c.joy * 2);
        squash = hopSquash(bounce);
      } else if (!def.hop) {
        height += c.altitude + Math.sin(t * 1.5 + c.phase) * 0.6;
      }
      if (under.liquid !== 'water') height += Math.sin(c.flutter * Math.PI) * (def.flutter ?? 0);
      // Diving, it leaps forward and tips over onto its belly, then gets back up once it's done.
      c.belly += ((c.glide > 0 ? 1 : 0) - c.belly) * (1 - Math.exp(-10 * elapsed));
      const lying = c.belly >= 0.5;
      if (def.feet && !under.liquid && !lying) world.prints.walk(c, c.dir, c.facing, def.feet * c.size);
      if (c.dive > 0) height += Math.sin(Math.PI * (1 - c.dive / SLIDE.dive)) * 0.45 * c.size;
      pointAt(c.dir, height, position);
      standUp(up, c.facing, quaternion);
      if (def.belly) quaternion.multiply(lean.setFromAxisAngle(SIDEWAYS, lying ? (1 - c.belly) * 0.8 : c.belly * 1.4));
      const size = c.size * shown;
      scale.set(size * (2 - squash), size * squash, size * (2 - squash));
      c.pose.compose(position, quaternion, scale);
      c.bounds.set(position, (lying ? bellyExtent : bodyExtent) * Math.max(scale.x, scale.y, scale.z));
      c.lying = lying;
      if (def.wing) c.flap = wingFlap(def.flap, t, c.phase);
    });
  }

  function place(c) {
    const slots = c.lying ? sliding : standing;
    const i = slots.push(c) - 1;
    setCopy(c.lying ? bellies : bodies, i, c.pose, c.color);
    wings.forEach((meshes, w) => {
      flapMatrix.makeRotationZ(w ? c.flap : -c.flap);
      wingMatrix.multiplyMatrices(c.pose, flapMatrix);
      if (!w) wingMatrix.multiply(mirror);
      setCopy(meshes, i, wingMatrix, c.color);
    });
  }

  // A ring at `dir`: its wave gets to each critter out to its reach, if they're out.
  function ring(t, dir) {
    if (!group.visible) return;
    greeted = false;
    for (const c of critters) {
      const far = arcBetween(c.dir, dir);
      if (far < FIND_REACH) c.heard = t + far / WAVE_SPEED;
    }
  }

  return {
    update,
    ring,
    cull(view) {
      if (!group.visible) return;
      standing.length = sliding.length = shadowOnly.length = 0;
      for (const c of critters) {
        if (c.bounds.isEmpty()) continue;
        if (view.sees(c.bounds)) place(c);
        else if (casts && view.casts(c.bounds)) shadowOnly.push(c);
      }
      const standingVisible = standing.length;
      const slidingVisible = sliding.length;
      for (const c of shadowOnly) place(c);
      showCopies(bodies, standingVisible, standing.length);
      showCopies(bellies, slidingVisible, sliding.length);
      for (const meshes of wings) showCopies(meshes, standingVisible, standing.length);
    },
  };
}

// Returns `update(t, dt, player, dark, say)`, which moves every swarm, independently of which
// critters the camera can see, with the bell at `player` ({ dir }) and it `dark` from 0 by day to 1
// at night, `ring(t, dir)` for a ring at `dir`, and `cull(view)`. Pals `say` what they're up to: a
// `voice`, `what` and where.
export function createCritters(world, rng) {
  const swarms = SWARMS.map((def) => swarm(world, def, rng));
  return {
    update(t, dt, player, dark, say) {
      for (const swarm of swarms) swarm.update(t, dt, player, dark, say);
    },
    ring(t, dir) {
      for (const swarm of swarms) swarm.ring(t, dir);
    },
    cull(view) {
      for (const swarm of swarms) swarm.cull(view);
    },
  };
}
