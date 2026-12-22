import * as THREE from 'three';
import { layout } from './clearing.js';
import { GOLD, Kit, WHITE, bellGeometry, bellRadiusAt, model, pumpkin, smiley, sphere, surfaceZ, torus } from './props.js';
import { arcBetween } from './sphere.js';
import { groundAt } from './terrain.js';

// Pumpkin bowling on an autumn lane. Bump the big pumpkin and off it rolls, the way it was pushed,
// bouncing off the edges of the lane, and if it reaches the skittles at the far end they topple
// with a clatter, knocking each other over. All down is a cheer. A while after it all stops, the
// skittles hop back up, one after the next, and the pumpkin bounces home.

// The lane runs along z, `wide` across, from `from` to `to`.
const LANE = { wide: 3, from: -7, to: 6.5 };
// The pumpkin, `size` times as big as the ones growing all over autumn, `r` round, waiting at
// `home`. It's pushed off at `push`, slows down at `slow`, and bounces back home in a `hop`.
const PUMPKIN = { size: 1.5, r: 1.15, middle: 0.83, home: -4.6, push: 7, slow: 2.2 };
const HOP = { time: 1.2, high: 3 };
// The skittles stand in rows, `gap` apart, from `head` on, `r` round and `high`.
const SKITTLE = { head: 3.4, gap: 0.85, r: 0.36, high: 1 };
const SPOTS = [0, 1, 2].flatMap((row) => Array.from({ length: row + 1 }, (_, k) => ({ x: (k - row / 2) * SKITTLE.gap, z: SKITTLE.head + row * SKITTLE.gap })));
// How long a skittle takes to fall, and to knock the next, how far over it lies, how long it all
// rests before setting itself up again, and how long each skittle takes to hop back up, one after
// the next.
const FALL = 0.3;
const KNOCK = 0.12;
const LIE = 1.45;
const WAIT = 4;
const RISE = 0.35;
const NEXT = 0.12;

function lane(ground) {
  const { wide, from, to } = LANE;
  const strip = (w, x) => new THREE.PlaneGeometry(w, to - from, 1, 24).rotateX(-Math.PI / 2).translate(x, 0, (from + to) / 2);
  const dots = SPOTS.map(({ x, z }) => new THREE.CircleGeometry(0.22, 12).rotateX(-Math.PI / 2).translate(x, 0, z));
  return [
    ground.decal(strip(wide, 0), 0xfff3e0),
    ...[-1, 1].map((side) => ground.decal(strip(0.16, (side * wide) / 2), 0xff8fb8, 0.06)),
    ...dots.map((dot) => ground.decal(dot, 0xffc4e1, 0.06)),
  ];
}

// A skittle like a little white bell, with a red band and a smile, to tip over from its foot.
export function skittle() {
  const { r, high } = SKITTLE;
  const kit = new Kit();
  kit.add('base', bellGeometry(r, high, 18), WHITE);
  kit.add('base', torus(bellRadiusAt(0.5) * r + 0.01, 0.05, Math.PI * 2, 18), 0xff5d73, { at: [0, 0.5 * high, 0], rot: [Math.PI / 2, 0, 0] });
  kit.add('base', sphere(0.08, 8, 6), GOLD, { at: [0, high + 0.05, 0] });
  smiley(kit, { y: 0.66 * high, depth: (x, y) => surfaceZ(y / high, r, x), size: 0.2 });
  const tipping = model(kit.build());
  return { stand: new THREE.Group().add(tipping), tipping };
}

