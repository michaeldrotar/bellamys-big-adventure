import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createRng } from '../src/noise.js';
import { GOLD_APART, PRIZES, catchPrize, grabPrize, spawnPrizes, stepPrizes } from '../src/prizes.js';
import { arcBetween, pointAt, stepFrom, tangentAt } from '../src/sphere.js';
import { groundAt } from '../src/terrain.js';

const under = (prize, hop) => ({ dir: prize.dir.clone(), height: groundAt(prize.dir).height + hop });

// A floating bell, with the bell chasing it about, or staying far off, for a few seconds at a time.
function setUp() {
  const rng = createRng(3);
  const prizes = spawnPrizes(() => [], rng, 1);
  const [prize] = prizes;
  const run = (seconds, near = true) => {
    for (let t = 0; t < seconds; t += 0.05) stepPrizes(prizes, () => [], 0.05, rng, near ? under(prize, 0) : { dir: prize.dir.clone().negate() });
  };
  return { prizes, prize, run };
}

describe('floating bells', () => {
  it('rise and sink as they drift about while the bell is far off', () => {
    const { prize, run } = setUp();
    const lifts = [];
    for (let i = 0; i < 60; i++) {
      run(1, false);
      lifts.push(prize.height - groundAt(prize.dir).height);
    }
    expect(Math.min(...lifts)).toBeLessThan(4);
    expect(Math.max(...lifts)).toBeGreaterThan(8);
  });

  it('sink low when the bell comes near, to be caught by a hop but not walking underneath', () => {
    const { prizes, prize, run } = setUp();
    run(5);
    expect(catchPrize(prizes, under(prize, 0))).toBeNull();
    expect(catchPrize(prizes, under(prize, 1))).toBe(prize);
  });

  it('come down to the bell to be caught without a hop, grabbed by the string from afar', () => {
    const rng = createRng(3);
    const prizes = spawnPrizes(() => [], rng, 1);
    const [prize] = prizes;
    const bell = under({ dir: stepFrom(prize.dir, tangentAt(prize.dir, 0), 30) }, 0);
    const eye = pointAt(bell.dir, bell.height + 3);
    const tap = (lift) => new THREE.Ray(eye, pointAt(prize.dir, prize.height + lift).sub(eye).normalize());
    expect(grabPrize(prizes, tap(8))).toBeNull();
    expect(grabPrize(prizes, tap(-2))).toBe(prize);
    for (let t = 0; t < 4; t += 0.05) stepPrizes(prizes, () => [], 0.05, rng, bell);
    expect(catchPrize(prizes, bell)).toBe(prize);
  });

  it('keep the golden ones spread apart, drifting away from each other if they come together', () => {
    const rng = createRng(5);
    const prizes = spawnPrizes(() => [], rng, PRIZES);
    const nearest = () => Math.min(...prizes.flatMap((a, i) => prizes.slice(i + 1).map((b) => arcBetween(a.dir, b.dir))));
    expect(nearest()).toBeGreaterThanOrEqual(GOLD_APART);

    const [first, second] = prizes;
    stepFrom(first.dir, tangentAt(first.dir, 0), 2, second.dir);
    for (let t = 0; t < 20; t += 0.05) stepPrizes(prizes, () => [], 0.05, rng, { dir: first.dir.clone().negate() });
    expect(nearest()).toBeGreaterThan(GOLD_APART - 1);
  });

  it('pop when caught, and float back in somewhere else a while later', () => {
    const { prizes, prize, run } = setUp();
    run(5);
    const caughtAt = under(prize, 1);
    catchPrize(prizes, caughtAt);
    expect(catchPrize(prizes, caughtAt)).toBeNull();

    run(30, false);
    run(5);

    expect(catchPrize(prizes, under(prize, 1))).toBe(prize);
    expect(prize.dir.angleTo(caughtAt.dir)).toBeGreaterThan(0.1);
  });
});
