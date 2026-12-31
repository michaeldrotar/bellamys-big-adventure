import * as THREE from 'three';
import { balloon, instanced } from './critters.js';
import { randomDirection } from './noise.js';
import { isBlocked } from './physics.js';
import { Kit, model } from './props.js';
import { arcBetween, flatten, pointAt, standUp, tangentAt, travel, within } from './sphere.js';
import { groundAt } from './terrain.js';

// Floating bells: bell balloons drifting all over Wibblewom, lots of golden ones with a glowing
// star on top and about as many again in every colour. Each wanders about, swinging side to side
// and looping round, rising and sinking as it goes, and sinks down low and slows when the bell
// comes near, so a little hop reaches its string. Or grab one by its string, from afar, to pull it
// down to the bell. A caught one pops, and another floats in somewhere else a while later.

// How many are golden, and how many more there are in every colour.
export const PRIZES = 24;
const BALLOONS = 28;
const GOLD = 0xffd84a;
const COLORS = [0xff6f91, 0x5ec8ff, 0xb58cff, 0x7be07b];
const COLOR_NAMES = ['pink', 'blue', 'purple', 'green'];
export const BOOST_TIME = 180;
const RESPAWN_TIME = 25;
// How fast they drift, how hard they swing round, and how fast they swing from one way to the
// other.
const DRIFT = { speed: 1.2, turn: 0.6, swing: 0.4 };
// How high a floating bell's mouth floats, from `low`, where its string dangles low enough for a
// little hop to reach it, up to `high`; how fast it rises and sinks and how quickly it follows;
// and how near the bell has to be for it to sink down low, slowed to a `slow` share of its speed.
const FLOAT = { low: 3.2, high: 10, rise: 0.3, ease: 1.2, near: 8, slow: 0.35 };
// They keep this far from houses and trees, so there's room underneath to jump.
const CLEARANCE = 2.5;
// Golden ones keep at least this far apart, so they're spread all over.
export const GOLD_APART = 30;
// A tap grabs one if it's within `miss` of its body or string, or a `share` of how far off it is if
// that's more, the string hanging `string` below its mouth and the body coming up `top` above it.
const GRAB = { miss: 1, share: 0.05, top: 1.5, string: 2.6 };
// Pulled by its string, one comes along to the bell this fast, sinking down to `low` over its last
// stretch.
const PULL = { speed: 14, low: 1.5, sink: 0.4 };
// How close the bell has to get to catch one.
const CATCH_ACROSS = 2.2;
const CATCH_BELOW = 2.6;
const SIZE = 1.2;

const step = new THREE.Vector3();
const before = new THREE.Vector3();
const top = new THREE.Vector3();
const bottom = new THREE.Vector3();
const onRay = new THREE.Vector3();
const spin = new THREE.Quaternion();
const rock = new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);

// Another golden one too near this one, if it's golden.
const crowding = (prize, prizes) =>
  prize.gold && prizes.find((other) => other !== prize && other.gold && !other.gone && within(other.dir, prize.dir, GOLD_APART));

function respawn(prize, nearby, rng, prizes) {
  do randomDirection(rng, prize.dir);
  while (isBlocked(nearby(prize.dir), prize.dir, CLEARANCE) || crowding(prize, prizes));
  tangentAt(prize.dir, rng() * Math.PI * 2, prize.heading);
  Object.assign(prize, { age: rng() * 100, lift: rng.range(FLOAT.low, FLOAT.high), gone: 0, pulled: false });
  prize.height = groundAt(prize.dir).height + prize.lift;
}

// The first `PRIZES` are golden. `nearby` gives what's in the way round about a spot.
export function spawnPrizes(nearby, rng, count = PRIZES + BALLOONS) {
  const prizes = [];
  for (let i = 0; i < count; i++) {
    const gold = i < PRIZES;
    const prize = { dir: new THREE.Vector3(), heading: new THREE.Vector3(), gold, color: gold ? GOLD : COLORS[i % COLORS.length], name: gold ? 'gold' : COLOR_NAMES[i % COLORS.length] };
    respawn(prize, nearby, rng, prizes);
    prizes.push(prize);
  }
  return prizes;
}

// Drift a floating bell on `dist`, swinging round as it goes and turning back from anything in
// the way.
function drift(prize, nearby, dist, dt) {
  prize.heading.applyAxisAngle(prize.dir, Math.sin(prize.age * DRIFT.swing) * DRIFT.turn * dt);
  before.copy(prize.dir);
  travel(prize.dir, step.copy(prize.heading).multiplyScalar(dist), [prize.heading]);
  if (isBlocked(nearby(prize.dir), prize.dir, CLEARANCE)) {
    prize.dir.copy(before);
    prize.heading.negate();
  }
  flatten(prize.heading, prize.dir).normalize();
}

// A floating bell drifts about, rising and sinking, but sinks low and slows near the `bell`
// ({ dir }). A golden one drifting too near another turns away from it.
function roam(prize, prizes, nearby, bell, dt) {
  const crowd = crowding(prize, prizes);
  if (crowd) flatten(prize.heading.subVectors(prize.dir, crowd.dir), prize.dir).normalize();
  const near = arcBetween(prize.dir, bell.dir) < FLOAT.near;
  drift(prize, nearby, DRIFT.speed * (near ? FLOAT.slow : 1) * dt, dt);
  const wave = 0.5 - 0.5 * Math.cos(prize.age * FLOAT.rise);
  const lift = near ? FLOAT.low : FLOAT.low + (FLOAT.high - FLOAT.low) * wave;
  prize.lift += (lift - prize.lift) * (1 - Math.exp(-FLOAT.ease * dt));
}

