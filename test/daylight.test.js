import { describe, expect, it } from 'vitest';
import { DAY_LENGTH, darkness, sunAt } from '../src/daylight.js';

describe('day and night', () => {
  it('starts in the morning, gets dark at night, and comes round to morning again', () => {
    const at = (share) => darkness(sunAt(DAY_LENGTH * share).height);
    expect(at(0)).toBe(0);
    expect(at(0.25)).toBe(0);
    expect(at(0.75)).toBe(1);
    expect(at(1)).toBe(0);
    const hours = Array.from({ length: 100 }, (_, i) => at(i / 100));
    expect(hours.filter((dark) => dark < 0.5).length).toBeGreaterThan(55);
  });
});
