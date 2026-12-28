import { describe, expect, it } from 'vitest';
import { FIND_REACH, TOWER_REACH, bringHome, chimes, dashOff, findFriends, gathering, heardRing, hideFriends, nearestHiding, resumeFriends, saveFriends, wander } from '../src/choir.js';
import { NOTES } from '../src/song.js';
import { GAMES, createGames } from '../src/games.js';
import { LANDMARKS } from '../src/landmarks.js';
import { createRng } from '../src/noise.js';
import { isBlocked } from '../src/physics.js';
import { SEASONS } from '../src/seasons.js';
import { NORTH, arcBetween, stepFrom, tangentAt } from '../src/sphere.js';
import { SPAWN, buildWorld } from '../src/world.js';

const world = buildWorld({ seed: 7, hideSeed: 1, sites: [...GAMES, ...LANDMARKS] });
createGames(world, createRng(6));
// A bell `arc` along the ground from `dir`.
const near = (dir, arc) => ({ dir: stepFrom(dir, tangentAt(dir, 0), arc) });

describe('bell friends', () => {
  it('hide far apart, each right by a different game or landmark, spread over the seasons', () => {
    const friends = hideFriends(world, world.hideRng, [SPAWN.dir]);
    expect(friends.map((f) => f.name)).toEqual(NOTES.map((n) => n.name));
    expect(friends.every((f) => f.state === 'hiding')).toBe(true);
    // Inside its clearing, or just past the edge of a little one with no room left inside.
    const by = friends.map((friend) => world.sites.find((site) => arcBetween(friend.dir, site.dir) < site.r + 2));
    expect(by.every(Boolean)).toBe(true);
    expect(new Set(by).size).toBe(friends.length);
    expect(SEASONS.map((season) => by.filter((site) => site.season === season).length).sort()).toEqual([1, 2, 2, 2]);
    for (const [i, friend] of friends.entries()) {
      for (const other of friends.slice(i + 1)) expect(arcBetween(friend.dir, other.dir)).toBeGreaterThan(50);
    }
  });

  it('dash off from where they stand to hide at their spots', () => {
    const from = gathering(SPAWN.dir, tangentAt(SPAWN.dir, 0));
    const [first, second] = hideFriends(world, world.hideRng, [SPAWN.dir], from);
    expect(first).toMatchObject({ state: 'dashing', dir: from[0].dir });
    // Followed all the way, it runs along toward its spot.
    const left = arcBetween(first.dir, first.spot.dir);
    for (let t = 0; t < 3.4; t += 0.05) dashOff(first, world.colliders, first, 0.05);
    expect(arcBetween(first.dir, first.spot.dir)).toBeLessThan(left - 15);
    // Left behind, it's soon there.
    for (let t = 0; t < 10; t += 0.05) dashOff(second, world.colliders, SPAWN, 0.05);
    expect(second).toMatchObject({ state: 'hiding', dir: second.spot.dir });
  });

  it('potter about while they hide, never far from their spots', () => {
    const [friend] = hideFriends(world, world.hideRng);
    let went = 0;
    let farthest = 0;
    for (let t = 0; t < 30; t += 0.05) {
      went += wander(friend, world.colliders, world.hideRng, 0.05);
      farthest = Math.max(farthest, arcBetween(friend.dir, friend.spot.dir));
    }
    expect(went).toBeGreaterThan(5);
    expect(farthest).toBeLessThan(3);
  });

  it('ring every few seconds while they hide by day, but not asleep at night or once found', () => {
    const friends = hideFriends(world, world.hideRng);
    findFriends(friends, near(friends[0].dir, 1));
    // How many times each rings over `seconds`, with it `dark` out.
    const rings = (seconds, dark) => {
      const count = friends.map(() => 0);
      for (let t = 0; t < seconds; t += 0.05) for (const f of chimes(friends, dark, world.hideRng, 0.05)) count[f.index]++;
      return count;
    };
    expect(rings(30, 1)).toEqual(friends.map(() => 0));
    const [following, ...hiding] = rings(30, 0);
    expect(following).toBe(0);
    for (const count of hiding) expect(count).toBeGreaterThanOrEqual(5);
  });

  it('are found by a ring nearby once its wave reaches them, and line up behind the bell in turn', () => {
    const friends = hideFriends(world, world.hideRng);
    const [first, second] = friends;
    expect(heardRing(friends, near(first.dir, FIND_REACH + 1).dir, 5)).toEqual([]);
    const rang = near(first.dir, 10).dir;
    expect(heardRing(friends, rang, 0.2)).toEqual([]);
    expect(heardRing(friends, rang, 0.6)).toEqual([first]);
    expect(findFriends(friends, near(second.dir, 1))).toEqual([second]);
    expect([first.state, first.place, second.place]).toEqual(['following', 0, 1]);
  });

  it('are looked for nearest first, by where they hide, even while still dashing off there', () => {
    const [found, far, dashing] = hideFriends(world, world.hideRng);
    found.state = 'following';
    const bell = near(dashing.spot.dir, 3);
    Object.assign(dashing, { state: 'dashing', dir: far.dir.clone() });
    expect(nearestHiding([found, far, dashing], bell)).toBe(dashing);
    expect(nearestHiding([found, far, dashing], near(found.dir, 1))).not.toBe(found);
    expect(nearestHiding([found], bell)).toBeNull();
  });

  it('go home with the bell once it brings them all to the tower together', () => {
    const friends = hideFriends(world, world.hideRng);
    findFriends(friends, near(friends[0].dir, 1));
    expect(bringHome(friends, near(NORTH, TOWER_REACH - 2))).toEqual([]);
    for (const friend of friends) findFriends(friends, near(friend.dir, 1));
    expect(bringHome(friends, near(NORTH, TOWER_REACH + 2))).toEqual([]);
    expect(bringHome(friends, near(NORTH, TOWER_REACH - 2))).toEqual(friends);
    expect(friends.every((f) => f.state === 'home')).toBe(true);
  });

  it('keep their hiding spots and follow in the same order, including on a return to the tower', () => {
    const friends = hideFriends(world, world.hideRng);
    for (const friend of [friends[2], friends[0]]) findFriends(friends, friend, 1);
    const saved = JSON.parse(JSON.stringify(saveFriends(friends)));
    const resumed = resumeFriends(saved, world, friends[0], false);
    expect(resumed.map((friend) => [friend.state, friend.place])).toEqual(friends.map((friend) => [friend.state, friend.place]));
    expect(arcBetween(resumed[0].dir, friends[0].dir)).toBeCloseTo(0);
    expect(arcBetween(resumed[1].spot.dir, friends[1].spot.dir)).toBeCloseTo(0);

    const player = { dir: SPAWN.dir, heading: tangentAt(SPAWN.dir, 0) };
    const atTower = resumeFriends(saved, world, player, true);
    expect(atTower.filter((friend) => friend.state === 'following').map((friend) => friend.place)).toEqual([1, 0]);
    expect(arcBetween(atTower[0].dir, player.dir)).toBeLessThan(7);
  });

  it('finds a new hiding spot when an object blocks the saved one', () => {
    const friends = hideFriends(world, world.hideRng, [SPAWN.dir]);
    const [first] = friends;
    const colliders = [...world.colliders, { dir: first.spot.dir, r: 2 }];
    const player = { dir: SPAWN.dir, heading: tangentAt(SPAWN.dir, 0) };
    const [resumed] = resumeFriends(saveFriends(friends), { ...world, colliders }, player, false);
    expect(resumed.state).toBe('hiding');
    expect(isBlocked(colliders, resumed.spot.dir, 0.8)).toBe(false);
  });
});
