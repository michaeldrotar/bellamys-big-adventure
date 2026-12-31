import { sharedKey } from 'stubworks/keys';
import { openLoop } from 'stubworks/loop';
import * as THREE from 'three';
import { adventureSave, longBreak, resumePosition, savedVector } from './adventure.js';
import { createAlbum } from './album.js';
import { track } from './analytics.js';
import { createAtmosphere } from './atmosphere.js';
import { createAudio } from './audio.js';
import { createBell } from './bell.js';
import { CONFETTI, FLUFF, LEAVES, PADDLE, SNOW, SPARKLE, SPLASH, SUDS, createBits } from './bits.js';
import { reach, tallestNear } from './camera.js';
import { FIND_REACH, FLOAT, SEND_OFF, TOUCH_REACH, TOWER_REACH, WAVE_SPEED, bringHome, chimes, createFriendModels, findFriends, found, gathering, heardRing, hideFriends, hideout, nearestHiding, resumeFriends, saveFriends, waveReach } from './choir.js';
import { createController } from './controller.js';
import { readIntent } from './controls.js';
import { DAY_LENGTH, darkness, sunAt } from './daylight.js';
import { GAMES, createGames } from './games.js';
import { hat, passDown } from './hats.js';
import { createFpsCounter, createHud, createMapLabel } from './hud.js';
import { LANDMARKS } from './landmarks.js';
import { ALIVE, LAMPS, SEE, WIND, boop, castShadows, glow, letShapesGo, ringOut } from './materials.js';
import { createRng } from './noise.js';
import { BACK, createBeam, createPegasus } from './pegasus.js';
import { createPetals } from './petals.js';
import { createPicture, dropColors } from './picture.js';
import { around, findWay, hoppable, pastThings, thingAhead } from './pathing.js';
import { bumped, moundUnder, platformUnder, pushOut, topAt } from './physics.js';
import { createPlay } from './play.js';
import { drawPortraits } from './portraits.js';
import { createReader } from './reader.js';
import { BOOST_TIME, catchPrize, createPrizeModels, grabPrize, pullAhead, spawnPrizes, stepPrizes } from './prizes.js';
import { RAIN, createRain } from './rain.js';
import { createRide } from './ride.js';
import { SEASONS, seasonAt, seasonWeights } from './seasons.js';
import { createSmoothness } from './smoothness.js';
import { createTally } from './tally.js';
import { BEAT, FLOWER_TUNE, ROUND_VOICES, notesBetween, roundBeats, roundPitch } from './song.js';
import { NORTH, PLANET_RADIUS, arcBetween, flatten, onMap, pointAt, standUp, stepFrom, travel, turnToward } from './sphere.js';
import { groundAt, groundHit } from './terrain.js';
import { createTouchControls, touchFirst } from './touch.js';
import { createWave } from './wave.js';
import { breezeAt } from './wind.js';
import { SAY } from './words.js';
import { SPAWN, buildWorld } from './world.js';
import MAP from './map.json';

const SPEED = 10;
const JUMP = 10.5;
const GRAVITY = 26;
const TURN_SPEED = 2.6;
// A running hop looks this far ahead in time and rises this far above the landing spot.
const HOP_LEAD = 0.12;
const HOP_CLEARANCE = 0.25;
// A mushroom bounces the bell up this fast.
const BOUNCE = 17;
// Swimming, the bell goes this much slower.
const SWIM = 0.75;
// How quickly the bell gets going and slows down on the ground, in the air and on ice.
const GRIP = { ground: 14, air: 5, ice: 1.1 };
// Once they're all home, the friends sing their song as a round in this many voices, over and
// over, resting this many seconds in between.
const ROUND_REST = 4;
// A little ringer's own tune, however long, is sung back to them this long after they stop playing.
const ECHO_WAIT = 1.5;
// A press that barely moves, however long it's held, is a tap, not a drag. Dragging turns the bell
// this far for each pixel across.
const TAP_SLOP = 16;
const DRAG_TURN = 0.006;

// Let the loading card show before the heavy lifting of building Wibblewom.
await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));

const query = new URLSearchParams(location.search);
const save = adventureSave();
const devStart = import.meta.env.DEV && ['at', 'found', 'night'].some((key) => query.has(key));
const saved = devStart ? null : save.load();
const canvas = document.getElementById('game');
const mobile = touchFirst();
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.5 : 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;

// The scene itself stays put, so only what moves in it works out where it is each frame.
const scene = new THREE.Scene();
scene.matrixAutoUpdate = false;
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 2000);

// On a sharp screen, nobody can tell two samples a pixel from four.
const picture = createPicture(renderer, mobile ? 0 : renderer.getPixelRatio() < 2 ? 4 : 2);
picture.setSize(canvas.width, canvas.height);

const world = buildWorld({ sites: [...GAMES, ...LANDMARKS], map: MAP });
scene.add(world.root);
// How it all gets played, at every game and landmark and at the Jingle Tower.
const tally = createTally([...world.sites, { name: 'tower', dir: NORTH, r: TOWER_REACH }]);
const smoothness = createSmoothness(() => game.started && !tally.idle);
// What's been played goes off whenever the game's put away, and every so often on a long play.
const REPORT_EVERY = 15 * 60;
function report() {
  const summary = tally.take();
  if (summary) track('play_summary', { ...summary, ...smoothness.take(), muted: audio.volume === 0 }, { beacon: true });
}
setInterval(report, REPORT_EVERY * 1000);
const atmosphere = createAtmosphere(scene, picture);
dropColors(renderer, atmosphere.light.shadow.map);
const bell = createBell();
const cullBell = bell.combine();
scene.add(bell.object);
const audio = createAudio({ playing: () => !away, background: () => soundBehind.checked });
const hud = createHud();
// Settings are kept on this device for next time, or only for now where there's nowhere to keep them.
function keep(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // It's only for now.
  }
}
function kept(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
// How loud it is.
const VOLUME_KEY = 'bellamys-big-adventure:volume';
function heard(volume) {
  hud.setVolume(volume);
  keep(VOLUME_KEY, String(volume));
}
const savedVolume = kept(VOLUME_KEY);
heard(savedVolume === null ? audio.volume : audio.setVolume(Number(savedVolume)));
// While developing, `?mute` starts it hushed, still keeping how loud it was for next time.
if (import.meta.env.DEV && query.has('mute')) hud.setVolume(audio.setVolume(0));
// The switch `id`, off until it's switched on, kept under `key`.
function keptSwitch(id, key) {
  const input = document.getElementById(id);
  input.checked = kept(key) === 'on';
  input.addEventListener('change', () => keep(key, input.checked ? 'on' : 'off'));
  return input;
}
// Whether to draw every frame the screen offers, and whether to draw fewer frames and to play sound
// while another window's in use.
const fullRate = keptSwitch('full-rate', 'bellamys-big-adventure:full-frame-rate');
const slowBehind = keptSwitch('slow-behind', 'bellamys-big-adventure:limit-background-frame-rate');
const soundBehind = keptSwitch('sound-behind', 'bellamys-big-adventure:background-sound');
// Whether the game's put away: out of sight, where Wibblewom stands still, or waiting for Bellamy to
// set off again after a long break.
let away = false;
soundBehind.addEventListener('change', audio.follow);
const album = createAlbum({
  canvas, audio,
  say: (text) => hud.toast({ icon: 'photos', text }),
  taken: () => tally.count('photos_taken'),
});
function openAlbum() {
  keys.clear();
  album.open();
}
// Say cheese! Bellamy turns round to the camera, which stays just where it is, and strikes a pose,
// holding still, and the photo's taken when the pose is at its best, `shot` seconds from now.
let shot = 0;
function takePhoto() {
  if (bell.posing || !album.ready()) return;
  clearGoal();
  bell.object.updateMatrixWorld();
  const toCamera = bell.object.worldToLocal(tmp.copy(camera.position));
  shot = bell.pose(Math.atan2(toCamera.x, toCamera.z));
}
const bits = createBits(scene);
const rain = createRain(scene, world.clouds);
const play = createPlay(world, createRng(5));
const games = createGames(world, createRng(6));
const petals = createPetals(world.root);
const portraits = drawPortraits();
const portraitsShown = hud.showPortraits(portraits);
const prizes = spawnPrizes(world.near, world.hideRng);
const drawPrizes = createPrizeModels(world, prizes);
// Bellamy's bell friends, and the light that shows the way to one hiding, or home to the tower.
const drawFriends = createFriendModels(world);
const beam = createBeam(portraits);
scene.add(beam.object);
const pegasus = createPegasus();
const cullPegasus = pegasus.combine();
scene.add(pegasus.object);

const towardNorth = (dir) => flatten(NORTH.clone(), dir).normalize();
const player = {
  dir: SPAWN.dir.clone(),
  height: groundAt(SPAWN.dir).height,
  vy: 0,
  vel: new THREE.Vector3(),
  heading: towardNorth(SPAWN.dir),
  // A direction along the ground that travels with the bell, so the sun keeps its place in the sky.
  compass: towardNorth(SPAWN.dir),
  grounded: true,
  liquid: null,
  // Hopped off the Pegasus up in the air, floating straight down.
  floating: false,
};
const CAMERA = { pitch: 0.36, distance: 11 };
const view = { forward: player.heading.clone(), ...CAMERA, reach: CAMERA.distance, target: new THREE.Vector3(), tall: 0 };
const game = {
  ready: false, started: false, won: false,
  ringCooldown: 0, nudgeCooldown: 0,
  // Seconds left of the light over a hiding friend, from a golden floating bell and from a friend
  // answering a ring.
  boost: 0, answer: 0,
  // Whether every friend has been brought home.
  done: false,
};
const waves = [];
let friends = [];
// The hiding friend the light shines up from, if any.
let beamFriend = null;
const towerFoot = pointAt(NORTH, 0);
// How brightly the golden light shines up out of the tower to show the way there, once everyone's
// found.
let wayHome = 0;
// The friends' song: waiting till they're all home, then sung as a round over and over, stopping
// to listen while little ringers play the bells themselves.
const song = { beat: 0, part: 'waiting' };
// The tune a little ringer has just played on the bells, waiting to be sung back.
let echo = { notes: [], wait: 0 };
// The colour of the rainbow waterfall stream the bell last walked through, till it's washed off.
let painted = null;
let paintColor = null;
// Where a tap sent the bell, marked on the ground, while it heads there on its own.
let goal = null;
const marker = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.1, 8, 32), glow(0xfff3a0, { intensity: 1.6 }));

