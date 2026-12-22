import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { befriend, bellySlide, createCritters } from '../src/critters.js';
import { createRng } from '../src/noise.js';
import { createPrints } from '../src/prints.js';
import { NORTH } from '../src/sphere.js';

describe('critter pals', () => {
  it('come to say hello, tag along, and run off to be chased', () => {
    const said = [];
    const pal = { state: null, timer: 0, dash: 0, joy: 0, heading: new THREE.Vector3(1, 0, 0) };
    const meet = (distance, elapsed = 0.1) => befriend(pal, distance, new THREE.Vector3(0, 0, 1), elapsed, (what) => said.push(what));

    meet(20);
    expect(pal.state).toBeNull();
    meet(8);
    expect(meet(6)).toBeGreaterThan(1);
    meet(2);
    expect(pal.state).toBe('follow');
    expect(meet(10)).toBeGreaterThan(2);

    meet(1.2, 2);
    expect(pal.state).toBe('dash');
    meet(0.5);
    expect(pal.state).toBe('follow');
    expect(pal.joy).toBeGreaterThan(0);
    meet(1.2);
    expect(pal.state).toBe('follow');
    expect(said).toEqual(['hi', 'hello', 'giggle', 'giggle']);

    meet(5, 30);
    expect(pal.state).toBeNull();
  });
});

describe('penguins', () => {
  it('run at the ice, dive onto their bellies and slide across it, then get back up', () => {
    const penguin = { run: 0, glide: 0, dive: 0, rest: 0 };
    const go = (ahead, elapsed = 0.1) => bellySlide(penguin, 1.6, ahead, elapsed);
    expect(go(Infinity)).toBe(1.6);
    expect(go(2)).toBeGreaterThan(3);
    for (let i = 0; i < 10; i++) go(1);
    expect(go(0)).toBeGreaterThan(4);
    // Across the ice, it slides a long way before it slows down.
    for (let i = 0; i < 20; i++) go(0);
    expect(penguin.glide).toBeGreaterThan(1.6);
    // Off the ice, it soon stops and gets back up, for a rest.
    go(Infinity, 1);
    expect(penguin.glide).toBe(0);
    expect(go(1)).toBe(1.6);
  });
});

it('packs visible critters and still lets an off-screen critter cast a shadow', () => {
  const root = new THREE.Group();
  const world = { root, colliders: [], boopables: [], near: () => [], prints: createPrints(root) };
  const swarm = createCritters(world, createRng(7));
  const frame = 1 / 60;
  for (let n = 0; n < 6; n++) swarm.update(n * frame, frame, { dir: NORTH }, 0, () => {});
  swarm.cull({ sees: () => true, casts: () => true });
  const [mesh] = world.boopables;
  const total = mesh.count;
  expect(total).toBeGreaterThan(1);
  const target = mesh.userData.boop(total - 1).at;

  swarm.cull({ sees: ({ center }) => center.distanceToSquared(target) < 1e-8, casts: () => true });
  expect(mesh.count).toBe(1);
  expect(mesh.userData.boop(0).at.distanceTo(target)).toBeLessThan(1e-6);
  mesh.onBeforeShadow();
  expect(mesh.count).toBe(total);
  mesh.onAfterShadow();
  expect(mesh.count).toBe(1);
});
