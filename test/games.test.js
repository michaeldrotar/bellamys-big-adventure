import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { apples } from '../src/apples.js';
import { bowling } from '../src/bowling.js';
import { bubbles } from '../src/bubbles.js';
import { layout, pickClearings } from '../src/clearing.js';
import { dominoes } from '../src/dominoes.js';
import { machine } from '../src/machine.js';
import { moles } from '../src/moles.js';
import { createRng } from '../src/noise.js';
import { RAINBOW } from '../src/pegasus.js';
import { createPrints } from '../src/prints.js';
import { race } from '../src/race.js';
import { slide } from '../src/slide.js';
import { arcBetween, stepFrom, tangentAt } from '../src/sphere.js';
import { stepping } from '../src/stepping.js';
import { groundAt } from '../src/terrain.js';
import { turtles } from '../src/turtles.js';
import { CHIMES, waterfall } from '../src/waterfall.js';
import { SPAWN } from '../src/world.js';

// A game set up in a clearing of its own, with the bell standing where it starts. `run` plays it
// for a while, `said` is everything that happened and `kinds` what kind of thing each was.
function setUp(game) {
  const root = new THREE.Group();
  const world = { root, colliders: [], platforms: [], perches: [], prints: createPrints(root) };
  const [site] = pickClearings([game], createRng(1), SPAWN.dir);
  const { update, start } = game.create(world, site, createRng(2));
  const bell = { dir: start.clone(), height: groundAt(start).height, vel: new THREE.Vector3(), grounded: true, landed: false, radius: 0.9 };
  const said = [];
  const kinds = [];
  let t = 0;
  const run = (seconds) => {
    for (let i = 0; i < seconds * 50; i++) {
      update((t += 0.02), 0.02, bell, (what, at, kind) => (said.push(what), kinds.push(kind)));
      bell.landed = false;
    }
  };
  const goTo = (dir) => {
    bell.dir.copy(dir);
    bell.height = groundAt(dir).height;
  };
  return { world, site, start, bell, said, kinds, run, goTo };
}

