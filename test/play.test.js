import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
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
