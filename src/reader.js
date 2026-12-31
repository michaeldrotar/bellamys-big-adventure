import * as THREE from 'three';
import { smallShadowMap } from './materials.js';

// Reading the pop-up book: it rises up off its stand to lie right in front of the camera, with its
// pages to swipe, tabs to slide and cards to poke, by mouse or by touch, and goes back down again
// afterwards.

// The book, a page wide to 1, lies this far tipped up toward the reader, and `rise` seconds go by as
// it comes up. It keeps `across` by `tall` of room in view, no nearer than `near`, its middle `drop`
// below the middle of the view.
const POSE = { tip: 0.98, rise: 1.5, across: 2.32, tall: 1.78, near: 1.5, drop: 0.13 };
// How dark everything behind the book gets.
const DIM = 0.62;
// Seconds between the sounds heard as a page opens, one after another.
const GAP = 1;

// What each sound in the story is.
const note = (freq) => (audio) => audio.note(freq, 0, 0.22);
const SOUNDS = {
  C: note(523.25), D: note(587.33), E: note(659.25), G: note(783.99),
  boing: (audio) => audio.boing(),
  cheer: (audio) => audio.hooray(),
  chime: (audio) => audio.pickup(),
  clop: (audio) => audio.hooves(1),
  fanfare: (audio) => (audio.fanfare(), audio.hooray()),
  giggle: (audio) => audio.call('bunny', 'giggle'),
  hello: (audio) => audio.call('dinglet', 'hello', 2),
  lullaby: (audio) => [659.25, 783.99, 587.33, 523.25].forEach((freq, i) => audio.flower(freq, undefined, i * 0.45)),
  neigh: (audio) => audio.neigh(),
  pony: (audio) => audio.neigh(0.75),
  puff: (audio) => audio.fluff(),
  rain: (audio) => audio.rain(2),
  ring: (audio) => audio.note(1046.5, 0, 0.16),
  rustle: (audio) => audio.rustle(),
  sigh: (audio) => audio.sigh(),
  snore: (audio) => audio.snore(),
  swoosh: (audio) => audio.swish(),
  tower: (audio) => audio.tinkle(1),
  trot: (audio) => audio.hooves(6),
  twinkle: (audio) => audio.tinkle(0.6),
  yawn: (audio) => audio.sigh(1.5),
};
export const hasSound = (name) => name in SOUNDS;

// How far off the book lies, to fit a view `aspect` times as wide as it's tall, whose top is `half`
// (the tangent of half its field of view) up at a distance of 1.
export const readingDistance = (aspect, half) => Math.max(POSE.near, POSE.tall / 2 / half, POSE.across / 2 / (half * aspect) + 0.3);

