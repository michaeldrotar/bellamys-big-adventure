import * as THREE from 'three';
import { layout } from './clearing.js';
import { Kit, model } from './props.js';
import { arcBetween } from './sphere.js';
import { groundAt } from './terrain.js';

// A long line of dominoes curling round in a spiral on the winter snow. Bump one and over it goes,
// knocking down the next, clack after clack, the way it was pushed. A while after the last one
// falls, they hop back up one by one, ready to go again.

// The spiral winds in from `from` to `to` across, round `turns` times, a domino every `gap`.
const SPIRAL = { from: 6, to: 2.2, turns: 1.25, gap: 1.1 };
const SIZE = { width: 0.75, height: 1.3, depth: 0.22 };
// How long a domino takes to fall and to knock the next, how far over it leans on the next one
// or lies down at the end of the line, how long they all lie there, and how long each takes to
// stand back up, one after the next.
const FALL = 0.3;
const KNOCK = 0.12;
const LEAN = 1.2;
const FLAT = 1.5;
const WAIT = 10;
const RISE = 0.35;
const NEXT = 0.1;
const COLORS = [0xff8fb8, 0xfff08a, 0x9fd8ff, 0xc9a0ff, 0xa8f0c6, 0xffc29e];

// Where the dominoes stand, with the way along the line from each.
function spiral() {
  const spots = [];
  const { from, to, turns, gap } = SPIRAL;
  const end = turns * Math.PI * 2;
  const shrink = (from - to) / end;
  for (let a = 0; a <= end; ) {
    const r = from - shrink * a;
    spots.push({ x: Math.cos(a) * r, z: Math.sin(a) * r });
    a += gap / Math.hypot(r, shrink);
  }
  return spots.map((s, i) => {
    const [a, b] = i < spots.length - 1 ? [s, spots[i + 1]] : [spots[i - 1], s];
    return { ...s, yaw: Math.atan2(b.x - a.x, b.z - a.z) };
  });
}

// A domino on its side, with pips on both faces, to tip over from its foot.
export function domino(color = COLORS[0], top = 2, bottom = 3) {
  const { width, height, depth } = SIZE;
  const kit = new Kit();
  kit.add('base', new THREE.BoxGeometry(width, height, depth), color, { at: [0, height / 2, 0] });
  for (const face of [-1, 1]) {
    const z = face * (depth / 2 + 0.005);
    kit.add('base', new THREE.BoxGeometry(width * 0.7, 0.04, 0.01), 0xffffff, { at: [0, height / 2, z] });
    [[top, 0.72], [bottom, 0.28]].forEach(([pips, y]) => {
      for (let p = 0; p < pips; p++) {
        const x = (p - (pips - 1) / 2) * width * 0.27;
        kit.add('base', new THREE.SphereGeometry(width * 0.08, 8, 6), 0xffffff, { at: [x, y * height, z], scale: [1, 1, 0.3] });
      }
    });
  }
  const tipping = model(kit.build());
  const stand = new THREE.Group().add(tipping);
  return { stand, tipping };
}

export const dominoes = {
  season: 'winter',
  r: 7.5,
  bare: (d) => d < 7,

  create(world, site, rng) {
    const ground = layout(site);
    const line = spiral().map((spot, i) => {
      const { stand, tipping } = domino(COLORS[i % COLORS.length], 1 + Math.floor(rng() * 3), 1 + Math.floor(rng() * 3));
      world.root.add(ground.put(stand, spot.x, spot.z, 0, spot.yaw));
      const dir = ground.dirAt(spot.x, spot.z);
      // Standing `up`, `down` or `rising`, and since when; which way it was pushed (1 along the
      // line, -1 back) and how far into the chain it is; when it's due to be knocked over; and
      // how far over it was leaning when it started to rise.
      return { ...spot, dir, floor: groundAt(dir).height, tipping, state: 'up', at: 0, push: 0, step: 0, due: Infinity, lean: 0 };
    });
    const along = new THREE.Vector2();
    const from = new THREE.Vector2();
    // When the last one fell.
    let last = Infinity;

    function topple(d, push, step, t, on) {
      Object.assign(d, { state: 'down', at: t, push, step, due: Infinity });
      last = t;
      on('clack', ground.spot(d.x, d.z, 0.5), step);
      const next = line[line.indexOf(d) + push];
      if (next?.state === 'up' && next.due === Infinity) Object.assign(next, { due: t + KNOCK, push, step: step + 1 });
    }

    function update(t, dt, bell, on) {
      for (const d of line) {
        if (d.state !== 'up') continue;
        if (d.due <= t) {
          topple(d, d.push, d.step, t, on);
        } else if (arcBetween(bell.dir, d.dir) < bell.radius + 0.3 && bell.height < d.floor + SIZE.height) {
          // Over it goes, away from the bell.
          ground.xz(bell.dir, from);
          along.set(Math.sin(d.yaw), Math.cos(d.yaw));
          topple(d, from.dot(along) < d.x * along.x + d.z * along.y ? 1 : -1, 0, t, on);
        }
      }
      // A while after the last one fell, they hop back up, one after the next.
      if (t - last > WAIT) {
        line.filter((d) => d.state === 'down').forEach((d, k) => Object.assign(d, { state: 'rising', at: t + k * NEXT, step: k, lean: d.tipping.rotation.x }));
        last = Infinity;
      }
      line.forEach((d, i) => {
        if (d.state === 'down') {
          // Leaning on the next one, or lying down at the end of the line.
          const lies = line[i + d.push]?.state === 'down' ? LEAN : FLAT;
          d.tipping.rotation.x = d.push * lies * Math.min(1, ((t - d.at) / FALL) ** 2);
        } else if (d.state === 'rising' && t >= d.at) {
          const k = Math.min(1, (t - d.at) / RISE);
          d.tipping.rotation.x = d.lean * (1 - k);
          d.tipping.position.y = Math.sin(k * Math.PI) * 0.25;
          if (k < 1) return;
          d.state = 'up';
          on('standup', ground.spot(d.x, d.z, 0.5), d.step);
        }
      });
    }
    // The outside end of the line.
    return { update, start: line[0].dir };
  },
};
