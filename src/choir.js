import * as THREE from 'three';
import { savedVector } from './adventure.js';
import { createBell } from './bell.js';
import { findHidingSpot, pickHidingSites } from './hunt.js';
import { around, findWay } from './pathing.js';
import { isBlocked, moundUnder, pushOut } from './physics.js';
import { addSnooze } from './snooze.js';
import { NORTH, arcBetween, flatten, pointAt, standUp, stepFrom, tangentAt, travel, turnToward } from './sphere.js';
import { groundAt } from './terrain.js';

// Little ringers' bell friends: seven bells, each with its own colour and its own note of the
// song, from the big low G to the little high A. They dash off to hide, each by a different game or
// landmark round Wibblewom, potter about at their spots by day and fall asleep there at night. Bump into one, or ring
// anywhere near it, to find it, awake or asleep, and it hops along behind Bellamy. Once they're all found, lead them to the
// Jingle Tower and they join the choir there.
export const NOTES = [
  { name: 'G', freq: 392, color: 0xc77dff },
  { name: 'C', freq: 523.25, color: 0xff5d73 },
  { name: 'D', freq: 587.33, color: 0xff9f45 },
  { name: 'E', freq: 659.25, color: 0xffe156 },
  { name: 'F', freq: 698.46, color: 0x7be07b },
  { name: 'high G', freq: 783.99, color: 0x5ec8ff },
  { name: 'A', freq: 880, color: 0x7a7cff },
];
// How far a ring's wave spreads out over the ground from where it rang, and how fast. It finds one
// once it reaches its rim, about this far out from its middle.
export const FIND_REACH = 16;
export const WAVE_SPEED = 22.5;
const RIM = 0.8;
// How close the bell has to come to bump into one.
export const TOUCH_REACH = 2.5;
// How close to the tower the bell has to come for the friends following it to go home.
export const TOWER_REACH = 12;
// Where they stand at home: in a ring this far along the ground from the tower's middle.
const SLOT_REACH = 7;
// How far apart they hop in a line behind the bell.
const GAP = 2.8;
const TRAIL_STEP = 0.4;
// How deep they float when they swim.
export const FLOAT = 0.55;
// Before they dash off to hide, they stand in a ring with the bell, this far across from the
// ring's middle.
const GATHER_REACH = 3.2;
// Off to hide, they set off `wait` seconds after the bell's out and about and `gap` apart, and
// dash this fast, this wide, round anything in the way. Once they're there, out of sight of the
// bell or have been at it this long, they're hiding at their spots.
export const SEND_OFF = { wait: 1.4, gap: 0.15 };
const DASH = 9;
const DASH_RADIUS = 0.8;
const ARRIVE = 0.4;
const OUT_OF_SIGHT = 45;
const DASH_TIME = 20;
// Hiding, they potter about this far from their spots at this speed, resting a while in between.
const WANDER = { reach: 2.5, speed: 2, rest: [1, 4] };
// Hiding, they fall asleep where they are once it's this dark, and wake once it's lighter. Awake,
// they ring their bells every so often, this many seconds apart.
const BEDTIME = 0.5;
const CHIME = [3, 6];

const toward = new THREE.Vector3();
const before = new THREE.Vector3();
const way = new THREE.Vector3();

// Whether a friend's been found, following the bell or at home.
export const found = (friend) => friend.state === 'following' || friend.state === 'home';
// Whether a friend's asleep where it hides, with it `dark` out, from 0 by day to 1 at night.
export const asleep = (friend, dark) => friend.state === 'hiding' && dark >= BEDTIME;

function hidingFriend(note, index, spot, rng) {
  return {
    ...note, index, spot, dir: spot.dir.clone(), state: 'hiding', place: 0,
    heading: tangentAt(spot.dir, rng() * Math.PI * 2), side: 1, goal: null, rest: rng() * WANDER.rest[1], chime: rng() * CHIME[1],
  };
}