const tmp = new THREE.Vector3();
const up = new THREE.Vector3();
const right = new THREE.Vector3();
const wish = new THREE.Vector3();
const step = new THREE.Vector3();
const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);

// The next button to press catches the light.
const cue = (id) => hud.nudge(id);

/* ---------- input ---------- */

const keys = new Set();
let jumpQueued = false;
const held = (...codes) => codes.some((code) => keys.has(code));

window.addEventListener('keydown', (event) => {
  // Shortcuts like ⌘A are for the browser, and a key pressed with ⌘ may never say it's let go.
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const shared = sharedKey(event);
  if (shared === 'mute') heard(audio.toggleMute());
  // Any other key pressed on a link, or on a card, is for the browser too.
  if (event.target.closest?.('a, dialog')) return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  if (!game.started) {
    if (event.code === 'Enter' || event.code === 'Space') start();
    return;
  }
  tally.used(/^Digit/.test(event.code) ? 'number_keys' : 'keys');
  if (reader.reading) {
    if (!event.repeat) reader.key(event.code);
    return;
  }
  keys.add(event.code);
  if (event.repeat) return;
  if (shared === 'menu') takeBreak(event);
  if (event.code === 'Space') jumpQueued = true;
  if (event.code === 'Enter') hideAndSeek();
  if (event.code === 'KeyR') ring();
  if (event.code === 'KeyB' && nearBook()) read();
  if (event.code === 'KeyP') takePhoto();
  if (event.code === 'KeyL') openAlbum();
  // Number keys play the bell friends at home, from the big low one up.
  const key = /^Digit([1-7])$/.exec(event.code);
  if (key) playFriend(friends[key[1] - 1]);
});
window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());
const touch = createTouchControls({ onJump: () => (jumpQueued = true), onRing: () => ring() });
document.addEventListener('pointerdown', (event) => event.target.closest?.('button') && tally.used('buttons'), { capture: true });
// A tap or drag, by mouse or by touch, as the tally calls it.
const POINTING = { mouse: { tap: 'mouse_click', drag: 'mouse_drag' }, touch: { tap: 'touch_tap', drag: 'touch_drag' } };
const pointing = (event, how) => POINTING[event.pointerType === 'mouse' ? 'mouse' : 'touch'][how];

// One finger (or the mouse's main button) drags across to turn the bell, with the view swinging
// round behind it so the scene follows the drag, and a tap says where to go. The mouse's other
// buttons are left alone, and bring up no menu over the game.
let drag = null;
canvas.addEventListener('pointerdown', (event) => {
  if (reader.reading && event.button === 0) {
    tally.used(pointing(event, 'drag'));
    canvas.setPointerCapture(event.pointerId);
    reader.press(event);
    return;
  }
  if (drag || event.button !== 0) return;
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: 0 };
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('contextmenu', (event) => event.preventDefault());
canvas.addEventListener('pointermove', (event) => {
  if (reader.move(event) || event.pointerId !== drag?.id) return;
  const across = event.clientX - drag.x;
  drag.moved += Math.hypot(across, event.clientY - drag.y);
  Object.assign(drag, { x: event.clientX, y: event.clientY });
  if (drag.moved < TAP_SLOP) return;
  tally.used(pointing(event, 'drag'));
  canvas.classList.add('dragging');
  clearGoal();
  player.heading.applyAxisAngle(player.dir, across * DRAG_TURN);
  view.forward.applyAxisAngle(player.dir, across * DRAG_TURN);
});
const endDrag = (event) => {
  if (reader.drop(event) || event.pointerId !== drag?.id) return;
  if (event.type === 'pointerup' && drag.moved < TAP_SLOP) {
    tally.used(pointing(event, 'tap'));
    tap(event);
  }
  drag = null;
  canvas.classList.remove('dragging');
};
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);

hud.onButton('start-btn', () => start());
hud.onButton('mute-btn', () => heard(audio.toggleMute()));
document.getElementById('sound-on').addEventListener('change', () => heard(audio.toggleMute()));
hud.onVolume((volume) => heard(audio.setVolume(volume)));
hud.onButton('seek-btn', () => hideAndSeek());
hud.onButton('read-btn', () => read());
hud.onButton('close-btn', () => reader.close());
hud.onButton('anyway-btn', () => playAnyway());
hud.onButton('leave-btn', () => takeBreak());
hud.onButton('fullscreen-btn', () => toggleFullScreen());
hud.onButton('photo-btn', () => takePhoto());
hud.onButton('album-btn', () => openAlbum());
hud.onChoir((i) => playFriend(friends[i]));

// With a controller, playing the friends' bells at the top: whether it's up there, and which it's on.
const ringer = { up: false, at: 0 };
function goToBells(up) {
  ringer.up = up && game.done && !game.won;
  document.body.classList.toggle('ringing', ringer.up);
  hud.pickBell(ringer.up ? ringer.at : -1);
}
const controller = createController({
  where: () => (reader.reading ? 'book' : ringer.up ? 'bells' : 'walk'),
  on: {
    used(pressed) {
      if (!game.started) return;
      tally.used('controller');
      // Some browsers let sound start with a press of its button, and the rest wait for a click or a key.
      if (pressed) audio.start();
    },
    lost: () => game.started && takeBreak(),
    menu: () => game.started && takeBreak(),
    jump: () => (jumpQueued = true),
    ring: () => ring(),
    use: () => (nearBook() ? read() : hideAndSeek()),
    boop: () => boopAhead(),
    photo: () => takePhoto(),
    album: () => openAlbum(),
    bells: () => goToBells(true),
    done: () => goToBells(false),
    play: () => playFriend(friends[ringer.at]),
    pick(by, ringing) {
      const at = THREE.MathUtils.clamp(ringer.at + by, 0, friends.length - 1);
      if (at === ringer.at) return;
      ringer.at = at;
      hud.pickBell(at);
      if (ringing) playFriend(friends[at]);
    },
    turn: (by) => reader.turn(by),
    poke: () => reader.poke(),
    close: () => reader.close(),
  },
});

// Fill whatever room the browser gives the game, as the phone turns, goes full screen, or slides
// its bars in and out.
new ResizeObserver(() => {
  const { clientWidth: width, clientHeight: height } = canvas;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
  picture.setSize(canvas.width, canvas.height);
}).observe(canvas);

// Whether the screen asking to turn the phone hides the whole world.
let covered = false;
new ResizeObserver(([{ contentRect }]) => {
  covered = contentRect.width > 0;
}).observe(document.getElementById('turn-phone'));

/* ---------- actions ---------- */

// Show the card for a break or for leaving, unless another's already up. The key press that opened it
// would otherwise close it again.
function takeBreak(event) {
  event?.preventDefault();
  if (document.querySelector('dialog[open], #recovery:not([hidden])')) return;
  keys.clear();
  document.getElementById('leave').showModal();
}

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

// A tap up in the sky sends the bell this far that way.
const TAP_STEP = 15;
const along = new THREE.Vector3();

