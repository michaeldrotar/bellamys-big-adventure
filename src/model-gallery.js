import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { modelFromUrl, modelHref } from './dev-links.js';
import { ALIVE, WIND, resetPreviewMotion } from './materials.js';
import { modelGroups } from './model-catalog.js';
import { runPreviewAnimation } from './preview-animation.js';
import { previewAudio } from './preview-audio.js';
import { createPreviewRow } from './preview-row.js';
import { soundCatalog } from './sound-catalog.js';
import { createSoundPreviews } from './soundboard.js';

function disposeMotion(object, rest) {
  const resources = new Set();
  object.traverse((part) => {
    if (part.isInstancedMesh) part.dispose();
    if (part.geometry) resources.add(part.geometry);
    if (part.material) for (const material of [part.material].flat()) resources.add(material);
  });
  rest.traverse((part) => {
    resources.delete(part.geometry);
    if (part.material) for (const material of [part.material].flat()) resources.delete(material);
  });
  for (const resource of resources) resource.dispose();
}

function createPreview(canvas, reset) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  } catch {
    canvas.hidden = true;
    reset.disabled = true;
    document.getElementById('model-help').hidden = true;
    document.getElementById('model-error').hidden = false;
    return () => {};
  }

  const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 30);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minDistance = 1.35;
  const scene = new THREE.Scene();
  const key = new THREE.DirectionalLight(0xfff4e5, 1.5);
  key.position.set(2, 4, 5);
  scene.add(key, new THREE.HemisphereLight(0xffffff, 0xc4b0ff, 1.2));
  const subject = new THREE.Group();
  scene.add(subject);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

  const draw = () => renderer.render(scene, camera);
  controls.addEventListener('change', draw);
  const motion = document.getElementById('model-motion');
  const animationList = document.getElementById('model-animation-list');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let current;
  let playingModel;
  let stopPlayback;
  let activeRow;

  function showModel(object) {
    const { centered, rest } = current;
    centered.clear().add(object ?? rest);
    if (playingModel) disposeMotion(playingModel, rest);
    playingModel = object;
  }

  function renderMotion(dt) {
    ALIVE.time.value += dt;
    WIND.time.value += dt;
    draw();
  }

  function stopMotion() {
    stopPlayback?.();
    stopPlayback = null;
    activeRow?.setMode('');
    activeRow = null;
    if (playingModel) showModel();
    resetPreviewMotion();
  }

  function idle() {
    stopMotion();
    const clip = current.clips.find((item) => item.idle);
    if (clip && !reducedMotion.matches) {
      stopPlayback = runPreviewAnimation(() => clip, { loop: true, render: renderMotion });
    } else {
      draw();
    }
  }

  function play(index, row, loop) {
    stopMotion();
    activeRow = row;
    row.setMode(loop ? 'Looping' : 'Playing');
    stopPlayback = runPreviewAnimation(() => {
      // Keep the idle model separate from poses and state changed by the clip.
      if (!playingModel || current.clips[index].rebuildOnLoop) showModel(current.build());
      return playingModel.userData.previewClips[index];
    }, { loop, render: renderMotion, onFinish: idle });
  }

  window.addEventListener('pagehide', stopMotion);
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) idle();
  });

  function resetView() {
    const vertical = THREE.MathUtils.degToRad(camera.fov / 2);
    const horizontal = Math.atan(Math.tan(vertical) * camera.aspect);
    const distance = 1.1 / Math.sin(Math.min(vertical, horizontal));
    controls.maxDistance = Math.min(distance * 3, 25);
    camera.position.set(0.85, 0.57, 1.6).setLength(distance);
    controls.update();
    draw();
  }

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    draw();
  };
  resize();
  new ResizeObserver(resize).observe(canvas);
  reset.addEventListener('click', resetView);
  canvas.addEventListener('keydown', (event) => {
    const step = Math.PI / 12;
    switch (event.key) {
      case 'ArrowLeft': controls.rotateLeft(step); break;
      case 'ArrowRight': controls.rotateLeft(-step); break;
      case 'ArrowUp': controls.rotateUp(step); break;
      case 'ArrowDown': controls.rotateUp(-step); break;
      default: return;
    }
    event.preventDefault();
  });

  const previews = new Map();
  return ({ id, build }) => {
    stopMotion();
    if (!previews.has(id)) {
      const object = build();
      object.updateMatrixWorld(true);
      const box = new THREE.Box3();
      const partBox = new THREE.Box3();
      object.traverseVisible((part) => {
        if (!part.isMesh || part.count === 0) return;
        const source = part.isInstancedMesh ? part : part.geometry;
        if (!source.boundingBox) source.computeBoundingBox();
        box.union(partBox.copy(source.boundingBox).applyMatrix4(part.matrixWorld));
      });
      const { center, radius } = box.getBoundingSphere(new THREE.Sphere());
      const centered = new THREE.Group().add(object);
      centered.position.copy(center).negate();
      const scaled = new THREE.Group().add(centered);
      scaled.scale.setScalar(1 / (radius || 1));
      previews.set(id, { scaled, centered, build, rest: object, clips: object.userData.previewClips ?? [] });
    }
    current = previews.get(id);
    subject.clear().add(current.scaled);
    animationList.replaceChildren(...current.clips.map(({ name }, index) => {
      const row = createPreviewRow(name, {
        play: () => play(index, row, false),
        loop: () => play(index, row, true),
        stop: idle,
      });
      return row.row;
    }));
    motion.hidden = !current.clips.length;
    resetView();
    idle();
  };
}