describe('little games', () => {
  it('races the rabbit once round the track when the bell comes up to it', () => {
    const { said, run } = setUp(race);
    run(12);
    expect(said).toEqual(['ready', 'ready', 'go', 'finish']);
  });

  it('cheers the bell instead for getting round first, even off the track', () => {
    const { site, said, run, goTo } = setUp(race);
    const ground = layout(site);
    while (!said.includes('go')) run(0.02);
    // Round the inside of the track, as fast as Bellamy runs.
    for (let a = 0; a < Math.PI * 2 + 0.1; a += 0.04) {
      goTo(ground.dirAt(Math.cos(a) * 5, Math.sin(a) * 5));
      run(0.02);
    }
    run(8);
    expect(said).toEqual(['ready', 'ready', 'go', 'cheer']);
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

  it('has moles peek out for a moment, or now and then long enough to jump onto', () => {
    const { world, run } = setUp(moles);
    // How long each mole's head stays up to stand on, each time it peeks.
    const peeks = [];
    const since = world.platforms.map(() => null);
    for (let t = 0; t < 60; t += 0.1) {
      run(0.1);
      world.platforms.forEach((head, i) => {
        const up = head.top > groundAt(head.dir).height + 0.5;
        if (up && since[i] === null) since[i] = t;
        if (up || since[i] === null) return;
        peeks.push(t - since[i]);
        since[i] = null;
      });
    }
    expect(peeks.filter((seconds) => seconds < 2.5).length).toBeGreaterThan(5);
    expect(peeks.filter((seconds) => seconds > 3.2).length).toBeGreaterThan(2);
  });

  it('has a turtle stretch out to gobble berries when the bell lands on its shell', () => {
    const { world, bell, said, run } = setUp(turtles);
    // Every shell can be tapped to hop up onto it.
    expect(world.perches).toEqual(world.platforms);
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

  it('sends penguins down the twisty slide and out across the ice, in turn, for the bell to hear', () => {
    const { site, said, run, goTo } = setUp(slide);
    run(25);
    expect(said.slice(0, 4)).toEqual(['whee', 'swoosh', 'whee', 'swoosh']);
    expect(said.filter((what) => what === 'whee').length).toBeGreaterThanOrEqual(5);
    goTo(stepFrom(site.dir, tangentAt(site.dir, 0), 40));
    const heard = said.length;
    run(25);
    expect(said.length).toBe(heard);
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

  it('paints the bell in each waterfall stream it walks through and washes it off in the pool', () => {
    const { site, said, kinds, run, goTo } = setUp(waterfall);
    const ground = layout(site);
    // Walking out from under the ledge, through the streams at one end and then the other, along
    // under the ledge, and on through the sparkling pool.
    const walk = (x0, z0, x1, z1) => {
      for (let f = 0; f <= 1; f += 0.02) {
        goTo(ground.dirAt(x0 + (x1 - x0) * f, z0 + (z1 - z0) * f));
        run(0.02);
      }
    };
    walk(-7.2, -1, -7.2, 5);
    walk(7.2, 5, 7.2, -1);
    walk(-6, 0, 6, 0);
    walk(-15, 4.5, -9, 4.5);
    expect(said).toEqual(['rainbow', 'rainbow', 'wash']);
    expect(kinds.map((kind) => kind?.color)).toEqual([RAINBOW[0], RAINBOW.at(-1), undefined]);
  });

  it('leaves the bell be on the far side of the planet from the waterfall', () => {
    const { site, said, run, goTo } = setUp(waterfall);
    const ground = layout(site);
    // Through a stream and the sparkling pool, but straight through the planet from them.
    for (const [x, z] of [[-7.2, 1.95], [-11.5, 4.5]]) {
      goTo(ground.dirAt(x, z).negate());
      run(0.1);
    }
    expect(said).toEqual([]);
  });

  it('shakes apples down to roll into the basket, each a note higher, and grows them back', () => {
    const { site, start, said, kinds, run, goTo } = setUp(apples);
    goTo(site.dir);
    run(3);
    goTo(start);
    run(10);
    expect(kinds.filter((_, i) => said[i] === 'plop')).toEqual(CHIMES);
    expect(said.at(-1)).toBe('cheer');
    const full = said.length;
    run(16);
    goTo(site.dir);
    run(1.5);
    expect(said.slice(full)).toContain('thud');
  });

  it('bowls the pumpkin down the lane into the skittles, then sets them up and bounces it home', () => {
    const { site, said, run, goTo } = setUp(bowling);
    run(5);
    expect(said[0]).toBe('roll');
    expect(said.at(-1)).toBe('cheer');
    const fell = said.filter((what) => what === 'clack').length;
    goTo(stepFrom(site.dir, tangentAt(site.dir, Math.PI / 2), 20));
    run(5);
    expect(said.filter((what) => what === 'standup').length).toBe(fell);
    expect(said.filter((what) => what === 'roll').length).toBe(2);
  });

  it('blows bubbles for the bell to jump into and pop, each with a ding', () => {
    const { site, bell, said, kinds, run, goTo } = setUp(bubbles);
    run(3);
    expect(said).toEqual([]);
    // Up in the air where the bubbles are drifting.
    goTo(layout(site).dirAt(2.5 * Math.sin(0.3), 2.5 * Math.cos(0.3)));
    bell.height += 1.8;
    run(2);
    expect(said).toContain('pop');
    expect(kinds.every((freq) => CHIMES.includes(freq / 2))).toBe(true);
  });

  it('rings each stepping stone the bell hops onto, and cheers a whole scale', () => {
    const { world, start, bell, said, kinds, run } = setUp(stepping);
    // Across the tops of the stones, from the start, nearest first.
    const stones = world.platforms.toSorted((a, b) => arcBetween(a.dir, start) - arcBetween(b.dir, start));
    for (const stone of stones) {
      Object.assign(bell, { height: stone.top, landed: true });
      bell.dir.copy(stone.dir);
      run(0.1);
    }
    expect(kinds.filter(Boolean)).toEqual(CHIMES.map((freq) => freq / 2));
    expect(said.at(-1)).toBe('cheer');
    // Hopping on the spot rings it again.
    bell.landed = true;
    run(0.1);
    expect(said.at(-1)).toBe('chime');
  });
});