// Tap the ground to head right there on its own, until a key, the thumbstick or a drag takes over:
// right through anything in the way to the ground behind it, and on past anything standing there.
// Tap the sky to go a good way that way, or a stone or something in a game to stand on, like the
// machine's button, or the ground right up against one, to go stand on top of it. Tap something
// alive, or a critter, to boop it on the way. Tap a floating bell, or its string, to pull it down
// instead.
function tap({ clientX, clientY }) {
  if (!game.started || game.won) return;
  const box = canvas.getBoundingClientRect();
  pointer.set(((clientX - box.left) / box.width) * 2 - 1, -((clientY - box.top) / box.height) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const { ray } = raycaster;
  const ground = groundHit(ray.origin, ray.direction);
  const far = ground ? ray.origin.distanceTo(pointAt(ground, groundAt(ground).height, tmp)) : Infinity;
  if (mapLabel) tapMap(far, ground);
  if (tapFriend() || pullPrize(far) || tapBook(far)) return;
  tapThing(far);
  const perch = tapPerch(far, ground);
  // How far off the tap is, or none for the sky; right by the bell, it goes the way the tap faces.
  const away = ground ? arcBetween(ground, player.dir) : 0;
  flatten(away > 1 ? along.subVectors(ground, player.dir) : along.copy(ray.direction), player.dir).normalize();
  const dir = perch?.dir ?? pastThings(world.colliders, ground ?? stepFrom(player.dir, along, TAP_STEP), along, bell.radius);
  const top = perch?.top ?? groundAt(dir).height;
  goal = { dir, top, point: pointAt(dir, top), best: Infinity, stall: 0, side: 1, skip: 1 };
  standUp(player.dir, player.heading, marker.quaternion).multiply(flat);
  marker.position.copy(goal.point).addScaledVector(player.dir, 0.15);
  scene.add(marker);
}

// The nearest thing to perch on that a tap hits in front of the ground `far` away, taken as a dome
// as round as its foot and as high as its top, or else the one a tap on the `ground` is right up
// against. Only what's up out of the ground counts, not a mole down its hole.
const dome = new THREE.Sphere();
function tapPerch(far, ground) {
  const up = world.perches.filter((p) => p.top > groundAt(p.dir).height);
  let nearest = far + 1;
  let hit = null;
  for (const p of up) {
    dome.set(pointAt(p.dir, p.top - p.r, dome.center), p.r);
    const at = raycaster.ray.intersectSphere(dome, tmp);
    const distance = at ? raycaster.ray.origin.distanceTo(at) : Infinity;
    if (distance < nearest) [nearest, hit] = [distance, p];
  }
  return hit ?? (ground && bumped(up, ground, bell.radius));
}

// While developing, with `?map`, tap anything on the map to see which it is and its line on the map,
// or a game or landmark's clearing, or else the ground, to see where it is.
const mapLabel = import.meta.env.DEV && query.has('map') ? createMapLabel() : null;
const mapped = world.crowds.filter(({ kind }) => kind);
function tapMap(far, ground) {
  const hit = raycaster.intersectObjects(mapped.flatMap(({ meshes }) => meshes), false).find((h) => h.distance < far + 1);
  const site = ground && world.sites.find((s) => arcBetween(ground, s.dir) < s.r);
  if (hit) {
    const { kind, which } = mapped.find(({ meshes }) => meshes.includes(hit.object));
    const k = which(hit.instanceId);
    mapLabel.tapped(`${kind} ${k + 1}: ${world.map.things[kind][k].join(', ')}`);
  } else if (site) {
    mapLabel.tapped(`${site.name}: ${world.map.sites[site.name].join(', ')}`);
  } else if (ground) {
    mapLabel.tapped(`ground: ${onMap(ground).join(', ')}`);
  }
}

// Boop the nearest thing a tap hits, if it's in front of the ground `far` away.
function tapThing(far) {
  const hit = raycaster.intersectObjects(world.boopables, false).find((h) => h.distance < far + 1);
  if (hit) boopThing(hit.object, hit.instanceId);
}
function boopThing(mesh, i) {
  tally.did('boops', 1, 'tap');
  const { at, voice, giggle } = mesh.userData.boop(i);
  if (voice) {
    critterSays(voice, 'giggle', at.clone().normalize());
  } else {
    boop(at);
    audio.boop(mesh.geometry.boundingSphere.radius / 1.5, giggle);
  }
}

// With a controller, there's nothing to point with, so Bellamy reaches out to whatever's ahead: a
// floating bell to pull down, a friend at home to ring, or else the nearest thing alive, or critter,
// within this far, to boop.
const BOOP_REACH = 6;
const pose = new THREE.Matrix4();
function boopAhead() {
  if (!game.started || game.won || bell.posing) return;
  if (pullAhead(prizes, player)) return audio.swish(0.6);
  let nearest = BOOP_REACH;
  let boopIt = null;
  function look(at, then) {
    const away = tmp.copy(at).sub(bell.object.position).length();
    if (away >= nearest || flatten(tmp, player.dir).normalize().dot(player.heading) < 0.5) return;
    [nearest, boopIt] = [away, then];
  }
  for (const friend of friends) if (friend.state === 'home') look(drawFriends.models[friend.index].object.position, () => playFriend(friend));
  for (const mesh of world.boopables) {
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, pose);
      look(along.setFromMatrixPosition(pose), () => boopThing(mesh, i));
    }
  }
  boopIt?.();
}

// A tap on a bell friend at home plays its note. Returns whether there was one.
function tapFriend() {
  const models = friends.filter((f) => f.state === 'home').map((f) => drawFriends.models[f.index].object);
  let hit = raycaster.intersectObjects(models, true)[0]?.object;
  while (hit && !models.includes(hit)) hit = hit.parent;
  if (!hit) return false;
  playFriend(friends.find((f) => drawFriends.models[f.index].object === hit));
  return true;
}

// A tap on a floating bell, or its string, in front of the ground `far` away, pulls it down to the
// bell. Returns whether there was one.
function pullPrize(far) {
  if (!grabPrize(prizes, raycaster.ray, far)) return false;
  audio.swish(0.6);
  return true;
}

// A tap on the pop-up book, in front of the ground `far` away and close enough to read, opens it.
// Returns whether it did.
function tapBook(far) {
  if (!nearBook() || !raycaster.intersectObject(world.book.object).some((h) => h.distance < far + 1)) return false;
  read();
  return true;
}

// A bell friend at home rings its note when a little ringer plays it, and the choir stops singing
// to listen. Once they stop, the tune they played gets sung back to them, and then the song starts
// again.
function playFriend(friend) {
  if (!game.started || friend?.state !== 'home') return;
  tally.did('notes');
  Object.assign(bells, { played: true, quiet: 0 });
  audio.note(friend.freq);
  ringFriend(friend);
  hush(ECHO_WAIT + ROUND_REST);
  echo.notes.push({ friend, at: elapsed });
  echo.wait = ECHO_WAIT;
}

// Whether the bells have been played yet, and how many seconds they've been left alone. Left alone
// this long, they invite someone to play, straight away if nobody ever has.
const bells = { played: false, quiet: 0 };
const LONELY = 8;
function inviteToPlay(dt) {
  bells.quiet += dt;
  hud.inviteChoir(game.done && !game.won && (!bells.played || bells.quiet > LONELY), !bells.played);
}

// A friend at home rings, and its little bell at the top swings along.
function ringFriend(friend) {
  drawFriends.models[friend.index].ring();
  hud.ringChoir(friend.index);
}

function singBack(dt) {
  echo.wait -= dt;
  if (echo.wait > 0 || !echo.notes.length) return;
  const { notes } = echo;
  echo = { notes: [], wait: 0 };
  if (notes.length < 2) return;
  tally.did('tunes_sung_back');
  for (const { friend, at } of notes) {
    const when = 0.3 + at - notes[0].at;
    audio.note(friend.freq, when, 0.16);
    setTimeout(() => ringFriend(friend), when * 1000);
  }
  hush(0.3 + notes.at(-1).at - notes[0].at + ROUND_REST);
}

// The choir stops singing for `seconds`, then starts the song again from the top.
const hush = (seconds) => (song.beat = -seconds / BEAT);

function clearGoal() {
  goal = null;
  marker.removeFromParent();
}

// Heading somewhere on its own, the bell finds its way round tall things, hops onto low ones and
// bounces off mushrooms, and skips along with a little hop now and then.
const way = new THREE.Vector3();
// What the bell has hopped up to land on, if anything.
let landing = null;

// Whatever's close by that the bell would bump into and isn't already up on top of.
const nearby = () => around(world.colliders, player.dir).filter((c) => player.height < (c.top ?? Infinity) - 0.3);

// Hop up onto `thing`, coming down right on top of it if there's room to stand.
function hopOnto(thing, running = false) {
  const rise = thing.top - player.height + HOP_CLEARANCE;
  hop(running ? Math.min(1, (2 * GRAVITY * rise) / JUMP ** 2) : 1);
  landing = thing.reach ? { thing, running } : null;
}

// Walk to the goal, giving up when it's reached or the bell can't get any closer. Once it's there,
// it hops with a twirl to come down right on the spot.
function headForGoal(dt) {
  flatten(tmp.subVectors(goal.point, bell.object.position), up);
  const distance = tmp.length();
  goal.stall += dt;
  if (distance < goal.best - 0.3) Object.assign(goal, { best: distance, stall: 0 });
  if (distance < 0.6 || goal.stall > 3) {
    if (distance < 0.6) {
      hop(0.6, true);
      landing = { thing: goal, running: false };
    }
    clearGoal();
    return;
  }
  marker.scale.setScalar(1 + Math.sin(elapsed * 6) * 0.15);
  tmp.normalize();
  way.copy(tmp);
  const things = nearby();
  const ahead = player.grounded && thingAhead(things, player.dir, tmp, bell.radius, 2.2);
  if (ahead && hoppable(ahead.thing, player.height)) {
    if (ahead.thing.bouncy || ahead.distance < 1.6) hopOnto(ahead.thing);
  } else {
    goal.side = findWay(things, player.dir, tmp, bell.radius, player.height, goal.side, way) || goal.side;
  }
  goal.skip -= dt;
  if (goal.skip <= 0 && player.grounded && !player.liquid && distance > 3) {
    hop(0.45);
    goal.skip = 1.2 + Math.random() * 1.6;
  }
  turnToward(player.heading, way, up, 1 - Math.exp(-8 * dt));
  wish.copy(way).multiplyScalar(Math.min(1, distance / 1.5));
}

// Jump `height` (a share of a full jump) high, maybe with a twirl.
function hop(height, twirl = false) {
  if (!player.grounded) return;
  Object.assign(player, { vy: JUMP * Math.sqrt(height), grounded: false });
  if (twirl) bell.twirl();
  audio.hop(height);
}

// Walking into something low enough, the bell hops up onto it, just as when it heads somewhere on
// its own.
function hopUp() {
  if (!player.grounded || wish.lengthSq() < 0.25) return;
  const toward = tmp.copy(wish).normalize();
  const look = 1.2 + Math.max(0, player.vel.dot(toward)) * HOP_LEAD;
  const ahead = thingAhead(nearby(), player.dir, toward, bell.radius, look);
  if (ahead && hoppable(ahead.thing, player.height)) hopOnto(ahead.thing, true);
}

// In the air, steer to come down right on top of `thing`, still facing the way the bell was going.
function landOn({ thing, running }) {
  if (player.grounded) {
    landing = null;
    return;
  }
  flatten(way.subVectors(thing.dir, player.dir), player.dir);
  const across = way.length() * PLANET_RADIUS;
  // How long until the bell falls back down to the thing's top.
  const time = (player.vy + Math.sqrt(Math.max(0, player.vy ** 2 + 2 * GRAVITY * (player.height - thing.top)))) / GRAVITY;
  way.normalize();
  wish.copy(way).multiplyScalar(Math.min(1.2, across / Math.max(0.1, time) / SPEED));
  // Running hops steer with the ordinary air grip so they ease into the landing.
  if (!running) player.vel.copy(wish).multiplyScalar(SPEED);
}

