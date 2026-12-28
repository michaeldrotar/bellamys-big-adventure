import * as THREE from 'three';
import { apple, appleTree, basket } from './apples.js';
import { skyPlanets, sleepyMoon, smileySun } from './atmosphere.js';
import { createBell } from './bell.js';
import { skittle } from './bowling.js';
import { bubble, tub, wand } from './bubbles.js';
import { FIND_REACH, WAVE_SPEED } from './choir.js';
import { layout, pickClearings } from './clearing.js';
import { HOP_RATE, SWARMS, balloon, hopSquash, wingFlap } from './critters.js';
import { modelId } from './dev-links.js';
import { domino } from './dominoes.js';
import { GAMES } from './games.js';
import { HATS } from './hats.js';
import { LANDMARKS, acorn, candyCane, flowerArch, standingStone } from './landmarks.js';
import { button, drum, frame, littleBell, seesaw, spring } from './machine.js';
import { WIND, boop, ringOut } from './materials.js';
import { MOLE_LEAP_TIME, hill, mole, poseMoleLeap } from './moles.js';
import { createRng } from './noise.js';
import { createPeal } from './peal.js';
import { createPegasus } from './pegasus.js';
import { SNOWBALL_CENTER, dandelion, leafPile, snowball, snowman, snowmanPop } from './play.js';
import { goldenBell } from './prizes.js';
import { FALL, PROPS, jingleTower, layerMaterial, model } from './props.js';
import { arch, rabbit, racingHop, racingSquash } from './race.js';
import { NOTES } from './song.js';
import { stone } from './stepping.js';
import { berry, stretchTurtle, turtle } from './turtles.js';
import { SPAWN, planetGround, ponds } from './world.js';
import { groundAt } from './terrain.js';
import MAP from './map.json';

const title = (name) => name[0].toUpperCase() + name.slice(1);
const entry = (name, build, id = modelId(name)) => ({ id, name, build });

function animated(object, ...clips) {
  object.userData.previewClips = clips;
  return object;
}

function propPreview(def) {
  const layers = def.build();
  if (!def.alive && !def.sway && !def.flower) return model(layers, { color: def.palette?.[0] });

  // Use one instance so the game shaders can move it just as they move copies on the planet.
  const object = new THREE.Group();
  const origin = new THREE.Vector3();
  for (const [layer, geometry] of Object.entries(layers)) {
    const mesh = new THREE.InstancedMesh(geometry, layerMaterial(layer, def), 1);
    if (layer === 'tint') mesh.setColorAt(0, new THREE.Color(def.palette?.[0] ?? 0xffffff));
    object.add(mesh);
  }

  const clips = [];
  if (def.alive) {
    clips.push({ name: 'Bob and sway' });
    clips.push({ name: 'Boop', duration: 1.5, start: () => boop(origin) });
  }
  if (def.sway) clips.push({ name: 'Sway in the wind', start() { WIND.strength.value = 0.75; }, end() { WIND.strength.value = 0; } });
  if (def.flower) clips.push({ name: 'Open to a ring', duration: 3.6, start: () => ringOut(origin, WAVE_SPEED, FIND_REACH) });
  return animated(object, ...clips);
}

function bell(color) {
  const character = createBell({ color });
  const pose = (t, dt, options) => {
    character.object.position.y = 0;
    character.animate({ t, dt, speed: 0, grounded: true, vy: 0, ...options });
  };
  pose(0, 0);
  return animated(character.object,
    { name: 'Idle', idle: true, frame: pose },
    { name: 'Walk', frame: (t, dt) => pose(t, dt, { speed: 4 }) },
    { name: 'Hop', duration: 0.84, start: () => character.land(0.4), frame(t, dt) {
      const jump = Math.max(0, 4 * t * (0.8 - t));
      pose(t, dt, { grounded: jump === 0, vy: 3.2 - 8 * t });
      character.object.position.y = jump;
    } },
    { name: 'Ring', duration: 1.2, start: character.ring, frame: pose },
    { name: 'Twirl', duration: 1.2, start: character.twirl, frame: pose },
    { name: 'Swim', frame: (t, dt) => pose(t, dt, { speed: 4, swimming: true }) },
    { name: 'Slide', frame: (t, dt) => pose(t, dt, { speed: 4, sliding: true }) },
    { name: 'Sleep', frame: (t, dt) => pose(t, dt, { asleep: true }) });
}

