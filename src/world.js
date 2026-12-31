import * as THREE from 'three';
import { keptClear, pickClearings } from './clearing.js';
import { createCritters } from './critters.js';
import { createCrowd } from './crowd.js';
import { aliveMotion, toon, toonGradient } from './materials.js';
import { createRng, fbm, randomDirection, smoothstep } from './noise.js';
import { createPeal, pealMotion } from './peal.js';
import { MOUND, isBlocked } from './physics.js';
import { createPrints } from './prints.js';
import { PROPS, jingleTower, layerMaterial } from './props.js';
import { SEASONS, seasonAt, seasonWeights } from './seasons.js';
import { MAP_SLACK, NORTH, PLANET_RADIUS, arcBetween, facingOnMap, forwardOnMap, fromMap, onMap, pointAt, standUp, tangentAt, within } from './sphere.js';
import { WATER_LEVEL, createPlanetTiles, groundAt, heightAt } from './terrain.js';
import { createVisibility, extentFromOrigin } from './visibility.js';

export const SPAWN = { dir: new THREE.Vector3(0, 1, 0.22).normalize() };

// Each season's ground: grass from low to high, two kinds of patches, and the shore of a pond.
const GROUND = Object.fromEntries(Object.entries({
  spring: { low: 0x8fe3a3, high: 0xc4f08c, patchA: 0xffc4e1, patchB: 0xd9c8ff, shore: 0xfff0c2 },
  summer: { low: 0x6fd36a, high: 0xb5e86a, patchA: 0xfff08a, patchB: 0x8fdc7a, shore: 0xffe9a8 },
  autumn: { low: 0xeaa860, high: 0xf2c76b, patchA: 0xe0703f, patchB: 0xc98a5a, shore: 0xe8cfa0 },
  winter: { low: 0xe4eeff, high: 0xffffff, patchA: 0xd4e2ff, patchB: 0xe8e0ff, shore: 0xcfe6ff },
}).map(([season, colors]) => [season, Object.fromEntries(Object.entries(colors).map(([k, v]) => [k, new THREE.Color(v)]))]));
// The plaza round the Jingle Tower: soft rings in the tower's colours, `ring` apart, out to
// `reach`, where they fade into the grass.
const PLAZA = { reach: 11, ring: 5, colors: [new THREE.Color(0xffffff), new THREE.Color(0xe9dcff)] };

const weights = [0, 0, 0, 0];
const blend = new THREE.Color();

function groundColor(d, h, out) {
  const n = fbm(d.x * 6, d.y * 6, d.z * 6, 3);
  seasonWeights(d, weights);
  out.setRGB(0, 0, 0);
  SEASONS.forEach((season, k) => {
    if (!weights[k]) return;
    const c = GROUND[season];
    blend.copy(c.low).lerp(c.high, smoothstep(-0.2, 0.4, n));
    if (n > 0.32) blend.lerp(c.patchA, smoothstep(0.32, 0.48, n));
    if (n < -0.38) blend.lerp(c.patchB, smoothstep(-0.38, -0.52, n));
    if (h < WATER_LEVEL + 0.5) blend.lerp(c.shore, 0.8);
    out.r += blend.r * weights[k];
    out.g += blend.g * weights[k];
    out.b += blend.b * weights[k];
  });
  const fromTower = d.angleTo(NORTH) * PLANET_RADIUS;
  if (fromTower < PLAZA.reach + 1) {
    blend.copy(PLAZA.colors[0]).lerp(PLAZA.colors[1], 0.5 - 0.5 * Math.cos((fromTower / PLAZA.ring) * Math.PI * 2));
    out.lerp(blend, smoothstep(PLAZA.reach + 1, PLAZA.reach - 1, fromTower));
  }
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
const booping = new THREE.Matrix4();
const AXIS = new THREE.Vector3(0, 1, 0);

// The lowest ground under a prop's footprint, so it never floats over a dip.
function lowestGround(reach) {
  let lowest = heightAt(dir);
  for (let k = 0; k < 4; k++) {
    probe.copy(dir).addScaledVector(tangentAt(up, (k / 4) * Math.PI * 2, right), reach / PLANET_RADIUS).normalize();
    lowest = Math.min(lowest, heightAt(probe));
  }
  return lowest;
}

// Everything stood on the ground so far, filed in cells 12 across, so a new prop only looks for
// room among its neighbours: no prop and its gap reach further than that. Things that move, or
// that are put straight in `colliders`, are filed again after a `refile`.
const CELL = 12 / PLANET_RADIUS;
const cell = (d, x = 0, y = 0, z = 0) =>
  (Math.floor(d.x / CELL) + x + 9) * 400 + (Math.floor(d.y / CELL) + y + 9) * 20 + Math.floor(d.z / CELL) + z + 9;
// What's in each of the `cells` round about `d`, one after another.
function* cellsAround(cells, d) {
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) yield cells.get(cell(d, x, y, z)) ?? [];
}
function neighbourhood(colliders) {
  const cells = new Map();
  const file = (c) => {
    const key = cell(c.dir);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(c);
  };
  // Everything in the cells round about each cell that's been asked for since the last change.
  const found = new Map();
  let stale = false;
  return {
    add(c) {
      colliders.push(c);
      file(c);
      found.clear();
    },
    refile() {
      stale = true;
    },
    around(d) {
      if (stale) {
        for (const filed of cells.values()) filed.length = 0;
        colliders.forEach(file);
        found.clear();
        stale = false;
      }
      const key = cell(d);
      let near = found.get(key);
      if (!near) {
        near = [];
        for (const things of cellsAround(cells, d)) near.push(...things);
        found.set(key, near);
      }
      return near;
    },
  };
}