// The friends dash off from where they stand, `from`, to hide somewhere new. To start with,
// they're gathered round Bellamy by the tower.
function hideEverything(from) {
  friends = hideFriends(world, world.hideRng, [player.dir], from);
  beamFriend = null;
}
// While developing, `?at=apples` starts Bellamy at a game or landmark, by its name in GAMES or
// LANDMARKS, looking into it.
const startAt = import.meta.env.DEV && games.startAt(query.get('at'));
if (startAt) {
  const inward = flatten(startAt.middle.clone(), startAt.dir);
  player.dir.copy(startAt.dir);
  player.height = groundAt(startAt.dir).height;
  player.heading.copy(inward.lengthSq() > 1e-9 ? inward.normalize() : towardNorth(startAt.dir));
  player.compass.copy(towardNorth(startAt.dir));
  view.forward.copy(player.heading);
}
if (!saved) hideEverything(gathering(player.dir, player.heading));
// While developing, `?found` starts with every friend already found, following Bellamy.
if (import.meta.env.DEV && query.has('found')) {
  for (const friend of friends) friend.state = 'hiding';
  findFriends(friends, player, Infinity);
}

// The friends twirl one after another, the first `at` seconds from now and the rest `gap` apart.
function twirlFriends(at, gap) {
  friends.forEach((f, i) => setTimeout(() => drawFriends.models[f.index].twirl(), (at + i * gap) * 1000));
}

// Rounds of hide and seek: how many have started and how much time this one has taken.
const rounds = { count: 0, seconds: 0 };
let resume = false;

// Off to play hide and seek: the friends ring their notes and twirl in the order they dash off,
// while a picture says so for this many seconds.
const SEE_OFF = 4;
function seeOff() {
  Object.assign(rounds, { count: rounds.count + 1, seconds: 0 });
  track('round_started', { round: rounds.count });
  friends.forEach((f, i) => audio.note(f.freq, 0.3 + i * SEND_OFF.gap));
  twirlFriends(0.3, SEND_OFF.gap);
  hud.toast(SAY.seek(friends), SEE_OFF);
}

// On a phone or tablet, a button in the corner takes the whole screen where the browser lets it,
// hiding the browser's bars, and keeps a phone sideways, then gives it back. iPhones don't let it,
// and opened from the home screen, the game has the whole screen already.
const openedAsApp = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
const offerFullScreen = () => hud.showFullScreen(touchFirst() && !openedAsApp && document.fullscreenEnabled, Boolean(document.fullscreenElement));
offerFullScreen();
document.addEventListener('fullscreenchange', offerFullScreen);

function toggleFullScreen() {
  if (document.fullscreenElement) return document.exitFullscreen().catch(() => {});
  tally.count('fullscreen');
  const phone = matchMedia('(max-width: 600px), (max-height: 600px)').matches;
  document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    .then(() => phone && screen.orientation.lock('landscape'))
    .catch(() => {});
}

// A phone that won't turn sideways plays upright, until full screen turns it where the browser can.
function playAnyway() {
  document.body.classList.add('upright');
  start();
}

function start(automatic = false) {
  if (!game.ready || game.started || !document.getElementById('recovery').hidden) return;
  game.started = true;
  track(resume ? 'game_resumed' : 'game_started', { upright: document.body.classList.contains('upright'), load_seconds: Math.round(readyAt / 1000) });
  away = false;
  if (automatic) {
    // Browsers can require a fresh gesture before playing sound on a reloaded page.
    const gesture = new AbortController();
    const sound = () => {
      audio.start();
      gesture.abort();
    };
    for (const event of ['keydown', 'pointerup']) window.addEventListener(event, sound, { capture: true, signal: gesture.signal });
  } else {
    audio.start();
  }
  hud.hideStart();
  if (resume) {
    hud.showSeek(game.done);
    cue(game.done ? 'seek-btn' : friends.every(found) ? null : 'ring-btn');
    saveAdventure();
    return;
  }
  seeOff();
  saveAdventure();
  setTimeout(() => {
    if (!game.started || resume) return;
    hud.toast(SAY.start, 7);
    cue('ring-btn');
  }, SEE_OFF * 1000);
}

// Once everyone's home and the cheering's over, the friends can dash off and hide somewhere new,
// hats and all, for another round of finding them.
function hideAndSeek() {
  if (!game.done || game.won) return;
  hud.showSeek(false);
  goToBells(false);
  Object.assign(game, { done: false, boost: 0, answer: 0 });
  Object.assign(song, { beat: 0, part: 'waiting' });
  echo = { notes: [], wait: 0 };
  hideEverything(friends);
  seeOff();
  saveAdventure();
  cue('ring-btn');
}

function ring() {
  if (!game.started || game.won || game.ringCooldown > 0) return;
  game.ringCooldown = 1.2;
  audio.ring();
  bell.ring();
  play.ring(elapsed, player.dir, played);
  tally.count('rings');
  for (const name of games.ring(elapsed, player.dir, played)) tally.count(`rings_answered_${name}`);
  const pealed = world.ring(elapsed, player.dir, played);
  if (pealed) tally.count('houses_rung', pealed);
  ringOut(bell.object.position, WAVE_SPEED, FIND_REACH);
  answerRing();
  if (ride.horse.rider) {
    rain.start(elapsed, bell.object.position);
    audio.rain(RAIN.time);
    tally.count('pegasus_rains');
  }
  callFriends();
}

// Alive things near a ring, all but ones that peal, sing back as its wave reaches them, the nearest
// first and each a note higher. They all hop as it goes by, too.
const ANSWER = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
function answerRing() {
  world.colliders
    .map((c) => ({ c, far: c.at && !c.peal ? c.at.distanceTo(bell.object.position) : Infinity }))
    .filter(({ far }) => far < FIND_REACH)
    .sort((a, b) => a.far - b.far)
    .slice(0, ANSWER.length)
    .forEach(({ c, far }, i) => {
      const { volume, pan } = hearing(c.dir, FIND_REACH * 1.5);
      audio.note(ANSWER[i], far / WAVE_SPEED + i * 0.05, 0.14 * volume, pan);
    });
}

// A ring lying flat at `at`, spreading out `grow` times wider and fading over `life` seconds.
// Every ring is the same shape.
const RING_SHAPE = new THREE.TorusGeometry(1, 0.08, 8, 64);
const ringLook = (color) => new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false });
function addRing(at, { color, grow, life, opacity }) {
  const ring = new THREE.Mesh(RING_SHAPE, ringLook(color));
  standUp(player.dir, view.forward, ring.quaternion).multiply(flat);
  ring.position.copy(at);
  ring.userData = { age: 0, grow, life, opacity };
  scene.add(ring);
  waves.push(ring);
}

// Bell friends hiding ring their bells every so often while they're awake, with it `dark` out.
// Each is heard only this close, louder the closer it is and from its side of the screen.
const CHIME_REACH = 30;
function chime(dark, dt) {
  if (!game.started) return;
  for (const f of chimes(friends, dark, Math.random, dt)) {
    const { volume, pan } = hearing(f.dir, CHIME_REACH);
    audio.note(f.freq, 0, 0.22 * volume, pan);
    drawFriends.models[f.index].ring();
  }
}

// A ring's wave spreads out over the ground and finds any bell friend hiding that it reaches, awake
// or asleep. As far as it goes, it dies away over this many seconds, so a friend just past it
// plainly wasn't reached. If it finds nobody, the nearest one hiding answers with its note, and its
// light shines up for `time` seconds to show the way. With none left hiding, the tower answers
// instead. Either's heard from anywhere, louder the closer it is.
const WAVE_FADE = 0.45;
const TOWER_ANSWER = { reach: 120, least: 0.15 };
const FRIEND_ANSWER = { reach: 120, least: 0.35, time: 15 };
// Where the last ring rang, when, and its wave, till that's gone.
let call = null;
function callFriends() {
  call?.wave.dispose();
  const dir = player.dir.clone();
  call = { dir, at: elapsed, wave: createWave(dir, 0xfff3a0), found: false };
  scene.add(call.wave.object);
  if (!friends.every(found)) return;
  audio.tinkle(Math.max(TOWER_ANSWER.least, hearing(NORTH, TOWER_ANSWER.reach).volume));
  cue(null);
}
function hearCall() {
  if (!call) return;
  const spotted = heardRing(friends, call.dir, elapsed - call.at);
  if (!spotted.length) return;
  call.found = true;
  joinLine(spotted, 0, 'ring');
}
function answerCall() {
  if (friends.every(found)) return;
  const shining = lit() > 0;
  game.answer = FRIEND_ANSWER.time;
  if (!shining) showLight();
  const { volume, pan } = hearing(hideout(beamFriend), FRIEND_ANSWER.reach);
  for (const when of [0, 0.25]) audio.note(beamFriend.freq, when, 0.22 * Math.max(FRIEND_ANSWER.least, volume), pan);
  drawFriends.models[beamFriend.index].ring();
}
function drawCall() {
  if (!call) return;
  const age = elapsed - call.at;
  const fade = Math.max(0, age - FIND_REACH / WAVE_SPEED) / WAVE_FADE;
  if (fade >= 1) {
    if (!call.found) answerCall();
    call.wave.dispose();
    call = null;
    return;
  }
  call.wave.draw(waveReach(age), 1 - fade, 0.9 * (1 - fade));
}

// Bumping into a bell friend hiding finds it too.
function touchFriends() {
  const touched = findFriends(friends, player, TOUCH_REACH);
  if (touched.length) joinLine(touched, 0, 'touch');
}

// Each friend found, by a `ring` or a `touch`, rings its note as it joins the line, the first `at`
// seconds from now.
function joinLine(spotted, at, how) {
  tally.did('friends_found', spotted.length, how);
  if (game.boost > 0 && spotted.includes(beamFriend)) tally.count('friends_found_in_rainbow');
  if (rounds.count === 1 && friends.filter(found).length === spotted.length) tally.count('first_friend_seconds', rounds.seconds);
  spotted.forEach((f, i) => {
    audio.note(f.freq, at + i * 0.25);
    drawFriends.models[f.index].ring();
  });
  const all = friends.every(found);
  hud.toast(all ? SAY.allFound : SAY.found(spotted), all ? 6 : 3);
  if (all) cue(null);
  saveAdventure();
}

/* ---------- simulation ---------- */

