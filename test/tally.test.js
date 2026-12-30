import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { seasonAt } from '../src/seasons.js';
import { stepFrom, tangentAt } from '../src/sphere.js';
import { IDLE, createTally } from '../src/tally.js';

const moles = { name: 'moles', dir: new THREE.Vector3(0, 0, 1), r: 6 };
const nearMoles = stepFrom(moles.dir, tangentAt(moles.dir, 0), 2);
const farAway = new THREE.Vector3(0, 0, -1);

// Play on for `seconds`, eight frames a second, with the bell at `dir`, maybe riding or otherwise.
function play(tally, seconds, dir, state = {}) {
  for (let t = 0; t < seconds; t += 0.125) tally.tick(0.125, { dir, ...state });
}

describe('the tally of play', () => {
  it('counts time spent playing apart from time left alone, on the Pegasus or not', () => {
    const tally = createTally([]);
    expect(tally.idle).toBe(true);
    tally.used('keys');
    play(tally, IDLE - 1, farAway);
    expect(tally.idle).toBe(false);
    play(tally, 21, farAway);
    expect(tally.idle).toBe(true);
    tally.tick(120, { dir: farAway });
    play(tally, 10, farAway, { riding: true });
    tally.used('keys');
    play(tally, 5, farAway, { riding: true });
    const summary = tally.take();
    expect(summary).toMatchObject({ active_seconds: IDLE + 5, idle_seconds: 30, pegasus_seconds: 5, pegasus_idle_seconds: 10 });
    expect(summary[`${seasonAt(farAway)}_seconds`]).toBe(summary.active_seconds);
  });

  it('counts slow seconds, hitches and the fewest frames a second', () => {
    const tally = createTally([]);
    for (let f = 0; f < 64; f++) tally.tick(1 / 64, { dir: farAway });
    for (let f = 0; f < 4; f++) tally.tick(0.25, { dir: farAway });
    expect(tally.take()).toMatchObject({ slow_seconds: 1, hitches: 4, fps_low: 4 });
  });

  it('counts play time with the sound off or on, the screen upright or sideways, and the bell painted', () => {
    const tally = createTally([]);
    tally.used('keys');
    play(tally, 2, farAway, { muted: true, upright: true, painted: 'red' });
    play(tally, 3, farAway);
    expect(tally.take()).toMatchObject({ muted_seconds: 2, sound_seconds: 3, upright_seconds: 2, sideways_seconds: 3, painted_red_seconds: 2 });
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
    play(tally, 2, nearMoles, { riding: true });
    expect(tally.take()).toMatchObject({ moles_visits: 2, moles_seconds: 5, moles_plays: 1, bounces_mole: 3 });
  });

  it('notes the pastimes a player keeps coming back to, in order, and the time spent at each', () => {
    const tally = createTally([moles]);
    tally.used('keys');
    tally.did('friends_found', 2);
    for (let i = 0; i < 3; i++) tally.played('splash', farAway);
    play(tally, 2, farAway);
    for (let i = 0; i < 3; i++) tally.played('bonk', nearMoles);
    tally.did('boops', 1, 'tap');
    tally.count('boops_bump');
    for (let s = 0; s < IDLE + 3; s++) {
      tally.used('keys');
      play(tally, 1, farAway);
    }
    play(tally, 1, farAway, { riding: true });
    expect(tally.take()).toMatchObject({
      puddles: 3, boops_tap: 1, pastimes_chosen: ['toys', 'games'],
      pastime_toys_seconds: 2, pastime_critters_seconds: IDLE, pastime_wandering_seconds: 3, pastime_exploring_seconds: 1,
    });
  });

  it('counts each kind of a thing apart, by the name the game gives it', () => {
    const tally = createTally([]);
    tally.played('hat', farAway, 'top hat');
    tally.played('rainbow', farAway, { name: 'red', freq: 523.25 });
    tally.played('pop', farAway, 1046.5);
    tally.did('friends_found', 2, 'ring');
    expect(tally.take()).toMatchObject({ hats_top_hat: 1, waterfall_streams_red: 1, bubbles_popped: 1, friends_found_ring: 2 });
  });

  it('hands over only what is new since it was last taken', () => {
    const tally = createTally([]);
    expect(tally.take()).toBeNull();
    tally.count('boops');
    expect(tally.take()).toMatchObject({ boops: 1 });
    expect(tally.take()).toBeNull();
  });
});