// All the flowers to run through, filed in the same cells. There are tens of thousands of them, so each
// is just four numbers in its cell's list: where it stands, and when it was last touched.
function flowerBed() {
  const cells = new Map();
  return {
    add(at) {
      const key = cell(probe.copy(at).normalize());
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(at.x, at.y, at.z, -Infinity);
    },
    // Touch a flower within `reach` of `d` that hasn't been touched in the last `rest` seconds, if
    // there is one, and give where it stands.
    touch(d, reach, now, rest) {
      for (const flowers of cellsAround(cells, d)) {
        for (let i = 0; i < flowers.length; i += 4) {
          if (now - flowers[i + 3] <= rest || !within(probe.fromArray(flowers, i).normalize(), d, reach)) continue;
          flowers[i + 3] = now;
          return new THREE.Vector3().fromArray(flowers, i);
        }
      }
      return null;
    },
  };
}

// Stand copies of a prop all over the planet, or all over its seasons, drawn as a few instanced
// meshes: just where the map's `rows` say, if it's on the map, or else wherever they fit. Ones
// with a `top` low enough to jump onto can be stood on as a `platform` that far round, or bounced
// on if they're `bouncy`, and the smallest of them are mounds to walk over. `alive` ones can be
// booped, by bumping into them, `at` the spot they stand on, or by tapping them, and every `flower`
// goes in the flower `bed` for the bell to run through. Big things, and anything to bump into,
// keep right out of the games' clearings and off the ground `kept` clear, however far they spread;
// little plants only keep off the clearings' bare ground. Copies kept `apart` keep that far from
// each other. Any on the map without the room they'd be put with go in the world's `misfits`.
// Returns the rows for the map of a thing that goes on it.
function placeProps(world, def, rng, room, bed, kept, rows) {
  const seasons = def.season && [def.season].flat();
  const footprint = footprintOf(def);
  const reach = footprint.length ? Math.max(...footprint.map((c) => Math.hypot(c.x, c.z) + c.r)) : 0.3;
  const layers = Object.entries(def.build());
  // How far out to the side it spreads.
  const spread = Math.max(...layers.map(([, g]) => {
    g.computeBoundingBox();
    const { min, max } = g.boundingBox;
    return Math.max(-min.x, max.x, -min.z, max.z);
  }));
  const big = footprint.length > 0 || def.alive;
  const placed = [];
  const colors = [];
  // Where the copies kept apart stand.
  const spots = [];
  // Whether a copy `size` big has all the room it needs at `dir`, though it may come `slack` closer
  // to anything.
  const fits = (size, slack = 0) => {
    if (seasons && !seasons.includes(seasonAt(dir))) return false;
    if (spots.some((spot) => arcBetween(spot, dir) < def.apart - slack)) return false;
    if (def.altitude) return true;
    if (arcBetween(dir, NORTH) < 14 + reach * size - slack) return false;
    if (arcBetween(dir, SPAWN.dir) < reach * size + 4 - slack) return false;
    if (keptClear(world.sites, dir, spread * size - slack, big)) return false;
    if (big && isBlocked(kept.around(dir), dir, spread * size - slack)) return false;
    return !groundAt(dir).liquid && !isBlocked(room.around(dir), dir, reach * size + (def.gap ?? 1.5) - slack);
  };
  // How high a copy `size` big stands on the ground at `dir`. Little things with nothing to bump
  // into are too small to float over a dip.
  const onGround = (size) => (footprint.length ? lowestGround(reach * size * 0.7) : groundAt(dir).height) - (def.sink ?? 0.15) * size;
  // Stand a copy `size` big at `dir`, `height` up, facing along `forward`, in the `colour`th
  // colour of its palette.
  function stand(size, height, colour) {
    placed.push(standOne(world, def, room, dir, height, forward, size));
    for (const c of def.clear ?? []) kept.add({ dir: partAt(dir, forward, c, size), r: c.r * size });
    if (def.apart) spots.push(dir.clone());
    if (def.flower) bed.add(point);
    if (def.palette) colors.push(new THREE.Color(def.palette[colour]));
  }
  rows?.forEach(([fromTower, round, facing, size, ...rest], k) => {
    up.copy(fromMap([fromTower, round], dir));
    if (!fits(size, MAP_SLACK)) world.misfits.push(`${def.name} ${k + 1}`);
    const [height, colour] = def.altitude ? rest : [onGround(size), ...rest];
    forwardOnMap(dir, facing, forward);
    stand(size, height, colour);
  });
  // Without any on the map, they go wherever they fit.
  const made = !rows && mapped(def) ? [] : null;
  for (let i = 0; !rows && i < def.count; i++) {
    for (let attempt = 0; attempt < 25; attempt++) {
      do randomDirection(rng, dir);
      while (seasons && !seasons.includes(seasonAt(dir)));
      if (spots.some((spot) => arcBetween(spot, dir) < def.apart)) continue;
      const size = rng.range(...def.scale);
      up.copy(dir);
      let height;
      if (def.altitude) height = rng.range(...def.altitude);
      else if (fits(size)) height = onGround(size);
      else continue;
      tangentAt(up, rng() * Math.PI * 2, forward);
      const colour = def.palette?.indexOf(rng.pick(def.palette));
      stand(size, height, colour);
      const extra = [...(def.altitude ? [Math.round(height * 10) / 10] : []), ...(def.palette ? [colour] : [])];
      made?.push([...onMap(dir), facingOnMap(dir, forward), Math.round(size * 100) / 100, ...extra]);
      break;
    }
  }

  const crowd = standCopies(world, def, layers, placed, colors);
  if (mapped(def)) crowd.kind = def.name;
  if (def.altitude) {
    // Clouds drift slowly around the planet. Each knows how big it is and where it's got to at `t`.
    const speed = rng.range(0.004, 0.008);
    world.animators.push((t) => crowd.meshes.forEach((mesh) => (mesh.rotation.y = t * speed)));
    world.clouds = placed.map((m) => {
      const start = new THREE.Vector3().setFromMatrixPosition(m);
      return { size: m.getMaxScaleOnAxis(), at: (t, out) => out.copy(start).applyAxisAngle(AXIS, t * speed) };
    });
  }
  return rows ?? made;
}

