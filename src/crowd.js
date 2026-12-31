import * as THREE from 'three';
import { PLANET_RADIUS } from './sphere.js';
import { prepareCopyShadows, showCopies } from './visibility.js';

// Where a copy goes that's not to be seen.
export const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

// `most` copies of a shape in `parent` that come and go, anywhere at all, each hidden till it's placed, in
// a colour of its own if they start out in a `color`.
export function comeAndGo(parent, geometry, material, most, color) {
  const mesh = new THREE.InstancedMesh(geometry, material, most);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < most; i++) {
    mesh.setMatrixAt(i, HIDDEN);
    if (color) mesh.setColorAt(i, color);
  }
  parent.add(mesh);
  return mesh;
}

// Copies of a prop stood all over the planet, drawn all at once but for those out of sight.

// Nearby copies go in the same patch so they can be left out together. Each cube face is split into
// more squares for bigger crowds, so a patch holds about `each` copies.
const PATCH = { each: 40, least: 2, most: 8 };
// Each copy's pose is kept as three numbers for where it stands, four for how it's turned and one for its
// size.
const POSE = 8;
// How many copies there's room to draw at first. More room's made whenever more are in sight at once,
// this many times over, so that it's seldom needed.
const ROOM = { least: 32, more: 1.5 };

const dir = new THREE.Vector3();
const sphere = new THREE.Sphere();
const at = new THREE.Vector3();
const turn = new THREE.Quaternion();
const size = new THREE.Vector3();
const matrix = new THREE.Matrix4();
const EVERYWHERE = new THREE.Sphere(new THREE.Vector3(), PLANET_RADIUS * 2);

// Which square of the cube `d` points through, with `cells` across each face.
function cubeCell(d, cells) {
  const ax = Math.abs(d.x);
  const ay = Math.abs(d.y);
  const az = Math.abs(d.z);
  const [face, u, v, major] = ax >= ay && ax >= az ? [d.x > 0 ? 0 : 1, d.y, d.z, ax] : ay >= az ? [d.y > 0 ? 2 : 3, d.x, d.z, ay] : [d.z > 0 ? 4 : 5, d.x, d.y, az];
  const square = (w) => Math.min(cells - 1, Math.floor(((w / major + 1) / 2) * cells));
  return (face * cells + square(u)) * cells + square(v);
}

function keepPose(pose, poses, i) {
  pose.decompose(at, turn, size);
  at.toArray(poses, i * POSE);
  turn.toArray(poses, i * POSE + 3);
  poses[i * POSE + 7] = size.x;
}
const givePose = (poses, i) => matrix.compose(at.fromArray(poses, i * POSE), turn.fromArray(poses, i * POSE + 3), size.setScalar(poses[i * POSE + 7]));

function patchUp(placed) {
  const cells = THREE.MathUtils.clamp(Math.round(Math.sqrt(placed.length / (6 * PATCH.each))), PATCH.least, PATCH.most);
  const patches = new Map();
  placed.forEach((m, i) => {
    dir.setFromMatrixPosition(m).normalize();
    const key = cubeCell(dir, cells);
    if (!patches.has(key)) patches.set(key, { members: [], middle: new THREE.Vector3() });
    const patch = patches.get(key);
    patch.members.push(i);
    patch.middle.add(dir);
  });
  for (const patch of patches.values()) {
    patch.middle.normalize();
    const farthest = Math.min(...patch.members.map((i) => patch.middle.dot(dir.setFromMatrixPosition(placed[i]).normalize())));
    patch.spread = Math.acos(Math.min(1, farthest));
  }
  return [...patches.values()];
}

