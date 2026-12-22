import * as THREE from 'three';
import { toonGradient } from './materials.js';
import { seasonAt } from './seasons.js';
import { PLANET_RADIUS, arcBetween, pointAt, standUp } from './sphere.js';
import { groundAt } from './terrain.js';

// Footprints in the snow: anything walking through it within `reach` of Bellamy leaves a trail of
// them, left, right, left, that fades away after a while. For a walker Bellamy's size, each is
// `foot` across and long (from the middle), `stride` on from the last and `apart` out to the side.
// There are no more than `most` at once, each lasting `last` seconds, fading over the last `fade`.
const PRINTS = { reach: 30, most: 1500, foot: [0.18, 0.26], stride: 0.9, apart: 0.36, last: 30, fade: 10, lift: 0.05 };
const NEAR = Math.cos(PRINTS.reach / PLANET_RADIUS);
// A print's shadowy dent, and the snow it fades back into.
const DENT = new THREE.Color(0xbccbeb);
const SNOW = new THREE.Color(0xf2f6ff);

const side = new THREE.Vector3();
const spot = new THREE.Vector3();
const position = new THREE.Vector3();
const quaternion = new THREE.Quaternion();
const scale = new THREE.Vector3();
const matrix = new THREE.Matrix4();
const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
const color = new THREE.Color();

// Returns `walk(walker, dir, heading, size)` for a `walker` (anything, so long as it's always the
// same thing) on the ground at `dir`, facing along `heading`, `size` times as big as Bellamy, and
// `update(t, bell)`, with Bellamy at `bell` ({ dir }).
export function createPrints(root) {
  const mesh = new THREE.InstancedMesh(
    new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2),
    new THREE.MeshToonMaterial({ gradientMap: toonGradient(), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    PRINTS.most,
  );
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  for (let i = 0; i < PRINTS.most; i++) {
    mesh.setMatrixAt(i, hidden);
    mesh.setColorAt(i, DENT);
  }
  root.add(mesh);
  // When each print was made, if it's still there, and where each walker last left one, and with
  // which foot.
  const made = new Float32Array(PRINTS.most).fill(-Infinity);
  const trails = new WeakMap();
  let next = 0;
  let now = 0;
  const bellDir = new THREE.Vector3();
  return {
    walk(walker, dir, heading, size) {
      let trail = trails.get(walker);
      if (!trail) trails.set(walker, (trail = { last: dir.clone(), foot: 1 }));
      if (arcBetween(trail.last, dir) < PRINTS.stride * size) return;
      trail.last.copy(dir);
      trail.foot = -trail.foot;
      if (dir.dot(bellDir) < NEAR) return;
      side.crossVectors(dir, heading).normalize();
      spot.copy(dir).addScaledVector(side, (trail.foot * PRINTS.apart * size) / PLANET_RADIUS).normalize();
      const ground = groundAt(spot);
      if (ground.liquid || seasonAt(spot) !== 'winter') return;
      const [across, along] = PRINTS.foot;
      matrix.compose(pointAt(spot, ground.height + PRINTS.lift, position), standUp(spot, heading, quaternion), scale.set(across * size, 1, along * size));
      mesh.setMatrixAt(next, matrix);
      mesh.setColorAt(next, DENT);
      made[next] = now;
      next = (next + 1) % PRINTS.most;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    },
    update(t, bell) {
      now = t;
      bellDir.copy(bell.dir);
      for (let i = 0; i < PRINTS.most; i++) {
        const age = t - made[i];
        if (made[i] === -Infinity || age < PRINTS.last - PRINTS.fade) continue;
        if (age < PRINTS.last) {
          mesh.setColorAt(i, color.copy(DENT).lerp(SNOW, 1 - (PRINTS.last - age) / PRINTS.fade));
          mesh.instanceColor.needsUpdate = true;
          continue;
        }
        mesh.setMatrixAt(i, hidden);
        made[i] = -Infinity;
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
