import * as THREE from 'three';
import { glow } from './materials.js';
import { PLANET_RADIUS, tangentAt } from './sphere.js';
import { groundAt } from './terrain.js';

// Rain from Wibblewom's clouds. Ring up on the Pegasus and the clouds near the bell rain for a
// while, or the nearest one does if none are near. Drops fall from all over the underside of each
// cloud, straight down to the ground.

// How near a cloud has to be to rain, for how many seconds, how many drops fall from it each
// second, how fast they fall, and how many there can be at once.
export const RAIN = { reach: 40, time: 5, rate: 90, speed: 24, drops: 700 };
// Long enough for the last drops to reach the ground.
const LAND = 3;

const UP = new THREE.Vector3(0, 1, 0);
const up = new THREE.Vector3();
const spot = new THREE.Vector3();
const side = new THREE.Vector3();
const turn = new THREE.Quaternion();
const matrix = new THREE.Matrix4();
const scale = new THREE.Vector3(1, 1, 1);
const hidden = new THREE.Matrix4().makeScale(0, 0, 0);

// Rain from the `clouds`, each { size, at(t, out) }. Returns `start(t, at)`, which sets the clouds
// near `at` raining, and `update(t, dt)`.
export function createRain(scene, clouds) {
  const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.06, 1.2, 4), glow(0xbfe8ff, { intensity: 1.3 }), RAIN.drops);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < RAIN.drops; i++) mesh.setMatrixAt(i, hidden);
  scene.add(mesh);
  // Each drop falls till it's down to its `floor`, how far it is from the middle of the planet to
  // the ground under it.
  const drops = Array.from({ length: RAIN.drops }, () => ({ at: new THREE.Vector3(), floor: Infinity }));
  let next = 0;
  // The clouds raining, each `until` when, with `owed` drops not yet fallen.
  let showers = [];
  let quiet = 0;

  // A drop from somewhere under the `cloud`.
  function drip(cloud, t) {
    cloud.at(t, spot);
    up.copy(spot).normalize();
    const drop = drops[next];
    drop.at.copy(spot)
      .addScaledVector(tangentAt(up, Math.random() * Math.PI * 2, side), Math.sqrt(Math.random()) * 3.5 * cloud.size)
      .addScaledVector(up, -1.2 * cloud.size);
    drop.floor = PLANET_RADIUS + groundAt(up.copy(drop.at).normalize()).height;
    next = (next + 1) % RAIN.drops;
  }

  return {
    start(t, at) {
      const near = clouds.map((cloud) => ({ cloud, far: cloud.at(t, spot).distanceTo(at) })).sort((a, b) => a.far - b.far);
      for (const { cloud } of near.filter(({ far }, i) => i === 0 || far < RAIN.reach)) {
        const shower = showers.find((s) => s.cloud === cloud);
        if (shower) shower.until = t + RAIN.time;
        else showers.push({ cloud, until: t + RAIN.time, owed: 0 });
      }
      quiet = t + RAIN.time + LAND;
    },
    update(t, dt) {
      if (t > quiet) return;
      showers = showers.filter((s) => s.until > t);
      for (const shower of showers) {
        for (shower.owed += RAIN.rate * dt; shower.owed >= 1; shower.owed--) drip(shower.cloud, t);
      }
      drops.forEach((drop, i) => {
        if (drop.floor === Infinity) return;
        up.copy(drop.at).normalize();
        drop.at.addScaledVector(up, -RAIN.speed * dt);
        if (drop.at.length() > drop.floor) {
          mesh.setMatrixAt(i, matrix.compose(drop.at, turn.setFromUnitVectors(UP, up), scale));
          return;
        }
        drop.floor = Infinity;
        mesh.setMatrixAt(i, hidden);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