// Draws `meshes`, an empty instanced mesh for each layer of a prop, at every one of the `placed`
// matrices, tinting the `tinted` ones with `colors`. The prop stands up to `high` tall, gets up to
// `motion` out of place as it moves, and stays put on the planet unless it `drifts` round it.
//
// Returns its `meshes`; `cull(view, eye)`, to call before each time it's drawn; `which(i)`, the copy
// that's drawn `i`th; and `move(k, pose)`, to move copy `k`, though never far.
export function createCrowd(meshes, tinted, placed, colors, { high, motion, drifts }) {
  for (const { geometry } of meshes) geometry.computeBoundingSphere();
  const tall = Math.acos(PLANET_RADIUS / (PLANET_RADIUS + high));
  // Which copy each one is, where it stands and its colour, patch by patch.
  const members = new Uint32Array(placed.length);
  const poses = new Float32Array(placed.length * POSE);
  const tints = tinted.length ? new Float32Array(placed.length * 3) : null;
  let filled = 0;
  const patches = [];
  // A loop, not a callback, which would keep everything in `placed` for as long as the crowd's there.
  for (const { members: copies, middle, spread } of patchUp(placed)) {
    const start = filled;
    const bounds = new THREE.Sphere();
    for (const k of copies) {
      for (const { geometry } of meshes) bounds.union(sphere.copy(geometry.boundingSphere).applyMatrix4(placed[k]));
      keepPose(placed[k], poses, filled);
      if (tints) colors[k].toArray(tints, filled * 3);
      members[filled++] = k;
    }
    const reach = { cos: Math.cos(tall + spread), sin: Math.sin(tall + spread) };
    patches.push({ start, count: copies.length, middle, reach, bounds, seen: false, casts: false });
  }
  // Where the copies that are drawn stand, and their colours.
  let drawn;
  let drawnTints;
  function makeRoom(copies) {
    drawn = new THREE.InstancedBufferAttribute(new Float32Array(copies * 16), 16).setUsage(THREE.DynamicDrawUsage);
    drawnTints = tints && new THREE.InstancedBufferAttribute(new Float32Array(copies * 3), 3).setUsage(THREE.DynamicDrawUsage);
    for (const mesh of meshes) {
      // Lets the graphics card's old copy go.
      mesh.dispose();
      mesh.instanceMatrix = drawn;
      if (tinted.includes(mesh)) mesh.instanceColor = drawnTints;
    }
  }
  makeRoom(Math.min(filled, ROOM.least));
  for (const mesh of meshes) {
    mesh.boundingSphere = EVERYWHERE;
    mesh.matrixAutoUpdate = Boolean(drifts);
    mesh.frustumCulled = false;
  }
  prepareCopyShadows(meshes);

  let order = patches;
  let stale = true;
  // Draw the copies in the patches that are `seen`, and just the shadows of those that only `casts`.
  function show() {
    stale = false;
    const seen = patches.filter((patch) => patch.seen);
    order = [...seen, ...patches.filter((patch) => patch.casts)];
    const copies = (some) => some.reduce((sum, { count }) => sum + count, 0);
    const total = copies(order);
    if (total > drawn.count) makeRoom(Math.min(filled, Math.ceil(total * ROOM.more)));
    let next = 0;
    for (const { start, count } of order) {
      for (let i = 0; i < count; i++) givePose(poses, start + i).toArray(drawn.array, (next + i) * 16);
      drawnTints?.array.set(tints.subarray(start * 3, (start + count) * 3), next * 3);
      next += count;
    }
    showCopies(meshes, copies(seen), total);
  }
  return {
    meshes,
    cull(view, eye) {
      const far = eye.length();
      dir.copy(eye).divideScalar(far);
      const cos = Math.min(1, PLANET_RADIUS / far);
      const sin = Math.sqrt(1 - cos * cos);
      if (drifts) for (const mesh of meshes) mesh.updateMatrixWorld();
      for (const patch of patches) {
        let { bounds } = patch;
        let seen = false;
        let casts = false;
        // Nothing over the horizon casts a shadow that shows, either.
        if (drifts || patch.middle.dot(dir) > cos * patch.reach.cos - sin * patch.reach.sin) {
          if (drifts) bounds = sphere.copy(bounds).applyMatrix4(meshes[0].matrixWorld);
          seen = view.sees(bounds, motion);
          casts = !seen && view.casts(bounds);
        }
        if (seen !== patch.seen || casts !== patch.casts) stale = true;
        Object.assign(patch, { seen, casts });
      }
      if (stale) show();
    },
    which(i) {
      const patch = order.find(({ count }) => i < count || (i -= count, false));
      return members[patch.start + i];
    },
    move(k, pose) {
      keepPose(pose, poses, members.indexOf(k));
      stale = true;
    },
  };
}