// What a prop bumps into, round its foot.
const footprintOf = (def) => def.colliders ?? (def.radius ? [{ x: 0, z: 0, r: def.radius }] : []);

// Everything goes on the map but the little plants Bellamy runs straight through.
const mapped = (def) => Boolean(def.altitude) || footprintOf(def).length > 0;

// Where the part `c` of a prop `size` times as big, standing at `dir` facing along `forward`,
// stands: `c.x` across it and `c.z` along it from its middle.
function partAt(dir, forward, c, size) {
  right.crossVectors(forward, dir);
  return dir.clone().addScaledVector(right, (c.x * size) / PLANET_RADIUS).addScaledVector(forward, (c.z * size) / PLANET_RADIUS).normalize();
}

// Stand a copy of a prop at `dir`, `height` up, facing along `forward` and `size` times as big,
// putting what it bumps into in the `room`. Anything still to stand on can be tapped to go perch on
// top of it. Returns where it stands.
export function standOne(world, def, room, dir, height, forward, size) {
  standUp(dir, forward, quaternion);
  const placed = new THREE.Matrix4().compose(pointAt(dir, height, point), quaternion, scaling.setScalar(size));
  const top = def.top && { top: height + def.top * size };
  for (const c of footprintOf(def)) {
    room.add({ dir: partAt(dir, forward, c, size), r: c.r * size, ...top, ...(def.alive && { at: point.clone(), booped: -Infinity, giggle: def.giggle !== false, peal: Boolean(def.peal) }) });
  }
  if (def.platform) {
    const mound = !def.bouncy && (def.top - (def.sink ?? 0.15)) * size <= MOUND;
    world.platforms.push(Object.assign(world.colliders.at(-1), { reach: def.platform * size, dome: (def.dome ?? 0) * size, bouncy: Boolean(def.bouncy), mound }));
    if (!def.alive && !def.bouncy) world.perches.push(world.platforms.at(-1));
  }
  return placed;
}

