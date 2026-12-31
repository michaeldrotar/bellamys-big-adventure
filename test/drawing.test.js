import * as THREE from 'three';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { createAtmosphere } from '../src/atmosphere.js';
import { createBell } from '../src/bell.js';
import { createFriendModels, gathering, hideFriends } from '../src/choir.js';
import { DAY_LENGTH, sunAt } from '../src/daylight.js';
import { GAMES, createGames } from '../src/games.js';
import { LANDMARKS } from '../src/landmarks.js';
import MAP from '../src/map.json';
import { SEE, castShadows } from '../src/materials.js';
import { createRng } from '../src/noise.js';
import { createPegasus } from '../src/pegasus.js';
import { createPetals } from '../src/petals.js';
import { createPicture } from '../src/picture.js';
import { createPlay } from '../src/play.js';
import { createPrizeModels, spawnPrizes } from '../src/prizes.js';
import { NORTH, flatten, pointAt, standUp } from '../src/sphere.js';
import { groundAt } from '../src/terrain.js';
import { SPAWN, buildWorld } from '../src/world.js';

// Stands in for a graphics card that agrees to everything and draws nothing. Three.js counts what
// it's asked to draw, and `held` how many bytes it's asked to hold.
const held = new Map();
const BYTES = { RGBA16F: 8, RGBA32F: 16, RGB32F: 12, RG16F: 4, R8: 1, R16F: 2, DEPTH_COMPONENT16: 2 };
function graphics() {
  const made = () => ({});
  const bound = {};
  const bind = (kind, thing) => (bound[kind] = thing);
  const hold = (kind, bytes) => held.set(bound[kind], bytes);
  const letGo = (thing) => held.delete(thing);
  const sized = (format, width, height, samples = 1) => width * height * samples * (BYTES[format] ?? 4);
  const answers = {
    getContextAttributes: () => ({}),
    getExtension: (name) => (name === 'EXT_color_buffer_float' ? {} : null),
    getSupportedExtensions: () => [],
    getShaderPrecisionFormat: () => ({ precision: 23 }),
    getParameter: (what) => (what === 'VERSION' ? 'WebGL 2.0' : what === 'SCISSOR_BOX' || what === 'VIEWPORT' ? [0, 0, 1280, 800] : 4096),
    getProgramParameter: (_, what) => !/^ACTIVE/.test(what) || 0,
    getShaderParameter: () => true,
    getProgramInfoLog: () => '',
    getShaderInfoLog: () => '',
    checkFramebufferStatus: () => 'FRAMEBUFFER_COMPLETE',
    isContextLost: () => false,
    bindBuffer: bind,
    bindTexture: bind,
    bindRenderbuffer: bind,
    bufferData: (kind, data) => hold(kind, data.byteLength ?? data),
    texStorage2D: (kind, levels, format, width, height) => hold(kind, sized(format, width, height)),
    texImage2D: (kind, level, format, width, height) => level === 0 && hold(kind, sized(format, width, height)),
    renderbufferStorage: (kind, format, width, height) => hold(kind, sized(format, width, height)),
    renderbufferStorageMultisample: (kind, samples, format, width, height) => hold(kind, sized(format, width, height, samples)),
    deleteBuffer: letGo,
    deleteTexture: letGo,
    deleteRenderbuffer: letGo,
  };
  return new Proxy({}, {
    get: (_, name) => answers[name] ?? (/^[A-Z]/.test(name) ? name : /^(create|fence|getUniform)/.test(name) ? made : () => {}),
  });
}

let look;
beforeAll(() => {
  vi.spyOn(Math, 'random').mockImplementation(createRng(1));
  const canvas = Object.assign(new EventTarget(), { width: 1280, height: 800, style: {} });
  vi.stubGlobal('document', { createElement: () => ({ getContext: graphics }) });
  const renderer = new THREE.WebGLRenderer({ canvas, context: graphics(), antialias: false, depth: false });
  renderer.setSize(1280, 800, false);
  renderer.shadowMap.enabled = true;
  renderer.info.autoReset = false;
  const picture = createPicture(renderer, 4);
  picture.setSize(1280, 800);

  // Wibblewom and everyone on it, as the game puts them there.
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1280 / 800, 0.1, 2000);
  const world = buildWorld({ hideSeed: 1, sites: [...GAMES, ...LANDMARKS], map: MAP });
  scene.add(world.root);
  const atmosphere = createAtmosphere(scene, picture);
  const bell = createBell();
  const cullBell = bell.combine();
  scene.add(bell.object);
  const play = createPlay(world, createRng(5));
  const games = createGames(world, createRng(6));
  createPetals(world.root);
  const prizes = spawnPrizes(world.near, world.hideRng);
  const drawPrizes = createPrizeModels(world, prizes);
  const drawFriends = createFriendModels(world);
  const pegasus = createPegasus();
  const cullPegasus = pegasus.combine();
  scene.add(pegasus.object);
  castShadows(scene);

  // What a frame draws at noon with the bell at `dir`, facing the tower.
  look = (dir) => {
    const heading = flatten(NORTH.clone(), dir).normalize();
    const player = { dir, heading, height: groundAt(dir).height, vel: new THREE.Vector3(), grounded: true };
    const friends = hideFriends(world, createRng(1), [dir], gathering(dir, heading));
    pointAt(dir, player.height, bell.object.position);
    standUp(dir, heading, bell.object.quaternion);
    const target = bell.object.position.clone().addScaledVector(dir, 1.6);
    camera.position.copy(target).addScaledVector(heading, -11 * Math.cos(0.36)).addScaledVector(dir, 11 * Math.sin(0.36));
    camera.up.copy(dir);
    camera.lookAt(target);
    SEE.at.value.copy(bell.object.position).addScaledVector(dir, 1.1);
    const sun = sunAt(DAY_LENGTH / 4);
    for (let frame = 1; frame <= 3; frame++) {
      const [t, dt] = [frame / 60, 1 / 60];
      world.update(t, dt, player, 0, () => {});
      play.update(t, dt, player, () => {});
      games.update(t, dt, player, () => {});
      drawFriends.draw(friends, player, t, dt, 0);
      drawPrizes(prizes, t);
      atmosphere.update({ camera, focus: bell.object.position, up: dir, north: heading, sunAngle: sun.angle, sunHeight: sun.height, t, dt });
      world.cull(camera, atmosphere.light, [games.cull, play.cull, drawFriends.cull, cullPegasus, cullBell]);
      renderer.info.reset();
      picture.draw([[scene, camera]]);
    }
    const { calls, triangles } = renderer.info.render;
    return { calls, triangles };
  };
}, 60_000);
afterAll(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// Each may draw about a tenth more than it does now.
it.each([
  ['by the tower', SPAWN.dir, { draws: 240, triangles: 2.0e6 }],
  ['where the seasons meet', new THREE.Vector3(0.279, -0.96, -0.034).normalize(), { draws: 235, triangles: 2.1e6 }],
])('draws only what it has to %s', (_, dir, most) => {
  const { calls, triangles } = look(dir);
  expect(calls).toBeGreaterThan(100);
  expect(calls).toBeLessThanOrEqual(most.draws);
  expect(triangles).toBeLessThanOrEqual(most.triangles);
});

// It too may take about a tenth more than now.
it('holds no more on the graphics card than it has to', () => {
  look(SPAWN.dir);
  const megabytes = [...held.values()].reduce((sum, bytes) => sum + bytes, 0) / 2 ** 20;
  expect(megabytes).toBeGreaterThan(40);
  expect(megabytes).toBeLessThanOrEqual(65);
});
