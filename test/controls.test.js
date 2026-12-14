import { describe, expect, it } from 'vitest';
import { readIntent } from '../src/controls.js';
import { stickPush } from '../src/touch.js';

describe('movement keys', () => {
  const holdingWandA = { forward: true, back: false, left: true, right: false };

  it('turn the bell, while Q and E step sideways', () => {
    expect(readIntent(holdingWandA)).toEqual({ ahead: 1, strafe: 0, turn: 1 });
    expect(readIntent({ ...holdingWandA, stepRight: true })).toEqual({ ahead: 1, strafe: 1, turn: 1 });
  });
});

describe('thumbstick', () => {
  it('ignores a tiny nudge, pushes partway, and tops out at a full push', () => {
    expect(stickPush(3, 2)).toEqual({ x: 0, y: 0 });
    expect(stickPush(28, 0).x).toBeCloseTo(0.5);
    const full = stickPush(0, -500);
    expect(full.x).toBeCloseTo(0);
    expect(full.y).toBeCloseTo(1);
  });
});