// Reads `book`, kept on its `stand` in the world, in front of `camera`, on a stage of its own that's
// drawn over everything else, so nothing in the world gets in its way and it's as easy to see at
// night. `on(what)` hears of each page `turn`ed and the book `finish`ed, and `closed` when it's put
// away.
export function createReader({ book, stand, camera, audio, on }) {
  const scene = new THREE.Scene();
  const eye = new THREE.PerspectiveCamera(camera.fov, camera.aspect, 0.1, 60);
  const sky = new THREE.HemisphereLight(0xffffff, 0xf4e4ff, 2);
  const lamp = new THREE.DirectionalLight(0xfff4e0, 1.7);
  lamp.position.set(-1.1, 2.3, 1.4);
  lamp.castShadow = true;
  smallShadowMap(lamp, 1024);
  Object.assign(lamp.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: 0.5, far: 6 });
  lamp.shadow.camera.updateProjectionMatrix();
  lamp.shadow.bias = -0.0015;
  lamp.shadow.normalBias = 0.006;
  lamp.shadow.radius = 3;
  const dim = new THREE.Mesh(new THREE.PlaneGeometry(400, 200), new THREE.MeshBasicMaterial({ color: 0x2a1745, transparent: true, opacity: 0, depthWrite: false }));
  dim.position.z = -50;
  dim.renderOrder = -1;
  // The lamp keeps its place over the book, wherever that lies.
  const over = new THREE.Group();
  over.add(lamp, lamp.target);
  scene.add(sky, over, dim);

  let reading = false;
  // How far up the book's come, from 0 on its stand to 1 in front of the camera.
  let up = 0;
  // Sounds still to be heard, and when.
  let waiting = [];
  let clock = 0;
  let finished = false;
  // What each finger, or the mouse, has hold of.
  const holding = new Map();
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  const from = { at: new THREE.Vector3(), turn: new THREE.Quaternion(), size: new THREE.Vector3() };
  const to = { at: new THREE.Vector3(), turn: new THREE.Quaternion().setFromEuler(new THREE.Euler(POSE.tip, 0, 0)), size: new THREE.Vector3(1, 1, 1) };
  const matrix = new THREE.Matrix4();

  const say = (name) => SOUNDS[name](audio);
  const hear = {
    turn() {
      waiting = [];
      audio.page();
      on('turn');
    },
    open(sounds) {
      waiting = sounds.map((name, i) => ({ name, at: clock + 0.1 + i * GAP }));
      if (book.turned === book.leaves && !finished) {
        finished = true;
        waiting.push({ name: 'cheer', at: clock });
        on('finish');
      }
    },
    say,
    poke: () => audio.boop(1.4),
    done: () => close(),
  };

  function open() {
    if (reading) return;
    reading = true;
    finished = false;
    scene.add(book.object);
    book.begin((what, kind) => hear[what](kind));
    audio.swish();
  }
  function close() {
    if (!reading) return;
    reading = false;
    waiting = [];
    holding.clear();
    book.show();
    audio.swish();
    on('closed');
  }

  function aim({ clientX, clientY, target }) {
    const box = target.getBoundingClientRect();
    raycaster.setFromCamera(pointer.set(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2), eye);
    return raycaster.ray;
  }

  // Put the book somewhere between its stand and the reader's hands.
  function pose() {
    eye.fov = camera.fov;
    eye.aspect = camera.aspect;
    eye.updateProjectionMatrix();
    stand.updateWorldMatrix(true, false);
    camera.updateMatrixWorld();
    matrix.multiplyMatrices(camera.matrixWorldInverse, stand.matrixWorld).decompose(from.at, from.turn, from.size);
    to.at.set(0, -POSE.drop, -readingDistance(eye.aspect, Math.tan(THREE.MathUtils.degToRad(eye.fov / 2))));
    const k = THREE.MathUtils.smootherstep(up, 0, 1);
    const { position, quaternion, scale } = book.object;
    position.lerpVectors(from.at, to.at, k);
    position.y += Math.sin(k * Math.PI) * 0.5;
    quaternion.slerpQuaternions(from.turn, to.turn, k);
    scale.lerpVectors(from.size, to.size, k);
    over.position.copy(position);
    over.quaternion.copy(quaternion);
    over.scale.copy(scale);
    dim.material.opacity = DIM * k;
  }

  return {
    scene,
    camera: eye,
    get reading() {
      return reading;
    },
    // Whether the book's off its stand.
    get out() {
      return up > 0 || reading;
    },
    open,
    close,
    update(dt) {
      clock += dt;
      if (!reading && up === 0) return;
      up = THREE.MathUtils.clamp(up + (reading ? dt : -dt) / POSE.rise, 0, 1);
      for (const { name } of waiting.filter(({ at }) => at <= clock)) say(name);
      waiting = waiting.filter(({ at }) => at > clock);
      if (up > 0) return pose();
      // Back down on its stand.
      stand.add(book.object);
      book.object.position.set(0, 0, 0);
      book.object.quaternion.identity();
      book.object.scale.set(1, 1, 1);
    },
    // A key turns the pages or puts the book away.
    key(code) {
      if (['ArrowRight', 'KeyD', 'Space', 'Enter'].includes(code)) book.next();
      if (['ArrowLeft', 'KeyA'].includes(code)) book.back();
      if (['Escape', 'KeyB'].includes(code)) close();
    },
    // A controller turns the page `by` 1 on or back, slides the tabs on the `left` and `right` pages,
    // each by a share of the way, and pokes everything that's popped up, or opens the book at its
    // cover.
    turn: (by) => (by > 0 ? book.next() : book.back()),
    pull(left, right) {
      if (up < 1) return;
      book.pull(true, left);
      book.pull(false, right);
    },
    poke() {
      if (book.turned === 0 || book.turned === book.leaves) return book.next();
      book.cheer();
      hear.poke();
    },
    // A finger or the mouse pressing, moving and letting go on the canvas. The last two say whether
    // they had hold of anything in the book.
    press(event) {
      const hold = up === 1 && book.grab(aim(event));
      if (hold) holding.set(event.pointerId, hold);
    },
    move(event) {
      const hold = holding.get(event.pointerId);
      hold?.move(aim(event));
      return Boolean(hold);
    },
    drop(event) {
      const hold = holding.get(event.pointerId);
      holding.delete(event.pointerId);
      hold?.drop();
      return Boolean(hold);
    },
  };
}
