import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { pickClearings } from '../src/clearing.js';
import { dominoes } from '../src/dominoes.js';
import { machine } from '../src/machine.js';
import { moles } from '../src/moles.js';
import { createRng } from '../src/noise.js';
import { race } from '../src/race.js';
import { groundAt } from '../src/terrain.js';
import { turtles } from '../src/turtles.js';
import { SPAWN } from '../src/world.js';

// A game set up in a clearing of its own, with the bell standing where it starts. `run` plays it
// for a while, and `said` is everything that happened.
function setUp(game) {
  const world = { root: new THREE.Group(), colliders: [], platforms: [] };
  const [site] = pickClearings([game], createRng(1), SPAWN.dir);
  const { update, start } = game.create(world, site, createRng(2));
  const bell = { dir: start.clone(), height: groundAt(start).height, vel: new THREE.Vector3(), grounded: true, landed: false, radius: 0.9 };
  const said = [];
  let t = 0;
  const run = (seconds) => {
    for (let i = 0; i < seconds * 50; i++) {
      update((t += 0.02), 0.02, bell, (what) => said.push(what));
      bell.landed = false;
    }
  };
  const goTo = (dir) => {
    bell.dir.copy(dir);
    bell.height = groundAt(dir).height;
  };
  return { world, site, start, bell, said, run, goTo };
}

describe('little games', () => {
  it('races the rabbit once round the track when the bell comes up to it', () => {
    const { said, run } = setUp(race);
    run(12);
    expect(said).toEqual(['ready', 'ready', 'go', 'finish']);
  });

  it('bonks a mole that peeks out when the bell lands on it', () => {
    const { world, bell, said, run, goTo } = setUp(moles);
    run(4);
    expect(said).toContain('peek');
    const peeking = world.platforms.find((p) => p.top > groundAt(p.dir).height + 0.5);
    goTo(peeking.dir);
    bell.landed = true;
    run(1);
    expect(said).toContain('bonk');
    expect(peeking.top).toBeLessThan(groundAt(peeking.dir).height);
  });

  it('has a turtle stretch out to gobble berries when the bell lands on its shell', () => {
    const { world, bell, said, run } = setUp(turtles);
    bell.height = world.platforms[0].top;
    for (let i = 0; i < 40 && !said.includes('gulp'); i++) {
      bell.landed = true;
      run(1);
    }
    expect(said[0]).toBe('snap');
    expect(said).toContain('gulp');
  });

  it('knocks the dominoes down one after the next, and stands them back up', () => {
    const { site, said, run, goTo } = setUp(dominoes);
    run(5);
    goTo(site.dir);
    const fell = said.length;
    expect(fell).toBeGreaterThan(20);
    expect(new Set(said)).toEqual(new Set(['clack']));
    run(15);
    expect(said.slice(fell)).toEqual(Array(fell).fill('standup'));
  });

  it('sets the machine going from its button through to the big bell, and back again', () => {
    const { site, start, said, run, goTo } = setUp(machine);
    run(12);
    expect(said).toEqual(['press', 'tip', 'fling', 'drum', 'ding']);
    goTo(site.dir);
    run(8);
    goTo(start);
    run(0.1);
    expect(said.at(-1)).toBe('press');
  });
});
