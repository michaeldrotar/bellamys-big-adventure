import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { pickClearings } from '../src/clearing.js';
import { GAMES, createGames } from '../src/games.js';
import { LANDMARKS } from '../src/landmarks.js';
import { createRng } from '../src/noise.js';
import { seasonAt } from '../src/seasons.js';
import { PLANET_RADIUS, arcBetween } from '../src/sphere.js';
import { heightAt } from '../src/terrain.js';
import { SPAWN, buildWorld } from '../src/world.js';

describe('Wibblewom', () => {
  const sites = [...GAMES, ...LANDMARKS];
  const world = buildWorld({ hideSeed: 1, sites });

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
    const shown = world.patches.filter((mesh) => mesh.visible);
    expect(shown.some((mesh) => mesh.boundingSphere.center.y > PLANET_RADIUS / 2)).toBe(true);
    expect(shown.some((mesh) => mesh.boundingSphere.center.y + mesh.boundingSphere.radius < 0)).toBe(false);
  });

  it('stands every landmark in its clearing, with big things there to boop', () => {
    const before = world.colliders.length;
    const boopable = world.boopables.length;
    createGames(world, createRng(6));
    const stood = world.colliders.slice(before);
    for (const site of world.sites.slice(GAMES.length)) expect(stood.some((c) => arcBetween(c.dir, site.dir) < site.r)).toBe(true);
    expect(world.boopables.length).toBeGreaterThan(boopable);
  });
});
