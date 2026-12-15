import { describe, expect, it } from 'vitest';
import { NOTES, TOWER_REACH, WAKE_REACH, bringHome, hideFriends, wakeFriends } from '../src/choir.js';
import { NORTH, stepFrom, tangentAt } from '../src/sphere.js';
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
