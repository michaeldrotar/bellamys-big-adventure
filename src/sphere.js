import * as THREE from 'three';

// The world is a little round planet, and up always points away from its middle.
export const PLANET_RADIUS = 80;
export const NORTH = new THREE.Vector3(0, 1, 0);

// The point `height` above ground level, straight above the unit direction `dir`.
export const pointAt = (dir, height, out = new THREE.Vector3()) => out.copy(dir).multiplyScalar(PLANET_RADIUS + height);

// How far apart two directions are, walking along the ground.
export const arcBetween = (a, b) => a.angleTo(b) * PLANET_RADIUS;

// Whether two unit directions are less than `reach` apart along the ground. Anything clearly too far
// off (cos a >= 1 - a²/2) is passed by without working out the cosine.
export function within(a, b, reach) {
  const near = a.dot(b);
  const angle = reach / PLANET_RADIUS;
  return near > 1 - (angle * angle) / 2 && near > Math.cos(angle);
}

// Remove any part of v that points along up, so v lies flat on the ground.
export const flatten = (v, up) => v.addScaledVector(up, -v.dot(up));

const axis = new THREE.Vector3();
const turn = new THREE.Quaternion();

// Move `dir` a distance `step` (a vector along the ground) around the planet, turning any
// `carried` vectors with it so headings stay pointing the same way relative to the ground.
export function travel(dir, step, carried = []) {
  const length = step.length();
  if (length < 1e-9) return;
  axis.crossVectors(dir, step).normalize();
  turn.setFromAxisAngle(axis, length / PLANET_RADIUS);
  dir.applyQuaternion(turn).normalize();
  for (const v of carried) v.applyQuaternion(turn);
}

// The direction `distance` along the ground from `dir`, heading along `toward`.
export const stepFrom = (dir, toward, distance, out = new THREE.Vector3()) =>
  out.copy(dir).addScaledVector(toward, Math.tan(distance / PLANET_RADIUS)).normalize();

const helper = new THREE.Vector3();

// A direction along the ground at `up`, turned by `yaw` from a fixed reference.
export function tangentAt(up, yaw, out = new THREE.Vector3()) {
  helper.set(Math.abs(up.y) < 0.9 ? 0 : 1, Math.abs(up.y) < 0.9 ? 1 : 0, 0);
  out.crossVectors(helper, up).normalize();
  return out.applyAxisAngle(up, yaw);
}

// Turn the ground direction `v` about `up`, part of the way (`amount` from 0 to 1) toward `target`,
// but by no more than `most` radians.
export function turnToward(v, target, up, amount, most = Infinity) {
  const angle = Math.atan2(helper.crossVectors(v, target).dot(up), v.dot(target));
  return v.applyAxisAngle(up, THREE.MathUtils.clamp(angle * amount, -most, most));
}

const degrees = (radians) => Math.round(THREE.MathUtils.radToDeg(radians) * 100) / 100;
const towardTower = new THREE.Vector3();
const crossed = new THREE.Vector3();

// Where `dir` is on Wibblewom's map, to a hundredth of a degree: how far it is from the Jingle
// Tower, and how far round from the way Bellamy starts out.
export const onMap = (dir) => [degrees(dir.angleTo(NORTH)), degrees(Math.atan2(dir.x, dir.z))];

// The direction at a spot on the map.
export function fromMap([fromTower, round], out = new THREE.Vector3()) {
  const a = THREE.MathUtils.degToRad(fromTower);
  const b = THREE.MathUtils.degToRad(round);
  return out.set(Math.sin(a) * Math.sin(b), Math.cos(a), Math.sin(a) * Math.cos(b));
}

// Which way something at `dir` faces along `forward`, on the map: how far it's turned from facing
// the tower, toward the way round grows.
export function facingOnMap(dir, forward) {
  flatten(towardTower.copy(NORTH), dir).normalize();
  return degrees(Math.atan2(crossed.crossVectors(forward, towardTower).dot(dir), forward.dot(towardTower)));
}

// The way something at `dir` faces when it's turned `facing` on the map.
export const forwardOnMap = (dir, facing, out = new THREE.Vector3()) =>
  flatten(out.copy(NORTH), dir).normalize().applyAxisAngle(dir, -THREE.MathUtils.degToRad(facing));

// Things on the map may be this much closer to anything than they'd ever be put, since the map
// rounds where they are.
export const MAP_SLACK = 0.1;

const basis = new THREE.Matrix4();
const x = new THREE.Vector3();
const z = new THREE.Vector3();

// Orientation that stands something upright on the ground, facing `forward`.
export function standUp(up, forward, out = new THREE.Quaternion()) {
  flatten(z.copy(forward), up);
  if (z.lengthSq() < 1e-8) tangentAt(up, 0, z);
  z.normalize();
  x.crossVectors(up, z);
  basis.makeBasis(x, up, z);
  return out.setFromRotationMatrix(basis);
}
