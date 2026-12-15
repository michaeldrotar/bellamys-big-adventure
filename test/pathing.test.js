import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { findWay, pastThings, thingAhead } from '../src/pathing.js';
import { arcBetween, stepFrom } from '../src/sphere.js';

describe('finding the way', () => {
  const dir = new THREE.Vector3(0, 1, 0);
  const north = new THREE.Vector3(0, 0, -1);
  const ahead = stepFrom(dir, north, 2);
  const way = new THREE.Vector3();

  it('goes straight on when the way is clear or only something low is in it', () => {
    const pebble = { dir: ahead, r: 1, top: 1 };
    expect(thingAhead([pebble], dir, north, 0.9)).toMatchObject({ thing: pebble });
    expect(findWay([pebble], dir, north, 0.9, 0, 1, way)).toBe(0);
    expect(way.equals(north)).toBe(true);
  });

  it('turns to go round something tall, to the side it went round last', () => {
    const tree = { dir: ahead, r: 0.6 };
    expect(findWay([tree], dir, north, 0.9, 0, -1, way)).toBe(-1);
    expect(thingAhead([tree], dir, way, 0.9)).toBeNull();
    expect(way.angleTo(north)).toBeGreaterThan(0.3);
    expect(way.angleTo(north)).toBeLessThan(1.3);
  });

  it('moves a goal on past something standing on it, to where there is room', () => {
    const house = { dir: ahead, r: 3 };
    const spot = pastThings([house], ahead.clone(), north, 0.9);
    expect(arcBetween(spot, house.dir)).toBeGreaterThan(3.9);
    expect(arcBetween(spot, dir)).toBeGreaterThan(arcBetween(ahead, dir));
  });
});
