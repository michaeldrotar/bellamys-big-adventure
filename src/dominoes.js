import * as THREE from 'three';
import { layout } from './clearing.js';
import { Kit, model } from './props.js';
import { createToppling } from './toppling.js';

// A long line of dominoes curling round in a spiral on the winter snow. Bump one and over it goes,
// knocking down the next, clack after clack, the way it was pushed. A while after the last one
// falls, they hop back up one by one, ready to go again.

// The spiral winds in from `from` to `to` across, round `turns` times, a domino every `gap`.
const SPIRAL = { from: 6, to: 2.2, turns: 1.25, gap: 1.1 };
const SIZE = { width: 0.75, height: 1.3, depth: 0.22 };
// How far over a domino leans on the next one, or lies down at the end of the line.
const LEAN = 1.2;
const FLAT = 1.5;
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
      return { ...spot, tipping };
    });
    const along = new THREE.Vector2();
    // The one it falls onto: the next along the line if it was pushed that way, 1, or back, -1.
    const ahead = (d) => line[line.indexOf(d) + d.way];
    const toppling = createToppling(ground, line, {
      r: 0.3, high: SIZE.height, wait: 10, hop: 0.25, next: 0.1,
      // Away from the bell.
      pushed(d, from) {
        along.set(Math.sin(d.yaw), Math.cos(d.yaw));
        return from.dot(along) < d.x * along.x + d.z * along.y ? 1 : -1;
      },
      fell: (d) => (ahead(d) ? [[ahead(d), d.way]] : []),
      lean: (d) => d.way * (ahead(d)?.state === 'down' ? LEAN : FLAT),
    });
    // The outside end of the line.
    return { update: (t, dt, bell, on) => toppling.update(t, bell, on), start: line[0].dir };
  },
};