// Hide every friend somewhere new, each right by a game or landmark of its own, spread out over
// the seasons, far apart and away from `avoid`. Each one given where it stands, in `from`, dashes
// there first.
export function hideFriends(world, rng, avoid = [], from = []) {
  const sites = pickHidingSites(world.sites, rng, NOTES.length, avoid);
  return NOTES.map((note, index) => {
    const spot = findHidingSpot(world, sites[index], rng);
    const was = from[index];
    return {
      ...hidingFriend(note, index, spot, rng),
      ...(was && {
        state: 'dashing', dir: was.dir.clone(), heading: was.heading.clone(),
        wait: SEND_OFF.wait + index * SEND_OFF.gap, time: 0,
      }),
    };
  });
}

export function saveFriends(friends) {
  return friends.map(({ state, place, spot, dir, heading, wait, time }) => ({
    state, place, spot: spot.dir.toArray(), dir: dir.toArray(), heading: heading.toArray(), wait, time,
  }));
}

export function resumeFriends(saved, world, player, atTower) {
  const rng = world.hideRng;
  const spots = saved.map((friend) => savedVector(friend?.spot)?.normalize());
  const taken = [player.dir, ...spots.filter((spot) => spot?.lengthSq())];
  const ring = atTower ? gathering(player.dir, player.heading) : null;
  return NOTES.map((note, index) => {
    const before = saved[index];
    const stillFound = before?.state === 'following' || before?.state === 'home';
    const spot = spots[index];
    const validSpot = spot?.lengthSq() && (stillFound || (!groundAt(spot).liquid && !isBlocked(world.colliders, spot, DASH_RADIUS)));
    let at = spot;
    if (!validSpot) {
      const [site] = pickHidingSites(world.sites, rng, 1, taken);
      at = findHidingSpot(world, site, rng).dir;
      taken.push(at);
    }
    const friend = hidingFriend(note, index, { dir: at, height: groundAt(at).height }, rng);
    const pos = savedVector(before?.dir)?.normalize();
    const heading = savedVector(before?.heading);
    if (stillFound) {
      const place = Number.isInteger(before.place) && before.place >= 0 && before.place < NOTES.length ? before.place : index;
      const start = before.state === 'home'
        ? { dir: slots[index].dir, heading: slots[index].out }
        : ring?.[place] ?? player;
      Object.assign(friend, { state: before.state, place, dir: start.dir.clone(), heading: start.heading.clone() });
    } else if (!atTower && before?.state === 'dashing' && Number.isFinite(before.wait) && Number.isFinite(before.time)) {
      Object.assign(friend, { state: 'dashing', wait: before.wait, time: before.time });
    }
    if (!atTower && pos?.lengthSq() && (stillFound || (validSpot && !isBlocked(world.colliders, pos, DASH_RADIUS)))) {
      friend.dir.copy(pos);
      if (heading && flatten(heading, pos).lengthSq() > 1e-8) friend.heading.copy(heading.normalize());
    }
    return friend;
  });
}

// Where the friends stand in a ring with the bell at `dir`, the ring out in front of it along
// `ahead`, each facing the bell.
export function gathering(dir, ahead) {
  const middle = stepFrom(dir, ahead, GATHER_REACH);
  const back = flatten(dir.clone().sub(middle), middle).normalize();
  return NOTES.map((_, i) => {
    const at = stepFrom(middle, back.clone().applyAxisAngle(middle, ((i + 1) / (NOTES.length + 1)) * Math.PI * 2), GATHER_REACH);
    return { dir: at, heading: flatten(dir.clone().sub(at), at).normalize() };
  });
}

// Run `friend` along toward `target` at `speed`, slowing as it gets there, round anything in
// `colliders` in the way. Returns how far it went.
function runToward(friend, target, colliders, speed, dt) {
  const left = arcBetween(friend.dir, target);
  flatten(toward.subVectors(target, friend.dir), friend.dir).normalize();
  const things = around(colliders, friend.dir);
  friend.side = findWay(things, friend.dir, toward, DASH_RADIUS, -Infinity, friend.side, way) || friend.side;
  turnToward(friend.heading, way, friend.dir, 1 - Math.exp(-8 * dt));
  const step = speed * dt * Math.min(1, left / 2);
  travel(friend.dir, way.copy(friend.heading).multiplyScalar(step), [friend.heading]);
  pushOut(friend.dir, DASH_RADIUS, things);
  return step;
}