// Draw a prop's `layers` at every one of the `placed` matrices, each tinted its own colour from
// `colors`, as a crowd. Alive ones can be booped, and ones that peal ring.
export function standCopies(world, def, layers, placed, colors) {
  const biggest = placed.reduce((most, m) => Math.max(most, m.getMaxScaleOnAxis()), 0);
  const high = Math.max(...layers.map(([, g]) => (g.computeBoundingBox(), g.boundingBox.max.y)));
  const [height, radius] = def.occluder ?? [];
  const occluders = def.occluder ? placed.map((at) => new THREE.Sphere(new THREE.Vector3(0, height, 0), radius).applyMatrix4(at)) : [];
  world.occluders.push(...occluders);
  const tinted = [];
  const meshes = layers.map(([layer, geometry]) => {
    const mesh = new THREE.InstancedMesh(geometry, layerMaterial(layer, def), 0);
    mesh.castShadow = def.shadow !== false && layer !== 'glow';
    mesh.receiveShadow = layer !== 'glow';
    if (layer === 'tint') tinted.push(mesh);
    if (def.alive) {
      mesh.userData.boop = (i) => ({ at: new THREE.Vector3().setFromMatrixPosition(mesh.getMatrixAt(i, booping)), giggle: def.giggle !== false });
      world.boopables.push(mesh);
    }
    world.root.add(mesh);
    return mesh;
  });
  let motion = 0;
  if (def.sway || def.alive) {
    // Leave room for wind, hops and the bend away from Bellamy in the vertex shaders.
    const height = extentFromOrigin(meshes);
    if (def.sway) motion += 0.2 * (0.08 * height + 0.02 * height ** 2) + 0.5 * height * biggest;
    if (def.alive) motion += aliveMotion(height, biggest);
  }
  if (def.peal) motion += pealMotion(high * biggest);
  const crowd = createCrowd(meshes, tinted, placed, colors, { high: high * biggest, motion, drifts: Boolean(def.altitude) });
  world.crowds.push(crowd);
  if (def.peal) placed.forEach((at, k) => world.peal.add(at, (pose) => crowd.move(k, pose), high, occluders[k]));
  return crowd;
}

