import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createSmoothness } from '../src/smoothness.js';

// The screen shows `hertz` frames a second, or none while the game's hidden.
let hertz, hidden, playing, smoothness;
beforeEach(() => {
  [hertz, hidden, playing] = [60, false, true];
  vi.useFakeTimers({ toFake: ['setTimeout', 'performance'] });
  const show = (draw) => setTimeout(() => (hidden ? show(draw) : draw(performance.now())), 1000 / hertz);
  vi.stubGlobal('requestAnimationFrame', show);
  smoothness = createSmoothness(() => playing);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const pass = (seconds) => vi.advanceTimersByTime(seconds * 1000);

it('tells the average frame rate and the share of the time it was slow', () => {
  pass(20);
  hertz = 20;
  pass(20);
  const { fps, slow_share } = smoothness.take();
  expect(Math.abs(fps - 41)).toBeLessThanOrEqual(2);
  expect(slow_share).toBe(0.5);
});

it('tells only what is new, and nothing with nobody playing', () => {
  pass(5);
  expect(smoothness.take()).toMatchObject({ slow_share: 0 });
  playing = false;
  pass(60);
  expect(smoothness.take()).toEqual({});
});

it("doesn't take time away for a slow game", () => {
  pass(2.5);
  hidden = true;
  pass(30);
  hidden = false;
  pass(5);
  expect(smoothness.take()).toEqual({});
});
