import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { pickClearings } from '../src/clearing.js';
import { HOP_HEIGHT } from '../src/pathing.js';
import { GAMES, createGames } from '../src/games.js';
import { LANDMARKS } from '../src/landmarks.js';
import MAP from '../src/map.json';
import { createRng, randomDirection } from '../src/noise.js';
import { PROPS } from '../src/props.js';
import { seasonAt } from '../src/seasons.js';
import { PLANET_RADIUS, arcBetween, onMap } from '../src/sphere.js';
import { groundAt, heightAt } from '../src/terrain.js';
import { SPAWN, buildWorld } from '../src/world.js';

// Far enough out on every side of Wibblewom to see all of it between them.
const EYES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((side) => new THREE.Vector3(...side).multiplyScalar(PLANET_RADIUS * 10));

// Where each thing on the map stands in `world`, and how big it is, by kind and its row on the map.
function standing(world) {
  const where = {};
  const matrix = new THREE.Matrix4();
  const [at, turn, scale] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()];
  for (const { kind, meshes: [mesh], which, cull } of world.crowds.filter((crowd) => crowd.kind)) {
    for (const eye of EYES) {
      cull({ sees: () => true, casts: () => false }, eye);
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix).decompose(at, turn, scale);
        (where[kind] ??= [])[which(i)] = [...onMap(at.normalize()), scale.x];
      }
    }
  }
  return where;
}

