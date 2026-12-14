import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { doorAhead, stayInRoom } from '../src/homes.js';
import { PLANET_RADIUS } from '../src/sphere.js';

describe('bell homes', () => {
  const home = { dir: new THREE.Vector3(0, 1, 0), door: new THREE.Vector3(0, 0, 1), r: 2.9 };
  // A bell up against the house, `around` radians round from its door.
  const bellAt = (around) => {
    const toward = new THREE.Vector3(Math.sin(around), 0, Math.cos(around));
    const axis = new THREE.Vector3().crossVectors(home.dir, toward);
    return home.dir.clone().applyAxisAngle(axis, 3.8 / PLANET_RADIUS);
  };
  const walkingIn = (around) => new THREE.Vector3(-Math.sin(around), 0, -Math.cos(around));

  it('let the bell in when it walks into the door, but not into a wall or walking away', () => {
    expect(doorAhead([home], bellAt(0), walkingIn(0), 1.3)).toBe(home);
    expect(doorAhead([home], bellAt(Math.PI / 2), walkingIn(Math.PI / 2), 1.3)).toBeNull();
    expect(doorAhead([home], bellAt(0), walkingIn(0).negate(), 1.3)).toBeNull();
  });

  it('keep the bell off the walls inside, except where the door lets it out', () => {
    const atWall = new THREE.Vector3(-20, 0, 0);
    expect(stayInRoom(atWall)).toBe(false);
    expect(atWall.length()).toBeLessThan(7);
    expect(stayInRoom(new THREE.Vector3(0, 0, 20))).toBe(true);
  });
});
