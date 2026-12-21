import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { seasonAt } from '../src/seasons.js';
import { stepFrom, tangentAt } from '../src/sphere.js';
import { IDLE, createTally } from '../src/tally.js';

const moles = { name: 'moles', dir: new THREE.Vector3(0, 0, 1), r: 6 };
const nearMoles = stepFrom(moles.dir, tangentAt(moles.dir, 0), 2);
const farAway = new THREE.Vector3(0, 0, -1);

// Play on for `seconds`, eight frames a second, with the bell at `dir`, maybe riding.
function play(tally, seconds, dir, riding = false) {
  for (let t = 0; t < seconds; t += 0.125) tally.tick(0.125, dir, riding);
}

describe('the tally of play', () => {
  it('counts time only while someone is playing, or riding the Pegasus', () => {
    const tally = createTally([]);
    tally.used('keys');
    play(tally, IDLE + 20, farAway);
    tally.tick(120, farAway, false);
    play(tally, 10, farAway, true);
    const summary = tally.take();
    expect(summary.active_seconds).toBe(IDLE + 10);
    expect(summary.pegasus_seconds).toBe(10);
    expect(summary[`${seasonAt(farAway)}_seconds`]).toBe(summary.active_seconds);
    expect(summary.fps).toBe(8);
  });

  it('counts the seconds each way to play is used, and which is used most', () => {
    const tally = createTally([]);
    for (let s = 0; s < 5; s++) {
      tally.used('stick');
      play(tally, 1, farAway);
    }
    tally.used('touch_tap');
    play(tally, 1, farAway);
    expect(tally.take()).toMatchObject({ input_stick_seconds: 5, input_touch_tap_seconds: 1, main_input: 'stick' });
  });

  it('counts visits to a game, the time there, and visits where something got played', () => {
    const tally = createTally([moles]);
    tally.used('keys');
    play(tally, 3, nearMoles);
    tally.played('peek', nearMoles);
    tally.played('bonk', farAway);
    play(tally, 2, farAway);
    play(tally, 2, nearMoles);
    tally.played('bonk', nearMoles);
    tally.played('bonk', nearMoles);
    play(tally, 2, nearMoles, true);
    expect(tally.take()).toMatchObject({ moles_visits: 2, moles_seconds: 5, moles_plays: 1, first_activities: ['moles'] });
  });

  it('notes the first few different things a player does, toys included', () => {
    const tally = createTally([]);
    tally.played('splash', farAway);
    tally.did('friends_found', 2);
    tally.played('splash', farAway);
    tally.count('boops');
    tally.did('pegasus_rides');
    tally.played('hat', farAway);
    expect(tally.take()).toMatchObject({ puddles: 2, friends_found: 2, boops: 1, hats: 1, first_activities: ['puddles', 'friends_found', 'pegasus_rides'] });
  });

  it('hands over only what is new since it was last taken', () => {
    const tally = createTally([]);
    expect(tally.take()).toBeNull();
    tally.count('boops');
    expect(tally.take()).toMatchObject({ boops: 1 });
    expect(tally.take()).toBeNull();
  });
});