// Ponds: clear water, frozen over in winter.
function ponds() {
  const geometry = new THREE.SphereGeometry(PLANET_RADIUS + WATER_LEVEL, 128, 96);
  const { position } = geometry.attributes;
  const colors = new Float32Array(position.count * 4);
  const water = new THREE.Color(0x9fe8ff);
  const ice = new THREE.Color(0xb4e2ff);
  for (let i = 0; i < position.count; i++) {
    dir.fromBufferAttribute(position, i).normalize();
    const frozen = seasonWeights(dir, weights)[SEASONS.indexOf('winter')];
    blend.copy(water).lerp(ice, frozen);
    colors.set([blend.r, blend.g, blend.b, THREE.MathUtils.lerp(0.8, 1, frozen)], i * 4);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  const material = new THREE.MeshToonMaterial({ vertexColors: true, transparent: true, gradientMap: toonGradient() });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

export function planetGround() {
  const material = toon(0xffffff, { vertexColors: true, rim: false });
  return createPlanetTiles(groundColor).map((geometry) => {
    const tile = new THREE.Mesh(geometry, material);
    tile.receiveShadow = true;
    tile.matrixAutoUpdate = false;
    tile.frustumCulled = false;
    return tile;
  });
}

export { ponds };

// Everything on the `map` stands just where it says. Anything not on it yet, and the little plants,
// which never are, go wherever they fit, the same way every time, though the little plants grow
// differently whenever the map changes. Where the bell friends hide changes every time. A clearing
// is kept for each of the `sites` to play games in. The world's `map` says where everything on it
// stands, anything new included, and its `misfits` are the things and sites on the map without the
// room they'd be put with.
export function buildWorld({ seed = 7, hideSeed = Math.floor(Math.random() * 2 ** 32), sites = [], map = { sites: {}, things: {} } } = {}) {
  const rng = createRng(seed);
  const misfits = [];
  // Wibblewom itself never moves.
  const root = new THREE.Group();
  root.matrixAutoUpdate = false;
  const world = {
    root, colliders: [], platforms: [], animators: [], crowds: [], boopables: [], perches: [], occluders: [], misfits,
    sites: pickClearings(sites, createRng(seed + 1), SPAWN.dir, map.sites, misfits),
    peal: createPeal(),
    prints: createPrints(root),
  };

  const ground = planetGround();
  root.add(...ground, ponds());

  const tower = jingleTower();
  tower.object.position.copy(pointAt(NORTH, 0));
  root.add(tower.object);
  world.occluders.push(new THREE.Sphere(pointAt(NORTH, 2.6), 2.1));
  const room = neighbourhood(world.colliders);
  room.add({ dir: NORTH.clone(), r: tower.radius, height: tower.height });

  const bed = flowerBed();
  const kept = neighbourhood([]);
  // Everything on the map stands first, so anything else keeps clear of it.
  const { things } = map;
  const rows = new Map();
  for (const def of [...PROPS.filter(({ name }) => things[name]), ...PROPS.filter(({ name }) => !things[name])]) {
    rows.set(def, placeProps(world, def, rng, room, bed, kept, things[def.name]));
  }
  world.map = {
    sites: Object.fromEntries(world.sites.map(({ name, dir: at }) => [name, map.sites[name] ?? onMap(at)])),
    things: Object.fromEntries(PROPS.filter(mapped).map((def) => [def.name, rows.get(def)])),
  };
  world.touchFlower = bed.touch;
  const critters = createCritters(world, rng);
  world.hideRng = createRng(hideSeed);

  root.traverse((object) => {
    if (object.userData.animate) world.animators.push(object.userData.animate);
  });
  // Whatever's within 12 of `d` that something could bump into, filed afresh every tenth of a
  // second, since some of it moves, though never far enough in that time to slip out of reach.
  room.refile();
  world.near = (d) => room.around(d);
  let filed = 0;
  world.update = (t, dt, player, dark, say) => {
    filed += dt;
    if (filed > 0.1) {
      room.refile();
      filed = 0;
    }
    for (const animate of world.animators) animate(t);
    critters.update(t, dt, player, dark, say);
    world.peal.update(t);
    world.prints.update(t, player);
  };
  let visibility;
  world.cull = (camera, light, others = []) => {
    visibility ??= createVisibility(world.occluders);
    visibility.update(camera, light);
    for (const tile of ground) tile.visible = visibility.sees(tile.geometry.boundingSphere);
    for (const crowd of world.crowds) crowd.cull(visibility, camera.position);
    critters.cull(visibility);
    for (const cull of others) cull(visibility);
  };
  // A ring at `dir`, heard by the critters and bell houses round about, which tell `on` as they
  // ring. Gives how many houses it rings.
  world.ring = (t, dir, on) => {
    critters.ring(t, dir);
    return world.peal.ring(t, dir, on);
  };
  return world;
}
