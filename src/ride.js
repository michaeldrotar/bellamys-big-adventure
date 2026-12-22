import * as THREE from 'three';
import { savedVector } from './adventure.js';
import { isBlocked } from './physics.js';
import { NORTH, arcBetween, flatten, stepFrom, tangentAt, travel, turnToward } from './sphere.js';
import { groundAt } from './terrain.js';

// The Pegasus at the Jingle Tower. It sleeps in its bed on the plaza till the friends are home,
// then wakes up and wanders about near the tower. Walk into it and Bellamy hops up onto its back,
// and off it flies over every game and landmark in Wibblewom, in one big loop that starts somewhere
// new each time, round and round till Bellamy hops off. Then it flies back to its bed by the tower
// and lands. When the friends run off to hide again, it goes back to bed and back to sleep.

// Its bed is `reach` along the ground from the tower's middle. It's `size` round, and lying down
// it's `tall`, too tall to hop onto. It takes `wake` seconds to wake up, or to fall asleep.
const PEGASUS = { yaw: Math.PI / 4, reach: 10, size: 1.7, tall: 2.6, wake: 2 };
// Awake, it wanders no further than `reach` from its bed, and no nearer than `near` to the tower's
// middle, at `speed`, resting a while between places.
const ROAM = { reach: 6, near: 10.5, speed: 1.6, rest: [2, 5] };
// With Bellamy on its back it waits `ready` seconds, spreading its wings, and Bellamy stays on for
// at least `settle` seconds.
const READY = 1.2;
const SETTLE = 2;
// Flying, it climbs to `high` over the ground, `climb` of the way there each second, and flies on
// at `speed` once it's up, turning no more than `turn` radians a second. With Bellamy on its back
// it heads for a spot `lead` on along its way, which runs ahead `step` by `step`, so it swings
// smoothly round each game and landmark instead of turning sharply over it. It comes down to land
// from `over` off its bed, at `land` speed.
export const FLIGHT = { high: 20, climb: 1.2, speed: 12, turn: 1, lead: 20, step: 0.5, over: 9, land: 4 };

// Planning a ride's loop, each turn counts as if the way were `BEND` times the square of its angle
// further, so the loop goes a little further round to keep its turns gentle.
const BEND = 50;

const ahead = new THREE.Vector3();
const toward = new THREE.Vector3();
const into = new THREE.Vector3();
const outOf = new THREE.Vector3();

// How far round a loop through `stops` is, counting its turns as BEND says.
function roundTrip(stops) {
  return stops.reduce((far, stop, i) => {
    const after = stops[(i + 1) % stops.length].dir;
    flatten(into.subVectors(stop.dir, stops.at(i - 1).dir), stop.dir).normalize();
    flatten(outOf.subVectors(after, stop.dir), stop.dir).normalize();
    return far + arcBetween(stop.dir, after) + BEND * into.angleTo(outOf) ** 2;
  }, 0);
}

