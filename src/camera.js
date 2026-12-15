import * as THREE from 'three';

const probe = new THREE.Vector3();

// How far the camera can back away from `from` along `direction` (up to `distance`) without
// ending up anywhere `blocked`, such as inside a wall: all the way if that spot is clear, or else
// stopping short of the wall or going on past it, whichever is nearer, but never more than half as
// far again. Houses in between open up to let the bell be seen.
export function reach(from, direction, distance, blocked) {
  const inside = (s) => blocked(probe.copy(from).addScaledVector(direction, s));
  if (!inside(distance)) return distance;
  let near = distance;
  let far = distance;
  while (near > 1 && inside(near)) near -= 0.5;
  while (far < distance * 1.5 && inside(far)) far += 0.5;
  return inside(far) || distance - near <= far - distance ? Math.max(1, near - 0.5) : far + 0.5;
}
