import * as THREE from 'three';
import { balloon } from './critters.js';
import { glow, toon } from './materials.js';
import { randomDirection } from './noise.js';
import { isBlocked } from './physics.js';
import { layerMaterial } from './props.js';
import { arcBetween, flatten, pointAt, standUp, tangentAt, travel } from './sphere.js';
import { groundAt } from './terrain.js';

// Floating bells: a few golden bell balloons drifting low over Jinglewood's clearings. Jump up
// and grab one's string for a boost. A caught one pops, and another floats in somewhere else.

export const PRIZES = 4;
export const BOOST_TIME = 30;
const RESPAWN_TIME = 25;
const DRIFT_SPEED = 1.2;
const TURN = 0.15;
// They keep this far from houses and trees, so there's room underneath to jump.
const CLEARANCE = 2.5;
// How high a floating bell's mouth floats, and how close the bell has to get: its string
// dangles low enough that a little hop reaches it.
const ALTITUDE = 3.4;
const CATCH_ACROSS = 1.8;
const CATCH_BELOW = 2.6;
const SIZE = 1.2;

const step = new THREE.Vector3();
const before = new THREE.Vector3();
const spin = new THREE.Quaternion();
const Y = new THREE.Vector3(0, 1, 0);

function respawn(prize, colliders, rng) {
  do randomDirection(rng, prize.dir);
  while (isBlocked(colliders, prize.dir, CLEARANCE));
  tangentAt(prize.dir, rng() * Math.PI * 2, prize.heading);
  Object.assign(prize, { turn: rng.range(-TURN, TURN), gone: 0 });
  prize.height = groundAt(prize.dir).height + ALTITUDE;
}

export function spawnPrizes(colliders, rng, count = PRIZES) {
  return Array.from({ length: count }, () => {
    const prize = { dir: new THREE.Vector3(), heading: new THREE.Vector3() };
    respawn(prize, colliders, rng);
    return prize;
  });
}

// Drift a floating bell on by `dt` seconds, turning back from anything in the way.
function drift(prize, colliders, dt) {
  prize.heading.applyAxisAngle(prize.dir, prize.turn * dt);
  before.copy(prize.dir);
  travel(prize.dir, step.copy(prize.heading).multiplyScalar(DRIFT_SPEED * dt), [prize.heading]);
  if (isBlocked(colliders, prize.dir, CLEARANCE)) {
    prize.dir.copy(before);
    prize.heading.negate();
  }
}

// Move the floating bells on by `dt` seconds, and bring caught ones back somewhere new once
// they've been gone a while.
export function stepPrizes(prizes, colliders, dt, rng) {
  for (const prize of prizes) {
    if (prize.gone > 0) {
      prize.gone -= dt;
      if (prize.gone <= 0) respawn(prize, colliders, rng);
      continue;
    }
    drift(prize, colliders, dt);
    flatten(prize.heading, prize.dir).normalize();
    prize.height = groundAt(prize.dir).height + ALTITUDE;
  }
}

// The floating bell the bell ({ dir, height }) has jumped up and caught, if any. It pops.
export function catchPrize(prizes, bell) {
  const prize = prizes.find((p) => !p.gone && arcBetween(p.dir, bell.dir) < CATCH_ACROSS && p.height - bell.height < CATCH_BELOW);
  if (prize) prize.gone = RESPAWN_TIME;
  return prize ?? null;
}

// The floating bells' bodies: golden bell balloons with a glowing star on top, bobbing and
// slowly turning.
export function createPrizeModels(world, count = PRIZES) {
  const body = balloon();
  const gold = toon(0xffd84a, { vertexColors: true, emissive: 0x5a3a00 });
  const models = Array.from({ length: count }, () => {
    const group = new THREE.Group();
    for (const [layer, geometry] of Object.entries(body)) {
      group.add(new THREE.Mesh(geometry, layer === 'tint' ? gold : layerMaterial(layer)));
    }
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.28), glow(0xfff3a0, { intensity: 2.2 }));
    star.position.y = 1.6;
    group.add(star);
    group.traverse((mesh) => (mesh.castShadow = mesh !== star));
    world.root.add(group);
    return { group, phase: Math.random() * 10 };
  });

  return (prizes, t) => {
    prizes.forEach((prize, i) => {
      const { group, phase } = models[i];
      // Pop: a quick swell before it vanishes.
      const popping = prize.gone > RESPAWN_TIME - 0.15;
      group.visible = !prize.gone || popping;
      if (!group.visible) return;
      pointAt(prize.dir, prize.height + Math.sin(t * 1.5 + phase) * 0.25, group.position);
      standUp(prize.dir, prize.heading, group.quaternion).multiply(spin.setFromAxisAngle(Y, t * 0.8 + phase));
      group.scale.setScalar(popping ? SIZE * 1.8 : SIZE);
    });
  };
}