// Once its wait's over, a friend dashes along toward its spot and hides there, or straight away
// once it's out of sight of `leader` or has been at it too long. Returns how far it went.
export function dashOff(friend, colliders, leader, dt) {
  friend.wait -= dt;
  if (friend.wait > 0) return 0;
  friend.time += dt;
  const { spot } = friend;
  if (arcBetween(friend.dir, spot.dir) < ARRIVE || friend.time > DASH_TIME || arcBetween(friend.dir, leader.dir) > OUT_OF_SIGHT) {
    Object.assign(friend, { state: 'hiding', dir: spot.dir.clone() });
    return 0;
  }
  return runToward(friend, spot.dir, colliders, DASH, dt);
}

// A hiding friend potters about near its spot, resting a while between `rng` places to go. Returns
// how far it went.
export function wander(friend, colliders, rng, dt) {
  friend.rest -= dt;
  if (friend.rest > 0) return 0;
  const { spot } = friend;
  friend.goal ??= stepFrom(spot.dir, tangentAt(spot.dir, rng() * Math.PI * 2), rng() * WANDER.reach);
  if (arcBetween(friend.dir, friend.goal) < ARRIVE) {
    friend.goal = null;
    friend.rest = WANDER.rest[0] + rng() * (WANDER.rest[1] - WANDER.rest[0]);
    return 0;
  }
  return runToward(friend, friend.goal, colliders, WANDER.speed, dt);
}

// The friends hiding and awake, with it `dark` out, whose turn it is to ring `dt` seconds on. Each
// rings again a while later, as long as `rng` says.
export function chimes(friends, dark, rng, dt) {
  return friends.filter((friend) => {
    if (friend.state !== 'hiding' || asleep(friend, dark)) return false;
    friend.chime -= dt;
    if (friend.chime > 0) return false;
    friend.chime = CHIME[0] + rng() * (CHIME[1] - CHIME[0]);
    return true;
  });
}

// Find every friend hiding within reach of the bell and line them up behind it. Returns the ones
// it found.
export function findFriends(friends, bell, reach = FIND_REACH) {
  const spotted = friends.filter((f) => f.state === 'hiding' && arcBetween(f.dir, bell.dir) < reach);
  let place = friends.filter((f) => f.state === 'following').length;
  for (const friend of spotted) Object.assign(friend, { state: 'following', place: place++ });
  return spotted;
}

// How far along the ground a ring's wave has spread `age` seconds after ringing, stopping at
// FIND_REACH.
export const waveReach = (age) => Math.min(FIND_REACH, age * WAVE_SPEED);

// Find every friend a ring at `dir` has reached `age` seconds after ringing, as its wave touches
// their rims, and line them up behind the bell. Returns the ones it found.
export const heardRing = (friends, dir, age) => findFriends(friends, { dir }, waveReach(age) + RIM);

// Once the bell brings its line of friends to the tower, with none left hiding, they all go home.
// Returns the ones that did.
export function bringHome(friends, bell) {
  if (arcBetween(bell.dir, NORTH) > TOWER_REACH || !friends.every(found)) return [];
  const arriving = friends.filter((f) => f.state === 'following');
  for (const friend of arriving) friend.state = 'home';
  return arriving;
}

// Where to look for a friend that's hiding, or off to hide.
export const hideout = (friend) => (friend.state === 'dashing' ? friend.spot.dir : friend.dir);
// The friend hiding, or off to hide, whose hideout's nearest the bell.
export const nearestHiding = (friends, bell) => friends
  .filter((f) => !found(f))
  .reduce((best, f) => (!best || hideout(f).angleTo(bell.dir) < hideout(best).angleTo(bell.dir) ? f : best), null);

