import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEcho } from '../src/site/echo.js';
import { dayAt, placeOf, turnAt } from '../src/site/walk.js';

describe('the walk round Wibblewom', () => {
  const stops = [{ scroll: 0, turn: 0 }, { scroll: 1000, turn: 90 }, { scroll: 1500, turn: 360 }];

  it('goes all the way round as the page scrolls, however far that is', () => {
    expect([-50, 0, 500, 1000, 1250, 1500, 1600].map((scroll) => turnAt(stops, scroll))).toEqual([0, 0, 45, 90, 225, 360, 360]);
  });

  it('goes straight from one stop to the next with reduced motion', () => {
    expect([400, 600, 1400].map((scroll) => turnAt(stops, scroll, true))).toEqual([0, 90, 360]);
  });

  it('leaves friends where they hide till Bellamy finds them, then lines them up behind', () => {
    expect([0, 60, 66, 300].map((turn) => placeOf(60, 2, turn, 5))).toEqual([60, 0, -6, -10]);
  });

  it('has a bright day, a dark night, and a morning like the first', () => {
    expect(dayAt(90)).toMatchObject({ dusk: 0, night: 0 });
    expect(dayAt(268).night).toBe(1);
    expect(dayAt(360)).toMatchObject({ dusk: 0, night: 0, sunAt: dayAt(0).sunAt });
  });
});

describe('a tune played to the friends', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function played() {
    const heard = [];
    const echo = createEcho({ ring: (i) => heard.push(i), singing: (on) => heard.push(on ? 'singing' : 'done') });
    for (const i of [2, 0, 4]) {
      echo.play(i);
      vi.advanceTimersByTime(300);
    }
    return { echo, heard };
  }

  it('is sung back once', () => {
    const { heard } = played();
    vi.advanceTimersByTime(20000);
    expect(heard).toEqual([2, 0, 4, 'singing', 2, 0, 4, 'done']);
  });

  it('can be hushed', () => {
    const { echo, heard } = played();
    vi.advanceTimersByTime(1250);
    echo.hush();
    vi.advanceTimersByTime(20000);
    expect(heard).toEqual([2, 0, 4, 'singing', 2, 'done']);
  });
});