function updatePlayer(dt) {
  up.copy(player.dir);
  const { x, y } = touch.push;
  if (x || y) tally.used('stick');
  const { ahead, turn, step: aside } = controller.push;
  const intent = readIntent({
    forward: Math.max(held('KeyW', 'ArrowUp'), y, ahead),
    back: Math.max(held('KeyS', 'ArrowDown'), -y, -ahead),
    left: Math.max(held('KeyA', 'ArrowLeft'), -x, -turn),
    right: Math.max(held('KeyD', 'ArrowRight'), x, turn),
    stepLeft: Math.max(held('KeyQ'), -aside),
    stepRight: Math.max(held('KeyE'), aside),
  });
  // Bellamy holds still while it poses for a photo.
  if (bell.posing) Object.assign(intent, { ahead: 0, strafe: 0, turn: 0 });
  // Turn on the spot, and walk forward or back along the way the bell faces or step sideways.
  player.heading.applyAxisAngle(up, intent.turn * TURN_SPEED * dt);
  right.crossVectors(player.heading, up);
  wish.copy(player.heading).multiplyScalar(intent.ahead).addScaledVector(right, intent.strafe).clampLength(0, 1);
  if (intent.ahead || intent.strafe || intent.turn) clearGoal();
  if (landing?.idle && (goal || wish.lengthSq())) landing = null;
  if (rideAlong(intent)) return;
  if (landing) landOn(landing);
  else if (goal) headForGoal(dt);
  else hopUp();
  if (player.floating) wish.set(0, 0, 0);

  const speed = SPEED * (player.liquid === 'water' ? SWIM : 1);
  const grip = 1 - Math.exp(-GRIP[player.grounded ? (player.liquid === 'ice' ? 'ice' : 'ground') : 'air'] * dt);
  player.vel.lerp(wish.multiplyScalar(speed), grip);

  if (jumpQueued && player.grounded && !bell.posing) {
    player.vy = JUMP;
    player.grounded = false;
    audio.hop();
  }
  jumpQueued = false;
  player.vy -= GRAVITY * dt;
  if (player.floating) {
    const above = player.height - groundAt(player.dir).height;
    player.vy = Math.max(player.vy, -THREE.MathUtils.clamp(above * DESCENT.ease, DESCENT.least, DESCENT.most));
  }
  const was = player.height;
  player.height += player.vy * dt;
  // Coming down, the bell's still over anything it was above at the start of the step, however far
  // it fell in it, so it lands on top instead of being pushed off the side, even when the game runs
  // slowly.
  const high = Math.max(was, player.height);

  // No walls: walking just carries the bell on around the planet.
  travel(player.dir, step.copy(player.vel).multiplyScalar(dt), [player.vel, player.heading, view.forward, player.compass]);
  play.shove(elapsed, playing(), played);
  bumpInto(bumped(world.colliders, player.dir, bell.radius, high));
  pushOut(player.dir, bell.radius, world.colliders, high);
  up.copy(player.dir);
  flatten(player.vel, up);
  for (const v of [player.heading, view.forward, player.compass]) flatten(v, up).normalize();

  // Stand on the ground, on top of something, up on a mound, or float in a pond.
  const ground = groundAt(player.dir);
  const platform = platformUnder(world.platforms, player.dir, high);
  const platformTop = platform ? topAt(platform, player.dir) : -Infinity;
  const top = Math.max(platformTop, moundUnder(world.platforms, player.dir, bell.radius, ground.height));
  const onTop = top > ground.height;
  if (!standOn(onTop ? top : ground.height - (ground.liquid === 'water' ? FLOAT : 0))) return;
  if (onTop && platformTop === top && platform.bouncy) {
    bounce(platform);
    return;
  }
  const liquid = onTop ? null : ground.liquid;
  if (liquid === 'water' && player.liquid !== 'water') audio.splash();
  if (liquid === 'ice' && player.liquid !== 'ice') audio.swish();
  player.liquid = liquid;
  if (liquid === 'water') ripple(dt);
  if (liquid || onTop) return;
  runThroughFlowers(dt);
  world.prints.walk(player, player.dir, player.heading, 1);
}

// Up on the Pegasus's back, Bellamy rides along, and turning turns it round on its back. Jumping,
// or moving forward, back or sideways, once it's settled, hops it off to float straight down,
// falling no faster than `most` and slowing as it nears the ground, at `ease` times its height, to
// `least`.
const DESCENT = { most: 12, least: 2, ease: 1.5 };
// Which way Bellamy's turned round on the Pegasus's back, from facing the way it flies, and the way
// it faced at the end of the last step, to tell how far it's turned since.
const saddle = { yaw: 0, was: new THREE.Vector3() };
function rideAlong(intent) {
  const { horse } = ride;
  if (!horse.rider) return false;
  const moving = jumpQueued || goal || intent.ahead || intent.strafe;
  jumpQueued = false;
  clearGoal();
  if (moving && ride.hopOff()) {
    player.vel.set(0, 0, 0);
    Object.assign(player, { vy: JUMP * 0.4, grounded: false, floating: true });
    audio.hop();
    return false;
  }
  // Turned by keys, the stick or dragging since the last step.
  saddle.yaw += Math.atan2(tmp.crossVectors(saddle.was, player.heading).dot(player.dir), saddle.was.dot(player.heading));
  travel(player.dir, step.subVectors(horse.dir, player.dir).multiplyScalar(PLANET_RADIUS), [view.forward, player.compass]);
  player.dir.copy(horse.dir);
  player.heading.copy(horse.heading).applyAxisAngle(player.dir, saddle.yaw);
  saddle.was.copy(player.heading);
  for (const v of [view.forward, player.compass]) flatten(v, player.dir).normalize();
  Object.assign(player, { height: horse.height + BACK, vy: 0, grounded: true, liquid: null });
  player.vel.set(0, 0, 0);
  return true;
}

// The bell, as things to play with see it.
const playing = () => ({ ...player, radius: bell.radius });

// Splashes, fluff, leaves, snowmen and hats from playing about, and everything that happens in
// the games, each with what happens next, such as a sound, maybe a burst of bits, and, for
// splashes, a ring spreading across the water.
const PLAYED = {
  splash: { bits: SPLASH, then: () => audio.splash(), ring: 6 },
  paddle: { bits: PADDLE, then: () => audio.paddle(), ring: 3 },
  fluff: { bits: FLUFF, then: () => audio.fluff() },
  leaves: { bits: LEAVES, then: () => audio.rustle() },
  snowman: { bits: SNOW, then: () => (audio.pickup(), bell.twirl()) },
  hat: { bits: SPARKLE, then: (kind) => (audio.pickup(), dressUp(kind), bell.twirl()) },
  // The rabbit's countdown, and the rabbit winning the race.
  ready: { then: () => audio.note(880, 0, 0.16) },
  go: { bits: SPARKLE, then: () => audio.note(1318.5, 0, 0.24) },
  finish: { bits: CONFETTI, then: (_, dir) => {
    const { volume, pan } = hearing(dir, CALL_REACH);
    audio.finishCheer(volume, pan);
  } },
  // A mole peeking out, and bonked on the head, bouncing the bell back up.
  peek: { then: (_, dir) => critterSays('mole', 'hi', dir) },
  bonk: { bits: SPARKLE, then: (_, dir) => (audio.boop(1, false), critterSays('mole', 'giggle', dir), hop(0.5)) },
  // A turtle stretching out its neck, and gobbling a berry.
  snap: { then: () => audio.boing() },
  gulp: { bits: SPARKLE, then: () => audio.gulp() },
  // Dominoes, or skittles, falling one after the next, and standing back up to a tune.
  clack: { then: (step) => audio.knock(step) },
  standup: { then: (step) => audio.flower(FLOWER_TUNE[step % FLOWER_TUNE.length]) },
  // The chain-reaction machine, from its button to its big bell.
  press: { then: () => audio.boop(1, false) },
  tip: { then: () => audio.knock(0) },
  fling: { then: () => audio.hop(1) },
  drum: { then: () => audio.boing() },
  ding: { bits: CONFETTI, then: () => (audio.note(261.63, 0, 0.4), audio.fanfare()) },
  // Penguins at the playground, off down the slide and out across the ice.
  whee: { then: (_, dir) => critterSays('penguin', 'giggle', dir) },
  swoosh: { bits: SNOW, then: (_, dir) => audio.swish(hearing(dir, CALL_REACH).volume) },
  // Walking under a stream of the rainbow waterfall: Bellamy turns its colour with a splash and a
  // chime.
  rainbow: { then: ({ color, name, freq }, dir) => {
    painted = name;
    paintColor = color;
    bell.paint(color);
    bell.ring();
    audio.rainbowChime(freq);
    bits.burst(bell.object.position, dir, { ...SPLASH, colors: [color, color, 0xffffff] });
  } },
  // Wading into the sparkling pool beside the falls: the colour washes off in a twirl of bubbles.
  wash: { bits: SUDS, ring: 3, then: () => {
    painted = null;
    paintColor = null;
    bell.paint();
    bell.twirl();
    audio.waterfallWash();
  } },
  // Apples or acorns tumbling out of a tree, an acorn kicked, and apples hopping into the basket,
  // each a note higher.
  thud: { then: () => audio.knock(0) },
  kick: { then: () => audio.knock(0) },
  plop: { then: (freq) => audio.note(freq, 0, 0.25) },
  // The bowling pumpkin pushed off down the lane, or bouncing home.
  roll: { then: () => audio.boop(2.5, false) },
  // A bubble popped, with a ding.
  pop: { bits: SUDS, then: (freq) => audio.note(freq, 0, 0.15) },
  // A giant bell stepping stone rung by hopping onto it, or a bell house ringing.
  chime: { bits: SPARKLE, then: (freq) => audio.note(freq, 0, 0.3) },
  // Something all done: a basket full of apples, every skittle down, a whole scale played, or the
  // rabbit beaten round the track.
  cheer: { bits: CONFETTI, then: () => audio.fanfare() },
  // A landmark answering a ring with a tune, or, for the village fountain, a leap and a splash, or,
  // for the old oak, cross at being woken, a grumble and a rustle as it shakes itself.
  answer: { bits: SPARKLE, then: (tune) => playTune(tune) },
  spurt: { bits: SPLASH, then: (tune) => (audio.splash(0.6), playTune(tune)) },
  grumble: { then: (_, dir) => (critterSays('oak', 'chatter', dir), audio.rustle()) },
};
// A tune's `notes`, one after another, `gap` seconds apart, resting at each 0, and `gain` loud.
const playTune = ({ notes, gap, gain }) => notes.forEach((freq, i) => freq && audio.note(freq, i * gap, gain));
// Bellamy puts on the hat it's found and hands the one it had to the first friend in line, who
// hands theirs to the next, and so on down the line.
function dressUp(kind) {
  const line = friends.filter((f) => f.state === 'following').sort((a, b) => a.place - b.place);
  throwAway(passDown([bell, ...line.map((f) => drawFriends.models[f.index])], hat(kind)));
  saveAdventure();
}
const throwAway = (old) => old?.traverse((part) => part.geometry?.dispose());
const above = new THREE.Vector3();
function played(what, at, kind) {
  const { bits: style, then, ring: grow } = PLAYED[what];
  then(kind, above.copy(at).normalize());
  if (style) bits.burst(at, above, style);
  if (grow) addRing(at, { color: 0xeafaff, grow, life: 1, opacity: 0.8 });
  tally.played(what, above, kind);
}

