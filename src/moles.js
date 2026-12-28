import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { layout } from './clearing.js';
import { Kit, model, smiley } from './props.js';
import { arcBetween } from './sphere.js';
import { groundAt } from './terrain.js';

// A patch of dug-up earth in a summer meadow, with molehills all over it. Come close and moles pop
// up to peek out, one here, one there. Jump on one (or walk into it and hop up) to bonk it on the
// head, and down it ducks with a squeak. Left alone, it dives head first back down its hole once
// it's done peeking, its bottom stuck out a moment with its legs kicking as it wriggles down. Ring
// and out they all leap, one after another round the patch, up over Bellamy's head, and flip over
// with a twist and dive back in head first.

const PATCH = 4.4;
// Holes in the middle and all round it.
const HOLES = [[0, 0], ...Array.from({ length: 6 }, (_, i) => [Math.cos((i / 6) * Math.PI * 2) * 2.7, Math.sin((i / 6) * Math.PI * 2) * 2.7])];
// How big a mole is, how high its head and its middle are above its feet, and how far down it hides.
const SIZE = 1.3;
const HEAD = 0.95 * SIZE;
const MIDDLE = 0.45 * SIZE;
const HIDDEN = -HEAD - 0.4;
// How long a mole peeks out for: mostly a `quick` peek, but every so often, `slow` of the time, long
// enough to spot it, run over, jump up and land on it. And how long between peeks, give or take,
// and how far apart they leap out for a ring.
const PEEK = { quick: [1, 2.2], long: [3.5, 5], slow: 0.35 };
const BETWEEN = [0.5, 1.3];
const ROLL_CALL = 0.18;
const BONK = 0.4;
// A mole leaps out of its hole with its feet coming up `high`, over the bell's head, and back down
// in `time` seconds, flipping head over heels with a half twist between `flip[0]` and `flip[1]` of
// the way, so it dives back in head first.
const LEAP = { high: 2.8, time: 1.1, flip: [0.3, 0.6] };
// Diving back down when it's done peeking, it tips over head first round its middle, sinking to
// `low` over `flip` seconds, so just its bottom's out of the hole. It wiggles there with its legs
// kicking for `kick` seconds, then slips out of sight down to `gone` over `slip` seconds.
const DIVE = { flip: 0.3, low: -0.5 * SIZE, kick: 0.9, slip: 0.25, gone: -1.6 * SIZE };

export const MOLE_LEAP_TIME = LEAP.time;

export function poseMoleLeap(turn, body, progress, size = 1) {
  const flip = THREE.MathUtils.smoothstep(progress, ...LEAP.flip) * Math.PI;
  turn.rotation.set(flip, flip, 0);
  const stretch = 0.25 * Math.abs(1 - 2 * progress);
  body.scale.set(size * (1 - stretch * 0.4), size * (1 + stretch), size * (1 - stretch * 0.4));
}

const COCOA = 0xa8806e;
const DIRT = 0x9a6b4a;

export function mole() {
  const kit = new Kit();
  const body = { y: 0.45, r: [0.45, 0.54, 0.43] };
  kit.add('base', new THREE.SphereGeometry(1, 18, 14), COCOA, { at: [0, body.y, 0], scale: body.r });
  kit.add('base', new THREE.SphereGeometry(0.3, 14, 10), 0xeacdb6, { at: [0, 0.36, 0.2], scale: [1, 1.2, 0.8] });
  smiley(kit, {
    y: 0.52,
    size: 0.32,
    depth: (x, y) => body.r[2] * Math.sqrt(Math.max(0, 1 - (x / body.r[0]) ** 2 - ((y - body.y) / body.r[1]) ** 2)),
  });
  kit.add('base', new THREE.SphereGeometry(0.09, 10, 8), 0xff8fb8, { at: [0, 0.6, 0.44], castShadow: false });
  for (const side of [-1, 1]) {
    kit.add('base', new THREE.SphereGeometry(0.11, 10, 8), 0xffc6b4, { at: [side * 0.28, 0.16, 0.34], scale: [1.2, 0.6, 1] });
  }
  for (let i = -1; i <= 1; i++) {
    kit.add('base', new THREE.ConeGeometry(0.05, 0.22, 5), COCOA, { at: [i * 0.07, 1.02, 0], rot: [0, 0, -i * 0.5] });
  }
  // A stubby tail low down at the back.
  kit.add('base', new THREE.SphereGeometry(0.08, 8, 6), COCOA, { at: [0, 0.14, -0.44], scale: [1, 1, 1.6] });
  return model(kit.build());
}

// A hind leg hanging down from its hip, with a pink foot.
const LEG = new Kit()
  .add('base', new THREE.CylinderGeometry(0.06, 0.08, 0.36, 8), COCOA, { at: [0, -0.18, 0] })
  .add('base', new THREE.SphereGeometry(0.12, 10, 8), 0xffc6b4, { at: [0, -0.38, 0.03], scale: [1, 0.55, 1.3] })
  .build();

// A ring of loose earth round a hole.
export function hill() {
  return model(new Kit().add('base', new THREE.TorusGeometry(0.62, 0.16, 8, 24), DIRT, { rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.5] }).build());
}

const toward = new THREE.Vector2();