describe('Wibblewom', () => {
  const sites = [...GAMES, ...LANDMARKS];
  const world = buildWorld({ hideSeed: 1, sites, map: MAP });

  it('stands nothing in the way of anything else', () => {
    const { colliders } = world;
    let overlaps = 0;
    for (let i = 0; i < colliders.length; i++) {
      for (let j = i + 1; j < colliders.length; j++) {
        if (colliders[i].dir.angleTo(colliders[j].dir) * PLANET_RADIUS < colliders[i].r + colliders[j].r) overlaps++;
      }
    }
    expect(overlaps).toBe(0);
  });

  it('stands nothing big under a rainbow', () => {
    // A rainbow's feet: two big clouds booped at the same spot, the rainbow's middle.
    const clouds = world.colliders.filter((c) => c.at && c.r > 1.5);
    const rainbows = clouds.flatMap((a, i) => clouds.slice(i + 1).filter((b) => b.at.distanceTo(a.at) < 1e-6).map((b) => [a, b]));
    expect(rainbows.length).toBeGreaterThan(5);
    for (const [a, b] of rainbows) {
      // From end to end, a little past each foot.
      const line = Array.from({ length: 29 }, (_, k) => a.dir.clone().lerp(b.dir, k / 20 - 0.2).normalize());
      const under = world.colliders.filter((c) => c !== a && c !== b && line.some((d) => arcBetween(d, c.dir) < c.r + 0.5));
      expect(under).toEqual([]);
    }
  });

  it('stands every game, landmark and thing on the map where it says, as big as it says', () => {
    for (const site of world.sites) expect(onMap(site.dir)).toEqual(MAP.sites[site.name]);
    const rows = Object.entries(MAP.things).map(([kind, list]) => [kind, list.map(([a, b, , size]) => [a, b, expect.closeTo(size)])]);
    expect(standing(world)).toEqual(Object.fromEntries(rows));
  });

  it('gives everything on the map the room it would be put with', () => {
    expect(world.misfits).toEqual([]);
  });

  it('leaves nowhere on dry land, outside the clearings, far from anything', () => {
    // Nowhere further than 15 from the middle of something.
    const near = Math.cos(15 / PLANET_RADIUS);
    const golden = Math.PI * (3 - Math.sqrt(5));
    const bare = [];
    for (let i = 0; i < 10000; i++) {
      const y = 1 - (2 * i + 1) / 10000;
      const d = new THREE.Vector3(Math.cos(golden * i), 0, Math.sin(golden * i)).multiplyScalar(Math.sqrt(1 - y * y)).setY(y);
      if (groundAt(d).liquid || world.sites.some((site) => arcBetween(d, site.dir) < site.r)) continue;
      if (!world.colliders.some((c) => d.dot(c.dir) > near)) bare.push(onMap(d));
    }
    expect(bare).toEqual([]);
  });

  it('keeps a clearing for each game and landmark in its season, with nothing standing in it', () => {
    expect(world.sites.map((site) => seasonAt(site.dir))).toEqual(sites.map((site) => site.season));
    for (const site of world.sites) expect(world.colliders.filter((c) => arcBetween(c.dir, site.dir) < site.r + c.r)).toEqual([]);
  });

  it('puts a clearing where its site likes best', () => {
    const site = { season: 'spring', r: 4 };
    const [flat] = pickClearings([site], createRng(1), SPAWN.dir);
    const [hill] = pickClearings([{ ...site, rate: (dir) => -heightAt(dir) }], createRng(1), SPAWN.dir);
    expect(heightAt(hill.dir)).toBeGreaterThan(heightAt(flat.dir) + 1);
  });

  it('draws the flowers and grass near the camera, but not over the horizon', () => {
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 300);
    camera.position.set(0, PLANET_RADIUS + 5, 0);
    camera.lookAt(0, 0, 0);
    world.cull(camera);
    const shown = world.crowds.flatMap(({ meshes: [mesh] }) => Array.from({ length: mesh.visible ? mesh.count : 0 }, (_, i) =>
      new THREE.Vector3().setFromMatrixPosition(mesh.getMatrixAt(i, new THREE.Matrix4())).y));
    expect(Math.max(...shown)).toBeGreaterThan(PLANET_RADIUS / 2);
    expect(Math.min(...shown)).toBeGreaterThan(0);
  });

  it('touches each flower near the bell once, till it has rested', () => {
    const dir = new THREE.Vector3();
    const next = createRng(3);
    do randomDirection(next, dir);
    while (!world.touchFlower(dir, 0.9, 10, 2));
    const touched = [];
    for (let flower; (flower = world.touchFlower(dir, 5, 20, 2));) touched.push(flower);
    expect(touched.length).toBeGreaterThan(1);
    for (const flower of touched) expect(arcBetween(flower.normalize(), dir)).toBeLessThan(5);
    expect(world.touchFlower(dir, 5, 21, 2)).toBeNull();
    expect(world.touchFlower(dir, 5, 23, 2)).not.toBeNull();
  });

  it('stands every landmark in its clearing, with big things there to boop', () => {
    const before = world.colliders.length;
    const boopable = world.boopables.length;
    createGames(world, createRng(6));
    const stood = world.colliders.slice(before);
    for (const site of world.sites.slice(GAMES.length)) expect(stood.some((c) => arcBetween(c.dir, site.dir) < site.r)).toBe(true);
    expect(world.boopables.length).toBeGreaterThan(boopable);
  });

  it('rings the fairy ring with toadstools to walk between, and little ones to bounce onto them from', () => {
    const site = world.sites.find((s) => s.name === 'fairy_ring');
    const toadstools = world.platforms.filter((p) => p.bouncy && arcBetween(p.dir, site.dir) < site.r);
    const giants = toadstools.filter((p) => p.top - heightAt(site.dir) > HOP_HEIGHT);
    const little = toadstools.filter((p) => !giants.includes(p));
    expect(giants.length).toBeGreaterThan(4);
    // The bell, 0.9 round, fits between any two giants.
    for (const a of giants) for (const b of giants.filter((g) => g !== a)) expect(arcBetween(a.dir, b.dir) - a.r - b.r).toBeGreaterThan(1.8);
    // A bounce off a little one carries the bell up onto a giant this far away.
    for (const giant of giants) expect(little.some((l) => arcBetween(l.dir, giant.dir) < 6)).toBe(true);
  });
});

describe('Wibblewom with its map changed', () => {
  // The race and the pumpkins taken off the map, and the moles' clearing and the second house moved
  // right on top of the turtles' clearing and the first house.
  const { race, ...placed } = MAP.sites;
  const { pumpkin, house, ...things } = MAP.things;
  const map = { sites: { ...placed, moles: placed.turtles }, things: { ...things, house: house.with(1, house[0]) } };
  const world = buildWorld({ hideSeed: 1, sites: [...GAMES, ...LANDMARKS], map });

  it('stands everything where the map says, even with no room there, and says what has none', () => {
    expect(onMap(world.sites.find((site) => site.name === 'moles').dir)).toEqual(placed.turtles);
    expect(standing(world).house[1].slice(0, 2)).toEqual(house[0].slice(0, 2));
    expect(world.misfits).toEqual(expect.arrayContaining(['turtles', 'house 2']));
  });

  it('finds a spot for anything not on the map yet, and puts it on the map', () => {
    expect(Object.keys(world.map.sites)).toEqual(Object.keys(MAP.sites));
    expect(world.map.things.pumpkin).toHaveLength(PROPS.find((def) => def.name === 'pumpkin').count);
  });
});