// Bumping into something alive boops it, though not again straight away.
function bumpInto(thing) {
  if (!thing?.at || elapsed - thing.booped < 1) return;
  thing.booped = elapsed;
  tally.count('boops_bump');
  boop(thing.at);
  audio.boop(thing.r, thing.giggle);
}

// Running through flowers plays a tune, a note for each flower, and sets them bobbing.
const flowerTune = { step: 0, wait: 0 };
function runThroughFlowers(dt) {
  flowerTune.wait -= dt;
  if (flowerTune.wait > 0 || player.vel.lengthSq() < 4) return;
  const flower = world.touchFlower(player.dir, 0.9, elapsed, 2);
  if (!flower) return;
  flowerTune.wait = 0.14;
  tally.did('flowers');
  boop(flower);
  audio.flower(FLOWER_TUNE[flowerTune.step++ % FLOWER_TUNE.length]);
}

// Up off a mushroom, squashing it, high into the air with a twirl, and on toward wherever the bell
// was going, or, with no one steering, back down on top of it to bounce again.
function bounce(mushroom) {
  tally.did('bounces', 1, 'mushroom');
  boop(mushroom.at);
  Object.assign(player, { vy: BOUNCE, grounded: false, liquid: null });
  landing = { thing: mushroom, running: true, idle: true };
  bell.land(0.8);
  bell.twirl();
  audio.boing();
}

// Rings spread out across the water around the bell as it swims.
let rippleWait = 0;
function ripple(dt) {
  rippleWait -= dt * (0.6 + player.vel.length() / SPEED);
  if (rippleWait > 0) return;
  rippleWait = 0.5;
  addRing(pointAt(player.dir, groundAt(player.dir).height + 0.05, tmp), { color: 0xeafaff, grow: 4, life: 1.2, opacity: 0.7 });
}

// Stand the bell on ground `height` high once it comes down to it. Returns whether it's standing.
function standOn(height) {
  const wasGrounded = player.grounded;
  const snapping = wasGrounded && player.vy <= 0 && player.height - height < 0.6;
  if (player.height > height && !snapping) {
    player.grounded = false;
    return false;
  }
  if (!wasGrounded && player.vy < -6) bell.land(Math.min(1, -player.vy / 20));
  Object.assign(player, { height, vy: 0, grounded: true, floating: false });
  return true;
}

function placeBell() {
  pointAt(player.dir, player.height, bell.object.position);
  standUp(player.dir, player.heading, bell.object.quaternion);
}
const lookAtBell = () => view.target.copy(bell.object.position).addScaledVector(player.dir, 1.6);

// Yay, everyone's home! Confetti flies and Bellamy and the friends twirl while the Pegasus wakes up,
// and then it's time to play the bells, or to play hide and seek.
const YAY = 5;
function celebrate() {
  game.won = true;
  clearGoal();
  player.vel.set(0, 0, 0);
  audio.fanfare();
  bell.twirl();
  for (let i = 0; i < 4; i++) setTimeout(() => bits.burst(bell.object.position, player.dir, CONFETTI), i * 900);
  twirlFriends(0.5, 0.2);
  hud.toast(SAY.won, YAY);
  cue(null);
  setTimeout(() => {
    if (!game.won) return;
    game.won = false;
    hud.toast(SAY.play, 4);
    hud.showSeek(true);
    cue('seek-btn');
  }, YAY * 1000);
}

// Friends following the bell go home once it brings every one of them to the tower, each ringing
// its note. Bringing some while others still hide, the bell's told to go and find the rest.
let atTower = false;
function welcomeHome() {
  const arriving = bringHome(friends, player);
  const there = arcBetween(player.dir, NORTH) < TOWER_REACH;
  if (there && !atTower && friends.some((f) => f.state === 'following')) {
    hud.toast(SAY.notYet(friends.filter((f) => !found(f))), 3);
    cue('ring-btn');
  }
  atTower = there;
  if (!arriving.length) return;
  arriving.forEach((f, i) => audio.note(f.freq, 0.5 + i * 0.25));
  hud.toast(SAY.home, 3);
  Object.assign(song, { beat: 0, part: 'round' });
  game.done = true;
  // Round duration is measured from its start on this page.
  track('round_finished', rounds.count ? { round: rounds.count, seconds: Math.round(rounds.seconds) } : undefined);
  saveAdventure();
  celebrate();
}

// How loud something at `dir` is to the bell, fading out `reach` away, and how far to the left (-1)
// or right (1) of the camera it is.
function hearing(dir, reach) {
  right.crossVectors(view.forward, player.dir);
  flatten(tmp.subVectors(dir, player.dir), player.dir).normalize();
  return { volume: Math.max(0, 1 - arcBetween(dir, player.dir) / reach), pan: tmp.dot(right) };
}

const weights = [0, 0, 0, 0];
const WINTER = SEASONS.indexOf('winter');

// Critters calling out to the bell, from wherever they are.
const CALL_REACH = 25;
function critterSays(voice, what, dir) {
  if (!game.started) return;
  const { volume, pan } = hearing(dir, CALL_REACH);
  audio.call(voice, what, volume, pan);
}

// Close enough to find a friend hiding, the ring button bounces.
function nudgeNear() {
  if (!game.started || game.won || game.nudgeCooldown > 0) return;
  if (!friends.some((f) => f.state === 'hiding' && arcBetween(f.dir, player.dir) < FIND_REACH)) return;
  cue('ring-btn');
  game.nudgeCooldown = 3;
}

// Once they're all home, the friends sing the song as a round, over and over, each ringing its own
// notes, and every other voice an octave up. It's heard only near the tower, each friend louder the
// nearer it is and from its side of the screen. The music fades away as the song comes into earshot.
const SONG_REACH = 40;
function sing(dt) {
  const heard = song.part === 'round' ? hearing(NORTH, SONG_REACH).volume : 0;
  // It's hushed a little for a story, too.
  audio.setMusic(Math.max(0, 1 - 2 * heard) * (reader.reading ? 0.4 : 1));
  if (song.part !== 'round') return;
  const from = song.beat;
  song.beat += dt / BEAT;
  for (const note of notesBetween(from, song.beat, ROUND_VOICES)) {
    const friend = friends.find((f) => f.name === note.name);
    const { volume, pan } = hearing(friend.dir, SONG_REACH);
    // Each note goes out one frame late, so it keeps its place within the beat.
    audio.note(friend.freq * roundPitch(note.voice), (note.at - from) * BEAT, 0.18 * volume, pan);
    drawFriends.models[friend.index].ring();
  }
  if (song.beat >= roundBeats(ROUND_VOICES)) hush(ROUND_REST);
}

// How brightly the light shines up over a friend still hiding, from 0 to 1.
const lit = () => Math.min(1, Math.max(game.boost, game.answer));

// The light shines up from the nearest friend still hiding, and stays on it till it's found.
function aimBeam() {
  beamFriend = nearestHiding(friends, player);
}
// Its friend says so, but only when it's a different one than last time, or it's a `treat` from a
// golden bell, so ringing for fun isn't forever answered with where to go.
let spoke = null;
function showLight(treat = false) {
  aimBeam();
  if (!beamFriend || (beamFriend === spoke && !treat)) return;
  spoke = beamFriend;
  hud.toast(SAY.light(beamFriend), 5);
}

// The first time Bellamy comes near a golden floating bell with friends still hiding, a picture says
// what it's for.
const HINT_REACH = 14;
let hinted = false;
function hintGolden() {
  if (hinted || (rounds.count && rounds.seconds < 15) || lit() > 0 || friends.every(found)) return;
  if (!prizes.some((p) => p.gold && !p.gone && arcBetween(p.dir, player.dir) < HINT_REACH)) return;
  hinted = true;
  hud.toast(SAY.golden, 5);
}

const BREEZE = 0.12;
const breeze = new THREE.Vector3();

// The breeze: trees, flowers and grass lean with it, and blossom, leaves or snow ride it.
function updateWind(t, dt) {
  breezeAt(player.dir, breeze);
  flatten(WIND.dir.value.lerp(breeze, 1 - Math.exp(-3 * dt)), player.dir).normalize();
  WIND.strength.value += (BREEZE - WIND.strength.value) * (1 - Math.exp(-4 * dt));
  WIND.time.value += dt * (1.2 + WIND.strength.value * 2);
  petals.update({ t, dt, center: bell.object.position, up: player.dir, wind: WIND.dir.value, strength: WIND.strength.value, season: seasonAt(player.dir) });
}

