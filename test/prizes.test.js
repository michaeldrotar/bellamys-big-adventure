import { describe, expect, it } from 'vitest';
import { createRng } from '../src/noise.js';
import { catchPrize, spawnPrizes, stepPrizes } from '../src/prizes.js';
import { groundAt } from '../src/terrain.js';

const under = (prize, hop) => ({ dir: prize.dir.clone(), height: groundAt(prize.dir).height + hop });

describe('floating bells', () => {
  it('are caught by jumping up to one, not by walking underneath', () => {
    const prizes = spawnPrizes([], createRng(3), 1);
    expect(catchPrize(prizes, under(prizes[0], 0))).toBeNull();
    expect(catchPrize(prizes, under(prizes[0], 1.5))).toBe(prizes[0]);
  });

  it('pop when caught, and float back in somewhere else a while later', () => {
    const rng = createRng(3);
    const prizes = spawnPrizes([], rng, 1);
    const caughtAt = under(prizes[0], 1.5);
    catchPrize(prizes, caughtAt);
    expect(catchPrize(prizes, caughtAt)).toBeNull();

    for (let t = 0; t < 30; t++) stepPrizes(prizes, [], 1, rng);

    expect(catchPrize(prizes, under(prizes[0], 1.5))).toBe(prizes[0]);
    expect(prizes[0].dir.angleTo(caughtAt.dir)).toBeGreaterThan(0.1);
  });
});
