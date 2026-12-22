import * as THREE from 'three';
import { toonGradient } from './materials.js';
import { randomDirection } from './noise.js';
import { seasonAt } from './seasons.js';
import { MAP_SLACK, NORTH, PLANET_RADIUS, arcBetween, fromMap, pointAt, standUp, tangentAt } from './sphere.js';
import { WATER_LEVEL, groundAt, heightAt } from './terrain.js';

// Clearings kept free for little games to be found in. Each `site` asks for a clearing `r` round in
// its `season`, where nothing you'd bump into grows, and where its `bare` ground, a distance from
// the middle, stays clear of flowers and grass too.

const here = new THREE.Vector3();
const ahead = new THREE.Vector3();

// Measuring out the ground round `dir`: the direction `x` across and `z` along from there, and
// back again.
function grid(dir) {
  const north = tangentAt(dir, 0);
  const east = new THREE.Vector3().crossVectors(dir, north);
  return {
    at: (x, z, out = new THREE.Vector3()) =>
      out.copy(dir).addScaledVector(east, Math.tan(x / PLANET_RADIUS)).addScaledVector(north, Math.tan(z / PLANET_RADIUS)).normalize(),
    xz(d, out = new THREE.Vector2()) {
      const middle = d.dot(dir);
      return out.set(Math.atan(d.dot(east) / middle) * PLANET_RADIUS, Math.atan(d.dot(north) / middle) * PLANET_RADIUS);
    },
  };
}

// How a spot measures up for a clearing `r` round: null if it's off-season or wet anywhere, or
// else how much the ground rises and falls across it.
function bumpiness(dir, { season, r }) {
  const { at } = grid(dir);
  let low = Infinity;
  let high = -Infinity;
  for (let ring = 0; ring <= 3; ring++) {
    for (let k = 0; k < (ring ? 12 : 1); k++) {
      const a = (k / 12) * Math.PI * 2;
      at(Math.cos(a) * r * (ring / 3), Math.sin(a) * r * (ring / 3), here);
      const h = heightAt(here);
      if (h < WATER_LEVEL + 0.3 || seasonAt(here) !== season) return null;
      low = Math.min(low, h);
      high = Math.max(high, h);
    }
  }
  return high - low;
}

// How well `dir` suits a clearing for `site`, in its season on dry ground, away from the tower,
// `start` and the clearings already `picked`, though it may come `slack` closer to them: the
// flatter the better, or the lower the site's own `rate(dir, bumps)` the better, or null if it
// doesn't suit at all, or the site turns it down by rating it null.
function suits(site, dir, start, picked, slack = 0) {
  if (arcBetween(dir, NORTH) < 20 + site.r - slack || arcBetween(dir, start) < site.r + 8 - slack) return null;
  if (picked.some((p) => arcBetween(dir, p.dir) < p.r + site.r + 6 - slack)) return null;
  const bumps = bumpiness(dir, site);
  return bumps === null || !site.rate ? bumps : site.rate(dir, bumps);
}

// Pick a clearing for each site: just where the `map` says, for those on it, and otherwise the
// spot that suits it best of a few tries. Any on the map that don't suit where they are go in
// `misfits`.
export function pickClearings(sites, rng, start, map = {}, misfits = []) {
  const picked = [];
  // Those on the map go first, so the rest keep clear of them.
  for (const site of sites.filter(({ name }) => map[name])) {
    const dir = fromMap(map[site.name]);
    if (suits(site, dir, start, picked, MAP_SLACK) === null) misfits.push(site.name);
    picked.push({ ...site, dir });
  }
  for (const site of sites.filter(({ name }) => !map[name])) {
    let best = null;
    for (let tries = 0, found = 0; tries < 4000 && found < 40; tries++) {
      const dir = randomDirection(rng, new THREE.Vector3());
      const score = suits(site, dir, start, picked);
      if (score === null) continue;
      found++;
      if (!best || score < best.score) best = { dir, score };
    }
    picked.push({ ...site, dir: best.dir });
  }
  return sites.map(({ name }) => picked.find((site) => site.name === name));
}

// Whether any clearing keeps out something `reach` round at `dir`: anything you'd bump into, if
// it's `solid`, or else a little plant on its bare ground.
export const keptClear = (sites = [], dir, reach, solid = true) =>
  sites.some((site) => {
    const d = arcBetween(dir, site.dir);
    return solid ? d < site.r + reach : site.bare(d);
  });

// Where things go in a clearing at `site`, `x` across and `z` along the ground from its middle,
// `lift` above the ground there.
export function layout(site) {
  const { at, xz } = grid(site.dir);
  return {
    dirAt: at,
    // Where x and z are, from a direction.
    xz,
    spot: (x, z, lift = 0, out = new THREE.Vector3()) => pointAt(at(x, z, out), groundAt(out).height + lift, out),
    // Stand `object` at x, z, `lift` up, turned `yaw` round from facing along z.
    put(object, x, z, lift = 0, yaw = 0) {
      at(x, z, here);
      at(x + Math.sin(yaw), z + Math.cos(yaw), ahead);
      pointAt(here, groundAt(here).height + lift, object.position);
      standUp(here, ahead.sub(here), object.quaternion);
      return object;
    },
    // A flat shape in `color` drawn in x and z, lying over the ground `lift` above it.
    decal(geometry, color, lift = 0.04) {
      const { position } = geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        at(position.getX(i), position.getZ(i), here);
        pointAt(here, groundAt(here).height + lift, ahead);
        position.setXYZ(i, ahead.x, ahead.y, ahead.z);
      }
      geometry.computeVertexNormals();
      const paint = new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const mesh = new THREE.Mesh(geometry, paint);
      mesh.receiveShadow = true;
      return mesh;
    },
  };
}
