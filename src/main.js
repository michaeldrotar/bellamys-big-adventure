import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import './style.css';
import { createAtmosphere } from './atmosphere.js';
import { createAudio } from './audio.js';
import { createBell } from './bell.js';
import { CONFETTI, FLUFF, LEAVES, PADDLE, SNOW, SPARKLE, SPLASH, createBits } from './bits.js';
import { reach } from './camera.js';
import { FLOAT, WAKE_REACH, bringHome, createFriendModels, hideFriends, nearestSleeper, wakeFriends } from './choir.js';
import { readIntent } from './controls.js';
import { darkness, sunAt } from './daylight.js';
import { hat, passDown } from './hats.js';
import { DOORSTEP, createInterior, doorAhead, furnitureAt, outsideRoom, stayInRoom } from './homes.js';
import { createHud } from './hud.js';
import { ringHint, settle } from './hunt.js';
import { ALIVE, SEE, WIND, boop, glow } from './materials.js';
import { createRng } from './noise.js';
import { createBeam } from './pegasus.js';
import { createPetals } from './petals.js';
import { findWay, hoppable, thingAhead } from './pathing.js';
import { bumped, platformUnder, pushOut } from './physics.js';
import { createPlay } from './play.js';
import { drawPortraits } from './portraits.js';
import { BOOST_TIME, catchPrize, createPrizeModels, spawnPrizes, stepPrizes } from './prizes.js';
import { SEASONS, seasonAt, seasonWeights } from './seasons.js';
import { BEAT, notesBetween, roundBeats } from './song.js';
import { NORTH, PLANET_RADIUS, arcBetween, flatten, pointAt, standUp, stepFrom, travel, turnToward } from './sphere.js';
import { groundAt, groundHit } from './terrain.js';
import { createTouchControls } from './touch.js';
import { breezeAt } from './wind.js';
import { SAY } from './words.js';
import { SPAWN, buildWorld } from './world.js';

const SPEED = 10;
const JUMP = 10.5;
const GRAVITY = 26;
const TURN_SPEED = 2.6;
// A mushroom bounces the bell up this fast.
const BOUNCE = 17;
// Swimming, the bell goes this much slower.
const SWIM = 0.75;
// How quickly the bell gets going and slows down on the ground, in the air and on ice.
const GRIP = { ground: 14, air: 5, ice: 1.1 };
// How far away a bell friend can be heard snoring.
const SNORE_REACH = 16;
// Once they're all home, the friends sing their song as a round in this many voices.
const ROUND_VOICES = 4;
// A little ringer's own tune is sung back to them this long after they stop playing.
const ECHO_WAIT = 1.5;
const ECHO_NOTES = 16;
// A press that barely moves and lets go quickly is a tap, not a drag.
const TAP_SLOP = 12;
const TAP_TIME = 0.4;

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 2000);

// Render in HDR so bright things (lamps, windows, rainbows) can bloom, then tone map at the end.
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
composer.setPixelRatio(renderer.getPixelRatio());
composer.setSize(window.innerWidth, window.innerHeight);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.35, 0.5, 1);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const world = buildWorld();
scene.add(world.root);
const atmosphere = createAtmosphere(scene, bloom);
const bell = createBell();
scene.add(bell.object);
const audio = createAudio();
const hud = createHud();
// How loud it is, kept for next time.
const VOLUME_KEY = 'bellamys-big-adventure:volume';
function heard(volume) {
  hud.setVolume(volume);
  try {
    localStorage.setItem(VOLUME_KEY, String(volume));
  } catch {
    // Nowhere to keep it, so it's only for now.
  }
}
const savedVolume = (() => {
  try {
    return localStorage.getItem(VOLUME_KEY);
  } catch {
    return null;
  }
})();
heard(savedVolume === null ? audio.volume : audio.setVolume(Number(savedVolume)));
const bits = createBits(scene);
const play = createPlay(world, createRng(5));
const petals = createPetals(world.root);
const interior = createInterior();
hud.showPortraits(drawPortraits());
const drawPrizes = createPrizeModels(world);
const prizes = spawnPrizes(world.colliders, world.hideRng);
// Bellamy's bell friends, and the floating bells' prize: a rainbow over a sleeping one.
const drawFriends = createFriendModels(world);
const beam = createBeam();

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
};
const CAMERA = { pitch: 0.36, distance: 11 };
const view = { forward: player.heading.clone(), ...CAMERA, reach: CAMERA.distance, target: new THREE.Vector3() };
const game = {
  started: false, won: false,
  ringCooldown: 0, nudgeCooldown: 0, tracking: null, compass: 0,
  // The home the bell is inside, if any, and a fade between outside and in.
  home: null, fade: 0,
  // Seconds left of a floating bell's rainbow.
  boost: 0,
  // Whether every friend has been brought home.
  done: false,
};
// Where the bell stands in a home's room: x and z across the floor.
const indoors = new THREE.Vector3();
const waves = [];
let friends = [];
// The sleeping friend the rainbow shines up from.
let beamFriend = null;
// The friends' song: looping while they gather, then sung as a round once they're all home, and
// then done, so little ringers can play the bells themselves.
const song = { beat: 0, part: 'loop' };
// The tune a little ringer has just played on the bells, waiting to be sung back.
let echo = { notes: [], wait: 0 };
// Where a tap sent the bell, marked on the ground, while it heads there on its own.
let goal = null;
const marker = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.1, 8, 32), glow(0xfff3a0, { intensity: 1.6 }));

