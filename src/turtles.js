import * as THREE from 'three';
import { layout } from './clearing.js';
import { toon } from './materials.js';
import { Kit, model, smiley } from './props.js';
import { arcBetween } from './sphere.js';
import { groundAt } from './terrain.js';

// A sandy ring in a summer meadow with four hungry turtles round the edge and berries rolling
// about in the middle. Jump on a turtle's shell (or walk into it and hop up, or tap it) and it
// stretches its neck right out to gobble up any berries in reach, told as a `snap` of its shell's
// colour. Gobbled berries grow back a while later.

const SAND = 5;
const SPOTS = 5.5;
// How far the berries roll out, how big they are and how fast they go, and how long before an
// eaten one grows back.
const ROLL = 4.2;
const BERRY = 0.26;
const PACE = [0.8, 2];
const REGROW = 5;
const BERRIES = [0xff5d73, 0xffe156, 0x5ec8ff, 0xb58cff, 0x7be07b, 0xff9f45];
// How far a turtle's neck reaches out, how near its head a berry has to be to be eaten, and how
// long it takes to stretch out and back.
const NECK = [0.15, 2.9];
const BITE = 0.75;
const STRETCH = { out: 0.22, hold: 0.12, back: 0.45 };
const SHELLS = [0x6fd6a0, 0x5ec8ff, 0xc9a0ff, 0xffb347];
const SHELL_NAMES = ['green', 'blue', 'purple', 'orange'];
const SKIN = 0xa8e6a0;

const dome = (r) => new THREE.SphereGeometry(r, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2);

// A turtle facing along z, with its neck and head apart to stretch out.
function poseNeck(neck, head, length) {
  neck.scale.set(1, 1, length);
  head.position.set(0, 0.48, 0.75 + length + 0.15);
}

export function stretchTurtle({ neck, head, mouth }, since) {
  const { out, hold, back } = STRETCH;
  const k = since < out ? 1 - (1 - since / out) ** 2 : since < out + hold ? 1 : 1 - (since - out - hold) / back;
  const length = THREE.MathUtils.lerp(...NECK, THREE.MathUtils.clamp(k, 0, 1));
  poseNeck(neck, head, length);
  mouth.scale.setScalar(since < 0.8 ? 1 + Math.sin(Math.min(1, since / 0.3) * Math.PI) * 0.8 : 1);
  return length;
}

export function turtle(shell = SHELLS[0]) {
  const kit = new Kit();
  kit.add('base', new THREE.SphereGeometry(0.8, 16, 10), SKIN, { at: [0, 0.3, 0], scale: [1, 0.35, 1.1] });
  for (const [x, z] of [[-0.6, 0.5], [0.6, 0.5], [-0.6, -0.5], [0.6, -0.5]]) {
    kit.add('base', new THREE.SphereGeometry(0.22, 10, 8), SKIN, { at: [x, 0.16, z], scale: [1, 0.7, 1.2] });
  }
  kit.add('base', new THREE.ConeGeometry(0.1, 0.3, 8), SKIN, { at: [0, 0.25, -1.0], rot: [-Math.PI / 2, 0, 0] });
  kit.add('base', dome(0.95), shell, { at: [0, 0.35, 0], scale: [1, 0.75, 1.05] });
  kit.add('base', new THREE.TorusGeometry(0.95, 0.1, 8, 32), 0xfff3d6, { at: [0, 0.37, 0], rot: [Math.PI / 2, 0, 0] });
  const top = (x, z) => 0.35 + 0.75 * Math.sqrt(Math.max(0, 0.9 - x * x - (z / 1.05) ** 2));
  for (const [x, z] of [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.55], [0, -0.55]]) {
    kit.add('base', new THREE.SphereGeometry(0.22, 12, 6), 0xfff6dc, { at: [x, top(x, z), z], scale: [1, 0.25, 1] });
  }
  const body = model(kit.build());

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 1, 12).rotateX(Math.PI / 2).translate(0, 0, 0.5), toon(SKIN));
  neck.position.set(0, 0.42, 0.75);
  const face = new Kit().add('base', new THREE.SphereGeometry(0.3, 16, 12), SKIN);
  smiley(face, { y: -0.08, size: 0.3, depth: (x, y) => Math.sqrt(Math.max(0, 0.09 - x * x - y * y)) });
  const head = model(face.build());
  // A mouth that opens wide as it reaches out.
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), toon(0x7a2f3f));
  mouth.position.set(0, -0.1, 0.26);
  head.add(mouth);
  body.add(neck, head);
  poseNeck(neck, head, NECK[0]);
  neck.castShadow = true;
  return { body, neck, head, mouth };
}