// The Pegasus, kept out of the way of `colliders` while it sleeps, flying over `sites` and wandering
// about as `rng` says. `update(dt, home, bell)` moves it on, given whether the friends are home
// and where the bell is, if it's out playing, and says what happened: 'on' when the bell hops on
// and 'up' when it takes off. `hopOff()` lets the bell off, once it's settled,
// and says whether it did. `horse` is where it is, which way it's facing and how it looks:
// { dir, heading, height, awake, fly, stride, pace }, whether it has a `rider`, and the loop of
// games and landmarks it flies over in its `plan`, the next one its `aim` is on the way to first.
export function createRide(colliders, sites, rng) {
  const bedDir = stepFrom(NORTH, tangentAt(NORTH, PEGASUS.yaw), PEGASUS.reach);
  const bed = { dir: bedDir, r: PEGASUS.size, top: 0 };
  colliders.push(bed);
  const parked = () => ({
    state: 'ground', dir: bedDir.clone(), heading: tangentAt(bedDir, 0), height: groundAt(bedDir).height,
    awake: 0, fly: 0, stride: 0, pace: 0, rider: false, plan: [], aim: null,
    // Where it's heading and how long till it sets off there; how high it's flying; how long it's
    // had the bell on its back; and whether the bell has been clear of it since it last got off.
    goal: null, rest: 0, lift: 0, time: 0, clear: true,
  });
  const horse = parked();

  // Somewhere near its bed to wander to.
  function pickGoal() {
    for (let tries = 0; tries < 20; tries++) {
      const goal = stepFrom(bedDir, tangentAt(bedDir, rng() * Math.PI * 2), rng() * ROAM.reach);
      if (arcBetween(goal, NORTH) > ROAM.near && !groundAt(goal).liquid && !isBlocked(colliders, goal, PEGASUS.size, bed)) return goal;
    }
    return bedDir.clone();
  }

  // Every game and landmark in one big loop round Wibblewom: from a random one on to the nearest
  // one left each time, then rearranged, a stop moved or a stretch turned round at a time, for as
  // long as that makes the loop shorter or gentler, and round either way.
  function chart() {
    const left = [...sites];
    let stops = left.splice(Math.floor(rng() * left.length), 1);
    while (left.length) {
      const last = stops.at(-1).dir;
      const nearest = left.reduce((best, site) => (arcBetween(site.dir, last) < arcBetween(best.dir, last) ? site : best));
      stops.push(...left.splice(left.indexOf(nearest), 1));
    }
    let best = roundTrip(stops);
    for (let better = true; better; ) {
      better = false;
      for (let i = 1; i < stops.length; i++) {
        for (let j = 1; j < stops.length; j++) {
          if (i === j) continue;
          const moved = [...stops];
          moved.splice(j, 0, ...moved.splice(i, 1));
          const turned = i < j && [...stops.slice(0, i), ...stops.slice(i, j + 1).reverse(), ...stops.slice(j + 1)];
          for (const tried of turned ? [moved, turned] : [moved]) {
            const far = roundTrip(tried);
            if (far < best - 1e-6) [stops, best, better] = [tried, far, true];
          }
        }
      }
    }
    return rng() < 0.5 ? stops : [stops[0], ...stops.slice(1).reverse()];
  }

  // Run its aim on along the loop till it's `lead` ahead.
  function lead() {
    for (let n = 0; n < 1000 && arcBetween(horse.dir, horse.aim) < FLIGHT.lead; n++) {
      const stop = horse.plan[0].dir;
      const left = arcBetween(horse.aim, stop);
      if (left < FLIGHT.step) horse.plan.push(horse.plan.shift());
      flatten(toward.subVectors(stop, horse.aim), horse.aim).normalize();
      stepFrom(horse.aim, toward, Math.min(left, FLIGHT.step), horse.aim);
    }
  }

  // Walk on toward its goal, turning as it goes. Returns whether it's there.
  function walk(dt) {
    const left = arcBetween(horse.dir, horse.goal);
    if (left < 0.4) return true;
    flatten(toward.subVectors(horse.goal, horse.dir), horse.dir).normalize();
    turnToward(horse.heading, toward, horse.dir, 1 - Math.exp(-3 * dt));
    const step = ROAM.speed * dt * Math.min(1, left / 1.5);
    travel(horse.dir, ahead.copy(horse.heading).multiplyScalar(step), [horse.heading]);
    horse.stride += step * 2.5;
    horse.pace = Math.min(1, horse.pace + dt * 4);
    return false;
  }

  // On the ground: asleep in bed, waking up, wandering about, or walking back to bed to sleep.
  function onGround(dt, home, bell) {
    horse.fly = Math.max(0, horse.fly - dt * 2);
    horse.pace = Math.max(0, horse.pace - dt * 3);
    const inBed = arcBetween(horse.dir, bedDir) < 0.4;
    const sleepy = !home && inBed;
    horse.awake = THREE.MathUtils.clamp(horse.awake + (sleepy ? -dt : dt) / PEGASUS.wake, 0, 1);
    if (horse.awake === 1) {
      if (!home) {
        horse.goal = bedDir;
        walk(dt);
      } else {
        horse.rest -= dt;
        if (horse.rest <= 0) horse.goal ??= pickGoal();
        if (horse.goal && walk(dt)) {
          horse.goal = null;
          horse.rest = ROAM.rest[0] + rng() * (ROAM.rest[1] - ROAM.rest[0]);
        }
      }
    }
    // Walking into it, the bell hops on.
    const touching = Boolean(bell) && arcBetween(bell.dir, horse.dir) < bell.radius + PEGASUS.size - 0.3 && bell.height < horse.height + PEGASUS.tall + 1;
    const mount = touching && horse.clear && horse.awake === 1;
    horse.clear = !touching;
    if (!mount) return null;
    Object.assign(horse, { state: 'ready', rider: true, goal: null, time: 0, pace: 0 });
    return 'on';
  }

  // Up in the air: on round the loop with the bell on its back, or else back to its bed, coming
  // down to land there.
  function inAir(dt) {
    if (horse.rider) lead();
    const target = horse.rider ? horse.aim : bedDir;
    const left = arcBetween(horse.dir, target);
    flatten(toward.subVectors(target, horse.dir), horse.dir).normalize();
    if (!horse.rider && left < FLIGHT.over) {
      // Straight down onto its bed.
      turnToward(horse.heading, toward, horse.dir, 1 - Math.exp(-3 * dt));
      travel(horse.dir, toward.multiplyScalar(Math.min(left, FLIGHT.land * dt)), [horse.heading]);
      horse.lift = Math.min(horse.lift, (FLIGHT.high * (left - FLIGHT.land * dt)) / FLIGHT.over);
      if (horse.lift <= 0) Object.assign(horse, { state: 'ground', lift: 0 });
      return;
    }
    horse.lift += (FLIGHT.high - horse.lift) * (1 - Math.exp(-FLIGHT.climb * dt));
    turnToward(horse.heading, toward, horse.dir, 1 - Math.exp(-2.5 * dt), FLIGHT.turn * dt);
    // Up off the ground before it sets off.
    const speed = FLIGHT.speed * THREE.MathUtils.smoothstep(horse.lift, 0, FLIGHT.high * 0.6);
    travel(horse.dir, ahead.copy(horse.heading).multiplyScalar(speed * dt), [horse.heading]);
    flatten(horse.heading, horse.dir).normalize();
  }

  return {
    horse,
    save() {
      return {
        ...horse, dir: horse.dir.toArray(), heading: horse.heading.toArray(), goal: horse.goal?.toArray(),
        plan: horse.plan.map(({ name }) => name), aim: horse.aim?.toArray(),
      };
    },
    restore(saved) {
      const dir = savedVector(saved?.dir)?.normalize();
      const heading = savedVector(saved?.heading);
      if (!dir?.lengthSq() || !heading || flatten(heading, dir).lengthSq() < 1e-8 || !['ground', 'ready', 'flying'].includes(saved.state)) {
        Object.assign(horse, parked());
        return;
      }
      const next = parked();
      for (const key of ['height', 'awake', 'fly', 'stride', 'pace', 'rest', 'lift', 'time']) {
        if (Number.isFinite(saved[key])) next[key] = saved[key];
      }
      const plan = Array.isArray(saved.plan) ? saved.plan.map((name) => sites.find((site) => site.name === name)).filter(Boolean) : [];
      const aim = savedVector(saved.aim)?.normalize();
      const rider = saved.state !== 'ground' && saved.rider === true;
      if (rider && saved.state === 'flying') {
        const savedLoop = aim?.lengthSq() && plan.length === sites.length;
        next.aim = savedLoop ? aim : dir.clone();
        next.plan = savedLoop ? plan : chart();
      }
      Object.assign(horse, next, {
        dir, heading: heading.normalize(), state: saved.state, rider,
        goal: savedVector(saved.goal)?.normalize() ?? null, clear: saved.clear !== false,
      });
    },
    update(dt, home, bell) {
      let said = null;
      if (horse.state === 'ground') said = onGround(dt, home, bell);
      if (horse.rider) horse.time += dt;
      if (horse.state === 'ready') {
        horse.fly = Math.min(1, horse.time / READY);
        if (horse.time >= READY) {
          Object.assign(horse, { state: 'flying', plan: chart(), aim: horse.dir.clone() });
          said = 'up';
        }
      }
      if (horse.state === 'flying') inAir(dt);
      horse.height = groundAt(horse.dir).height + (horse.state === 'flying' ? horse.lift : 0);
      // Asleep in its bed, it's in the way. Awake, it's no longer there.
      bed.top = groundAt(bedDir).height + (horse.awake ? 0 : PEGASUS.tall);
      return said;
    },
    hopOff() {
      if (horse.time < SETTLE) return false;
      horse.rider = false;
      horse.clear = false;
      return true;
    },
  };
}