const tmp = new THREE.Vector3();
const up = new THREE.Vector3();
const right = new THREE.Vector3();
const wish = new THREE.Vector3();
const step = new THREE.Vector3();
const facing = new THREE.Quaternion();
const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);

const pegasusTarget = () => world.targets.at(-1);

// Where the Jingle Tower stands, for bringing friends home.
const TOWER = { kind: 'tower', dir: NORTH };

// What a ring listens for: the nearest friend still asleep, or else the tower.
function listeningFor() {
  const sleeper = nearestSleeper(friends, player);
  return sleeper ? { kind: 'friend', dir: sleeper.dir } : TOWER;
}

// Little ringers can't read yet, so a bouncing button shows them what to press next.
const cue = (id) => hud.nudge(id);

// Which way is up for the bell right now.
const currentUp = (out) => (game.home ? out.set(0, 1, 0) : out.copy(player.dir));

/* ---------- input ---------- */

const keys = new Set();
let jumpQueued = false;
const held = (...codes) => codes.some((code) => keys.has(code));

window.addEventListener('keydown', (event) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  if (!game.started) {
    if (event.code === 'Enter' || event.code === 'Space') start();
    return;
  }
  keys.add(event.code);
  if (event.repeat) return;
  if (event.code === 'Space') jumpQueued = true;
  if (event.code === 'Enter' && game.won) playAgain();
  if (event.code === 'KeyR') ring();
  if (event.code === 'KeyM') heard(audio.toggleMute());
  // Number keys play the bell friends at home, from the big low one up.
  const key = /^Digit([1-7])$/.exec(event.code);
  if (key) playFriend(friends[key[1] - 1]);
});
window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());
const touch = createTouchControls({ onJump: () => (jumpQueued = true) });

// One finger (or the mouse) drags the view around, and a tap says where to go.
let drag = null;
canvas.addEventListener('pointerdown', (event) => {
  if (drag) return;
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: 0, at: event.timeStamp };
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', (event) => {
  if (event.pointerId !== drag?.id) return;
  view.forward.applyAxisAngle(currentUp(tmp), -(event.clientX - drag.x) * 0.006);
  view.pitch = THREE.MathUtils.clamp(view.pitch + (event.clientY - drag.y) * 0.004, 0.05, 1.25);
  drag.moved += Math.hypot(event.clientX - drag.x, event.clientY - drag.y);
  Object.assign(drag, { x: event.clientX, y: event.clientY });
});
const endDrag = (event) => {
  if (event.pointerId !== drag?.id) return;
  if (event.type === 'pointerup' && drag.moved < TAP_SLOP && event.timeStamp - drag.at < TAP_TIME * 1000) tap(event);
  drag = null;
};
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('wheel', (event) => {
  view.distance = THREE.MathUtils.clamp(view.distance + event.deltaY * 0.01, 6, 24);
}, { passive: true });

hud.onButton('start-btn', () => start());
hud.onButton('ring-btn', () => ring());
hud.onButton('mute-btn', () => heard(audio.toggleMute()));
hud.onVolume((volume) => heard(audio.setVolume(volume)));
hud.onButton('again-btn', () => playAgain());
hud.onButton('restart-btn', () => playAgain());
hud.onButton('keep-btn', () => keepPlaying());

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

/* ---------- actions ---------- */

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