export function berry(color = BERRIES[0]) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(BERRY, 14, 10), toon(color));
  mesh.castShadow = true;
  return mesh;
}

const bite = new THREE.Vector2();
const edge = new THREE.Vector2();

export const turtles = {
  season: 'summer',
  r: 7,
  bare: (d) => d < 7,

  create(world, site, rng) {
    const ground = layout(site);
    const ring = (inner, outer) => new THREE.RingGeometry(inner, outer, 64, 1).rotateX(-Math.PI / 2);
    world.root.add(ground.decal(new THREE.RingGeometry(0, SAND, 64, 12).rotateX(-Math.PI / 2), 0xf6dfa4), ground.decal(ring(SAND - 0.25, SAND), 0xfff3d6, 0.06));

    const pals = SHELLS.map((shell, i) => {
      const a = (i / SHELLS.length + 0.125) * Math.PI * 2;
      const x = Math.cos(a) * SPOTS;
      const z = Math.sin(a) * SPOTS;
      const dir = ground.dirAt(x, z);
      const parts = turtle(shell);
      world.root.add(ground.put(parts.body, x, z, 0, Math.atan2(-x, -z)));
      // Its shell is something to bump into and stand on, and to tap to hop up on, or on the spot.
      const back = { dir, r: 0.95, reach: 0.9, top: groundAt(dir).height + 1.1 };
      world.colliders.push(back);
      world.platforms.push(back);
      world.perches.push(back);
      // Which way it faces, and when it last stretched out.
      return { ...parts, shell: SHELL_NAMES[i], x, z, dir, floor: groundAt(dir).height, way: new THREE.Vector2(-x, -z).normalize(), snapped: -Infinity };
    });

    const berries = Array.from({ length: 12 }, (_, i) => {
      const mesh = berry(BERRIES[i % BERRIES.length]);
      world.root.add(mesh);
      const a = rng() * Math.PI * 2;
      const way = rng() * Math.PI * 2;
      const at = new THREE.Vector2(Math.cos(a), Math.sin(a)).multiplyScalar(rng() * ROLL);
      return { mesh, at, vel: new THREE.Vector2(Math.cos(way), Math.sin(way)), eaten: -Infinity };
    });

    function roll(b, dt) {
      b.vel.x += (rng() - 0.5) * dt * 4;
      b.vel.y += (rng() - 0.5) * dt * 4;
      b.vel.setLength(THREE.MathUtils.clamp(b.vel.length(), ...PACE));
      b.at.addScaledVector(b.vel, dt);
      // Bouncing back in off the edge.
      if (b.at.length() > ROLL) {
        b.at.setLength(ROLL);
        edge.copy(b.at).normalize();
        b.vel.addScaledVector(edge, -2 * b.vel.dot(edge));
      }
    }

    function update(t, dt, bell, on) {
      for (const pal of pals) {
        if (bell.landed && t - pal.snapped > 0.5 && arcBetween(bell.dir, pal.dir) < 1 && bell.height > pal.floor + 0.6) {
          pal.snapped = t;
          on('snap', ground.spot(pal.x, pal.z, 1.2), pal.shell);
        }
        const neck = stretchTurtle(pal, t - pal.snapped);
        if (neck < 1) continue;
        // Gobbling up any berry its head comes near.
        bite.set(pal.x, pal.z).addScaledVector(pal.way, 0.75 + neck + 0.15);
        for (const b of berries) {
          if (b.mesh.visible && b.at.distanceTo(bite) < BITE) {
            b.eaten = t;
            b.mesh.visible = false;
            on('gulp', ground.spot(bite.x, bite.y, 0.5));
          }
        }
      }
      for (const b of berries) {
        if (!b.mesh.visible) {
          if (t - b.eaten < REGROW) continue;
          b.at.set(0, 0);
          b.mesh.visible = true;
        }
        roll(b, dt);
        ground.put(b.mesh, b.at.x, b.at.y, BERRY);
        b.mesh.scale.setScalar(Math.min(1, (t - b.eaten - REGROW) * 3));
      }
    }
    // A turtle's shell, to jump on.
    return { update, start: pals[0].dir };
  },
};
