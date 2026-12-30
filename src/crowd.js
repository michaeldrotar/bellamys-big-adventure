import * as THREE from 'three';
import { PLANET_RADIUS } from './sphere.js';
import { prepareCopyShadows, showCopies } from './visibility.js';

// Copies of a prop stood all over the planet, drawn all at once but for those out of sight.

// Nearby copies go in the same patch so they can be left out together. Each cube face is split into
// more squares for bigger crowds, so a patch holds about `each` copies.
const PATCH = { each: 40, least: 2, most: 8 };

const dir = new THREE.Vector3();
const sphere = new THREE.Sphere();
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
// Returns its `meshes`; its `patches`, each with the copies in it, its `members`, the `bounds` round
// them and whether it's `seen`; `cull(view, eye)`, to call before each time it's drawn; `which(i)`,
// the copy that's drawn `i`th; and `move(k, pose)`, to move copy `k`, though never far.
export function createCrowd(meshes, tinted, placed, colors, { high, motion, drifts }) {
  for (const { geometry } of meshes) geometry.computeBoundingSphere();
  const patches = patchUp(placed);
  const tall = Math.acos(PLANET_RADIUS / (PLANET_RADIUS + high));
  // Where every copy stands and its colour, patch by patch, and those of the ones that are drawn.
  const poses = new Float32Array(placed.length * 16);
  const tints = tinted.length ? new Float32Array(placed.length * 3) : null;
  const slots = [];
  let filled = 0;
  for (const patch of patches) {
    Object.assign(patch, { start: filled, seen: true, casts: false, bounds: new THREE.Sphere() });
    patch.reach = { cos: Math.cos(tall + patch.spread), sin: Math.sin(tall + patch.spread) };
    for (const k of patch.members) {
      for (const { geometry } of meshes) patch.bounds.union(sphere.copy(geometry.boundingSphere).applyMatrix4(placed[k]));
      placed[k].toArray(poses, filled * 16);
      if (tints) colors[k].toArray(tints, filled * 3);
      slots[k] = filled++;
    }
  }
  const drawn = new THREE.InstancedBufferAttribute(poses.slice(), 16).setUsage(THREE.DynamicDrawUsage);
  const drawnTints = tints && new THREE.InstancedBufferAttribute(tints.slice(), 3).setUsage(THREE.DynamicDrawUsage);
  for (const mesh of meshes) {
    mesh.instanceMatrix = drawn;
    if (tinted.includes(mesh)) mesh.instanceColor = drawnTints;
    mesh.boundingSphere = EVERYWHERE;
    mesh.matrixAutoUpdate = Boolean(drifts);
    mesh.frustumCulled = false;
  }
  prepareCopyShadows(meshes);
  showCopies(meshes, filled, filled);

  let order = patches;
  let stale = false;
  return {
    meshes,
    patches,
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
      if (!stale) return;
      stale = false;
      // Those in sight go first, then those that only cast a shadow into it.
      const seen = patches.filter((patch) => patch.seen);
      order = [...seen, ...patches.filter((patch) => patch.casts)];
      let total = 0;
      for (const { start, members: { length } } of order) {
        drawn.array.set(poses.subarray(start * 16, (start + length) * 16), total * 16);
        drawnTints?.array.set(tints.subarray(start * 3, (start + length) * 3), total * 3);
        total += length;
      }
      showCopies(meshes, seen.reduce((sum, { members }) => sum + members.length, 0), total);
    },
    which(i) {
      const patch = order.find(({ members }) => i < members.length || (i -= members.length, false));
      return patch.members[i];
    },
    move(k, pose) {
      pose.toArray(poses, slots[k] * 16);
      stale = true;
    },
  };
}