// Tap the ground to head there on its own, until a key or the thumbstick takes over. Tap
// something alive, or a critter, to boop it and head over to it.
function tap({ clientX, clientY }) {
  if (!game.started || game.won) return;
  pointer.set((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  if (tapFriend()) return;
  const { ray } = raycaster;
  let point;
  if (game.home) {
    point = ray.intersectPlane(floor, new THREE.Vector3());
  } else {
    const ground = groundHit(ray.origin, ray.direction);
    const dir = tapThing(ground ? ray.origin.distanceTo(pointAt(ground, groundAt(ground).height, tmp)) : Infinity) ?? ground;
    point = dir && pointAt(dir, groundAt(dir).height);
  }
  if (!point) return;
  goal = { point, best: Infinity, stall: 0, side: 1, skip: 1, landing: null };
  currentUp(up);
  standUp(up, player.heading, marker.quaternion).multiply(flat);
  marker.position.copy(point).addScaledVector(up, 0.15);
  bell.object.parent.add(marker);
}

// Boop the nearest thing a tap hits, if it's in front of the ground `far` away. Returns where it is.
function tapThing(far) {
  const hit = raycaster.intersectObjects(world.boopables, false).find((h) => h.distance < far + 1);
  if (!hit) return null;
  const { at, voice, giggle } = hit.object.userData.boop(hit.instanceId);
  const dir = at.clone().normalize();
  if (voice) {
    critterSays(voice, 'giggle', dir);
  } else {
    boop(at);
    audio.boop(hit.object.geometry.boundingSphere.radius / 1.5, giggle);
  }
  return dir;
}

// A tap on a bell friend at home plays its note. Returns whether there was one.
function tapFriend() {
  if (game.home) return false;
  const models = friends.filter((f) => f.state === 'home').map((f) => drawFriends.models[f.index].object);
  let hit = raycaster.intersectObjects(models, true)[0]?.object;
  while (hit && !models.includes(hit)) hit = hit.parent;
  if (!hit) return false;
  playFriend(friends.find((f) => drawFriends.models[f.index].object === hit));
  return true;
}

// A bell friend at home rings its note when a little ringer plays it. Once the song's done, the
// tune they play gets sung back to them.
function playFriend(friend) {
  if (!game.started || friend?.state !== 'home') return;
  audio.note(friend.freq);
  drawFriends.models[friend.index].ring();
  if (song.part !== 'done' || echo.notes.length >= ECHO_NOTES) return;
  echo.notes.push({ friend, at: elapsed });
  echo.wait = ECHO_WAIT;
}

function singBack(dt) {
  echo.wait -= dt;
  if (echo.wait > 0 || !echo.notes.length) return;
  const { notes } = echo;
  echo = { notes: [], wait: 0 };
  if (notes.length < 2) return;
  for (const { friend, at } of notes) {
    const when = 0.3 + at - notes[0].at;
    audio.note(friend.freq, when, 0.16);
    setTimeout(() => drawFriends.models[friend.index].ring(), when * 1000);
  }
}

function clearGoal() {
  goal = null;
  marker.removeFromParent();
}

// Heading somewhere on its own, the bell finds its way round tall things, hops onto low ones and
// bounces off mushrooms, and skips along with a little hop now and then.
const NEARBY = Math.cos(8 / PLANET_RADIUS);
const way = new THREE.Vector3();

// Walk to the goal, giving up when it's reached or the bell can't get any closer.
function headForGoal(dt) {
  flatten(tmp.subVectors(goal.point, bell.object.position), up);
  const distance = tmp.length();
  goal.stall += dt;
  if (distance < goal.best - 0.3) Object.assign(goal, { best: distance, stall: 0 });
  if (distance < 0.6 || goal.stall > 3) {
    if (distance < 0.6 && player.grounded) hop(0.6, true);
    clearGoal();
    return;
  }
  marker.scale.setScalar(1 + Math.sin(elapsed * 6) * 0.15);
  tmp.normalize();
  way.copy(tmp);
  if (!game.home) {
    if (goal.landing) {
      landOn(goal.landing);
      return;
    }
    // Whatever's close by that the bell isn't already up on top of.
    const nearby = world.colliders.filter((c) => c.dir.dot(player.dir) > NEARBY && player.height < (c.top ?? Infinity) - 0.3);
    const ahead = player.grounded && thingAhead(nearby, player.dir, tmp, bell.radius, 2.2);
    if (ahead && hoppable(ahead.thing, player.height)) {
      if (ahead.thing.bouncy || ahead.distance < 1.6) {
        hop(1);
        goal.landing = ahead.thing.reach ? ahead.thing : null;
      }
    } else {
      goal.side = findWay(nearby, player.dir, tmp, bell.radius, player.height, goal.side, way) || goal.side;
    }
    goal.skip -= dt;
    if (goal.skip <= 0 && player.grounded && !player.liquid && distance > 3) {
      hop(0.45);
      goal.skip = 1.2 + Math.random() * 1.6;
    }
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

// In the air, steer to come down right on top of `thing`.
function landOn(thing) {
  if (player.grounded) {
    goal.landing = null;
    return;
  }
  flatten(way.subVectors(thing.dir, player.dir), player.dir);
  const across = way.length() * PLANET_RADIUS;
  // How long until the bell falls back down to the thing's top.
  const time = (player.vy + Math.sqrt(Math.max(0, player.vy ** 2 + 2 * GRAVITY * (player.height - thing.top)))) / GRAVITY;
  way.normalize();
  turnToward(player.heading, way, up, 0.3);
  wish.copy(way).multiplyScalar(Math.min(1.2, across / Math.max(0.1, time) / SPEED));
  player.vel.copy(wish).multiplyScalar(SPEED);
}

// The friends fall asleep somewhere new, and the Pegasus stays away until they're all home.
function hideEverything(bell) {
  friends = hideFriends(world, world.hideRng, [bell.dir]);
  world.targets = [];
  world.pegasus.object.removeFromParent();
  beamFriend = null;
}
hideEverything(SPAWN);

function start() {
  if (game.started) return;
  game.started = true;
  audio.start();
  hud.hideStart();
  hud.toast(SAY.start, 7);
  cue('ring-btn');
}

function playAgain() {
  if (!game.won && !game.done) return;
  hud.hideWin();
  hud.showRestart(false);
  Object.assign(game, { won: false, done: false, boost: 0 });
  Object.assign(song, { beat: 0, part: 'loop' });
  echo = { notes: [], wait: 0 };
  hideEverything(player);
  hud.toast(SAY.again, 4);
  cue('ring-btn');
}

function ring() {
  if (game.home) {
    // Nothing to hear indoors, but a ring is still fun.
    audio.ring();
    bell.ring();
    return;
  }
  if (!game.started || game.won || game.ringCooldown > 0) return;
  game.ringCooldown = 1.2;
  audio.ring();
  bell.ring();
  play.ring(elapsed, player.dir, played);
  callFriends();
  addRing(tmp.copy(bell.object.position).addScaledVector(player.dir, 1), { color: 0xfff3a0, grow: 18, life: 1.6, opacity: 0.9 });
}

// A ring lying flat at `at`, spreading out `grow` times wider and fading over `life` seconds.
function addRing(at, { color, grow, life, opacity }) {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1, 0.08, 8, 64),
    new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }),
  );
  standUp(player.dir, view.forward, ring.quaternion).multiply(flat);
  ring.position.copy(at);
  ring.userData = { age: 0, grow, life, opacity };
  scene.add(ring);
  waves.push(ring);
}

