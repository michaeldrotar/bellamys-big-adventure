import * as THREE from 'three';
import { layout } from './clearing.js';
import { glow, toon } from './materials.js';
import { Kit, bellGeometry, model, smiley, surfaceZ } from './props.js';
import { PLANET_RADIUS, arcBetween, standUp } from './sphere.js';
import { groundAt } from './terrain.js';

// A great big chain-reaction machine in an autumn clearing, for following along as it goes. Step
// on the big red button and a spring flicks a glowing marble up onto a winding rail. It rolls all
// the way down and drops into the bucket on a seesaw, which tips up and flings a little bell onto a
// drum, which bounces it up to ring the big bell: DING! A while later it all sets itself back up.

// Where everything stands, across (x) and along (z) the clearing, and how high up. The button
// presses with the bell anywhere within `r` of its middle.
const BUTTON = { x: -8.6, z: -2.6, r: 0.9, top: 0.5 };
const SPRING = { x: -8, z: -0.6, cup: 1.48 };
// The rail winds down from its top, a little lower at every bend.
const RAIL = [[-7.5, 0.4], [-6, 2.4], [-3.6, 3.2], [-1.8, 1.4], [-2.4, -1.4], [-0.8, -3.6], [1.8, -3.8], [3.4, -1.8], [2, 0.6]]
  .map(([x, z], i, all) => ({ x, z, lift: 4.2 - (1.8 * i) / (all.length - 1) }));
const SEESAW = { x: 2.6, z: 2.8, pivot: 0.8, arm: 1.7, tilt: 0.3 };
const DRUM = { x: 5.8, z: 4.8, r: 0.95, top: 1.05 };
const FRAME = { x: 6.2, z: 7.8, wide: 1.4, high: 5.6, lip: 3.9, bell: 1.15 };
// How big the marble and the little bell are, and how far the rail is below the marble.
const MARBLE = 0.32;
const LITTLE = { r: 0.4, height: 0.58 };
const UNDER = MARBLE + 0.14;
// How fast the marble rolls down the rail, how long each step takes, and how long it all rests
// before setting back up.
const ROLLING = 4.5;
const STEPS = { flick: 0.55, drop: 0.45, tip: 0.25, fling: 0.9, bounce: 0.7, fall: 0.5, rest: 6, reset: 0.6 };

const GOLD = 0xffcf3d;
const WOOD = 0xc98f6b;