// Each friend's spot at home, in a ring around the tower, with the big low bell at the front.
const slots = NOTES.map((_, i) => {
  const out = tangentAt(NORTH, Math.PI + (i / NOTES.length) * Math.PI * 2);
  return { dir: stepFrom(NORTH, out, SLOT_REACH), out };
});

// One bell model for each friend, and a draw function that stands each where it is, with it
// `dark` out: dashing off to hide once `leader` (the bell, while it's out and about) is, pottering
// about where it hides or asleep there, hopping along the line behind the bell, or at home.
export function createFriendModels(world) {
  const models = NOTES.map((note, i) => {
    const bell = createBell({ color: note.color });
    // Lower notes ring from bigger bells, none bigger than Bellamy.
    bell.object.scale.setScalar(0.95 - i * 0.035);
    bell.snooze = addSnooze(bell.object, [0, 2.3, 0], { sway: i });
    world.root.add(bell.object);
    return bell;
  });
  // Where the bell has been, newest first, for the friends to follow.
  const trail = [];

  function stepTrail(leader) {
    const step = trail[0] ? arcBetween(trail[0], leader.dir) : Infinity;
    if (step < TRAIL_STEP) return;
    trail.unshift(leader.dir.clone());
    trail.length = Math.min(trail.length, Math.ceil((NOTES.length + 1) * GAP / TRAIL_STEP) + 2);
  }

  // Hop `friend` part of the way to `target` over `dt` seconds, turning to face where it's going
  // while it's on the move. Returns how far it went.
  function hopToward(friend, target, rate, dt) {
    before.copy(friend.dir);
    friend.dir.lerp(target, 1 - Math.exp(-rate * dt)).normalize();
    const moved = arcBetween(before, friend.dir);
    flatten(toward.subVectors(friend.dir, before), friend.dir);
    if (moved > dt * 0.8) turnToward(friend.heading, toward.normalize(), friend.dir, 1 - Math.exp(-10 * dt));
    return moved;
  }

  return {
    models,
    clearTrail() { trail.length = 0; },
    draw(friends, leader, t, dt, dark) {
      if (leader) stepTrail(leader);
      for (const friend of friends) {
        const bell = models[friend.index];
        const sleeping = asleep(friend, dark);
        let moved = 0;
        if (friend.state === 'dashing' && leader) {
          moved = dashOff(friend, world.colliders, leader, dt);
        } else if (friend.state === 'hiding' && !sleeping) {
          moved = wander(friend, world.colliders, Math.random, dt);
        } else if (friend.state === 'following' && leader) {
          // Hop along the bell's trail to its place in line, or, before the trail's that long,
          // just toward the bell until it's that far behind.
          const behind = (friend.place + 1) * GAP;
          const back = Math.round(behind / TRAIL_STEP);
          const target = trail[back] ?? (arcBetween(friend.dir, leader.dir) > behind ? leader.dir : friend.dir);
          moved = hopToward(friend, target, 7, dt);
        } else if (friend.state === 'home') {
          const slot = slots[friend.index];
          moved = hopToward(friend, slot.dir, 3, dt);
          if (moved < dt * 0.8) turnToward(friend.heading, slot.out, friend.dir, 1 - Math.exp(-4 * dt));
        }
        flatten(friend.heading, friend.dir).normalize();
        // They hop along the ground, leaving footprints in the snow, up and over mounds, and swim
        // across ponds.
        const ground = groundAt(friend.dir);
        const swimming = ground.liquid === 'water';
        const over = moundUnder(world.platforms, friend.dir, bell.radius, ground.height);
        if (!ground.liquid && over <= ground.height) world.prints.walk(friend, friend.dir, friend.heading, bell.object.scale.x);
        pointAt(friend.dir, Math.max(ground.height - (swimming ? FLOAT : 0), over), bell.object.position);
        standUp(friend.dir, friend.heading, bell.object.quaternion);
        bell.animate({ t, dt, speed: dt > 0 ? moved / dt : 0, grounded: true, vy: 0, asleep: sleeping, swimming });
        bell.snooze(t, sleeping);
      }
    },
  };
}