// Listen for where to go next: how warm the bell is, an answer from there, and an arrow pointing
// the way.
function listen() {
  const target = listeningFor();
  const hint = ringHint(arcBetween(player.dir, target.dir));
  hud.toast(SAY.warmth[target.kind][hint.band], 4);
  cue(null);
  if (target.kind === 'friend') audio.snore(hint.volume);
  else audio.tinkle(hint.volume);
  game.tracking = target;
  game.compass = 5;
}

// A ring wakes any bell friend asleep nearby, and the friends already following answer with their
// own notes. With no one to wake, it listens for where to go next.
function callFriends() {
  friends.filter((f) => f.state === 'following').forEach((f, i) => {
    audio.note(f.freq, 0.3 + i * 0.18, 0.12);
    drawFriends.models[f.index].ring();
  });
  const woken = wakeFriends(friends, player);
  if (!woken.length) {
    listen();
    return;
  }
  woken.forEach((f, i) => {
    audio.note(f.freq, 0.4 + i * 0.25);
    drawFriends.models[f.index].ring();
  });
  hud.toast(SAY.woke, 3);
  game.compass = 0;
  cue(null);
}

/* ---------- simulation ---------- */

function updatePlayer(dt) {
  currentUp(up);
  const { x, y } = touch.push;
  const intent = readIntent({
    forward: Math.max(held('KeyW', 'ArrowUp'), y),
    back: Math.max(held('KeyS', 'ArrowDown'), -y),
    left: Math.max(held('KeyA', 'ArrowLeft'), -x),
    right: Math.max(held('KeyD', 'ArrowRight'), x),
    stepLeft: held('KeyQ'),
    stepRight: held('KeyE'),
  });
  // Turn on the spot, and walk forward or back along the way the bell faces or step sideways.
  player.heading.applyAxisAngle(up, intent.turn * TURN_SPEED * dt);
  right.crossVectors(player.heading, up);
  wish.copy(player.heading).multiplyScalar(intent.ahead).addScaledVector(right, intent.strafe).clampLength(0, 1);
  if (intent.ahead || intent.strafe || intent.turn) clearGoal();
  else if (goal) headForGoal(dt);

  const speed = SPEED * (player.liquid === 'water' ? SWIM : 1);
  const grip = 1 - Math.exp(-GRIP[player.grounded ? (player.liquid === 'ice' ? 'ice' : 'ground') : 'air'] * dt);
  player.vel.lerp(wish.multiplyScalar(speed), grip);

  if (jumpQueued && player.grounded) {
    player.vy = JUMP;
    player.grounded = false;
    audio.hop();
  }
  jumpQueued = false;
  player.vy -= GRAVITY * dt;
  player.height += player.vy * dt;
  if (game.home) {
    walkIndoors(dt);
    return;
  }

  // No walls: walking just carries the bell on around the planet.
  travel(player.dir, step.copy(player.vel).multiplyScalar(dt), [player.vel, player.heading, view.forward, player.compass]);
  play.shove(elapsed, playing(), played);
  bumpInto(bumped(world.colliders, player.dir, bell.radius, player.height));
  pushOut(player.dir, bell.radius, world.colliders, player.height);
  up.copy(player.dir);
  flatten(player.vel, up);
  for (const v of [player.heading, view.forward, player.compass]) flatten(v, up).normalize();
  const home = wish.lengthSq() > 0 && doorAhead(world.homes, player.dir, player.heading, bell.radius + 0.4);
  if (home) {
    enterHome(home);
    return;
  }

  // Stand on the ground, on top of something, or float in a pond.
  const ground = groundAt(player.dir);
  const platform = platformUnder(world.platforms, player.dir, player.height);
  const onTop = platform && platform.top > ground.height;
  if (!standOn(onTop ? platform.top : ground.height - (ground.liquid === 'water' ? FLOAT : 0))) return;
  if (onTop && platform.bouncy) {
    bounce(platform);
    return;
  }
  const liquid = onTop ? null : ground.liquid;
  if (liquid === 'water' && player.liquid !== 'water') audio.splash();
  if (liquid === 'ice' && player.liquid !== 'ice') audio.swish();
  player.liquid = liquid;
  if (liquid === 'water') ripple(dt);
  if (!liquid && !onTop) runThroughFlowers(dt);
}

