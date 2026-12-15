import * as THREE from 'three';

// The world is a little round planet, and up always points away from its middle.
export const PLANET_RADIUS = 80;
export const NORTH = new THREE.Vector3(0, 1, 0);

// The point `height` above ground level, straight above the unit direction `dir`.
export const pointAt = (dir, height, out = new THREE.Vector3()) => out.copy(dir).multiplyScalar(PLANET_RADIUS + height);

// How far apart two directions are, walking along the ground.
export const arcBetween = (a, b) => a.angleTo(b) * PLANET_RADIUS;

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
