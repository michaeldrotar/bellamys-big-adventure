import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { layout } from './clearing.js';
import { bunny } from './critters.js';
import { toon } from './materials.js';
import { Kit, model } from './props.js';
import { arcBetween } from './sphere.js';

// A little race track in a spring meadow, with a rabbit in a sweatband waiting at the start. Come
// up to it and it counts down, ding, ding, DING, and it's off round the track: race it! Whoever
// gets all the way round first, on the track or off it, gets a shower of confetti. At the finish the
// rabbit jumps for joy, then trots back to the start, ready to go again. Nobody keeps score.

// How far the middle of the track is from the middle of the meadow, and how wide it is.
const TRACK = 7;
const WIDTH = 2.4;
// How fast the rabbit runs (Bellamy runs at 10), and how near the bell comes for it to get ready.
const SPEED = 7.2;
const READY = 3;
// The rabbit waits just behind the line, and runs on a little past it at the end.
const START = -0.12;
const LAP = Math.PI * 2;
const STOP = LAP + 0.5;
// The countdown, a beat apart.
const COUNTDOWN = ['ready', 'ready', 'go'];
const BEAT = 0.65;
// How long it jumps for joy, and rests at the start before racing again.
const CHEER = 1.6;
const REST = 3;
export const racingHop = (t) => Math.abs(Math.sin(t * 11)) * 0.45;
export const racingSquash = (hop) => 0.85 + 0.15 * Math.min(1, hop * 6);

const PENNANTS = [0xff8fb8, 0xfff08a, 0x9fd8ff, 0xc9a0ff, 0xa8f0c6];
const POST = WIDTH / 2 + 0.35;

// A candy-striped arch over the start, hung with pennants.
export function arch() {
  const kit = new Kit();
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      kit.add('base', new THREE.CylinderGeometry(0.13, 0.13, 0.55, 10), i % 2 ? 0xff8fb8 : 0xffffff, { at: [side * POST, 0.275 + i * 0.55, 0] });
    }
    kit.add('base', new THREE.SphereGeometry(0.2, 12, 8), 0xffcf3d, { at: [side * POST, 3.4, 0] });
  }
  kit.add('base', new THREE.CylinderGeometry(0.06, 0.06, POST * 2, 8), 0xffffff, { at: [0, 3.15, 0], rot: [0, 0, Math.PI / 2] });
  for (let i = 0; i < 9; i++) {
    kit.add('base', new THREE.ConeGeometry(0.2, 0.42, 3), PENNANTS[i % PENNANTS.length], {
      at: [-POST + 0.3 + i * ((POST * 2 - 0.6) / 8), 2.9, 0], rot: [Math.PI, 0, 0], scale: [1, 1, 0.3],
    });
  }
  return model(kit.build());
}

// A chequered line across the track at the start, the `odd` squares of it.
function startLine(odd) {
  const squares = [];
  for (let row = 0; row < 2; row++) {
    for (let k = 0; k < 8; k++) {
      if ((row + k) % 2 !== odd) continue;
      squares.push(new THREE.PlaneGeometry(0.3, 0.3).rotateX(-Math.PI / 2).translate(TRACK - WIDTH / 2 + 0.15 + k * 0.3, 0, (row - 0.5) * 0.3));
    }
  }
  return mergeGeometries(squares);
}

// The racing rabbit, in its sweatband.
export function rabbit() {
  const body = model(bunny());
  body.add(new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.06, 8, 24), toon(0xff5d73)).translateY(0.96).translateZ(0.17).rotateX(Math.PI / 2 - 0.25));
  const group = new THREE.Group();
  group.add(body);
  return { group, body };
}