// The bell, as things to play with see it.
const playing = () => ({ ...player, radius: bell.radius });

// Splashes, fluff, leaves, snowmen and hats from playing about, each with a burst of bits, what
// happens next, such as a sound, and, for splashes, a ring spreading across the water.
const PLAYED = {
  splash: { bits: SPLASH, then: () => audio.splash(), ring: 6 },
  paddle: { bits: PADDLE, then: () => audio.splash(0.4), ring: 3 },
  fluff: { bits: FLUFF, then: () => audio.fluff() },
  leaves: { bits: LEAVES, then: () => audio.rustle() },
  snowman: { bits: SNOW, then: () => (audio.pickup(), bell.twirl()) },
  hat: { bits: SPARKLE, then: (kind) => (audio.pickup(), dressUp(kind), bell.twirl()) },
};
// Bellamy puts on the hat it's found and hands the one it had to the first friend in line, who
// hands theirs to the next, and so on down the line.
function dressUp(kind) {
  const line = friends.filter((f) => f.state === 'following').sort((a, b) => a.place - b.place);
  const left = passDown([bell, ...line.map((f) => drawFriends.models[f.index])], hat(kind));
  left?.traverse((part) => part.geometry?.dispose());
}
const above = new THREE.Vector3();
function played(what, at, kind) {
  const { bits: style, then, ring: grow } = PLAYED[what];
  then(kind);
  bits.burst(at, above.copy(at).normalize(), style);
  if (grow) addRing(at, { color: 0xeafaff, grow, life: 1, opacity: 0.8 });
}

// Bumping into something alive boops it, though not again straight away.
function bumpInto(thing) {
  if (!thing?.at || elapsed - thing.booped < 1) return;
  thing.booped = elapsed;
  boop(thing.at);
  audio.boop(thing.r, thing.giggle);
}

// Running through flowers plays a tune, a note for each flower, and sets them bobbing.
const FLOWER_TUNE = [523.25, 587.33, 659.25, 783.99, 880, 783.99, 659.25, 587.33];
const flowerTune = { step: 0, wait: 0 };
function runThroughFlowers(dt) {
  flowerTune.wait -= dt;
  if (flowerTune.wait > 0 || player.vel.lengthSq() < 4) return;
  const flower = world.flowersNear(player.dir, 0.9).find((f) => elapsed - f.touched > 2);
  if (!flower) return;
  flower.touched = elapsed;
  flowerTune.wait = 0.14;
  boop(flower.at);
  audio.flower(FLOWER_TUNE[flowerTune.step++ % FLOWER_TUNE.length]);
}

