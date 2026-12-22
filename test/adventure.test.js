import { afterEach, describe, expect, it, vi } from 'vitest';
import { adventureSave, longBreak, resumePosition } from '../src/adventure.js';
import { FLOAT } from '../src/choir.js';
import { bumped, topAt } from '../src/physics.js';
import { NORTH, arcBetween, stepFrom, tangentAt } from '../src/sphere.js';
import { SPAWN } from '../src/world.js';

function storage() {
  const items = new Map();
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, value) };
}

afterEach(() => vi.unstubAllGlobals());

describe('resuming the adventure', () => {
  it('opens the saved adventure after a reload and keeps a stale tab from overwriting it', () => {
    vi.stubGlobal('localStorage', storage());
    const first = adventureSave();
    const other = adventureSave();
    expect(first.load()).toBeNull();
    expect(other.load()).toBeNull();
    const adventure = { at: 1000, friends: [{ state: 'following' }], pose: { dir: [0, 0, 1] } };
    first.write(adventure);
    other.write({ at: 2000, friends: [] });
    expect(adventureSave().load()).toMatchObject(adventure);
  });

  it('returns to the tower only after six hours away', () => {
    const since = Date.UTC(2026, 11, 22, 23, 55);
    const sixHours = 6 * 60 * 60 * 1000;
    expect(longBreak(since, since + sixHours - 1)).toBe(false);
    expect(longBreak(since, since + sixHours)).toBe(true);
  });

  it('keeps an unobstructed position and slides a blocked one just outside the new object', () => {
    const obstacle = { dir: NORTH, r: 2, top: 3 };
    const world = { colliders: [obstacle], platforms: [] };
    const radius = 0.9;
    const above = resumePosition(NORTH, 6, world, radius, SPAWN.dir, FLOAT);
    expect(above).toMatchObject({ dir: NORTH, height: 6 });
    const moved = resumePosition(NORTH, 0, world, radius, SPAWN.dir, FLOAT);
    expect(bumped(world.colliders, moved.dir, radius, moved.height)).toBeNull();
    expect(arcBetween(NORTH, moved.dir)).toBeCloseTo(2.91);
  });

  it('resumes at the saved height on the slope of a mushroom cap', () => {
    const cap = { dir: NORTH, r: 3, reach: 3, top: 4, dome: 2 };
    const world = { colliders: [cap], platforms: [cap] };
    const dir = stepFrom(NORTH, tangentAt(NORTH, 0), 2);
    const height = topAt(cap, dir);
    expect(resumePosition(dir, height, world, 0.9, SPAWN.dir, FLOAT)).toMatchObject({ dir, height });
  });
});
