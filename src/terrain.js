import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm, smoothstep } from './noise.js';
import { seasonAt } from './seasons.js';
import { NORTH, PLANET_RADIUS, pointAt } from './sphere.js';

// Ground is flat around the Jingle Tower at the north pole and rolls everywhere else, dipping
// into ponds below the water line. Winter's ponds are frozen.
const plaza = (dir, from, to) => smoothstep(from, to, dir.angleTo(NORTH) * PLANET_RADIUS);

export const WATER_LEVEL = -1;

export function heightAt(d) {
  const hills = 3.6 * fbm(d.x * 2.4, d.y * 2.4, d.z * 2.4, 11) + 0.9 * fbm(d.x * 7, d.y * 7, d.z * 7, 5);
  return hills * plaza(d, 12, 24);
}

// What a bell standing at `dir` stands on: dry land, the surface of a pond, or ice.
export function groundAt(dir) {
  const land = heightAt(dir);
  if (land < WATER_LEVEL) return { height: WATER_LEVEL, liquid: seasonAt(dir) === 'winter' ? 'ice' : 'water' };
  return { height: land, liquid: null };
}

// Cube faces as (normal, u, v) with u × v = normal, so every face winds outward.
const FACES = [
  [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
  [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
  [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
  [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
  [[0, 0, -1], [0, 1, 0], [1, 0, 0]],
];

// Map a point on the unit cube to the unit sphere with evenly sized cells.
function spherify(x, y, z, out) {
  return out.set(
    x * Math.sqrt(1 - (y * y) / 2 - (z * z) / 2 + (y * y * z * z) / 3),
    y * Math.sqrt(1 - (z * z) / 2 - (x * x) / 2 + (z * z * x * x) / 3),
    z * Math.sqrt(1 - (x * x) / 2 - (y * y) / 2 + (x * x * y * y) / 3),
  );
}

const FACE_SEGMENTS = 96;
const TILE_SEGMENTS = 32;

// The ground as a sphere whose surface follows the heights, coloured by `colorFn`.
export function createPlanetGeometry(colorFn, segments = FACE_SEGMENTS) {
  const positions = [];
  const colors = [];
  const indices = [];
  const dir = new THREE.Vector3();
  const point = new THREE.Vector3();
  const color = new THREE.Color();
  for (const [n, u, v] of FACES) {
    const start = positions.length / 3;
    for (let i = 0; i <= segments; i++) {
      for (let j = 0; j <= segments; j++) {
        const a = (i / segments) * 2 - 1;
        const b = (j / segments) * 2 - 1;
        spherify(n[0] + u[0] * a + v[0] * b, n[1] + u[1] * a + v[1] * b, n[2] + u[2] * a + v[2] * b, dir);
        const h = heightAt(dir);
        pointAt(dir, h, point);
        positions.push(point.x, point.y, point.z);
        colorFn(dir, h, color);
        colors.push(color.r, color.g, color.b);
      }
    }
    const row = segments + 1;
    for (let i = 0; i < segments; i++) {
      for (let j = 0; j < segments; j++) {
        const p00 = start + i * row + j;
        const p10 = p00 + row;
        const p01 = p00 + 1;
        const p11 = p10 + 1;
        indices.push(p00, p10, p01, p10, p11, p01);
      }
    }
  }
  let geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry = mergeVertices(geometry, 1e-3);
  geometry.computeVertexNormals();
  return geometry;
}

// Compute the normals across the whole surface before dividing the faces into tiles.
// The tiles share the same vertices, so their edges meet with the same lighting.
export function createPlanetTiles(colorFn) {
  const { attributes, index } = createPlanetGeometry(colorFn);
  const tiles = [];
  const point = new THREE.Vector3();
  for (let face = 0; face < FACES.length; face++) {
    for (let y = 0; y < FACE_SEGMENTS; y += TILE_SEGMENTS) {
      for (let x = 0; x < FACE_SEGMENTS; x += TILE_SEGMENTS) {
        const indices = [];
        const bounds = new THREE.Box3();
        for (let row = y; row < y + TILE_SEGMENTS; row++) {
          const start = (face * FACE_SEGMENTS ** 2 + row * FACE_SEGMENTS + x) * 6;
          for (const vertex of index.array.subarray(start, start + TILE_SEGMENTS * 6)) {
            indices.push(vertex);
            bounds.expandByPoint(point.fromBufferAttribute(attributes.position, vertex));
          }
        }
        const tile = new THREE.BufferGeometry();
        for (const [name, attribute] of Object.entries(attributes)) tile.setAttribute(name, attribute);
        tile.setIndex(indices);
        tile.boundingBox = bounds;
        tile.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
        tiles.push(tile);
      }
    }
  }
  return tiles;
}

const probe = new THREE.Vector3();
const below = (point) => point.length() < PLANET_RADIUS + groundAt(probe.copy(point).normalize()).height;

// Where a line from `from` along the unit vector `along` first meets the ground, as a direction
// from the planet's middle, or null if it doesn't within `reach`.
export function groundHit(from, along, reach = 160, out = new THREE.Vector3()) {
  const STEP = 0.5;
  for (let s = STEP; s <= reach; s += STEP) {
    if (!below(out.copy(from).addScaledVector(along, s))) continue;
    let [lo, hi] = [s - STEP, s];
    for (let i = 0; i < 8; i++) {
      const mid = (lo + hi) / 2;
      if (below(out.copy(from).addScaledVector(along, mid))) hi = mid;
      else lo = mid;
    }
    return out.copy(from).addScaledVector(along, hi).normalize();
  }
  return null;
}