// Up off a mushroom, squashing it, high into the air with a twirl, and on toward wherever the bell
// was going.
function bounce(mushroom) {
  boop(mushroom.at);
  Object.assign(player, { vy: BOUNCE, grounded: false, liquid: null });
  if (goal) goal.landing = null;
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
  Object.assign(player, { height, vy: 0, grounded: true });
  return true;
}

// Inside a home the floor is flat and the walls are round. The bed is bouncy, and walking back
// out through the door leaves.
function walkIndoors(dt) {
  indoors.addScaledVector(player.vel, dt);
  if (stayInRoom(indoors)) {
    leaveHome();
    return;
  }
  const under = furnitureAt(indoors);
  const falling = player.vy;
  if (!standOn(under?.top ?? 0) || !under?.bouncy || falling > -4) return;
  Object.assign(player, { vy: JUMP * 1.3, grounded: false });
  audio.hop();
}

function enterHome(home) {
  game.home = home;
  indoors.copy(DOORSTEP);
  interior.paint(home.color);
  interior.scene.add(bell.object);
  renderPass.scene = interior.scene;
  player.heading.set(0, 0, -1);
  view.forward.set(0, 0, -1);
  player.vel.set(0, 0, 0);
  Object.assign(player, { height: 0, vy: 0, grounded: true, liquid: null });
  passThroughDoor();
  hud.toast(SAY.homeSweetHome, 3);
  cue(null);
}

// Step back out in front of the door, facing away from the house.
function leaveHome() {
  const home = game.home;
  game.home = null;
  scene.add(bell.object);
  renderPass.scene = scene;
  stepFrom(home.dir, home.door, home.r + bell.radius + 0.6, player.dir);
  flatten(player.heading.copy(home.door), player.dir).normalize();
  view.forward.copy(player.heading);
  player.vel.set(0, 0, 0);
  Object.assign(player, { height: groundAt(player.dir).height, vy: 0, grounded: true });
  passThroughDoor();
  cue('ring-btn');
}

function passThroughDoor() {
  clearGoal();
  game.compass = 0;
  game.fade = 1;
  audio.door();
  placeBell();
  view.target.copy(bell.object.position).addScaledVector(currentUp(up), 1.6);
}

function placeBell() {
  if (game.home) bell.object.position.set(indoors.x, player.height, indoors.z);
  else pointAt(player.dir, player.height, bell.object.position);
  standUp(currentUp(up), player.heading, bell.object.quaternion);
}

function celebrate() {
  game.won = true;
  game.compass = 0;
  clearGoal();
  player.vel.set(0, 0, 0);
  audio.fanfare();
  bits.burst(bell.object.position, player.dir, CONFETTI);
  hud.toast(SAY.won, 3);
  cue(null);
  setTimeout(() => hud.showWin(), 1800);
}

// Carry on once every friend is home, to play the bells.
function keepPlaying() {
  hud.hideWin();
  game.won = false;
  hud.showRestart(true);
  hud.toast(SAY.play, 4);
}

// Friends following the bell go home once it reaches the tower, each ringing its note. Once
// they're all home, the Pegasus flies down to see them.
function welcomeHome() {
  const arriving = bringHome(friends, player);
  if (!arriving.length) return;
  arriving.forEach((f, i) => audio.note(f.freq, 0.5 + i * 0.25));
  hud.toast(SAY.home, 3);
  if (friends.some((f) => f.state !== 'home')) return;
  const pegasus = { kind: 'pegasus', dir: PEGASUS_HOME, height: groundAt(PEGASUS_HOME).height, object: world.pegasus.object };
  world.targets = [pegasus];
  settle(world, pegasus);
  Object.assign(song, { beat: 0, part: 'round' });
  game.done = true;
  celebrate();
}
const PEGASUS_HOME = stepFrom(NORTH, new THREE.Vector3(0, 0, 1), 12);

// Sleeping friends snore now and then, louder the nearer they are and from their side of the
// screen. Close enough to wake one, the ring button bounces.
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
  if (!game.started || game.home) return;
  const { volume, pan } = hearing(dir, CALL_REACH);
  audio.call(voice, what, volume, pan);
}

function snore(dt) {
  if (!game.started || game.won || game.home) return;
  for (const friend of friends) {
    if (friend.state !== 'asleep') continue;
    const distance = arcBetween(friend.dir, player.dir);
    if (distance < WAKE_REACH && game.nudgeCooldown <= 0) {
      cue('ring-btn');
      game.nudgeCooldown = 3;
    }
    friend.snore -= dt;
    if (friend.snore > 0) continue;
    friend.snore = 3.4;
    if (distance > SNORE_REACH) continue;
    const { volume, pan } = hearing(friend.dir, SNORE_REACH);
    audio.snore(volume, pan);
  }
}

