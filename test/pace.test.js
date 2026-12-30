import { describe, expect, it } from 'vitest';
import { due } from '../src/pace.js';

// Frames drawn in a second on a screen that shows `hertz` a second.
function rate(hertz, full = false, slow = false) {
  let last = 0;
  let frames = 0;
  for (let i = 1; i <= hertz; i++) {
    const now = (i * 1000) / hertz;
    if (!due(now - last, full, slow)) continue;
    last = now;
    frames++;
  }
  return frames;
}

describe('how often the game draws', () => {
  it('plays at 60 frames a second or so, however fast the screen is', () => {
    expect([60, 75, 90, 100, 120, 144].map((hertz) => rate(hertz))).toEqual([60, 75, 90, 100, 60, 72]);
  });

  it('plays at every frame the screen offers at the full rate', () => {
    expect([60, 100, 120, 144, 240].map((hertz) => rate(hertz, true))).toEqual([60, 100, 120, 144, 240]);
  });

  it('plays at about 30 frames a second in the background, even at the full rate', () => {
    for (const full of [false, true]) {
      expect([60, 75, 90, 100, 120, 144].map((hertz) => rate(hertz, full, true))).toEqual([30, 25, 30, 33, 30, 28]);
    }
  });
});
