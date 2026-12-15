import * as THREE from 'three';
import { layout } from './clearing.js';
import { ALIVE } from './materials.js';
import { RAINBOW } from './pegasus.js';
import { Kit, model, smiley } from './props.js';
import { pointAt } from './sphere.js';
import { groundAt } from './terrain.js';

// A rainbow waterfall in a spring meadow: seven streams, one in each colour of the rainbow, pour
// off a rocky ledge held up on two big rocks and splash down into a pool. Walk through a stream
// and Bellamy turns its colour, with a chime of its own.

// The streams pour off the ledge's front edge side by side, each `STREAM` wide, wider than
// Bellamy, and `wide` across in all, from under a ledge `high` up, `thick` and `deep`, held up on a
// rock at each end, `rocks` out.
const STREAM = 2.4;
const FALLS = { wide: STREAM * RAINBOW.length, high: 4.6, thick: 0.9, deep: 2.4, rocks: 10 };
const GAP = 0.08;
// The water's way, in y and z: along the top of the ledge, over its edge and down to the pool.
const TOP = FALLS.high + FALLS.thick;
const FLOW = [[TOP + 0.05, -0.9], [TOP + 0.05, 0.9], [TOP - 0.05, 1.35], [TOP - 0.6, 1.65], [3.5, 1.85], [1.5, 1.95], [-0.3, 2]];
// Where the streams come down, and how near that the bell has to be to be under one.
const CURTAIN = 1.95;
const UNDER = 0.6;
// Each colour's chime, from C up to the C above.
const CHIMES = [523.25, 587.33, 659.25, 698.46, 783.99, 880, 1046.5];

const ROCK = [0xb7a6d6, 0x9d8cc2];
const MOSS = 0x8fd16a;
const POOL = 0x9fe0ff;
const WHITE = 0xffffff;

// The streams, as one sheet of falling water, each in its own colour, with bright streaks running
// down it.
function streams() {
  const way = new THREE.CatmullRomCurve3(FLOW.map(([y, z]) => new THREE.Vector3(0, y, z))).getSpacedPoints(48);
  const positions = [];
  const colors = [];
  const falls = [];
  const indices = [];
  const color = new THREE.Color();
  RAINBOW.forEach((hex, band) => {
    color.set(hex);
    const left = -FALLS.wide / 2 + band * STREAM + GAP / 2;
    const first = positions.length / 3;
    way.forEach(({ y, z }, i) => {
      for (let k = 0; k <= 2; k++) {
        const x = left + (k / 2) * (STREAM - GAP);
        positions.push(x, y, z);
        colors.push(color.r, color.g, color.b);
        falls.push(x, 1 - i / (way.length - 1));
      }
    });
    for (let i = 0; i < way.length - 1; i++) {
      for (let k = 0; k < 2; k++) {
        const a = first + i * 3 + k;
        indices.push(a, a + 3, a + 1, a + 3, a + 4, a + 1);
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('fall', new THREE.Float32BufferAttribute(falls, 2));
  geometry.setIndex(indices);
  const water = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
  water.customProgramCacheKey = () => 'falls';
  water.onBeforeCompile = (shader) => {
    shader.uniforms.fallTime = ALIVE.time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 fall;\nvarying vec2 vFall;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFall = fall;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float fallTime;\nvarying vec2 vFall;')
      .replace(
        '#include <opaque_fragment>',
        `float fallStreak = fract(vFall.y * 2.5 + fallTime * 1.4 + sin(vFall.x * 23.0) * 0.35);
        float fallShine = smoothstep(0.75, 1.0, fallStreak) * (0.6 + 0.4 * sin(vFall.x * 61.0 + fallTime * 3.0));
        outgoingLight = mix(outgoingLight, vec3(1.3), clamp(fallShine, 0.0, 1.0) * 0.6);
        #include <opaque_fragment>`,
      );
  };
  return new THREE.Mesh(geometry, water);
}

// The ledge on its two rocks, with rocks on top where the water springs from, moss at the ends and
// foam where each stream comes down.
function ledge() {
  const kit = new Kit();
  const rock = (r, at, i) => kit.add('base', new THREE.DodecahedronGeometry(r, 1), ROCK[i % 2], { at, rot: [i, i * 2, 0] });
  for (const side of [-1, 1]) {
    const x = side * FALLS.rocks;
    rock(1.3, [x, 1, 0], 0);
    rock(1.15, [x - side * 0.1, 2.6, 0.1], 1);
    rock(1.05, [x + side * 0.1, 3.9, -0.1], 0);
    smiley(kit, { x, y: 0.8, depth: (dx, y) => Math.sqrt(Math.max(0, 1.3 ** 2 - dx ** 2 - (y - 1) ** 2)), size: 0.9 });
    kit.add('base', new THREE.BoxGeometry(2.6, 0.3, FALLS.deep + 0.2), MOSS, { at: [x, TOP + 0.1, 0] });
  }
  kit.add('base', new THREE.BoxGeometry(FALLS.rocks * 2 + 1.4, FALLS.thick, FALLS.deep), ROCK[1], { at: [0, FALLS.high + FALLS.thick / 2, 0] });
  [-0.4, -0.24, -0.08, 0.1, 0.27, 0.42].forEach((x, i) => rock(0.55 + (i % 2) * 0.2, [x * FALLS.wide, TOP + 0.3, -1.05], i));
  RAINBOW.forEach((_, band) => {
    const x = -FALLS.wide / 2 + (band + 0.5) * STREAM;
    for (const [dx, dz, r] of [[-0.21, -0.1, 0.37], [0.25, 0.15, 0.32]]) {
      kit.add('base', new THREE.SphereGeometry(r * STREAM, 10, 6), WHITE, { at: [x + dx * STREAM, 0.05, CURTAIN + dz], scale: [1.2, 0.45, 1] });
    }
  });
  return kit.build();
}

export const waterfall = {
  season: 'spring',
  r: 12,
  bare: (d) => d < 10.5,

  create(world, site) {
    const ground = layout(site);
    const falls = new THREE.Group().add(model(ledge(), { see: true }), streams());
    world.root.add(ground.put(falls, 0, 0));
    const pool = (inner, outer) => new THREE.RingGeometry(inner, outer, 48, 4).rotateX(-Math.PI / 2).scale(FALLS.wide / 2 + 1.4, 1, 1.9).translate(0, 0, CURTAIN);
    world.root.add(ground.decal(pool(0, 1), POOL), ground.decal(pool(0.96, 1.05), 0x7cc4f0, 0.06));
    for (const side of [-1, 1]) world.colliders.push({ dir: ground.dirAt(side * FALLS.rocks, 0), r: 1.1 });

    // Which stream the bell's under, if any, so it changes colour once each time it walks into one.
    const flat = new THREE.Vector2();
    let under = -1;
    function update(t, dt, bell, on) {
      ground.xz(bell.dir, flat);
      const band = Math.floor((flat.x + FALLS.wide / 2) / STREAM);
      const inside = Math.abs(flat.y - CURTAIN) < UNDER && band >= 0 && band < RAINBOW.length && bell.height < groundAt(bell.dir).height + FALLS.high;
      const now = inside ? band : -1;
      if (now >= 0 && now !== under) on('rainbow', pointAt(bell.dir, bell.height + 1, new THREE.Vector3()), { color: RAINBOW[now], freq: CHIMES[now] });
      under = now;
    }
    // A spot to watch from, out in front of the falls.
    return { update, start: ground.dirAt(0, 8) };
  },
};