// Friends sing the song together as soon as they're awake, each ringing its own notes, so the
// tune fills in as more wake up, with gaps where the ones still asleep would ring. Each is
// louder the nearer it is, and the music hushes while they sing. As a round, every other voice
// sings an octave up.
function sing(dt) {
  const from = song.beat;
  song.beat += dt / BEAT;
  const awake = friends.filter((f) => f.state === 'following' || f.state === 'home');
  audio.setMusic(!awake.length || song.part === 'done');
  if (song.part === 'done') return;
  const round = song.part === 'round';
  for (const note of notesBetween(from, song.beat, round ? ROUND_VOICES : 0)) {
    const friend = awake.find((f) => f.name === note.name);
    if (!friend) continue;
    const loud = game.home ? 0.15 : THREE.MathUtils.clamp(1.2 - arcBetween(player.dir, friend.dir) / 60, 0.2, 1);
    // Each note goes out one frame late, so it keeps its place within the beat.
    audio.note(friend.freq * (note.voice % 2 ? 2 : 1), (note.at - from) * BEAT, (round ? 0.14 : 0.2) * loud);
    drawFriends.models[friend.index].ring();
  }
  if (round && song.beat >= roundBeats(ROUND_VOICES)) song.part = 'done';
}

// The rainbow shines up from the nearest friend still asleep. Returns that friend, if any.
function aimBeam() {
  beamFriend = nearestSleeper(friends, player);
  if (beamFriend) drawFriends.models[beamFriend.index].object.add(beam.object);
  return beamFriend;
}

const BREEZE = 0.12;
const breeze = new THREE.Vector3();

// The breeze: trees, flowers and grass lean with it, and blossom, leaves or snow ride it.
function updateWind(t, dt) {
  breezeAt(player.dir, breeze);
  flatten(WIND.dir.value.lerp(breeze, 1 - Math.exp(-3 * dt)), player.dir).normalize();
  WIND.strength.value += (BREEZE - WIND.strength.value) * (1 - Math.exp(-4 * dt));
  WIND.time.value += dt * (1.2 + WIND.strength.value * 2);
  if (!game.home) {
    petals.update({ t, dt, center: bell.object.position, up: player.dir, wind: WIND.dir.value, strength: WIND.strength.value, season: seasonAt(player.dir) });
  }
}

// Floating bells drift low over Jinglewood. Jump up to one, and a rainbow shines up from the
// nearest friend still asleep.
function updatePrizes(t, dt) {
  stepPrizes(prizes, world.colliders, dt, world.hideRng);
  drawPrizes(prizes, t);
  // Once its friend wakes, the rainbow moves on to the next one asleep.
  if (game.boost > 0 && beamFriend?.state !== 'asleep' && !aimBeam()) game.boost = 0;
  beam.update(t, game.won ? 0 : Math.min(1, game.boost));
  if (game.home || !game.started || game.won) return;
  if (!catchPrize(prizes, player)) return;
  game.boost = BOOST_TIME;
  audio.pickup();
  bits.burst(bell.object.position, player.dir, CONFETTI);
  hud.toast(SAY.prize, 4);
  aimBeam();
}

function updatePegasus(t) {
  const pegasus = world.pegasus.object;
  const spot = pegasusTarget();
  if (!spot) return;
  if (!game.home) {
    right.crossVectors(player.heading, player.dir);
    if (game.won) {
      // Victory lap around the bell.
      const a = t * 1.4;
      pegasus.position.copy(bell.object.position)
        .addScaledVector(player.heading, Math.cos(a) * 4)
        .addScaledVector(right, Math.sin(a) * 4)
        .addScaledVector(player.dir, 1.5);
      tmp.copy(player.heading).multiplyScalar(-Math.sin(a)).addScaledVector(right, Math.cos(a));
      standUp(player.dir, tmp, pegasus.quaternion);
    } else if (arcBetween(player.dir, spot.dir) < 14) {
      // Shyly turn to watch the bell once it gets close.
      standUp(spot.dir, tmp.subVectors(bell.object.position, pegasus.position), facing);
      pegasus.quaternion.slerp(facing, 0.05);
    }
  }
  world.pegasus.animate(t, { excited: game.won });
}