const SIZE = 1.6;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export const race = {
  season: 'spring',
  r: 10,
  bare: (d) => Math.abs(d - TRACK) < WIDTH / 2 + 0.5,

  create(world, site) {
    const ground = layout(site);
    const ring = (inner, outer) => new THREE.RingGeometry(inner, outer, 120, 1).rotateX(-Math.PI / 2);
    world.root.add(
      ground.decal(ring(TRACK - WIDTH / 2, TRACK + WIDTH / 2), 0xf3d6a8),
      ground.decal(ring(TRACK - WIDTH / 2, TRACK - WIDTH / 2 + 0.12), 0xffffff, 0.06),
      ground.decal(ring(TRACK + WIDTH / 2 - 0.12, TRACK + WIDTH / 2), 0xffffff, 0.06),
      ground.decal(startLine(0), 0xffffff, 0.07),
      ground.decal(startLine(1), 0x5a4a6a, 0.07),
      ground.put(arch(), TRACK, 0),
    );
    for (const side of [-1, 1]) world.colliders.push({ dir: ground.dirAt(TRACK + side * POST, 0), r: 0.25 });

    const { group, body } = rabbit();
    world.root.add(group);
    // Where it is round the track, what it's up to and for how long, and which way it faces. In a
    // race, how far round the middle the bell's gone, either way, since the rabbit set off, where it
    // was last, and whether anyone's won yet.
    const runner = { angle: START, state: 'wait', time: 0, beats: 0, yaw: -START, swept: 0, was: 0, won: false };
    const here = new THREE.Vector3();
    const flat = new THREE.Vector2();
    const go = (state) => Object.assign(runner, { state, time: 0, beats: 0 });
    // How far round the middle the bell is, the way the rabbit runs.
    const bellAngle = (bell) => ground.xz(bell.dir, flat).angle();

    function update(t, dt, bell, on) {
      runner.time += dt;
      ground.dirAt(Math.cos(runner.angle) * TRACK, Math.sin(runner.angle) * TRACK, here);
      let hop = 0;
      let squash = 1;
      let back = false;
      if (runner.state === 'wait') {
        // Bobbing about at the start, waiting for someone to race.
        hop = Math.max(0, Math.sin(runner.time * 3)) * 0.12;
        if (runner.time > REST && arcBetween(bell.dir, here) < READY) go('ready');
      } else if (runner.state === 'ready') {
        // Crouching down, ready to spring off.
        squash = 0.8;
        if (runner.time >= runner.beats * BEAT) {
          on(COUNTDOWN[runner.beats], ground.spot(TRACK, 0), runner.beats);
          runner.beats++;
        }
        if (runner.beats === COUNTDOWN.length) Object.assign(go('run'), { swept: 0, was: bellAngle(bell), won: false });
      } else if (runner.state === 'run') {
        const before = runner.angle;
        runner.angle += ((SPEED * (1 + Math.sin(runner.time * 1.3) * 0.08)) / TRACK) * dt;
        hop = racingHop(runner.time);
        squash = racingSquash(hop);
        const angle = bellAngle(bell);
        runner.swept += wrap(angle - runner.was);
        runner.was = angle;
        if (!runner.won && Math.abs(runner.swept) >= LAP) {
          runner.won = true;
          on('cheer', ground.spot(flat.x, flat.y, 1.5));
        }
        if (!runner.won && before < LAP && runner.angle >= LAP) {
          runner.won = true;
          on('finish', ground.spot(TRACK, 0));
        }
        if (runner.angle >= STOP) go('cheer');
      } else if (runner.state === 'cheer') {
        hop = Math.abs(Math.sin(runner.time * 7)) * 0.9;
        if (runner.time > CHEER) go('back');
      } else {
        // Trotting back to the start, then turning round to face the track again.
        back = true;
        runner.angle = Math.max(LAP + START, runner.angle - (2.2 / TRACK) * dt);
        hop = Math.abs(Math.sin(runner.time * 6)) * 0.15;
        if (runner.angle === LAP + START) Object.assign(go('wait'), { angle: START });
      }
      // Always turning round smoothly, never all at once.
      const facing = -runner.angle + (back ? Math.PI : 0);
      runner.yaw += THREE.MathUtils.clamp(wrap(facing - runner.yaw) * (1 - Math.exp(-8 * dt)), -5 * dt, 5 * dt);
      ground.put(group, Math.cos(runner.angle) * TRACK, Math.sin(runner.angle) * TRACK, hop, runner.yaw);
      body.scale.set(SIZE * (2 - squash), SIZE * squash, SIZE * (2 - squash));
    }
    // The start line, where the rabbit waits.
    return { update, start: ground.dirAt(TRACK, 0) };
  },
};
