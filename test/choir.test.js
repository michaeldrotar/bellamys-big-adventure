import { describe, expect, it } from 'vitest';
import { NOTES, TOWER_REACH, WAKE_REACH, bringHome, dashOff, gathering, hideFriends, wakeFriends } from '../src/choir.js';
import { NORTH, arcBetween, stepFrom, tangentAt } from '../src/sphere.js';
import { SPAWN, buildWorld } from '../src/world.js';

const world = buildWorld({ seed: 7, hideSeed: 1 });
// A bell `arc` along the ground from `dir`.
const near = (dir, arc) => ({ dir: stepFrom(dir, tangentAt(dir, 0), arc) });

describe('bell friends', () => {
  it('fall asleep around the tower', () => {
    const friends = hideFriends(world, world.hideRng, [SPAWN.dir]);
    expect(friends.map((f) => f.name)).toEqual(NOTES.map((n) => n.name));
    for (const friend of friends) {
      expect(friend.state).toBe('asleep');
      expect(friend.dir.angleTo(NORTH)).toBeGreaterThan(0.35);
      expect(friend.dir.angleTo(NORTH)).toBeLessThan(1.6);
    }
  });

  it('dash off from where they stand to fall asleep at their spots', () => {
    const from = gathering(SPAWN.dir, tangentAt(SPAWN.dir, 0));
    const [first, second] = hideFriends(world, world.hideRng, [SPAWN.dir], from);
    expect(first).toMatchObject({ state: 'hiding', dir: from[0].dir });
    // Followed all the way, it runs along toward its spot.
    const left = arcBetween(first.dir, first.spot.dir);
    for (let t = 0; t < 3.4; t += 0.05) dashOff(first, world.colliders, first, 0.05);
    expect(arcBetween(first.dir, first.spot.dir)).toBeLessThan(left - 15);
    // Left behind, it's soon there.
    for (let t = 0; t < 10; t += 0.05) dashOff(second, world.colliders, SPAWN, 0.05);
    expect(second).toMatchObject({ state: 'asleep', dir: second.spot.dir });
  });

  it('wake up to a ring nearby, and line up behind the bell in turn', () => {
    const friends = hideFriends(world, world.hideRng);
    const [first, second] = friends;
    expect(wakeFriends(friends, near(first.dir, WAKE_REACH + 1))).toEqual([]);
    expect(wakeFriends(friends, near(first.dir, 1))).toEqual([first]);
    expect(wakeFriends(friends, near(second.dir, 1))).toEqual([second]);
    expect([first.state, first.place, second.place]).toEqual(['following', 0, 1]);
  });

  it('go home with the bell once it brings them all to the tower together', () => {
    const friends = hideFriends(world, world.hideRng);
    wakeFriends(friends, near(friends[0].dir, 1));
    expect(bringHome(friends, near(NORTH, TOWER_REACH - 2))).toEqual([]);
    for (const friend of friends) wakeFriends(friends, near(friend.dir, 1));
    expect(bringHome(friends, near(NORTH, TOWER_REACH + 2))).toEqual([]);
    expect(bringHome(friends, near(NORTH, TOWER_REACH - 2))).toEqual(friends);
    expect(friends.every((f) => f.state === 'home')).toBe(true);
  });
});
