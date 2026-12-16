import { describe, expect, it } from 'vitest';
import { GAMES } from '../src/games.js';
import { LANDMARKS } from '../src/landmarks.js';
import { createRng } from '../src/noise.js';
import { FLIGHT, createRide } from '../src/ride.js';
import { NORTH, arcBetween } from '../src/sphere.js';
import { groundAt } from '../src/terrain.js';
import { buildWorld } from '../src/world.js';

const { sites } = buildWorld({ seed: 7, hideSeed: 1, sites: [...GAMES, ...LANDMARKS] });
// The bell, out of the way on the far side of the planet.
const away = { dir: NORTH.clone().negate(), height: 0, radius: 0.9 };
// Move the Pegasus on for a while, with the friends `home` or not, and with the bell somewhere.
// Returns everything it said, and calls `each` as it goes.
function run(ride, seconds, home, bell = away, each = () => {}) {
  const said = [];
  for (let t = 0; t < seconds; t += 0.05) {
    const what = ride.update(0.05, home, bell);
    if (what) said.push(what);
    each();
  }
  return said;
}

describe('the Pegasus', () => {
  it('sleeps in its bed till the friends are home, wanders about near it, then goes back to bed', () => {
    const ride = createRide([], sites, createRng(1));
    const { horse } = ride;
    const bed = horse.dir.clone();
    run(ride, 5, false);
    expect(horse.awake).toBe(0);
    let farthest = 0;
    run(ride, 30, true, away, () => (farthest = Math.max(farthest, arcBetween(horse.dir, bed))));
    expect(horse.awake).toBe(1);
    expect(farthest).toBeGreaterThan(1);
    expect(farthest).toBeLessThan(7);
    run(ride, 30, false);
    expect(arcBetween(horse.dir, bed)).toBeLessThan(0.5);
    expect(horse.awake).toBe(0);
  });

  it('flies the bell over every game and landmark, then round them all again, till it hops off', () => {
    const ride = createRide([], sites, createRng(1));
    const { horse } = ride;
    const bed = horse.dir.clone();
    run(ride, 3, true);
    const bell = { dir: horse.dir.clone(), height: horse.height, radius: 0.9 };
    expect(run(ride, 0.1, true, bell)).toEqual(['on']);
    // It won't let the bell straight off again.
    expect(ride.hopOff()).toBe(false);
    // Each it's off to over, in turn.
    const stops = [];
    let highest = 0;
    const said = run(ride, 400, true, bell, () => {
      if (horse.plan[0] !== stops.at(-1)) stops.push(horse.plan[0]);
      highest = Math.max(highest, horse.height - groundAt(horse.dir).height);
    });
    expect(said).toEqual(['up']);
    expect(highest).toBeCloseTo(FLIGHT.high);
    const first = stops.slice(0, sites.length);
    expect(new Set(first).size).toBe(sites.length);
    expect(stops.length).toBeGreaterThan(sites.length);
    expect(stops[sites.length]).not.toBe(stops[sites.length - 1]);
    // Off again, it flies home to its bed and lands.
    expect(ride.hopOff()).toBe(true);
    run(ride, 60, true);
    expect(horse.state).toBe('ground');
    expect(arcBetween(horse.dir, bed)).toBeLessThan(7);
  });
});