export const moles = {
  season: 'summer',
  r: 6,
  bare: (d) => d < PATCH + 0.4,

  create(world, site, rng) {
    const ground = layout(site);
    const holes = mergeGeometries(HOLES.map(([x, z]) => new THREE.CircleGeometry(0.52 * SIZE, 20).rotateX(-Math.PI / 2).translate(x, 0, z)));
    world.root.add(ground.decal(new THREE.RingGeometry(0, PATCH, 48, 10).rotateX(-Math.PI / 2), 0xc9a27a), ground.decal(holes, 0x4a3428, 0.06));
    const list = HOLES.map(([x, z]) => {
      const mound = hill();
      mound.scale.setScalar(SIZE);
      world.root.add(ground.put(mound, x, z));
      const dir = ground.dirAt(x, z);
      // Its body turns over round its middle, with its hind legs at the bottom, at the back.
      const body = mole();
      body.position.y = -MIDDLE;
      const legs = [-1, 1].map((side) => {
        const hip = model(LEG);
        hip.position.set(side * 0.17, 0.1, -0.18);
        body.add(hip);
        return hip;
      });
      const turn = new THREE.Group().add(body);
      turn.position.y = MIDDLE;
      const group = new THREE.Group().add(turn);
      world.root.add(group);
      // A mole peeking out is something to bump into, stand on, and tap to go jump on.
      const head = { dir, r: 0.45 * SIZE, reach: 0.55 * SIZE, top: -Infinity };
      world.colliders.push(head);
      world.platforms.push(head);
      world.perches.push(head);
      return {
        x, z, dir, floor: groundAt(dir).height, group, turn, body, legs, head,
        up: 0, out: false, stay: 0, bonked: -Infinity, yaw: 0, dove: null, leapt: Infinity, flying: false,
      };
    });
    const headOf = (m) => ground.spot(m.x, m.z, HEAD);
    let wait = 0;

    function update(t, dt, bell, on) {
      wait -= dt;
      if (wait <= 0 && arcBetween(bell.dir, site.dir) < site.r + 3) {
        wait = rng.range(...BETWEEN);
        const hiding = list.filter((m) => !m.out && m.up < 0.05 && m.dove === null && m.leapt === Infinity && t - m.bonked > 1 && arcBetween(m.dir, bell.dir) > 1.4);
        const m = rng.pick(hiding);
        if (m) {
          ground.xz(bell.dir, toward);
          Object.assign(m, { out: true, stay: rng.range(...(rng() < PEEK.slow ? PEEK.long : PEEK.quick)), yaw: Math.atan2(toward.x - m.x, toward.y - m.z) });
          on('peek', headOf(m));
        }
      }
      for (const m of list) {
        if (t >= m.leapt) {
          leap(m, t, on);
          continue;
        }
        m.stay -= dt;
        if (m.out && m.stay <= 0) Object.assign(m, { out: false, dove: t });
        if (m.out && bell.landed && m.up > 0.6 && arcBetween(m.dir, bell.dir) < 0.95) {
          Object.assign(m, { out: false, bonked: t });
          on('bonk', headOf(m));
        }
        m.up = THREE.MathUtils.clamp(m.up + (m.out ? 7 : -5) * dt, 0, 1);
        // How far down it is, how far it's tipped over, and how hard it's kicking.
        let [down, tip, kick] = [HIDDEN * (1 - m.up) ** 3, 0, 0];
        if (m.dove !== null) {
          const flip = THREE.MathUtils.smoothstep(t - m.dove, 0, DIVE.flip);
          const slip = THREE.MathUtils.smoothstep(t - m.dove, DIVE.flip + DIVE.kick, DIVE.flip + DIVE.kick + DIVE.slip);
          down = THREE.MathUtils.lerp(DIVE.low * flip, DIVE.gone, slip);
          [tip, kick] = [flip * Math.PI, flip * (1 - slip)];
          if (slip === 1) m.dove = null;
        }
        // Diving, it's not something to stand on.
        m.head.top = m.dove === null ? m.floor + down + HEAD : -Infinity;
        ground.put(m.group, m.x, m.z, down, m.yaw);
        m.turn.rotation.set(tip, 0, Math.sin(t * 18) * 0.15 * kick);
        m.legs.forEach((hip, i) => hip.rotation.set(Math.sin(t * 22 + i * Math.PI) * 0.9 * kick, 0, (i ? 1 : -1) * 0.2 * kick));
        // Squashed flat for a moment when it's bonked.
        const squash = THREE.MathUtils.smoothstep(t - m.bonked, BONK, 0) * 0.45;
        m.body.scale.set(SIZE * (1 + squash * 0.6), SIZE * (1 - squash), SIZE * (1 + squash * 0.6));
        m.group.visible = m.up > 0 || m.dove !== null;
      }
    }
    // Out of its hole and up, over and back in, saying hi on the way out.
    function leap(m, t, on) {
      const k = (t - m.leapt) / LEAP.time;
      if (k >= 1) {
        Object.assign(m, { leapt: Infinity, flying: false });
        m.turn.rotation.set(0, 0, 0);
        return;
      }
      if (!m.flying) on('peek', headOf(m));
      m.flying = true;
      // Up in the air it's nothing to bump into or stand on.
      m.head.top = -Infinity;
      ground.put(m.group, m.x, m.z, HIDDEN + (LEAP.high - HIDDEN) * 4 * k * (1 - k), m.yaw);
      // Stretched out as it shoots up and dives back down.
      poseMoleLeap(m.turn, m.body, k, SIZE);
      m.group.visible = true;
    }
    // Every mole that can, one after another, leaps out looking toward the ring at `dir`.
    function ring(t, dir) {
      ground.xz(dir, toward);
      list.forEach((m, k) => {
        if (!m.out && m.dove === null && m.leapt === Infinity && t - m.bonked > 1 && arcBetween(m.dir, dir) > 1.4) Object.assign(m, { leapt: t + k * ROLL_CALL, yaw: Math.atan2(toward.x - m.x, toward.y - m.z) });
      });
    }
    // The middle of the patch, where the moles come out all round.
    return { update, ring, start: site.dir.clone() };
  },
};
