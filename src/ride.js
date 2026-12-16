import * as THREE from 'three';
import { isBlocked } from './physics.js';
import { NORTH, arcBetween, flatten, stepFrom, tangentAt, travel, turnToward } from './sphere.js';
import { groundAt } from './terrain.js';

// The Pegasus at the Jingle Tower. It sleeps in its bed on the plaza till the friends are home,
// then wakes up and wanders about near the tower. Walk into it and Bellamy hops up onto its back,
// and off it flies over every game and landmark in Wibblewom, in a new order each time, round and
// round till Bellamy hops off. Then it flies back to its bed by the tower and lands. When the
// friends run off to hide again, it goes back to bed and back to sleep.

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
// at `speed` once it's up, turning no more than `turn` radians a second. It's over a game or
// landmark once it's within `over` of its middle, and comes down to land from that far off its
// bed, at `land` speed.
export const FLIGHT = { high: 20, climb: 1.2, speed: 12, turn: 1.6, over: 9, land: 4 };

const ahead = new THREE.Vector3();
const toward = new THREE.Vector3();

// The Pegasus, kept out of the way of `colliders` while it sleeps, flying over `sites` and wandering
// about as `rng` says. `update(dt, home, bell)` moves it on, given whether the friends are home
// and where the bell is, if it's out playing, and says what happened: 'on' when the bell hops on
// and 'up' when it takes off. `hopOff()` lets the bell off, once it's settled,
// and says whether it did. `horse` is where it is, which way it's facing and how it looks:
// { dir, heading, height, awake, fly, stride, pace }, whether it has a `rider`, and the games and
// landmarks it has still to fly over in its `plan`, the next first.
export function createRide(colliders, sites, rng) {
  const bedDir = stepFrom(NORTH, tangentAt(NORTH, PEGASUS.yaw), PEGASUS.reach);
  const bed = { dir: bedDir, r: PEGASUS.size, top: 0 };
  colliders.push(bed);
  const horse = {
    state: 'ground', dir: bedDir.clone(), heading: tangentAt(bedDir, 0), height: groundAt(bedDir).height,
    awake: 0, fly: 0, stride: 0, pace: 0, rider: false, plan: [],
    // Where it's heading and how long till it sets off there; how high it's flying; how long it's
    // had the bell on its back; and whether the bell has been clear of it since it last got off.
    goal: null, rest: 0, lift: 0, time: 0, clear: true,
  };

  // Somewhere near its bed to wander to.
  function pickGoal() {
    for (let tries = 0; tries < 20; tries++) {
      const goal = stepFrom(bedDir, tangentAt(bedDir, rng() * Math.PI * 2), rng() * ROAM.reach);
      if (arcBetween(goal, NORTH) > ROAM.near && !groundAt(goal).liquid && !isBlocked(colliders, goal, PEGASUS.size, bed)) return goal;
    }
    return bedDir.clone();
  }

  // Every game and landmark in a random order, leaving out `last`, the one it's just been over.
  function chart(last) {
    const stops = sites.filter((site) => site !== last);
    for (let i = stops.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [stops[i], stops[j]] = [stops[j], stops[i]];
    }
    return stops;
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

  // Up in the air: on over the next game or landmark with the bell on its back, or else back to its
  // bed, coming down to land there.
  function inAir(dt) {
    const target = horse.rider ? horse.plan[0].dir : bedDir;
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
    if (horse.rider && left < FLIGHT.over) {
      const [over] = horse.plan.splice(0, 1);
      if (!horse.plan.length) horse.plan = chart(over);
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
    update(dt, home, bell) {
      let said = null;
      if (horse.state === 'ground') said = onGround(dt, home, bell);
      if (horse.rider) horse.time += dt;
      if (horse.state === 'ready') {
        horse.fly = Math.min(1, horse.time / READY);
        if (horse.time >= READY) {
          Object.assign(horse, { state: 'flying', plan: chart(null) });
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
