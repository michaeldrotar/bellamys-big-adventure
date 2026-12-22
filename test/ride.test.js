import { describe, expect, it } from 'vitest';
import { GAMES } from '../src/games.js';
import { LANDMARKS } from '../src/landmarks.js';
import { createRng } from '../src/noise.js';
import { FLIGHT, createRide } from '../src/ride.js';
import { NORTH, arcBetween, flatten } from '../src/sphere.js';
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

  it('flies the bell over every game and landmark in one gentle loop, round and round, till it hops off', () => {
    const ride = createRide([], sites, createRng(1));
    const { horse } = ride;
    const bed = horse.dir.clone();
    run(ride, 3, true);
    const bell = { dir: horse.dir.clone(), height: horse.height, radius: 0.9 };
    expect(run(ride, 0.1, true, bell)).toEqual(['on']);
    // It won't let the bell straight off again.
    expect(ride.hopOff()).toBe(false);
    // Each it's off to over, in turn, and how near it comes to each.
    const stops = [];
    const nearest = new Map(sites.map((site) => [site, Infinity]));
    let highest = 0;
    const said = run(ride, 400, true, bell, () => {
      if (horse.plan[0] && horse.plan[0] !== stops.at(-1)) stops.push(horse.plan[0]);
      for (const site of sites) nearest.set(site, Math.min(nearest.get(site), arcBetween(site.dir, horse.dir)));
      highest = Math.max(highest, horse.height - groundAt(horse.dir).height);
    });
    expect(said).toEqual(['up']);
    expect(highest).toBeCloseTo(FLIGHT.high);
    const loop = stops.slice(0, sites.length);
    expect(new Set(loop).size).toBe(sites.length);
    expect(stops.slice(sites.length, sites.length * 2)).toEqual(loop);
    expect(Math.max(...nearest.values())).toBeLessThan(FLIGHT.over);
    // Round the loop, it turns gently on from one to the next.
    const corners = loop.map((stop, i) => {
      const into = flatten(stop.dir.clone().sub(loop.at(i - 1).dir), stop.dir);
      return into.angleTo(flatten(loop[(i + 1) % loop.length].dir.clone().sub(stop.dir), stop.dir));
    });
    expect(corners.reduce((sum, a) => sum + a) / corners.length).toBeLessThan(Math.PI / 4);

    const resumed = createRide([], sites, createRng(2));
    resumed.restore(JSON.parse(JSON.stringify(ride.save())));
    expect(resumed.horse.rider).toBe(true);
    expect(arcBetween(resumed.horse.dir, horse.dir)).toBeCloseTo(0);
    expect(resumed.horse.plan.map((site) => site.name)).toEqual(horse.plan.map((site) => site.name));
    run(resumed, 1, true, bell);
    run(ride, 1, true, bell);
    expect(arcBetween(resumed.horse.dir, horse.dir)).toBeCloseTo(0);
    // Off again, it flies home to its bed and lands.
    expect(ride.hopOff()).toBe(true);
    run(ride, 60, true);
    expect(horse.state).toBe('ground');
    expect(arcBetween(horse.dir, bed)).toBeLessThan(7);
  });
});
