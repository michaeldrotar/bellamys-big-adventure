import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { passDown } from '../src/hats.js';
import { createRng } from '../src/noise.js';
import { createPlay } from '../src/play.js';
import { flatten, stepFrom, tangentAt } from '../src/sphere.js';
import { groundAt } from '../src/terrain.js';

describe('playing in the snow', () => {
  it('rolls a snowball bigger and bigger until it makes a snowman', () => {
    const world = { root: new THREE.Group(), colliders: [] };
    const play = createPlay(world, createRng(1));
    const ball = world.colliders[0];
    const small = ball.r;
    const said = [];
    const bell = { dir: stepFrom(ball.dir, tangentAt(ball.dir, 0), ball.r + 0.85), height: 0, vel: new THREE.Vector3(), radius: 0.9 };
    for (let i = 0; i < 500 && !said.includes('snowman'); i++) {
      flatten(bell.vel.subVectors(ball.dir, bell.dir), bell.dir).setLength(5);
      stepFrom(bell.dir, bell.vel.clone().normalize(), 0.1, bell.dir);
      bell.height = groundAt(bell.dir).height;
      play.shove(i * 0.02, bell, (what) => said.push(what));
    }
    expect(ball.r).toBeGreaterThan(small);
    expect(said).toEqual(['snowman']);
  });
});

describe('dressing up', () => {
  it('puts on the hat the bell walks into', () => {
    const world = { root: new THREE.Group(), colliders: [] };
    const play = createPlay(world, createRng(1));
    // Hats come six of a kind; stand on the first one lying on the ground.
    const hats = world.root.children.find((mesh) => mesh.count === 6);
    const dir = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(hats.instanceMatrix.array)).normalize();
    const bell = { dir, height: groundAt(dir).height, vel: new THREE.Vector3(), radius: 0.9 };
    const said = [];
    play.update(0, 0.02, bell, (what, at, kind) => said.push([what, kind]));
    expect(said).toEqual([['hat', 'flower crown']]);
  });

  it('hands each hat on down the line to the first without one', () => {
    const wearer = (hat) => ({ hat, wear(next) { const old = this.hat; this.hat = next; return old; } });
    const line = [wearer('crown'), wearer('cap'), wearer(null), wearer('woolly')];
    expect(passDown(line, 'sun hat')).toBeNull();
    expect(line.map((w) => w.hat)).toEqual(['sun hat', 'crown', 'cap', 'woolly']);
    expect(passDown(line.slice(0, 3), 'crown')).toBe('cap');
  });
});

it('blows and regrows a dandelion even while it is culled', () => {
  const playWorld = { root: new THREE.Group(), colliders: [] };
  const play = createPlay(playWorld, createRng(1));
  const [, puffs] = playWorld.root.children.filter((mesh) => mesh.count === 60);
  const at = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(puffs.instanceMatrix.array));
  const dir = at.clone().normalize();
  const bell = { dir, height: groundAt(dir).height + 5, vel: new THREE.Vector3(), radius: 0.9 };
  const near = ({ center }) => center.distanceToSquared(at) < 1e-6;
  const visible = { sees: near, casts: () => false };
  const heard = [];

  play.cull({ sees: () => false, casts: () => false });
  expect(puffs.count).toBe(0);
  play.ring(0, dir, (what, point) => { if (point.distanceToSquared(at) < 1e-6) heard.push(what); });
  play.update(0, 0, bell, () => {});
  play.cull(visible);
  expect(heard).toEqual(['fluff']);
  expect(puffs.count).toBe(0);

  play.update(21, 1, bell, () => {});
  play.cull(visible);
  expect(puffs.count).toBe(1);
});