function updateCompass(dt) {
  const showing = game.compass > 0;
  game.compass = Math.max(0, game.compass - dt);
  if (game.compass <= 0) {
    hud.pointCompass(null);
    // Once the arrow fades, ring again to bring it back.
    if (showing) cue('ring-btn');
    return;
  }
  const target = game.tracking;
  right.crossVectors(view.forward, player.dir);
  flatten(tmp.copy(target.dir), player.dir);
  hud.pointCompass(Math.atan2(tmp.dot(right), tmp.dot(view.forward)), target.kind);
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
      wave.geometry.dispose();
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
  currentUp(up);
  // The camera swings back round behind the bell whenever it isn't being dragged, and rises while
  // friends follow the bell, so they don't hide it.
  if (game.started && !drag) {
    turnToward(view.forward, player.heading, up, 1 - Math.exp(-6 * dt));
    const pitch = CAMERA.pitch + (friends.some((f) => f.state === 'following') ? 0.28 : 0);
    view.pitch += (pitch - view.pitch) * (1 - Math.exp(-2 * dt));
  }
  flatten(view.forward, up).normalize();
  tmp.copy(bell.object.position).addScaledVector(up, 1.6);
  view.target.lerp(tmp, 1 - Math.exp(-10 * dt));
  // Jump in closer, or out past a house, straight away when the camera would be inside a wall,
  // and ease back once it's clear.
  back.copy(view.forward).multiplyScalar(-Math.cos(view.pitch)).addScaledVector(up, Math.sin(view.pitch));
  const room = reach(view.target, back, view.distance, game.home ? outsideRoom : insideHouse);
  view.reach = room > view.distance ? room : Math.min(room, THREE.MathUtils.lerp(view.reach, room, 1 - Math.exp(-3 * dt)));
  camera.position.copy(view.target).addScaledVector(back, view.reach);
  if (!game.home) {
    // Keep the camera above the ground.
    const floor = groundAt(tmp.copy(camera.position).normalize()).height + 0.8;
    if (camera.position.length() < PLANET_RADIUS + floor) camera.position.setLength(PLANET_RADIUS + floor);
  }
  camera.up.copy(up);
  camera.lookAt(view.target);
  // Big things between here and the middle of the bell open up so it can be seen.
  SEE.at.value.copy(bell.object.position).addScaledVector(up, 1.1);
}

/* ---------- loop ---------- */

pointAt(player.dir, player.height, bell.object.position);
view.target.copy(bell.object.position).addScaledVector(player.dir, 1.6);
let last = performance.now();
let elapsed = 0;
// Seconds into Jinglewood's day, which starts at sunrise.
let clock = 0;

function frame(now) {
  const dt = THREE.MathUtils.clamp((now - last) / 1000, 0, 0.05);
  last = now;
  elapsed += dt;
  clock += dt;
  const sun = sunAt(clock);
  game.ringCooldown = Math.max(0, game.ringCooldown - dt);
  game.nudgeCooldown = Math.max(0, game.nudgeCooldown - dt);
  game.boost = Math.max(0, game.boost - dt);

  if (game.started && !game.won) {
    updatePlayer(dt);
    if (!game.home) welcomeHome();
  } else if (!game.started) {
    view.forward.applyAxisAngle(player.dir, dt * 0.08);
  }
  placeBell();
  if (game.fade > 0) {
    game.fade = Math.max(0, game.fade - dt * 2.5);
    hud.flash(game.fade * 0.8);
  }
  bell.animate({
    t: elapsed,
    dt,
    speed: player.vel.length(),
    grounded: player.grounded,
    vy: player.vy,
    swimming: player.grounded && player.liquid === 'water',
    sliding: player.grounded && player.liquid === 'ice',
  });

  const dark = darkness(sun.height);
  world.update(elapsed, dt, player, dark, critterSays);
  if (game.started && !game.home) play.update(elapsed, dt, playing(), played);
  audio.ambience({ dark, cold: seasonWeights(player.dir, weights)[WINTER], inside: Boolean(game.home), t: elapsed });
  ALIVE.time.value = elapsed;
  ALIVE.bell.value.copy(bell.object.position);
  drawFriends.draw(friends, game.started && !game.home ? player : null, elapsed, dt);
  hud.setChoir(friends);
  snore(dt);
  sing(dt);
  singBack(dt);
  updatePegasus(elapsed);
  updatePrizes(elapsed, dt);
  updateWind(elapsed, dt);
  bits.update(dt);
  updateWaves(dt);
  updateCompass(dt);
  updateCamera(dt);
  atmosphere.update({ camera, focus: bell.object.position, up: currentUp(up), north: player.compass, sunAngle: sun.angle, sunHeight: sun.height, t: elapsed, dt });
  world.cull(camera.position);
  composer.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