export const bowling = {
  season: 'autumn',
  r: 8,
  bare: (d) => d < 7.5,

  create(world, site) {
    const ground = layout(site);
    world.root.add(...lane(ground));

    // The pumpkin rolls inside a holder turned the way it's going.
    const roller = model(pumpkin(0xff8a2a));
    roller.position.y = -PUMPKIN.middle / PUMPKIN.size;
    const spin = new THREE.Group().add(roller);
    spin.position.y = PUMPKIN.middle;
    spin.scale.setScalar(PUMPKIN.size);
    const holder = new THREE.Group().add(spin);
    world.root.add(holder);
    const home = new THREE.Vector2(0, PUMPKIN.home);
    // Where it is and how fast it's going, and, bouncing home, where from and since when.
    const ball = { at: home.clone(), vel: new THREE.Vector2(), yaw: 0, lift: 0, from: new THREE.Vector2(), homing: -Infinity };
    const body = { dir: ground.dirAt(0, PUMPKIN.home), r: PUMPKIN.r };
    world.colliders.push(body);

    const pins = SPOTS.map(({ x, z }) => {
      const { stand, tipping } = skittle();
      world.root.add(ground.put(stand, x, z));
      const dir = ground.dirAt(x, z);
      // Standing `up`, `down` or `rising`, and since when; which way it fell and how far into the
      // clatter it was; when it's due to be knocked over, and which way.
      return { x, z, dir, floor: groundAt(dir).height, stand, tipping, state: 'up', at: 0, yaw: 0, step: 0, due: Infinity, way: new THREE.Vector2() };
    });

    // When something last happened: a push, or a skittle going over.
    let busy = -Infinity;
    let pushed = -Infinity;
    let cheered = false;
    const where = new THREE.Vector2();
    const off = new THREE.Vector2();
    const gap = new THREE.Vector2();

    function topple(pin, way, step, t, on) {
      Object.assign(pin, { state: 'down', at: t, yaw: Math.atan2(way.x, way.y), step, due: Infinity });
      ground.put(pin.stand, pin.x, pin.z, 0, pin.yaw);
      busy = t;
      on('clack', ground.spot(pin.x, pin.z, 0.5), step);
      // Over onto any standing in the way.
      for (const next of pins) {
        if (next.state !== 'up' || next.due !== Infinity) continue;
        gap.set(next.x - pin.x, next.z - pin.z);
        if (gap.length() < SKITTLE.gap * 1.3 && gap.normalize().dot(way) > 0.3) Object.assign(next, { due: t + KNOCK, step: step + 1, way: gap.clone() });
      }
      if (!cheered && pins.every((p) => p.state === 'down')) {
        cheered = true;
        on('cheer', ground.spot(0, SKITTLE.head + SKITTLE.gap, 1));
      }
    }

    function roll(t, dt, bell, on) {
      ground.xz(bell.dir, where);
      const speed = ball.vel.length();
      // Bumped, it's off the way it was pushed.
      const hopping = t - ball.homing < HOP.time;
      if (!hopping && speed < 2 && t - pushed > 0.5 && arcBetween(bell.dir, body.dir) < bell.radius + PUMPKIN.r + 0.25 && bell.height < groundAt(body.dir).height + 1.5) {
        ball.vel.subVectors(ball.at, where).setLength(PUMPKIN.push);
        pushed = busy = t;
        on('roll', ground.spot(ball.at.x, ball.at.y, PUMPKIN.middle));
      }
      // Rested a while, it bounces back home over everything.
      if (!hopping && !speed && t - busy > WAIT && ball.at.distanceTo(home) > 0.1) {
        ball.from.copy(ball.at);
        ball.homing = t;
        on('roll', ground.spot(ball.at.x, ball.at.y, PUMPKIN.middle));
      }
      if (t - ball.homing < HOP.time) {
        const k = (t - ball.homing) / HOP.time;
        ball.at.lerpVectors(ball.from, home, k);
        ball.lift = HOP.high * 4 * k * (1 - k);
        spin.rotation.x -= dt * 6;
      } else if (ball.lift) {
        ball.at.copy(home);
        ball.lift = 0;
      }
      ball.vel.setLength(Math.max(0, ball.vel.length() - PUMPKIN.slow * dt));
      ball.at.addScaledVector(ball.vel, dt);
      // Off the sides and ends of the lane.
      const side = LANE.wide / 2 - PUMPKIN.r * 0.6;
      if (Math.abs(ball.at.x) > side) {
        ball.at.x = Math.sign(ball.at.x) * side;
        ball.vel.x *= -0.6;
      }
      if (ball.at.y < LANE.from || ball.at.y > LANE.to) {
        ball.at.y = THREE.MathUtils.clamp(ball.at.y, LANE.from, LANE.to);
        ball.vel.set(0, 0);
      }
      const moved = ball.vel.length() * dt;
      if (moved) ball.yaw = Math.atan2(ball.vel.x, ball.vel.y);
      spin.rotation.x += moved / PUMPKIN.r;
      ground.put(holder, ball.at.x, ball.at.y, ball.lift, ball.yaw);
      body.dir.copy(ground.dirAt(ball.at.x, ball.at.y));
      // Rolling into skittles knocks them over.
      for (const pin of pins) {
        off.set(pin.x, pin.z).sub(ball.at);
        if (pin.state !== 'up' || off.length() > PUMPKIN.r + SKITTLE.r || ball.lift) continue;
        topple(pin, off.normalize().addScaledVector(gap.copy(ball.vel).normalize(), 1).normalize().clone(), 0, t, on);
        ball.vel.multiplyScalar(0.9);
      }
    }

    function update(t, dt, bell, on) {
      roll(t, dt, bell, on);
      for (const pin of pins) {
        if (pin.state !== 'up') continue;
        if (pin.due <= t) {
          topple(pin, pin.way, pin.step, t, on);
        } else if (arcBetween(bell.dir, pin.dir) < bell.radius + SKITTLE.r && bell.height < pin.floor + SKITTLE.high) {
          topple(pin, new THREE.Vector2(pin.x, pin.z).sub(ground.xz(bell.dir, where)).normalize(), 0, t, on);
        }
      }
      // A while after it all stops, they hop back up, one after the next.
      if (t - busy > WAIT && !ball.vel.lengthSq() && pins.some((p) => p.state === 'down')) {
        pins.filter((p) => p.state === 'down').forEach((p, k) => Object.assign(p, { state: 'rising', at: t + k * NEXT, step: k }));
        cheered = false;
      }
      for (const pin of pins) {
        if (pin.state === 'down') {
          pin.tipping.rotation.x = LIE * Math.min(1, ((t - pin.at) / FALL) ** 2);
        } else if (pin.state === 'rising' && t >= pin.at) {
          const k = Math.min(1, (t - pin.at) / RISE);
          pin.tipping.rotation.x = LIE * (1 - k);
          pin.tipping.position.y = Math.sin(k * Math.PI) * 0.3;
          if (k < 1) continue;
          pin.state = 'up';
          on('standup', ground.spot(pin.x, pin.z, 0.5), pin.step);
        }
      }
    }
    // Just behind the pumpkin, ready to push it down the lane.
    return { update, start: ground.dirAt(0, PUMPKIN.home - PUMPKIN.r - 1) };
  },
};