export function button() {
  const base = new Kit()
    .add('base', new THREE.CylinderGeometry(0.85, 0.95, 0.22, 28), 0xd9c8ff, { at: [0, 0.11, 0] })
    .add('base', new THREE.TorusGeometry(0.62, 0.06, 8, 28), 0xffffff, { at: [0, 0.23, 0], rot: [Math.PI / 2, 0, 0] });
  const top = new Kit().add('base', new THREE.SphereGeometry(0.55, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0xff5d73, { scale: [1, 0.55, 1] });
  const press = model(top.build());
  press.position.y = 0.2;
  return { object: model(base.build()).add(press), press };
}

// A springy post with a cup on top for the marble.
export function spring() {
  const kit = new Kit();
  for (let i = 0; i < 7; i++) {
    kit.add('base', new THREE.TorusGeometry(0.2, 0.05, 6, 16), i % 2 ? 0xffffff : 0xff8fb8, { at: [0, 0.12 + i * 0.14, 0], rot: [Math.PI / 2, 0, 0] });
  }
  kit.add('base', new THREE.CylinderGeometry(0.36, 0.18, 0.3, 16), GOLD, { at: [0, 1.15, 0] });
  kit.add('base', new THREE.CylinderGeometry(0.31, 0.31, 0.02, 16), 0xc9952a, { at: [0, 1.3, 0] });
  return model(kit.build());
}

export function seesaw() {
  const { pivot, arm } = SEESAW;
  const stand = new Kit().add('base', new THREE.CylinderGeometry(0.5, 0.5, 0.6, 3), WOOD, { at: [0, 0.32, 0], rot: [-Math.PI / 2, 0, 0] });
  const beam = new Kit()
    .add('base', new THREE.BoxGeometry(arm * 2 + 0.5, 0.16, 0.55), 0xffb347)
    .add('base', new THREE.CylinderGeometry(0.46, 0.38, 0.55, 18), 0x5ec8ff, { at: [-arm, 0.35, 0] })
    .add('base', new THREE.CylinderGeometry(0.4, 0.4, 0.02, 18), 0x2f6a80, { at: [-arm, 0.63, 0] })
    .add('base', new THREE.CylinderGeometry(0.4, 0.3, 0.14, 18), 0xffffff, { at: [arm, 0.14, 0] });
  const tipping = model(beam.build());
  tipping.position.y = pivot;
  return { object: model(stand.build()).add(tipping), tipping };
}

export function drum() {
  const { r, top } = DRUM;
  const kit = new Kit()
    .add('base', new THREE.CylinderGeometry(r, r, top - 0.1, 28), 0xff6f91, { at: [0, (top - 0.1) / 2, 0] })
    .add('base', new THREE.CylinderGeometry(r - 0.04, r - 0.04, 0.1, 28), 0xfff6dc, { at: [0, top - 0.05, 0] });
  for (const y of [0.06, top - 0.1]) kit.add('base', new THREE.TorusGeometry(r, 0.06, 8, 28), 0xffffff, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    kit.add('base', new THREE.CylinderGeometry(0.03, 0.03, top - 0.2, 4), GOLD, { at: [Math.cos(a) * (r + 0.02), top / 2 - 0.05, Math.sin(a) * (r + 0.02)], rot: [0, 0, i % 2 ? 0.5 : -0.5] });
  }
  return model(kit.build());
}

// Two posts and a bar, with the big bell hanging from it by a ring.
export function frame() {
  const { wide, high, lip, bell: across } = FRAME;
  const kit = new Kit();
  for (const side of [-1, 1]) {
    kit.add('base', new THREE.CylinderGeometry(0.14, 0.18, high, 10), WOOD, { at: [side * wide, high / 2, 0] });
    kit.add('base', new THREE.SphereGeometry(0.22, 10, 8), GOLD, { at: [side * wide, high + 0.1, 0] });
  }
  kit.add('base', new THREE.CylinderGeometry(0.1, 0.1, wide * 2, 10), WOOD, { at: [0, high - 0.1, 0], rot: [0, 0, Math.PI / 2] });
  const height = high - 0.25 - lip;
  const bell = new Kit()
    .add('base', bellGeometry(across, height, 32), GOLD, { at: [0, -height, 0] })
    .add('base', new THREE.TorusGeometry(0.16, 0.06, 6, 14), GOLD, { at: [0, 0.06, 0] });
  smiley(bell, { y: -height + 0.45, depth: (x, y) => surfaceZ((y + height) / height, across, x), size: 0.45 });
  const swinging = model(bell.build());
  swinging.position.y = high - 0.25;
  return { object: model(kit.build()).add(swinging), swinging };
}

export function littleBell() {
  const { r, height } = LITTLE;
  const kit = new Kit().add('base', bellGeometry(r, height, 20), 0xffe156);
  smiley(kit, { y: height * 0.26, depth: (x, y) => surfaceZ(y / height, r, x), size: r * 0.42 });
  return model(kit.build());
}

const up = new THREE.Vector3();
const forward = new THREE.Vector3(1, 0, 0);

// Partway (`k` from 0 to 1) along a hop from `a` to `b`, `high` above a straight line at the middle.
const hopAlong = (a, b, high, k, out) => out.lerpVectors(a, b, k).addScaledVector(up.copy(out).normalize(), high * 4 * k * (1 - k));

export const machine = {
  season: 'autumn',
  r: 12,
  bare: (d) => d < 11,

  create(world, site) {
    const ground = layout(site);
    const post = (x, z, r) => world.colliders.push({ dir: ground.dirAt(x, z), r });

    const pad = button();
    const coil = spring();
    const see = seesaw();
    const skin = drum();
    const hang = frame();
    world.root.add(
      ground.put(pad.object, BUTTON.x, BUTTON.z),
      ground.put(coil, SPRING.x, SPRING.z),
      ground.put(see.object, SEESAW.x, SEESAW.z),
      ground.put(skin, DRUM.x, DRUM.z),
      ground.put(hang.object, FRAME.x, FRAME.z),
    );
    post(SPRING.x, SPRING.z, 0.3);
    post(SEESAW.x, SEESAW.z, 0.45);
    post(DRUM.x, DRUM.z, DRUM.r);
    for (const side of [-1, 1]) post(FRAME.x + side * FRAME.wide, FRAME.z, 0.2);

    // The rail, on posts, with the marble rolling along on top of it.
    const rail = new THREE.CatmullRomCurve3(RAIL.map(({ x, z, lift }) => ground.spot(x, z, lift)));
    const under = new THREE.CatmullRomCurve3(RAIL.map(({ x, z, lift }) => ground.spot(x, z, lift - UNDER)));
    const track = new THREE.Mesh(new THREE.TubeGeometry(under, 240, 0.14, 10), toon(GOLD));
    track.castShadow = true;
    world.root.add(track);
    const length = rail.getLength();
    const where = new THREE.Vector2();
    const postGeometry = new THREE.CylinderGeometry(0.11, 0.15, 1, 8).translate(0, 0.5, 0);
    for (let s = 1.2; s < length - 0.4; s += 2.4) {
      const top = under.getPointAt(s / length);
      const dir = top.clone().normalize();
      ground.xz(dir, where);
      const stick = new THREE.Mesh(postGeometry, toon(WOOD));
      stick.castShadow = true;
      stick.scale.y = top.length() - PLANET_RADIUS - groundAt(dir).height;
      world.root.add(ground.put(stick, where.x, where.y));
      post(where.x, where.y, 0.15);
    }

    const marble = new THREE.Mesh(new THREE.SphereGeometry(MARBLE, 18, 14), glow(0xfff08a, { intensity: 1.4 }));
    const little = littleBell();
    world.root.add(marble, little);

    const buttonDir = ground.dirAt(BUTTON.x, BUTTON.z);
    // Tap the button to go step right on it.
    world.perches.push({ dir: buttonDir, r: BUTTON.r, top: groundAt(buttonDir).height + BUTTON.top });
    const cup = ground.spot(SPRING.x, SPRING.z, SPRING.cup);
    const railStart = rail.getPointAt(0);
    const railEnd = rail.getPointAt(1);
    const drumTop = ground.spot(DRUM.x, DRUM.z, DRUM.top + 0.05);
    const strike = ground.spot(FRAME.x, FRAME.z, FRAME.lip - LITTLE.height);
    const dropped = ground.spot(FRAME.x, FRAME.z + 0.6, 0);
    const bucket = new THREE.Vector3(-SEESAW.arm, 0.64 + MARBLE * 0.5, 0);
    const seat = new THREE.Vector3(SEESAW.arm, 0.2, 0);
    const launch = new THREE.Vector3();
    // On the seesaw: `point` (in the beam's own space) with it tipped to `tilt`.
    const onBeam = (point, tilt, out) => {
      see.tipping.rotation.z = tilt;
      see.object.updateMatrixWorld(true);
      return see.tipping.localToWorld(out.copy(point));
    };
    const stand = (object) => standUp(up.copy(object.position).normalize(), forward, object.quaternion);

    // What it's doing and for how long, how far the marble's rolled, and how long since the
    // button was pressed, the drum was hit and the big bell rang.
    let step = 'idle';
    let time = 0;
    let rolled = 0;
    const since = { press: Infinity, drum: Infinity, ding: Infinity };
    const go = (next, on, what, at) => {
      step = next;
      time = 0;
      if (!what) return;
      since[what] = 0;
      on(what, at.clone());
    };

    function update(t, dt, bell, on) {
      time += dt;
      for (const what of Object.keys(since)) since[what] += dt;
      const k = Math.min(1, time / (STEPS[step] ?? Infinity));
      let tilt = -SEESAW.tilt;
      let shown = 1;
      switch (step) {
        case 'idle':
          marble.position.copy(cup);
          if (bell.grounded && arcBetween(bell.dir, buttonDir) < BUTTON.r) go('flick', on, 'press', ground.spot(BUTTON.x, BUTTON.z, 0.4));
          break;
        case 'flick':
          hopAlong(cup, railStart, 1.2, k, marble.position);
          if (k === 1) go('roll');
          break;
        case 'roll':
          rolled = Math.min(length, rolled + ROLLING * dt);
          rail.getPointAt(rolled / length, marble.position);
          if (rolled === length) go('drop');
          break;
        case 'drop':
          hopAlong(railEnd, onBeam(bucket, tilt, launch), 0.5, k, marble.position);
          if (k === 1) go('tip', on, 'tip', marble.position);
          break;
        case 'tip':
          tilt = SEESAW.tilt * (2 * k * k - 1);
          if (k === 1) go('fling', on, 'fling', onBeam(seat, tilt, launch));
          break;
        case 'fling':
          tilt = SEESAW.tilt;
          hopAlong(launch, drumTop, 2.5, k, little.position);
          if (k === 1) go('bounce', on, 'drum', drumTop);
          break;
        case 'bounce':
          tilt = SEESAW.tilt;
          hopAlong(drumTop, strike, 0.4, k, little.position);
          if (k === 1) go('fall', on, 'ding', strike);
          break;
        case 'fall':
        case 'rest':
          tilt = SEESAW.tilt;
          if (step === 'fall') hopAlong(strike, dropped, 0.2, k, little.position);
          if (k === 1) go(step === 'fall' ? 'rest' : 'reset');
          break;
        default:
          // Setting itself back up: the seesaw tips back, and a new marble and little bell pop up.
          tilt = SEESAW.tilt * (1 - 2 * k);
          shown = k;
          marble.position.copy(cup);
          rolled = 0;
          if (k === 1) go('idle');
      }
      see.tipping.rotation.z = tilt;
      // Sitting in the bucket from when it drops in until it's set back up.
      if (['tip', 'fling', 'bounce', 'fall', 'rest'].includes(step)) onBeam(bucket, tilt, marble.position);
      if (['idle', 'flick', 'roll', 'drop', 'tip', 'reset'].includes(step)) onBeam(seat, tilt, little.position);
      marble.scale.setScalar(step === 'reset' ? shown : 1);
      little.scale.setScalar(step === 'reset' ? shown : 1);
      stand(little);

      pad.press.scale.y = step === 'idle' || step === 'reset' ? 1 : 0.35;
      // Springing up, squashing down and swinging about.
      const wobble = (after, length) => Math.sin(Math.min(1, after / length) * Math.PI);
      coil.scale.y = 1 + wobble(since.press, 0.35) * 0.35;
      skin.scale.y = 1 - wobble(since.drum, 0.3) * 0.2;
      hang.swinging.rotation.x = since.ding < 8 ? Math.exp(-0.8 * since.ding) * Math.sin(since.ding * 7) * 0.4 : 0;
    }
    // The big red button, to set it going.
    return { update, start: buttonDir };
  },
};