// A floating bell pulled by its string comes along to the bell, sinking as it gets there.
function pull(prize, bell, dt) {
  const left = arcBetween(prize.dir, bell.dir);
  const move = Math.min(left, PULL.speed * dt);
  if (move > 0.01) {
    flatten(prize.heading.subVectors(bell.dir, prize.dir), prize.dir).normalize();
    travel(prize.dir, step.copy(prize.heading).multiplyScalar(move), [prize.heading]);
  }
  prize.lift = Math.min(prize.lift, PULL.low + (left - move) * PULL.sink);
}

// Move the floating bells on by `dt` seconds, roaming about or pulled along to the `bell`
// ({ dir }), and bring caught ones back somewhere new once they've been gone a while.
export function stepPrizes(prizes, nearby, dt, rng, bell) {
  for (const prize of prizes) {
    if (prize.gone > 0) {
      prize.gone -= dt;
      if (prize.gone <= 0) respawn(prize, nearby, rng, prizes);
      continue;
    }
    prize.age += dt;
    if (prize.pulled) pull(prize, bell, dt);
    else roam(prize, prizes, nearby, bell, dt);
    prize.height = groundAt(prize.dir).height + prize.lift;
  }
}

// The floating bell the bell ({ dir, height }) has jumped up and caught, if any. It pops.
export function catchPrize(prizes, bell) {
  const prize = prizes.find((p) => !p.gone && arcBetween(p.dir, bell.dir) < CATCH_ACROSS && p.height - bell.height < CATCH_BELOW);
  if (prize) prize.gone = RESPAWN_TIME;
  return prize ?? null;
}

// Grab the floating bell nearest along `ray`, by its body or its string, if it's no further along
// than `far`, to pull it down to the bell. Returns it, if any.
export function grabPrize(prizes, ray, far = Infinity) {
  let grabbed = null;
  let nearest = far;
  for (const prize of prizes) {
    if (prize.gone) continue;
    pointAt(prize.dir, prize.height + GRAB.top, top);
    pointAt(prize.dir, prize.height - GRAB.string, bottom);
    const miss = Math.sqrt(ray.distanceSqToSegment(top, bottom, onRay));
    const along = ray.origin.distanceTo(onRay);
    if (along < nearest && miss < Math.max(GRAB.miss, along * GRAB.share)) [grabbed, nearest] = [prize, along];
  }
  if (grabbed) grabbed.pulled = true;
  return grabbed;
}

// Grab the nearest floating bell within `AHEAD.reach` that the bell ({ dir, heading }) is facing, to pull
// it down. Returns it, if any.
const AHEAD = { reach: 25, facing: 0.9 };
export function pullAhead(prizes, bell) {
  let nearest = AHEAD.reach;
  let grabbed = null;
  for (const prize of prizes) {
    const away = arcBetween(prize.dir, bell.dir);
    if (prize.gone || prize.pulled || away >= nearest) continue;
    if (flatten(step.subVectors(prize.dir, bell.dir), bell.dir).normalize().dot(bell.heading) > AHEAD.facing) [nearest, grabbed] = [away, prize];
  }
  if (grabbed) grabbed.pulled = true;
  return grabbed;
}

// The glowing star on top of a golden one.
const star = () => new Kit().add('glow', new THREE.OctahedronGeometry(0.28), 0xfff3a0, { at: [0, 1.6, 0] }).build();

// A golden floating bell on its own, for a picture of one.
export const goldenBell = () => new THREE.Group().add(model(balloon(GOLD)), model(star()));

// The floating bells' bodies, each in its own colour, with a glowing star on the golden ones,
// bobbing, rocking and slowly turning.
export function createPrizeModels(world, prizes) {
  const group = new THREE.Group();
  const colors = prizes.map((prize) => new THREE.Color(prize.color));
  const bodies = instanced(group, balloon(), prizes.length, { colors });
  const [stars] = instanced(group, star(), prizes.length, { colors, shadow: false });
  world.root.add(group);

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  return (prizes, t) => {
    prizes.forEach((prize, i) => {
      // Pop: a quick swell before it vanishes.
      const popping = prize.gone > RESPAWN_TIME - 0.15;
      if (prize.gone && !popping) {
        for (const mesh of [...bodies, stars]) mesh.setMatrixAt(i, hidden);
        return;
      }
      pointAt(prize.dir, prize.height + Math.sin(t * 1.5 + i) * 0.25, position);
      standUp(prize.dir, prize.heading, quaternion)
        .multiply(rock.setFromAxisAngle(X, Math.sin(t * 1.1 + i) * 0.12))
        .multiply(spin.setFromAxisAngle(Y, t * 0.8 + i));
      matrix.compose(position, quaternion, scale.setScalar(popping ? SIZE * 1.8 : SIZE));
      for (const mesh of bodies) mesh.setMatrixAt(i, matrix);
      stars.setMatrixAt(i, prize.gold ? matrix : hidden);
    });
    for (const mesh of [...bodies, stars]) mesh.instanceMatrix.needsUpdate = true;
  };
}
