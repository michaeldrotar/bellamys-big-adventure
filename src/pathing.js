import * as THREE from 'three';
import { bumped } from './physics.js';
import { PLANET_RADIUS, flatten, stepFrom } from './sphere.js';

// Finding the way when the bell heads somewhere on its own: hopping onto or over low things and
// turning to go round anything taller.

// Things up to this much taller than the ground the bell stands on are low enough to hop onto.
export const HOP_HEIGHT = 1.7;
// How far ahead the bell looks for a clear way.
const LOOK = 3;
const STEP = 0.4;
const TURNS = [0, 0.4, 0.8, 1.2, 1.6, 2];
// How far round about to look for anything in the way.
const AROUND = Math.cos(8 / PLANET_RADIUS);
// How far past something standing in the way a goal can be moved, a step at a time.
const PAST = 0.5;
const PAST_STEPS = 40;

const probe = new THREE.Vector3();
const along = new THREE.Vector3();

// Whatever's close by `dir` that something could bump into, leaving out mounds to walk over.
export const around = (colliders, dir) => colliders.filter((c) => !c.mound && c.dir.dot(dir) > AROUND);

// Whether a thing is low enough to hop onto from ground `ground` high.
export const hoppable = (thing, ground) => thing.top !== undefined && thing.top - ground < HOP_HEIGHT;

// The first thing in the way of a bell `radius` wide walking from `dir` along `heading`, within
// `look` along the ground, and how far ahead it is.
export function thingAhead(colliders, dir, heading, radius, look = LOOK) {
  for (let s = STEP; s <= look; s += STEP) {
    stepFrom(dir, heading, s, probe);
    const thing = colliders.find((c) => probe.dot(c.dir) > Math.cos((c.r + radius * 0.7) / PLANET_RADIUS));
    if (thing) return { thing, distance: s };
  }
  return null;
}

// Which way to head from `dir` to go along `toward` without walking into anything too tall to hop
// from ground `ground` high: straight on if that's clear, or else the smallest turn that is, first
// trying the `side` it went round last (1 to the left, -1 to the right). Puts the way in `out`
// and returns the side it turned to, or 0.
export function findWay(colliders, dir, toward, radius, ground, side, out) {
  const tall = colliders.filter((c) => !hoppable(c, ground));
  for (const turn of TURNS) {
    for (const sign of turn ? [side, -side] : [1]) {
      out.copy(toward).applyAxisAngle(dir, turn * sign);
      if (!thingAhead(tall, dir, out, radius)) return turn ? sign : 0;
    }
  }
  out.copy(toward);
  return 0;
}

// Moves `dir` on along `toward` till a bell `radius` wide has room there, clear of anything
// standing in the way. Returns `dir`.
export function pastThings(colliders, dir, toward, radius) {
  for (let n = 0; n < PAST_STEPS && bumped(colliders, dir, radius); n++) {
    flatten(along.copy(toward), dir).normalize();
    stepFrom(dir, along, PAST, dir);
  }
  return dir;
}