// Floating bells drift all over Wibblewom, sinking low as Bellamy comes near. Jump up to one, or
// pull one down by its string, and it pops in a burst of its colour, or, for a golden one, a
// light shines up from the nearest friend still hiding, in that friend's colour. Once they're all
// found, a golden one pops like the rest.
function updatePrizes(t, dt) {
  stepPrizes(prizes, world.near, dt, world.hideRng, player);
  drawPrizes(prizes, t);
  if (!game.started || game.won) return;
  hintGolden();
  const prize = catchPrize(prizes, player);
  if (!prize) return;
  if (!prize.gold || friends.every(found)) {
    tally.did('floating_bells', 1, prize.name);
    audio.boop(1, false);
    bits.burst(bell.object.position, player.dir, { ...SPARKLE, colors: [prize.color, prize.color, 0xffffff] });
    return;
  }
  tally.did('golden_bells');
  hinted = true;
  const shining = lit() > 0;
  game.boost = BOOST_TIME;
  audio.pickup();
  bits.burst(bell.object.position, player.dir, CONFETTI);
  if (!shining) showLight(true);
}

// The way to go shines up into the sky: to a friend still hiding, in its own colour, or, once
// they're all found, in gold to the tower to bring them home to. Once they're home, the golden light
// shows the way back whenever Bellamy's out of earshot of the song. It's off while Bellamy rides the
// Pegasus.
const HOME_LIGHT = { from: TOWER_REACH, to: TOWER_REACH + 6 };
const TOWER_LIGHT = { name: 'tower', color: 0xffc21f };
function showWay(t, dt) {
  const all = friends.every(found);
  // Once its friend's found, the light moves on to the next one hiding.
  if (lit() > 0 && (!beamFriend || found(beamFriend))) aimBeam();
  const { from, to } = game.done ? { from: SONG_REACH * 0.75, to: SONG_REACH } : HOME_LIGHT;
  const away = game.started && all && !ride.horse.rider ? THREE.MathUtils.smoothstep(arcBetween(player.dir, NORTH), from, to) : 0;
  wayHome += (away - wayHome) * (1 - Math.exp(-2 * dt));
  const friend = !all && lit() > 0 ? beamFriend : null;
  hud.setChoir(friends, friend);
  const strength = all ? wayHome : friend ? lit() : 0;
  const base = friend ? (friend.state === 'hiding' ? drawFriends.models[friend.index].object.position : pointAt(friend.spot.dir, friend.spot.height, tmp)) : towerFoot;
  beam.update(t, strength, base, camera, friend ?? TOWER_LIGHT);
}

// The Pegasus at the Jingle Tower, asleep till the friends are home, then up and about to give
// Bellamy a ride.
const ride = createRide(world.colliders, world.sites, Math.random);
const RIDE_SAYS = {
  on: () => {
    tally.did('pegasus_rides');
    landing = null;
    saddle.yaw = 0;
    saddle.was.copy(player.heading);
    bell.twirl();
    audio.pickup();
    bits.burst(bell.object.position, player.dir, SPARKLE);
  },
  up: () => audio.swish(),
};
// The pop-up book, to pick up and read whenever Bellamy's in its clearing.
const bookSite = world.sites.find(({ name }) => name === 'popup_book');
const reader = createReader({
  book: world.book, stand: world.stand, camera, audio,
  on(what) {
    if (what === 'turn') tally.did('pages_turned');
    if (what === 'finish') tally.count('books_finished');
    if (what === 'closed') document.body.classList.remove('reading');
  },
});
const nearBook = () => game.started && !game.won && !reader.out && !ride.horse.rider && player.grounded && arcBetween(player.dir, bookSite.dir) < bookSite.r + bell.radius;
function read() {
  clearGoal();
  landing = null;
  keys.clear();
  player.vel.set(0, 0, 0);
  document.body.classList.add('reading');
  tally.did('books_read');
  reader.open();
}
// As Bellamy comes within `far`, the pictures on show get painted, one a frame, so nothing stalls,
// half as sharp as when they're read, which is all that shows from there, and within `near`, the rest do
// too. Just those about to be read are ever painted any sharper. From `gone` away, right round the other
// side of Wibblewom, they're let go.
const PAINT = { sharp: mobile ? 512 : 800, near: 30, far: 60, gone: 110 };
// Pushed all the way, a controller's stick slides a tab this much of its way in a second.
const TAB_SPEED = 0.9;
function updateBook(dt) {
  const away = arcBetween(player.dir, bookSite.dir);
  if (away < PAINT.far) {
    // On its way back to its stand, it's left as it is.
    const painted = reader.out && !reader.reading ? null : world.book.paint({
      shown: PAINT.sharp / 2, rest: away < PAINT.near ? PAINT.sharp / 2 : 0, open: reader.reading ? PAINT.sharp : 0,
    });
    if (painted) renderer.initTexture(painted);
  } else if (away > PAINT.gone) {
    world.book.blank();
  }
  if (reader.reading) reader.pull(controller.push.leftTab * TAB_SPEED * dt, controller.push.rightTab * TAB_SPEED * dt);
  reader.update(dt);
  hud.showRead(nearBook());
}

function updatePegasus(t, dt) {
  const said = ride.update(dt, song.part === 'round', game.started && !game.won ? playing() : null);
  if (said) RIDE_SAYS[said]();
  const { horse } = ride;
  pointAt(horse.dir, horse.height, pegasus.object.position);
  standUp(horse.dir, horse.heading, pegasus.object.quaternion);
  pegasus.animate(t, horse);
}

function updateWaves(dt) {
  for (let i = waves.length - 1; i >= 0; i--) {
    const wave = waves[i];
    const { grow, life, opacity } = wave.userData;
    wave.userData.age += dt;
    const k = wave.userData.age / life;
    wave.scale.set(1 + k * grow, 1 + k * grow, 1);
    wave.material.opacity = Math.max(0, opacity * (1 - k));
    if (k >= 1) {
      scene.remove(wave);
      wave.material.dispose();
      waves.splice(i, 1);
    }
  }
}

// Houses big enough for the camera to end up inside: where they stand, how wide, and how tall.
const HOUSE_HEIGHT = 6;
const bulky = world.colliders.filter((c) => c.r >= 2).map((c) => ({ dir: c.dir, cos: Math.cos(c.r / PLANET_RADIUS), height: c.height ?? HOUSE_HEIGHT }));
const probeDir = new THREE.Vector3();
const back = new THREE.Vector3();

function insideHouse(point) {
  const r = point.length();
  const above = r - PLANET_RADIUS;
  probeDir.copy(point).divideScalar(r);
  return bulky.some((house) => above < house.height && probeDir.dot(house.dir) > house.cos);
}

function updateCamera(dt) {
  up.copy(player.dir);
  // The camera swings back round behind the bell whenever it isn't being dragged, or holding still
  // for Bellamy to pose for a photo, and rises while friends follow the bell, so they don't hide it,
  // and while it rides the Pegasus, to look down over Wibblewom.
  if (game.started && !drag && !bell.posing) {
    turnToward(view.forward, player.heading, up, 1 - Math.exp(-6 * dt));
    const pitch = CAMERA.pitch + (friends.some((f) => f.state === 'following') ? 0.28 : 0) + (ride.horse.rider ? 0.3 : 0);
    view.pitch += (pitch - view.pitch) * (1 - Math.exp(-2 * dt));
  }
  flatten(view.forward, up).normalize();
  // Near something too tall to see the top of, the camera slowly looks further up and backs away
  // to take in all of it as well as the bell, unless the bell's up in the air on the Pegasus or
  // floating down from it.
  const tall = ride.horse.rider || player.floating ? 0 : tallestNear(player.dir, world.sites);
  view.tall += (tall - view.tall) * (1 - Math.exp(-1.5 * dt));
  tmp.copy(bell.object.position).addScaledVector(up, Math.max(1.6, view.tall / 2));
  view.target.lerp(tmp, 1 - Math.exp(-10 * dt));
  const distance = Math.max(view.distance, view.tall * 1.25);
  // Jump in closer, or out past a house, straight away when the camera would be inside a wall,
  // and ease back once it's clear.
  back.copy(view.forward).multiplyScalar(-Math.cos(view.pitch)).addScaledVector(up, Math.sin(view.pitch));
  const room = reach(view.target, back, distance, insideHouse);
  view.reach = room > distance ? room : Math.min(room, THREE.MathUtils.lerp(view.reach, room, 1 - Math.exp(-3 * dt)));
  camera.position.copy(view.target).addScaledVector(back, view.reach);
  // Keep the camera above the ground.
  const floor = groundAt(tmp.copy(camera.position).normalize()).height + 0.8;
  if (camera.position.length() < PLANET_RADIUS + floor) camera.position.setLength(PLANET_RADIUS + floor);
  camera.up.copy(up);
  camera.lookAt(view.target);
  // Big things between here and the middle of the bell open up so it can be seen.
  SEE.at.value.copy(bell.object.position).addScaledVector(up, 1.1);
}

/* ---------- loop ---------- */

const updateFps = import.meta.env.DEV && query.has('fps') ? createFpsCounter() : null;
let last = performance.now();
let elapsed = 0;
// Seconds into Wibblewom's day, counted from sunrise. Play starts at noon, with the sun high up, or,
// while developing, with `?night`, just as it's got dark.
let clock = DAY_LENGTH * (import.meta.env.DEV && query.has('night') ? 0.62 : 0.25);

const SAVE_EVERY = 5000;
let savedAt = 0;
const hatWearers = [bell, ...drawFriends.models];

function adventure(at) {
  return {
    at, clock, friends: saveFriends(friends),
    pose: {
      dir: player.dir.toArray(), heading: player.heading.toArray(), compass: player.compass.toArray(),
      height: player.height, vy: player.vy, vel: player.vel.toArray(), grounded: player.grounded, floating: player.floating, liquid: player.liquid,
      forward: view.forward.toArray(), pitch: view.pitch, reach: view.reach, target: view.target.toArray(),
    },
    hats: hatWearers.map((wearer) => wearer.hatKind), painted, paintColor,
    beat: song.beat, boost: game.boost, horse: ride.save(), saddleYaw: saddle.yaw,
    upright: document.body.classList.contains('upright'),
  };
}

