// Runs in the page scripts/pictures.js opens, drawing the homepage's pictures.
import * as THREE from 'three';
import { sleepyMoon, smileySun } from '../src/atmosphere.js';
import { createBell } from '../src/bell.js';
import { NOTES } from '../src/song.js';
import { GAMES, createGames } from '../src/games.js';
import { LANDMARKS } from '../src/landmarks.js';
import map from '../src/map.json';
import { LAMPS, RIM } from '../src/materials.js';
import { createRng } from '../src/noise.js';
import { buildWorld } from '../src/world.js';

const DAY = { sky: 0xffffff, ground: 0xb5e3ff, fill: 1.5, sun: 0xfff2d6, power: 1.7, dark: 0 };
const NIGHT = { sky: 0x8f9cf0, ground: 0x4a4a9a, fill: 1.15, sun: 0xb8c8ff, power: 0.55, dark: 1 };
// How many pixels across the planet and each bell are drawn.
const PLANET = 2200;
const SPRITE = 320;
// Bellamy's running steps in the strip.
const STEPS = 8;

const encoded = (canvas, quality) => canvas.toDataURL('image/webp', quality);
function canvasOf(width, height, draw) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const paper = canvas.getContext('2d');
  draw(paper);
  return canvas;
}

function createStudio(width, height, camera, light = DAY) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(width, height, false);
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  const fill = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  scene.add(fill, sun);
  const lightUp = ({ sky, ground, fill: strength, sun: color, power }) => {
    fill.color.set(sky);
    fill.groundColor.set(ground);
    fill.intensity = strength;
    sun.color.set(color);
    sun.intensity = power;
  };
  lightUp(light);
  return { scene, sun, fill, lightUp, canvas: renderer.domElement, shoot: () => renderer.render(scene, camera) };
}

// Wibblewom from below, where all four seasons meet, so they go round spring, summer, autumn and
// winter clockwise, with spring at the top.
function drawPlanet() {
  const world = buildWorld({ hideSeed: 1, sites: [...GAMES, ...LANDMARKS], map });
  const games = createGames(world, createRng(6));
  const away = { dir: new THREE.Vector3(0, 1, 0), vel: new THREE.Vector3(), heading: new THREE.Vector3(0, 0, 1), compass: new THREE.Vector3(0, 0, 1), height: 0, grounded: true, radius: 0.9 };
  const camera = new THREE.PerspectiveCamera(21, 1, 10, 3000);
  camera.position.set(0, -560, 0);
  camera.up.set(0, 0, 1);
  camera.lookAt(0, 0, 0);
  const studio = createStudio(PLANET, PLANET, camera);
  studio.sun.position.set(0.3, -1, 0.5);
  studio.fill.position.set(0, -1, 0);
  studio.scene.add(world.root);
  world.root.traverse((part) => {
    // Clouds would be left behind in the sky as it turns.
    if (part.isInstancedMesh && part.matrixAutoUpdate && part.userData.kind) part.visible = !/cloud/.test(part.userData.kind);
  });
  const pictures = {};
  for (const [name, light] of Object.entries({ day: DAY, night: NIGHT })) {
    studio.lightUp(light);
    LAMPS.dark.value = light.dark;
    for (let i = 0; i < 30; i++) {
      world.update(i / 30, 1 / 30, away, light.dark, () => {});
      games.update(i / 30, 1 / 30, away, () => {});
    }
    world.root.updateMatrixWorld(true);
    studio.shoot();
    pictures[`planet-${name}.webp`] = encoded(studio.canvas, 0.8);
  }
  LAMPS.dark.value = 0;
  return pictures;
}

// A strip of pictures side by side, each posed by `pose(i)`, which gives what to draw.
function strip(count, pose, { size = SPRITE, light = DAY } = {}) {
  const camera = new THREE.PerspectiveCamera(16, 1, 0.1, 100);
  const studio = createStudio(size, size, camera, light);
  studio.sun.position.set(2, 4, 5);
  camera.position.set(0, 1.9, 10.6);
  camera.lookAt(0, 1.22, 0);
  return canvasOf(size * count, size, (paper) => {
    for (let i = 0; i < count; i++) {
      const { object } = pose(i);
      studio.scene.add(object);
      object.updateWorldMatrix(true, true);
      studio.shoot();
      paper.drawImage(studio.canvas, i * size, 0);
      studio.scene.remove(object);
    }
  });
}

// Facing right, turned a little to show its face.
const FACING = 0.72;
const still = { t: 0, dt: 0, speed: 0, grounded: true, vy: 0 };

function drawBells() {
  const bellamy = createBell();
  bellamy.object.rotation.y = FACING;
  const speed = 7;
  const dt = (Math.PI * 2) / STEPS / (7 + speed * 1.4);
  const run = strip(STEPS + 2, (i) => {
    // Standing still, then running, then up in the air for joy.
    if (i === 0) bellamy.animate(still);
    else if (i <= STEPS) bellamy.animate({ ...still, dt: i === 1 ? 0 : dt, speed });
    else {
      bellamy.ring();
      for (let k = 0; k < 6; k++) bellamy.animate({ ...still, dt: 0.05, t: 0 });
    }
    return bellamy;
  });
  const friends = strip(NOTES.length, (i) => {
    const friend = createBell({ color: NOTES[i].color });
    friend.object.rotation.y = FACING;
    friend.animate(still);
    return friend;
  }, { size: 240 });
  return { 'bellamy.webp': encoded(run, 0.9), 'friends.webp': encoded(friends, 0.9) };
}

// The sun or the moon, facing us and filling the picture.
function face(object, reach, size = 400) {
  const camera = new THREE.OrthographicCamera(-reach, reach, reach, -reach, 0.1, 200);
  camera.position.z = 100;
  const studio = createStudio(size, size, camera);
  studio.scene.add(object);
  studio.shoot();
  return encoded(studio.canvas, 0.9);
}

export function drawPictures() {
  RIM.strength.value = 0.25;
  return { ...drawPlanet(), ...drawBells(), 'sun.webp': face(smileySun(), 25), 'moon.webp': face(sleepyMoon(), 7.2) };
}
