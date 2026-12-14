import * as THREE from 'three';
import { createCritters } from './critters.js';
import { toon } from './materials.js';
import { createRng, fbm, randomDirection, smoothstep } from './noise.js';
import { createPegasus } from './pegasus.js';
import { isBlocked } from './physics.js';
import { PROPS, jingleTower, layerMaterial } from './props.js';
import { NORTH, PLANET_RADIUS, arcBetween, pointAt, standUp, tangentAt } from './sphere.js';
import { WATER_LEVEL, createPlanetGeometry, groundAt, heightAt } from './terrain.js';

export const SPAWN = { dir: new THREE.Vector3(0, 1, 0.22).normalize() };

const COLORS = {
  mint: new THREE.Color(0x8fe3a3),
  lime: new THREE.Color(0xc4f08c),
  pink: new THREE.Color(0xffc4e1),
  lilac: new THREE.Color(0xd9c8ff),
  sand: new THREE.Color(0xfff0c2),
  frosting: new THREE.Color(0xfff8fb),
  tileA: new THREE.Color(0xe9dcff),
  tileB: new THREE.Color(0xffffff),
};

function groundColor(d, h, out) {
  const c = COLORS;
  if (d.angleTo(NORTH) * PLANET_RADIUS < 11) {
    return out.copy((Math.floor(d.x * 32) + Math.floor(d.z * 32)) % 2 ? c.tileA : c.tileB);
  }
  const n = fbm(d.x * 6, d.y * 6, d.z * 6, 3);
  out.copy(c.mint).lerp(c.lime, smoothstep(-0.2, 0.4, n));
  if (n > 0.32) out.lerp(c.pink, smoothstep(0.32, 0.48, n));
  if (n < -0.38) out.lerp(c.lilac, smoothstep(-0.38, -0.52, n));
  if (h > 2.4) out.lerp(c.frosting, smoothstep(2.4, 3.2, h));
  if (h < WATER_LEVEL + 0.5) out.lerp(c.sand, 0.8);
  return out;
}

const dir = new THREE.Vector3();
const probe = new THREE.Vector3();
const up = new THREE.Vector3();
const forward = new THREE.Vector3();
const right = new THREE.Vector3();
const point = new THREE.Vector3();
const quaternion = new THREE.Quaternion();
const scaling = new THREE.Vector3();

// The lowest ground under a prop's footprint, so it never floats over a dip.
function lowestGround(reach) {
  let lowest = heightAt(dir);
  for (let k = 0; k < 4; k++) {
    probe.copy(dir).addScaledVector(tangentAt(up, (k / 4) * Math.PI * 2, right), reach / PLANET_RADIUS).normalize();
    lowest = Math.min(lowest, heightAt(probe));
  }
  return lowest;
}

// Stand copies of a prop all over the planet, drawn as a few instanced meshes. Props with a door
// are homes the bell can walk into.
function placeProps(world, def, rng) {
  const { colliders } = world;
  const footprint = def.colliders ?? (def.radius ? [{ x: 0, z: 0, r: def.radius }] : []);
  const reach = footprint.length ? Math.max(...footprint.map((c) => Math.hypot(c.x, c.z) + c.r)) : 0.3;
  const placed = [];
  const homes = [];
  for (let i = 0; i < def.count; i++) {
    for (let attempt = 0; attempt < 25; attempt++) {
      randomDirection(rng, dir);
      const size = rng.range(...def.scale);
      up.copy(dir);
      let height;
      if (def.altitude) {
        height = rng.range(...def.altitude);
      } else {
        if (arcBetween(dir, NORTH) < 14 + reach * size) continue;
        if (arcBetween(dir, SPAWN.dir) < reach * size + 4) continue;
        if (groundAt(dir).liquid) continue;
        if (isBlocked(colliders, dir, reach * size + (def.gap ?? 1.5))) continue;
        height = lowestGround(reach * size * 0.7) - (def.sink ?? 0.15) * size;
      }
      tangentAt(up, rng() * Math.PI * 2, forward);
      standUp(up, forward, quaternion);
      placed.push(new THREE.Matrix4().compose(pointAt(dir, height, point), quaternion, scaling.setScalar(size)));
      if (def.door) homes.push({ dir: dir.clone(), door: forward.clone(), r: def.radius * size });
      right.crossVectors(forward, up);
      for (const c of footprint) {
        const at = dir.clone().addScaledVector(right, (c.x * size) / PLANET_RADIUS).addScaledVector(forward, (c.z * size) / PLANET_RADIUS).normalize();
        colliders.push({ dir: at, r: c.r * size });
      }
      break;
    }
  }

  const meshes = Object.entries(def.build()).map(([layer, geometry]) => {
    const mesh = new THREE.InstancedMesh(geometry, layerMaterial(layer, def.glow, def.sway), placed.length);
    placed.forEach((m, i) => mesh.setMatrixAt(i, m));
    if (layer === 'tint') {
      const color = new THREE.Color();
      placed.forEach((_, i) => {
        mesh.setColorAt(i, color.setHex(rng.pick(def.palette)));
        if (homes[i]) homes[i].color = color.getHex();
      });
    }
    mesh.castShadow = def.shadow !== false && layer !== 'glow';
    mesh.receiveShadow = layer !== 'glow';
    mesh.frustumCulled = false;
    world.root.add(mesh);
    return mesh;
  });

  world.homes.push(...homes);

  if (def.altitude) {
    // Clouds drift slowly around the planet.
    const speed = rng.range(0.004, 0.008);
    world.animators.push((t) => meshes.forEach((mesh) => (mesh.rotation.y = t * speed)));
  }
}

function water() {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(PLANET_RADIUS + WATER_LEVEL, 128, 96), toon(0x9fe8ff, { opacity: 0.85, rim: false }));
  mesh.receiveShadow = true;
  return mesh;
}

// The layout is the same every time; where the bell friends fall asleep is not.
export function buildWorld({ seed = 7, hideSeed = Math.floor(Math.random() * 2 ** 32) } = {}) {
  const rng = createRng(seed);
  const root = new THREE.Group();
  const world = { root, colliders: [], homes: [], animators: [] };

  const ground = new THREE.Mesh(createPlanetGeometry(groundColor), toon(0xffffff, { vertexColors: true, rim: false }));
  ground.receiveShadow = true;
  root.add(ground, water());

  const tower = jingleTower();
  tower.object.position.copy(pointAt(NORTH, 0));
  root.add(tower.object);
  world.colliders.push({ dir: NORTH.clone(), r: tower.radius });

  for (const def of PROPS) placeProps(world, def, rng);
  const critters = createCritters(world, rng);
  world.pegasus = createPegasus();
  world.hideRng = createRng(hideSeed);

  root.traverse((object) => {
    if (object.userData.animate) world.animators.push(object.userData.animate);
  });
  world.update = (t, dt, player) => {
    for (const animate of world.animators) animate(t);
    critters(t, dt, player);
  };
  return world;
}