function swarmModel({ body, wing, palette, hop, flap, swim }, layers = body) {
  const options = { color: palette?.[0] };
  const object = model(layers, options);
  if (wing) {
    const left = model(wing, options);
    const right = model(wing, options);
    right.scale.x = -1;
    object.add(left, right);
    object.rotation.y = Math.PI;
    return animated(object, { name: 'Fly', frame(t) {
      const phase = wingFlap(flap, t, t);
      left.rotation.z = phase;
      right.rotation.z = -phase;
      object.position.y = Math.sin(t * 2.5) * 0.12;
    } });
  }
  if (layers !== body) return animated(object, { name: 'Belly slide', frame(t) { object.rotation.y = Math.sin(t * 2) * 0.18; } });
  if (!hop) return animated(object, { name: 'Hover', frame(t) { object.position.y = Math.sin(t * 2.5) * 0.2; } });

  const bounce = (t, joy = 0) => {
    const lift = Math.abs(Math.sin(t * HOP_RATE));
    const squash = hopSquash(lift);
    object.position.y = lift * hop * (1 + joy);
    object.scale.set(2 - squash, squash, 2 - squash);
    object.rotation.y = joy * t * Math.PI * 2;
  };
  const clips = [
    { name: 'Hop', duration: Math.PI / HOP_RATE, frame: (t) => bounce(t) },
    { name: 'Joyful twirl', duration: 1, frame: (t) => bounce(t, 1) },
  ];
  if (swim === 'water') clips.push({ name: 'Paddle', frame(t) {
    object.position.y = Math.sin(t * 3) * 0.04;
    object.rotation.y = 0;
    object.scale.setScalar(1);
  } });
  return animated(object, ...clips);
}

const swarmName = ({ name, voice }) => voice ? title(voice) : { butterflies: 'Butterfly', fireflies: 'Firefly' }[name];
const penguin = SWARMS.find(({ voice }) => voice === 'penguin');

let clearings;
function clearingModel(name) {
  clearings ??= pickClearings([...GAMES, ...LANDMARKS], createRng(8), SPAWN.dir, MAP.sites);
  const site = clearings.find((clearing) => clearing.name === name);
  const root = new THREE.Group();
  const world = {
    root, colliders: [], platforms: [], perches: [], occluders: [], patches: [], boopables: [],
    peal: createPeal(), prints: { walk() {} },
  };
  const game = site.create(world, site, createRng(6));
  while (world.book?.paint());
  const ground = layout(site);
  const away = site.dir.clone().negate();
  const observer = { dir: away, height: 20, grounded: false, radius: 0.9, vel: new THREE.Vector3() };
  const quiet = () => {};
  let time = 1;
  // Pose the objects that are normally placed on the first game frame.
  game.update(time, 1 / 60, observer, quiet);
  const origin = ground.put(new THREE.Group(), 0, 0);
  origin.updateMatrix();
  root.applyMatrix4(origin.matrix.invert());
  if (game.animated === false) return root;

  const tick = (_t, dt) => {
    time += dt;
    game.update(time, dt, observer, quiet);
    world.peal.update(time);
  };
  const clips = [];
  if (game.ring) clips.push({ name: 'Answer a ring', duration: 6, rebuildOnLoop: true, start() { game.ring(time, game.start, quiet); }, frame: tick });
  const actions = {
    race: { name: 'Run the race', duration: 15 },
    dominoes: { name: 'Tip the dominoes', duration: 24 },
    machine: { name: 'Start the machine', duration: 16 },
    bowling: { name: 'Roll the pumpkin', duration: 10 },
  };
  if (actions[name]) {
    const spot = game.start;
    const from = ground.xz(spot);
    const near = name === 'dominoes' ? ground.dirAt(from.x * 1.06, from.y * 1.06) : spot;
    clips.push({ ...actions[name], rebuildOnLoop: true, frame(t, dt) {
      const trigger = name === 'race' || t < 0.1;
      observer.dir = trigger ? near : away;
      observer.height = trigger ? groundAt(near).height : 20;
      observer.grounded = trigger;
      tick(t, dt);
    } });
  } else if (['bubbles', 'slide', 'turtles', 'waterfall'].includes(name) || !game.ring) {
    clips.push({ name: 'Play scene', duration: 8, frame: tick });
  }
  return animated(root, ...clips);
}

const siteNames = {
  race: 'Bunny racetrack', moles: 'Mole patch', turtles: 'Turtle pond', dominoes: 'Domino spiral',
  machine: 'Bell machine', slide: 'Penguin slide', waterfall: 'Rainbow waterfall', apples: 'Apple grove',
  bowling: 'Pumpkin bowling', bubbles: 'Bubble wand and tub', stepping: 'Singing stepping stones',
  blossom_tree: 'Giant blossom tree', sunflower: 'Giant sunflower', oak: 'Old oak', pine: 'Giant pine',
  fairy_ring: 'Fairy ring', standing_stones: 'Standing stones', candy_canes: 'Candy cane grove',
  flower_arches: 'Flower arches', popup_book: 'Pop-up book', village: 'Bell village', windmill: 'Windmill', lighthouse: 'Lighthouse',
};
const siteEntries = (sites) => sites.map(({ name }) =>
  entry(siteNames[name] ?? title(name.replaceAll('_', ' ')), () => clearingModel(name), `site-${modelId(name)}`));

let planets;
function skyPlanet(index) {
  planets ??= [...skyPlanets().children];
  const planet = planets[index].removeFromParent();
  planet.position.set(0, 0, 0);
  return planet;
}

