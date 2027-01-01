import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { $, element, group, modelFromUrl, modelHref, previewAudio, previewRow, searchList, soundRow } from './dev-tools.js';
import { ALIVE, WIND, resetPreviewMotion } from './materials.js';
import { modelGroups } from './model-catalog.js';
import { soundCatalog } from './sound-catalog.js';

// How many seconds a clip that never ends by itself is played.
const SAMPLE = 3;

const canvas = $('model-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 30);
const controls = new OrbitControls(camera, canvas);
controls.enablePan = false;
controls.minDistance = 1.35;
const scene = new THREE.Scene();
const key = new THREE.DirectionalLight(0xfff4e5, 1.5);
key.position.set(2, 4, 5);
// The model, moved by `centered` to its middle and by `scaled` to fit the picture.
const centered = new THREE.Group();
const scaled = new THREE.Group().add(centered);
scene.add(key, new THREE.HemisphereLight(0xffffff, 0xc4b0ff, 1.2), scaled);
const draw = () => renderer.render(scene, camera);
controls.addEventListener('change', draw);

// The model being shown, each built once.
let current;
const models = new Map();
function open({ id, build }) {
  if (models.has(id)) return models.get(id);
  const rest = build();
  rest.updateMatrixWorld(true);
  const box = new THREE.Box3();
  rest.traverseVisible((part) => {
    if (!part.isMesh || part.count === 0) return;
    const source = part.isInstancedMesh ? part : part.geometry;
    if (!source.boundingBox) source.computeBoundingBox();
    box.union(source.boundingBox.clone().applyMatrix4(part.matrixWorld));
  });
  const model = { build, rest, clips: rest.userData.previewClips ?? [], bounds: box.getBoundingSphere(new THREE.Sphere()) };
  models.set(id, model);
  return model;
}

const resources = (object) => {
  const used = new Set();
  object.traverse(({ geometry, material }) => [geometry, material].flat().forEach((thing) => thing && used.add(thing)));
  return used;
};
// Show `object`, or the model at rest, in place of the one that was moving.
function pose(object = current.rest) {
  const [old] = centered.children;
  centered.clear().add(object);
  if (!old || old === object || [...models.values()].some(({ rest }) => rest === old)) return;
  old.traverse((part) => part.isInstancedMesh && part.dispose());
  for (const thing of resources(old).difference(resources(current.rest))) thing.dispose();
}

let stopClip = () => {};
function play(index, loop, setMode = () => {}) {
  stopClip();
  let clip;
  let elapsed;
  let duration;
  function begin() {
    // Kept apart from the model at rest, which would otherwise be left as the clip ends.
    if (!current.clips[index].idle) pose(current.build());
    clip = centered.children[0].userData.previewClips[index];
    elapsed = 0;
    duration = clip.duration ?? (loop ? Infinity : SAMPLE);
    clip.start?.();
  }
  let before = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(duration - elapsed, 0.05, Math.max(0, now - before) / 1000);
    before = now;
    elapsed += dt;
    ALIVE.time.value += dt;
    WIND.time.value += dt;
    clip.frame?.(elapsed, dt);
    draw();
    if (elapsed < duration) return;
    clip.end?.();
    if (loop) begin();
    else rest();
  });
  stopClip = () => {
    renderer.setAnimationLoop(null);
    clip.end?.();
    setMode('');
    resetPreviewMotion();
    stopClip = () => {};
  };
  begin();
  setMode(loop ? 'Looping' : 'Playing');
}
// Standing still, or as it does when left alone.
function rest() {
  stopClip();
  pose();
  const idle = current.clips.findIndex((clip) => clip.idle);
  if (idle >= 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches) play(idle, true);
  else draw();
}

function resetView() {
  const vertical = THREE.MathUtils.degToRad(camera.fov / 2);
  const distance = 1.1 / Math.sin(Math.min(vertical, Math.atan(Math.tan(vertical) * camera.aspect)));
  controls.maxDistance = Math.min(distance * 3, 25);
  camera.position.set(0.85, 0.57, 1.6).setLength(distance);
  controls.update();
  draw();
}
$('model-reset').addEventListener('click', resetView);

new ResizeObserver(() => {
  const { clientWidth, clientHeight } = canvas;
  camera.aspect = clientWidth / clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(clientWidth, clientHeight, false);
  resetView();
}).observe(canvas);

const STEP = Math.PI / 12;
const TURNS = {
  ArrowLeft: () => controls.rotateLeft(STEP),
  ArrowRight: () => controls.rotateLeft(-STEP),
  ArrowUp: () => controls.rotateUp(STEP),
  ArrowDown: () => controls.rotateUp(-STEP),
};
canvas.addEventListener('keydown', (event) => {
  if (!TURNS[event.key]) return;
  event.preventDefault();
  TURNS[event.key]();
});

const audio = previewAudio();
const catalog = soundCatalog(audio);
const buttons = new Map();
let sounds = [];
function select(item) {
  for (const [id, button] of buttons) button.ariaPressed = id === item.id;
  $('model-title').textContent = item.name;
  canvas.ariaLabel = `3D preview of ${item.name}`;

  for (const { stop } of sounds) stop();
  sounds = catalog.filter(({ models }) => models.includes(item.id)).map((sound) => soundRow(audio, sound));
  $('model-sounds').hidden = !sounds.length;
  $('model-sound-list').replaceChildren(...sounds.map(({ row }) => row));

  stopClip();
  current = open(item);
  centered.position.copy(current.bounds.center).negate();
  scaled.scale.setScalar(1 / (current.bounds.radius || 1));
  $('model-motion').hidden = !current.clips.length;
  $('model-animation-list').replaceChildren(...current.clips.map(({ name }, index) => {
    const { row, setMode } = previewRow(name, (loop) => play(index, loop, setMode), rest);
    return row;
  }));
  resetView();
  rest();
}

$('list').append(...modelGroups.map(([name, items]) => group(name, items.map((item) => {
  const button = element('button', { onclick() {
    history.replaceState(null, '', modelHref(item.id));
    select(item);
  } }, item.name);
  button.dataset.name = item.name;
  buttons.set(item.id, button);
  return button;
}))));
searchList();

const items = modelGroups.flatMap(([, group]) => group);
const first = items.find(({ id }) => id === modelFromUrl()) ?? items[0];
select(first);
$('list').scrollTop = buttons.get(first.id).offsetTop - 100;
