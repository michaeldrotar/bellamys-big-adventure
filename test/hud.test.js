import { describe, expect, it } from 'vitest';
import { bellUnder, slide } from '../src/hud.js';

describe('playing the little bells at the top', () => {
  const boxes = [0, 1, 2].map((i) => ({ left: 100 + i * 50, right: 150 + i * 50, top: 10, bottom: 70 }));

  it('plays the bell a finger is on, or the nearest one when it strays a little', () => {
    expect(bellUnder(125, 40, boxes)).toBe(0);
    expect(bellUnder(210, 40, boxes)).toBe(2);
    expect(bellUnder(170, 90, boxes)).toBe(1);
    expect(bellUnder(80, 40, boxes)).toBe(0);
  });

  it('plays none once a finger strays far away', () => {
    expect(bellUnder(170, 300, boxes)).toBe(-1);
    expect(bellUnder(400, 40, boxes)).toBe(-1);
  });

  it('rings each bell once as a finger slides across, with none skipped', () => {
    expect(slide(-1, 2)).toEqual([2]);
    expect(slide(2, 2)).toEqual([]);
    expect(slide(1, 4)).toEqual([2, 3, 4]);
    expect(slide(3, 1)).toEqual([2, 1]);
    expect(slide(3, -1)).toEqual([]);
  });
});