const list = document.getElementById('model-list');
const search = document.getElementById('model-search');
const empty = document.getElementById('model-empty');
const title = document.getElementById('model-title');
const sounds = document.getElementById('model-sounds');
const canvas = document.getElementById('model-canvas');
const preview = createPreview(canvas, document.getElementById('model-reset'));
const volumeNote = document.getElementById('model-volume-note');
const audio = previewAudio(document.getElementById('model-volume'), volumeNote);
const catalog = soundCatalog(audio);
const soundPreviews = createSoundPreviews(audio, document.getElementById('model-sound-list'), volumeNote);
const rows = new Map();
let selected;

function select(id, updateUrl = true) {
  const next = rows.get(id);
  if (next === selected) return;
  selected?.button.setAttribute('aria-pressed', 'false');
  selected = next;
  selected.button.setAttribute('aria-pressed', 'true');
  title.textContent = selected.item.name;
  const related = catalog.filter((sound) => sound.models.includes(id));
  soundPreviews.show(related);
  sounds.hidden = !related.length;
  canvas.setAttribute('aria-label', `3D preview of ${selected.item.name}`);
  if (updateUrl) history.replaceState(null, '', modelHref(id));
  preview(selected.item);
}

for (const [name, items] of modelGroups) {
  const group = document.createElement('section');
  const heading = document.createElement('h3');
  heading.textContent = name;
  group.append(heading);
  for (const item of items) {
    const button = document.createElement('button');
    button.className = 'sound-action model-option';
    button.textContent = item.name;
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => select(item.id));
    group.append(button);
    rows.set(item.id, { item, button });
  }
  list.append(group);
}

search.addEventListener('input', () => {
  const query = search.value.trim().toLowerCase();
  for (const { item, button } of rows.values()) button.hidden = !item.name.toLowerCase().includes(query);
  for (const group of list.children) group.hidden = !group.querySelector('button:not([hidden])');
  empty.hidden = Boolean(list.querySelector('button:not([hidden])'));
  list.scrollTop = 0;
});

const requested = modelFromUrl();
select(rows.has(requested) ? requested : 'bellamy', false);
list.scrollTop = selected.button.getBoundingClientRect().top - list.getBoundingClientRect().top - 30;