function saveAdventure(now = Date.now()) {
  if (devStart || !game.started) return;
  save.write(adventure(now));
  savedAt = now;
}

function restoreAdventure(state, returnToTower) {
  reader.close();
  const pose = (!returnToTower && state.pose) || {};
  const position = savedVector(pose.dir)?.normalize();
  const dir = position?.lengthSq() ? position : SPAWN.dir;
  const height = Number.isFinite(pose.height) ? pose.height : groundAt(dir).height;
  const safe = resumePosition(dir, height, world, bell.radius, SPAWN.dir, FLOAT);
  const relocated = returnToTower || safe.dir !== dir || safe.height !== height;
  const transport = new THREE.Quaternion().setFromUnitVectors(dir, safe.dir);
  function facing(values, fallback) {
    const v = savedVector(values)?.applyQuaternion(transport);
    return v && flatten(v, safe.dir).lengthSq() > 1e-8 ? v.normalize() : fallback;
  }
  player.dir.copy(safe.dir);
  player.heading.copy(facing(pose.heading, towardNorth(player.dir)));
  player.compass.copy(facing(pose.compass, player.heading));
  player.vel.copy((relocated ? null : savedVector(pose.vel)) ?? new THREE.Vector3());
  Object.assign(player, {
    height: safe.height, vy: !relocated && Number.isFinite(pose.vy) ? pose.vy : 0,
    grounded: safe.height === safe.floor.height || (!relocated && pose.grounded === true),
    liquid: safe.height === safe.floor.height ? safe.floor.liquid : (!relocated && ['water', 'ice'].includes(pose.liquid) ? pose.liquid : null),
    floating: !relocated && pose.floating === true,
  });
  view.forward.copy(facing(pose.forward, player.heading));
  view.pitch = Number.isFinite(pose.pitch) ? pose.pitch : CAMERA.pitch;
  view.reach = Number.isFinite(pose.reach) ? pose.reach : CAMERA.distance;
  clearGoal();
  goToBells(false);
  landing = null;
  call?.wave.dispose();
  call = null;
  jumpQueued = false;
  keys.clear();
  friends = resumeFriends(state.friends, world, player, returnToTower);
  drawFriends.clearTrail();
  game.done = friends.every((friend) => friend.state === 'home');
  game.won = false;
  game.boost = !returnToTower && Number.isFinite(state.boost) ? state.boost : 0;
  game.answer = 0;
  beamFriend = null;
  Object.assign(song, { part: game.done ? 'round' : 'waiting', beat: Number.isFinite(state.beat) ? state.beat : 0 });
  echo = { notes: [], wait: 0 };
  ride.restore(relocated ? null : state.horse);
  saddle.yaw = Number.isFinite(state.saddleYaw) ? state.saddleYaw : 0;
  saddle.was.copy(player.heading);
  atTower = arcBetween(player.dir, NORTH) < TOWER_REACH;
  if (Number.isFinite(state.clock)) clock = state.clock;
  hatWearers.forEach((wearer, i) => {
    const kind = state.hats?.[i] ?? null;
    if (wearer.hatKind !== kind) throwAway(wearer.wear(hat(kind)));
  });
  painted = typeof state.painted === 'string' ? state.painted : null;
  paintColor = Number.isFinite(state.paintColor) ? state.paintColor : null;
  bell.paint(paintColor ?? undefined);
  document.body.classList.toggle('upright', state.upright === true);
  placeBell();
  lookAtBell();
  const target = !relocated && savedVector(pose.target);
  if (target) view.target.copy(target);
  resume = true;
  if (returnToTower) hud.showContinue(friends.filter(found).length);
}

// A page can be hidden and shown again without reloading, especially when opened from the home screen.
let hiddenAt = null;
export function checkpoint() {
  saveAdventure(hiddenAt ?? Date.now());
  report();
}

function putAway() {
  if (hiddenAt !== null) return;
  hiddenAt = Date.now();
  checkpoint();
  away = true;
  audio.follow();
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) return putAway();
  const since = hiddenAt;
  hiddenAt = null;
  last = performance.now();
  if (game.started && !devStart && since !== null && longBreak(since)) {
    game.started = false;
    restoreAdventure(adventure(since), true);
  } else {
    away = false;
    audio.follow();
  }
});
window.addEventListener('pagehide', putAway);

const previewReturn = import.meta.env.DEV && query.has('return');
const backToTower = saved && (previewReturn || longBreak(saved.at));
if (saved) restoreAdventure(saved, backToTower);
else {
  placeBell();
  lookAtBell();
}

// A frame that goes wrong is left behind and play goes on, but this many in a row stop the game.
const STUMBLES = 30;
let stumbles = 0;
let stumbled = false;
const loop = openLoop((now, draws) => {
  if (stumbles >= STUMBLES || renderer.getContext().isContextLost()) {
    // There's only the card to reload with, for a controller too.
    controller.poll(now);
    return controller.connected ? 0 : Infinity;
  }
  if (!draws) return;
  try {
    frame(now);
    stumbles = 0;
  } catch (error) {
    if (!stumbled) track('game_error', { problem: String(error).slice(0, 200) });
    stumbled = true;
    if (++stumbles >= STUMBLES) throw error;
    console.error(error);
  }
}, { full: () => fullRate.checked, limit: () => slowBehind.checked });
window.addEventListener('gamepadconnected', loop.wake);

function frame(now) {
  const seconds = (now - last) / 1000;
  const dt = THREE.MathUtils.clamp(seconds, 0, 0.05);
  last = now;
  controller.poll(now);
  elapsed += dt;
  clock += dt;
  const sun = sunAt(clock);
  game.ringCooldown = Math.max(0, game.ringCooldown - dt);
  game.nudgeCooldown = Math.max(0, game.nudgeCooldown - dt);
  game.boost = Math.max(0, game.boost - dt);
  game.answer = Math.max(0, game.answer - dt);

  updatePegasus(elapsed, dt);
  if (game.started) {
    if (rounds.count && !game.done) rounds.seconds += dt;
    tally.tick(seconds, {
      dir: player.dir, riding: Boolean(ride.horse.rider), muted: audio.volume === 0, upright: innerHeight > innerWidth, painted,
    });
  }
  if (game.started && !game.won) {
    if (!reader.reading) updatePlayer(dt);
    touchFriends();
    hearCall();
    welcomeHome();
  } else if (!game.started) {
    view.forward.applyAxisAngle(player.dir, dt * 0.08);
  }
  placeBell();
  bell.animate({
    t: elapsed,
    dt,
    speed: player.vel.length(),
    grounded: player.grounded,
    vy: player.vy,
    swimming: player.grounded && player.liquid === 'water',
    sliding: player.grounded && player.liquid === 'ice',
  });
  if (shot > 0 && (shot -= dt) <= 0) album.snap();

  const dark = darkness(sun.height);
  world.update(elapsed, dt, player, dark, critterSays);
  if (game.started) {
    play.update(elapsed, dt, playing(), played);
    games.update(elapsed, dt, playing(), played);
  }
  audio.ambience({ dark, cold: seasonWeights(player.dir, weights)[WINTER], t: elapsed });
  ALIVE.time.value = elapsed;
  LAMPS.dark.value = dark;
  ALIVE.bell.value.copy(bell.object.position);
  drawFriends.draw(friends, game.started ? player : null, elapsed, dt, dark);
  chime(dark, dt);
  inviteToPlay(dt);
  nudgeNear();
  sing(dt);
  singBack(dt);
  updatePrizes(elapsed, dt);
  showWay(elapsed, dt);
  updateWind(elapsed, dt);
  bits.update(dt);
  rain.update(elapsed, dt);
  updateWaves(dt);
  drawCall();
  updateCamera(dt);
  updateBook(dt);
  atmosphere.update({ camera, focus: bell.object.position, up: player.dir, north: player.compass, sunAngle: sun.angle, sunHeight: sun.height, t: elapsed, dt });
  if (!covered || album.waiting) {
    world.cull(camera, atmosphere.light, [games.cull, play.cull, drawFriends.cull, cullPegasus, cullBell]);
    // The pop-up book's drawn over the world while it's being read.
    picture.draw(reader.out ? [[scene, camera], [reader.scene, reader.camera]] : [[scene, camera]]);
    album.drawn();
  }
  if (game.started && !devStart && Date.now() - savedAt >= SAVE_EVERY) saveAdventure();
  updateFps?.(now);
  mapLabel?.here(`Bellamy: ${onMap(player.dir).join(', ')}`);
}

// Play starts once every picture on the card is ready to show and everything Wibblewom draws, even
// what only turns up later on, is ready to draw, so nothing shows up empty and play never stops to
// get something ready. The first frame, drawn behind the card, readies the rest. The ring and
// wave kept here keep them ready to draw, however long it's been since the last one faded away.
const later = new THREE.Group().add(marker, new THREE.Mesh(RING_SHAPE, ringLook(0xffffff)), createWave(NORTH, 0xffffff).object);
castShadows(scene);
scene.add(later);
letShapesGo(scene, [
  bell.object, world.book.object, ...world.boopables, ...drawFriends.models.map(({ object }) => object),
  ...(mapLabel ? mapped.flatMap(({ meshes }) => meshes) : []),
]);
renderer.setRenderTarget(picture.target);
const compiled = Promise.all([renderer.compileAsync(scene, camera), renderer.compileAsync(world.book.object, reader.camera, reader.scene)]);
renderer.setRenderTarget(null);
scene.remove(later);
await Promise.all([portraitsShown, document.fonts.ready, compiled]);
const readyAt = performance.now();
game.ready = true;
if (saved && !backToTower) start(true);
last = readyAt;
frame(readyAt);
loop.wake();
