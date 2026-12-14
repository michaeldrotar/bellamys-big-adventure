import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { befriend } from '../src/critters.js';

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
