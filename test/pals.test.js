import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { befriend, bellySlide } from '../src/critters.js';

describe('critter pals', () => {
  it('come to say hello, tag along, and run off to be chased', () => {
    const said = [];
    const pal = { state: null, timer: 0, dash: 0, joy: 0, heading: new THREE.Vector3(1, 0, 0) };
    const meet = (distance, elapsed = 0.1) => befriend(pal, distance, new THREE.Vector3(0, 0, 1), elapsed, (what) => said.push(what));

    meet(20);
    expect(pal.state).toBeNull();
    meet(8);
    expect(meet(6)).toBeGreaterThan(1);
    meet(2);
    expect(pal.state).toBe('follow');
    expect(meet(10)).toBeGreaterThan(2);

    meet(1.2, 2);
    expect(pal.state).toBe('dash');
    meet(0.5);
    expect(pal.state).toBe('follow');
    expect(pal.joy).toBeGreaterThan(0);
    meet(1.2);
    expect(pal.state).toBe('follow');
    expect(said).toEqual(['hi', 'hello', 'giggle', 'giggle']);

    meet(5, 30);
    expect(pal.state).toBeNull();
  });
});

describe('penguins', () => {
  it('run at the ice, dive onto their bellies and slide across it, then get back up', () => {
    const penguin = { run: 0, glide: 0, dive: 0, rest: 0 };
    const go = (ahead, elapsed = 0.1) => bellySlide(penguin, 1.6, ahead, elapsed);
    expect(go(Infinity)).toBe(1.6);
    expect(go(2)).toBeGreaterThan(3);
    for (let i = 0; i < 10; i++) go(1);
    expect(go(0)).toBeGreaterThan(4);
    // Across the ice, it slides a long way before it slows down.
    for (let i = 0; i < 20; i++) go(0);
    expect(penguin.glide).toBeGreaterThan(1.6);
    // Off the ice, it soon stops and gets back up, for a rest.
    go(Infinity, 1);
    expect(penguin.glide).toBe(0);
    expect(go(1)).toBe(1.6);
  });
});