export const modelGroups = [
  ['Characters', [
    entry('Bellamy', () => bell()),
    ...NOTES.map(({ name, color }) => entry(`Bell friend · ${name}`, () => bell(color), `friend-${modelId(name)}`)),
    ...SWARMS.map((def) => entry(swarmName(def), () => swarmModel(def))),
    entry('Sliding penguin', () => swarmModel(penguin, penguin.belly)),
    entry('Racing bunny', () => {
      const { group, body } = rabbit();
      return animated(group, { name: 'Race', frame(t) {
        const hop = racingHop(t);
        const squash = racingSquash(hop);
        group.position.y = hop;
        body.scale.set(2 - squash, squash, 2 - squash);
      } });
    }),
    entry('Mole', () => {
      const body = mole().translateY(-0.45);
      const turn = new THREE.Group().add(body).translateY(0.45);
      return animated(turn, { name: 'Leap and flip', duration: MOLE_LEAP_TIME, frame(t) {
        const k = t / MOLE_LEAP_TIME;
        turn.position.y = 0.45 + 2.8 * k * (1 - k);
        poseMoleLeap(turn, body, k);
        if (k === 1) {
          turn.rotation.set(0, 0, 0);
          body.scale.setScalar(1);
        }
      } });
    }),
    entry('Turtle', () => {
      const parts = turtle();
      return animated(parts.body, { name: 'Reach for a berry', duration: 0.8, frame: (t) => stretchTurtle(parts, t) });
    }),
    entry('Rainbow pegasus', () => {
      const pegasus = createPegasus();
      pegasus.animate(0, { awake: 1 });
      return animated(pegasus.object,
        { name: 'Idle', idle: true, frame: (t) => pegasus.animate(t, { awake: 1 }) },
        { name: 'Trot', frame: (t) => pegasus.animate(t, { awake: 1, stride: t * 8, pace: 1 }) },
        { name: 'Fly', frame: (t) => pegasus.animate(t, { awake: 1, fly: 1 }) },
        { name: 'Sleep', frame: (t) => pegasus.animate(t, { awake: 0 }) },
        { name: 'Wake up', duration: 1.5, frame: (t) => pegasus.animate(t, { awake: t / 1.5 }) });
    }),
  ]],
  ['Hats and prizes', [
    ...HATS.map(({ kind, build }) => entry(title(kind), () => model(build()))),
    entry('Bell balloon', () => model(balloon(0xff8fb8))),
    entry('Golden bell', goldenBell),
  ]],
  ['Plants and props', [
    ...PROPS.map((def) => entry(title(def.name), () => propPreview(def))),
    entry('Dandelion', () => {
      const { stay, pop, lift } = dandelion();
      return model(stay).add(model(pop).translateY(lift));
    }),
    entry('Leaf pile', () => model(leafPile().pop, { color: FALL[0] })),
    entry('Acorn', acorn),
    entry('Apple', apple),
    entry('Apple tree', appleTree),
    entry('Berry', berry),
    entry('Candy cane', () => model(candyCane(), { color: 0xff5d73 })),
    entry('Flower arch', () => model(flowerArch(), { color: 0xff8fb8 })),
    entry('Standing stone', () => model(standingStone(), { color: 0xc4b5f5 })),
    entry('Snowball', snowball),
    entry('Snowman', () => {
      const top = snowman();
      const object = new THREE.Group().add(snowball().translateY(SNOWBALL_CENTER), top);
      return animated(object, { name: 'Pop up', duration: 0.5, frame: (t) => top.scale.setScalar(snowmanPop(t)) });
    }),
  ]],
  ['Landmarks and sky', [
    entry('Wibblewom', () => new THREE.Group().add(...planetGround(), ponds())),
    entry('Jingle Tower', () => {
      const { object } = jingleTower();
      return animated(object, { name: 'Turn the rainbow', duration: 2 * Math.PI / 0.4, frame: object.userData.animate });
    }),
    ...siteEntries(LANDMARKS),
    entry('Sun', smileySun),
    entry('Moon', sleepyMoon),
    ...['Pink', 'Blue', 'Mint', 'Peach'].map((color, i) => entry(`${color} planet`, () => skyPlanet(i))),
  ]],
  ['Games', [
    ...siteEntries(GAMES),
    entry('Apple basket', basket),
    entry('Bubble tub', tub),
    entry('Bubble wand', wand),
    entry('Soap bubble', bubble),
    entry('Domino', () => domino().stand),
    entry('Mole hill', hill),
    entry('Race arch', arch),
    entry('Singing stepping stone', stone),
    entry('Skittle', () => skittle().stand),
    entry('Machine button', () => button().object),
    entry('Machine spring', spring),
    entry('Machine seesaw', () => seesaw().object),
    entry('Machine drum', drum),
    entry('Hanging bell', () => frame().object),
    entry('Machine bell', littleBell),
  ]],
];
