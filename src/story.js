import { NOTES } from './choir.js';
import {
  INK, PEGASUS, PONY, RAINBOW_CSS, art, bell, blanket, blob, bush, cloud, drawCloud, drawHeart, drawHouse, drawStar, drawTower, drawTree, fill, heart,
  horse, mountain, moon, oval, placed, planet, rainbow, rainfall, snooze, star, sun, tree, wing,
} from './paper.js';

// The pop-up book's story, told without a word. The happy Pegasus isn't like the ponies: they race
// while it naps, and dressing up as one of them doesn't help. Sad and alone, it sets off to look
// for somewhere it belongs, spots a little planet with a ringing tower, and meets the bells of
// Wibblewom. Every one of them's different, they love it just as it is, and they all like nothing
// better than a nap under the great belltower.

// A page is 1 wide and `h` tall. On a page, x runs out from the spine at 0 to 1 on the right page or
// -1 on the left, and z from the top of the page at -h/2 down to its bottom, nearest the reader.
export const PAGE = { w: 1, h: 1.15 };

const COLORS = Object.fromEntries(NOTES.map(({ name, color }) => [name, color]));
const GOLD = 0xffc93c;
const TAU = Math.PI * 2;
const ease = (from, to, x) => {
  const k = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return k * k * (3 - 2 * k);
};
const mix = (a, b, k) => a + (b - a) * k;

/* ---------- what's printed on the pages and stood up behind them ---------- */

// Everything here is drawn outward from the spine, and turned round on a left page.
const outward = (side, draw) => (g) => {
  g.scale(side, 1);
  draw(g);
};
const floor = (side, color, draw = () => {}) => art(100, PAGE.h * 100, outward(side, (g) => {
  fill(g, '#fffaf0', 'M0 -58H100V58H0Z');
  const ground = new Path2D('M-9 -54H88Q96 -54 96 -46V46Q96 54 88 54H-9Z');
  fill(g, color, ground);
  g.save();
  g.clip(ground);
  draw(g);
  g.restore();
}), { pivot: [side > 0 ? 0 : 1, 0.5], cut: false });

const SCENE = { w: 86, h: 74 };
const scene = (side, sky, draw, { z = -0.36, slant = 0.16, lean = 0.2 } = {}) => ({
  z, slant, lean,
  art: art(SCENE.w, SCENE.h, outward(side, (g) => {
    const shape = new Path2D(`M-9 0V-58${'a7.5 7.5 0 0 1 15 0'.repeat(6)}V0Z`);
    const wash = g.createLinearGradient(0, -64, 0, 0);
    sky.forEach((color, i) => wash.addColorStop(i / (sky.length - 1), color));
    blob(g, [[shape, wash]], 0.9);
    g.save();
    g.clip(shape);
    draw(g);
    g.restore();
  }), { pivot: [side > 0 ? 0 : 1, 0] }),
});
const hills = (g, ...list) => list.forEach(([color, y, wave, shift]) => {
  const path = new Path2D(`M-9 4V${-y}`);
  for (let x = -9; x <= 90; x += 3) path.lineTo(x, -y - Math.sin(x / 14 + shift) * wave);
  path.lineTo(90, 4);
  path.closePath();
  fill(g, color, path);
});
const flowers = (g, colors, count = 16) => {
  for (let i = 0; i < count; i++) {
    const x = 6 + ((i * 37) % 84);
    const y = -44 + ((i * 53) % 88);
    for (let k = 0; k < 5; k++) fill(g, colors[i % colors.length], oval(x + Math.cos(k * 1.257) * 1.7, y + Math.sin(k * 1.257) * 1.5, 1.2));
    fill(g, '#fff3b0', oval(x, y, 1));
  }
};
const starry = (g, count = 26, color = '#fff6c8') => {
  for (let i = 0; i < count; i++) drawStar(g, 2 + ((i * 29) % 82), -6 - ((i * 47) % 54), 0.1 + (i % 3) * 0.07, color);
};
const path = (g, color, shape) => {
  g.save();
  g.strokeStyle = color;
  g.lineWidth = 13;
  g.stroke(new Path2D(shape));
  g.restore();
};

/* ---------- who's in it ---------- */

const pony = horse(PONY);
const running = horse(PONY, { pose: 'gallop', mood: 'cheer' });
const puzzled = horse(PONY, { mood: 'oh' });
const proud = horse(PEGASUS, { mood: 'smile' });
const asleep = horse(PEGASUS, { pose: 'lie', eyes: 'shut' });
const startled = horse(PEGASUS, { pose: 'lie', mood: 'oh' });
const sad = horse(PEGASUS, { pose: 'lie', eyes: 'sad', mood: 'frown' });
const hopeful = horse(PEGASUS, { pose: 'lie' });
const flying = horse(PEGASUS, { pose: 'gallop' });
const shy = horse(PEGASUS, { mood: 'oh' });
const joyful = horse(PEGASUS, { eyes: 'happy', mood: 'cheer' });
const costume = horse(PONY, { suit: true });

// Everything that stands up on a page: a picture, `size` times as big, standing `at` [x, z] on the
// page, or at [x, y] on scenery `on` the page, `out` in front of it, and turned to look left if it's
// a `flip`. `move(card, now)` poses it, from standing just where it was put, with `now` the time
// `t`, how far the page's tab is pulled, from 0 to 1, as `pull`. Any `parts` move along with it.
const flap = (speed, wide = 0.5, rest = 0.1) => (card, { t }) => (card.rotation.z = rest - (0.5 + 0.5 * Math.sin(t * speed)) * wide);
const wings = (move, size = 1) => ({ art: wing, size, at: [-0.05, 0.29], out: 0.02, move });
const lyingWing = { art: wing, size: 0.8, at: [-0.06, 0.15], out: 0.02, move: (card, { t }) => (card.rotation.z = 0.55 + Math.sin(t * 1.2) * 0.03) };
const bubble = { art: snooze, size: 1, at: [0.36, 0.17], out: 0.03, move: (card, { t }) => card.scale.multiplyScalar(0.35 + 0.65 * Math.abs(Math.sin(t * 0.9))) };
const breathe = (card, { t }) => (card.scale.y *= 1 + Math.sin(t * 1.8) * 0.025);
const drift = (far, speed, phase = 0) => (card, { t }) => (card.position.x += Math.sin(t * speed + phase) * far);
const hopping = (high, speed, phase = 0) => (card, { t, pull }) => {
  const hop = Math.abs(Math.sin(t * speed + phase));
  card.position.y += hop * high * (0.25 + 0.75 * pull);
  card.rotation.z += Math.sin(t * speed + phase) * 0.07;
};
// The ponies march in step as the tab's pulled.
const march = (beat) => (card, { t, pull }) => {
  card.position.x += (pull - 0.5) * 0.12;
  card.position.y += Math.abs(Math.sin(pull * Math.PI * 5 + beat)) * 0.07 + Math.abs(Math.sin(t * 2.2 + beat)) * 0.012;
};
const gallopPast = (behind) => (card, { t, pull }) => {
  card.position.x += (pull - 0.5) * 0.44 - behind;
  card.position.y += Math.abs(Math.sin(pull * 20 + t * 4 + behind * 9)) * 0.05;
  card.rotation.z += Math.sin(pull * 20 + t * 4 + behind * 9) * 0.07;
};
const popUp = (from, high) => (card, { t, pull }) => {
  const up = ease(from, from + 0.3, pull);
  card.position.y += mix(-0.17, high, up) + Math.sin(t * 2.4 + from * 20) * 0.015;
  card.rotation.z += Math.sin(t * 3 + from * 9) * 0.06 * up;
};
const ringing = { eyes: 'happy', mood: 'cheer' };

const day = ['#8fd6ff', '#d9f3ff'];
const dusk = ['#8f7be0', '#ff9fc0', '#ffd79a'];
const night = ['#2c2a6b', '#5a4fc0'];

/* ---------- the story ---------- */

// Each page: its `floor`, the `scenery` standing behind it, everything that pops up (`pops`), its
// `tab`, sliding from one [x, z] to another, and what's heard as the page `opens` and each time the
// tab's pulled past a spot (`pulls`), all by their names in SOUNDS in reader.js.
export const PAGES = [
  // The ponies are all the same, and march in step. The Pegasus isn't, and can't quite.
  {
    floor: floor(-1, '#b7e08a', (g) => (path(g, '#ecd9a4', 'M-10 10C30 4 60 20 104 8'), flowers(g, ['#ffffff', '#ffe39a'], 9))),
    scenery: [scene(-1, day, (g) => {
      drawCloud(g, 54, -44, 0.6);
      hills(g, ['#a5dba0', 20, 5, 1], ['#8ccf7c', 10, 3, 3]);
      for (let x = 2; x < 90; x += 11) blob(g, [[`M${x} 0V-14L${x + 2} -16.5L${x + 4} -14V0Z`, '#fffaf0']], 0.6);
      for (const y of [-5, -11]) blob(g, [[`M-9 ${y}H90v2.4H-9Z`, '#fffaf0']], 0.6);
    })],
    pops: [
      { art: sun, size: 0.6, at: [-0.68, 0.56], on: 0, out: 0.03, move: (card, { t }) => (card.rotation.z += Math.sin(t * 0.6) * 0.3) },
      { art: pony, size: 0.46, at: [-0.83, -0.06], move: march(0) },
      { art: pony, size: 0.46, at: [-0.52, -0.06], move: march(0) },
      { art: pony, size: 0.46, at: [-0.21, -0.06], move: march(0) },
      {
        art: proud, size: 0.52, at: [-0.5, 0.22],
        move: (card, now) => (march(Math.PI / 2)(card, now), (card.rotation.z += Math.sin(now.pull * Math.PI * 5) * 0.16)),
        parts: [wings(flap(2.4, 0.5))],
      },
    ],
    tab: { from: [-0.74, 0.45], to: [-0.26, 0.45] },
    opens: ['trot'],
    pulls: [[0.15, 'clop'], [0.35, 'clop'], [0.55, 'clop'], [0.75, 'clop'], [0.92, 'pony']],
  },
  // It likes a nap, but they gallop past and wake it up.
  {
    floor: floor(1, '#a9dc86', (g) => (path(g, '#e8cf9a', 'M-10 -18C30 -24 70 -10 104 -20'), flowers(g, ['#ffffff', '#ffc4e1'], 9))),
    scenery: [scene(1, day, (g) => {
      drawCloud(g, 30, -46, 0.5);
      hills(g, ['#a5dba0', 24, 6, 4], ['#8ccf7c', 12, 3, 0]);
      drawTree(g, 70, -10, 0.95, '#6fc978', '#9be08a');
      drawTree(g, 52, -14, 0.6, '#7fd488', '#a8e898');
    })],
    pops: [
      { art: running, size: 0.42, at: [0.66, -0.15], move: gallopPast(0) },
      { art: running, size: 0.42, at: [0.66, -0.12], move: gallopPast(0.26) },
      { art: tree('#7bd88a', '#b5ee9a'), size: 0.8, at: [0.14, 0.02] },
      {
        art: asleep, size: 0.72, at: [0.5, 0.2],
        move: (card, now) => ((card.visible = now.pull < 0.35 || now.pull > 0.92), breathe(card, now)), parts: [lyingWing, bubble],
      },
      {
        art: startled, size: 0.72, at: [0.5, 0.2],
        move: (card, { t, pull }) => ((card.visible = pull >= 0.35 && pull <= 0.92), (card.position.y += Math.abs(Math.sin(t * 14)) * 0.02)),
        parts: [{ ...lyingWing, move: flap(14, 0.4, 0.4) }],
      },
    ],
    tab: { from: [0.26, 0.45], to: [0.74, 0.45] },
    opens: ['snore'],
    pulls: [[0.12, 'clop'], [0.25, 'clop'], [0.35, 'neigh'], [0.5, 'clop'], [0.65, 'clop'], [0.8, 'clop'], [0.92, 'yawn']],
  },
  // Dressed up as one of them, its wings won't stay in.
  {
    floor: floor(-1, '#f0cf96', (g) => {
      for (let i = 0; i < 26; i++) placed(g, 4 + ((i * 41) % 90), -46 + ((i * 31) % 92), 1, () => fill(g, '#ffe39a', oval(0, 0, 4, 0.8)), i);
    }),
    scenery: [scene(-1, ['#ffe0b0', '#fff1d0'], (g) => {
      for (let x = -9; x < 90; x += 12) fill(g, x % 24 ? '#e08a72' : '#d87c66', `M${x} 0V-70h12V0Z`);
      blob(g, [['M24 0V-34a16 16 0 0 1 32 0V0Z', '#7a4a5a']], 0.9);
      blob(g, [['M-9 -48H90v3.4H-9Z', '#fffaf0']], 0.6);
      for (const x of [10, 70]) blob(g, [[oval(x, -30, 6), '#cfeeff']], 0.9);
    })],
    pops: [
      { art: puzzled, size: 0.46, at: [-0.84, -0.08], move: (card, { t, pull }) => (card.rotation.z += Math.sin(t * 1.4) * 0.03 - pull * 0.12) },
      { art: puzzled, size: 0.46, at: [-0.17, -0.08], flip: true, move: (card, { t, pull }) => (card.rotation.z += Math.sin(t * 1.4 + 1) * 0.03 + pull * 0.12) },
      {
        art: proud, size: 0.78, at: [-0.5, 0.12], move: breathe,
        parts: [
          { ...wings((card, { t, pull }) => {
            const out = 1 - ease(0.25, 0.4, pull) + ease(0.82, 0.92, pull) * 1.25;
            card.scale.multiplyScalar(Math.max(0.01, out));
            card.rotation.z = pull > 0.82 ? Math.sin(t * 16) * 0.25 : 0.2 + Math.sin(t * 2) * 0.08;
          }), out: 0.05 },
          { art: costume, size: 1, at: [0, 0], out: 0.035, move: (card, { t, pull }) => {
            const on = ease(0, 0.6, pull);
            card.position.set((1 - on) * -0.02, (1 - on) * 0.36, card.position.z);
            card.rotation.z = (1 - on) * (0.18 + Math.sin(t * 2) * 0.05);
          } },
        ],
      },
    ],
    tab: { from: [-0.74, 0.45], to: [-0.26, 0.45] },
    opens: ['pony'],
    pulls: [[0.2, 'rustle'], [0.5, 'rustle'], [0.84, 'boing'], [0.96, 'neigh']],
  },
  // All alone under a cloud, till a star comes out to show the way.
  {
    floor: floor(1, '#9fb3c8', (g) => {
      fill(g, '#8ba2ba', oval(20, -30, 34, 12));
      for (const [x, y, r] of [[34, 22, 17], [74, 2, 11], [66, 38, 13]]) fill(g, '#c4e4f5', oval(x, y, r, r * 0.45));
    }),
    scenery: [scene(1, ['#7f8fb0', '#c3cfe0'], (g) => {
      hills(g, ['#93a6bd', 26, 7, 2], ['#8297b0', 12, 4, 5]);
      // The others, off playing together far away.
      for (const x of [14, 24, 34]) placed(g, x, -32, 0.13, () => horse(PONY, { pose: 'gallop' }).draw(g));
    })],
    pops: [
      {
        art: star, size: 0.9, at: [0.27, 0.55], on: 0, out: 0.05,
        move: (card, { t, pull }) => (card.scale.multiplyScalar(Math.max(0.01, ease(0.5, 0.85, pull) * (1 + Math.sin(t * 4) * 0.12))), (card.rotation.z += Math.sin(t * 1.5) * 0.25)),
      },
      {
        art: cloud('#8f9bb8', { eyes: 'sad', mood: 'frown' }), size: 1.05, at: [0.44, 0.36], on: 0, out: 0.14,
        move: (card, now) => (drift(0.012, 1.1)(card, now), (card.position.x += ease(0.1, 0.9, now.pull) * 0.38)),
        parts: [0, 0.5].map((phase) => ({
          art: rainfall, size: 0.9, at: [-0.02, -0.06], out: -0.01,
          move: (card, { t, pull }) => {
            const fall = (t * 0.9 + phase) % 1;
            card.visible = pull < 0.7;
            card.position.y -= 0.05 + fall * 0.24;
            card.scale.multiplyScalar(Math.sin(fall * Math.PI) * 0.4 + 0.6);
          },
        })),
      },
      { art: sad, size: 0.76, at: [0.44, 0.17], move: (card, now) => ((card.visible = now.pull < 0.6), breathe(card, now)), parts: [lyingWing] },
      {
        art: hopeful, size: 0.76, at: [0.44, 0.17], flip: true,
        move: (card, { t, pull }) => ((card.visible = pull >= 0.6), (card.rotation.z += 0.05 + Math.sin(t * 2) * 0.02)), parts: [{ ...lyingWing, move: flap(5, 0.4, 0.3) }],
      },
    ],
    tab: { from: [0.26, 0.45], to: [0.74, 0.45] },
    opens: ['rain', 'sigh'],
    pulls: [[0.3, 'puff'], [0.6, 'hello'], [0.8, 'twinkle']],
  },
  // Off it flies, over the mountains, to look for somewhere it belongs.
  {
    floor: floor(-1, '#8fd3c8', (g) => {
      path(g, '#6fc0dc', 'M-10 30C20 34 30 0 60 4S80 -30 104 -34');
      for (let i = 0; i < 8; i++) drawTree(g, 10 + ((i * 47) % 80), -30 + ((i * 29) % 40), 0.24, '#5fb48a', '#8fd6a0');
    }),
    scenery: [scene(-1, dusk, (g) => {
      fill(g, '#fff1a8', oval(30, -26, 11));
      drawCloud(g, 66, -48, 0.55, '#ffd9e6');
      hills(g, ['#b79be0', 20, 6, 0], ['#9a86d6', 10, 4, 2]);
    })],
    pops: [
      { art: mountain('#a78fd8'), size: 0.72, at: [-0.7, -0.2] },
      { art: mountain('#8f7bcb'), size: 0.6, at: [-0.28, -0.16] },
      { art: cloud('#ffe6ef'), size: 0.62, at: [-0.24, 0.2], on: 0, out: 0.2, move: drift(0.03, 0.7) },
      {
        art: flying, size: 0.62, at: [-0.68, 0.1], on: 0, out: 0.16,
        move: (card, { t, pull }) => {
          card.position.x += pull * 0.42;
          card.position.y += Math.sin(pull * Math.PI * 0.62) * 0.2 + Math.sin(t * 2.2) * 0.02;
          card.rotation.z += 0.32 - pull * 0.34;
        },
        parts: [wings(flap(7, 1.1, 0.5), 1.1)],
      },
      { art: cloud('#ffffff'), size: 0.72, at: [-0.6, -0.02], move: (card, now) => (drift(0.04, 0.6, 2)(card, now), (card.position.y += 0.05)) },
    ],
    tab: { from: [-0.74, 0.45], to: [-0.26, 0.45] },
    opens: ['swoosh'],
    pulls: [[0.2, 'swoosh'], [0.55, 'swoosh'], [0.9, 'twinkle']],
  },
  // There in the night is a little planet, with a tower that rings.
  {
    floor: floor(1, '#4a4398', (g) => {
      for (let i = 0; i < 24; i++) drawStar(g, 5 + ((i * 37) % 88), -44 + ((i * 53) % 90), 0.12 + (i % 3) * 0.08, '#fff1a8');
      drawCloud(g, 24, 34, 1, '#6a61bf');
      drawCloud(g, 76, 20, 0.8, '#6a61bf');
    }),
    scenery: [scene(1, night, (g) => {
      starry(g);
      drawCloud(g, 70, -2, 1.2, '#7a70cf');
      drawCloud(g, 20, 0, 1.1, '#6a61bf');
    })],
    pops: [
      {
        art: planet, size: 0.72, at: [0.53, 0.33], on: 0, out: 0.06,
        move: (card, { t, pull }) => {
          card.rotation.z += t * 0.08 - pull * TAU;
          card.scale.multiplyScalar(1 + Math.sin(pull * TAU * 2) * 0.05);
        },
      },
      {
        art: flying, size: 0.42, at: [0.15, 0.4], on: 0, out: 0.17,
        move: (card, { t }) => ((card.position.y += Math.sin(t * 2) * 0.03), (card.rotation.z += Math.sin(t * 1.3) * 0.06)), parts: [wings(flap(7, 1.1, 0.5), 1.1)],
      },
      { art: cloud('#8f86dc', { eyes: 'shut' }), size: 0.9, at: [0.72, 0.02], move: drift(0.04, 0.5) },
      { art: cloud('#a59cea'), size: 0.8, at: [0.3, 0.14], move: drift(0.05, 0.6, 2) },
    ],
    tab: { from: [0.26, 0.45], to: [0.74, 0.45] },
    opens: ['twinkle'],
    pulls: [[0.25, 'ring'], [0.5, 'tower'], [0.75, 'ring'], [0.98, 'tower']],
  },
  // Somebody's behind the bush, just as curious.
  {
    floor: floor(-1, '#a8e8b0', (g) => (path(g, '#fff0c2', 'M104 26C70 20 40 34 -10 22'), flowers(g, ['#ff8fb8', '#ffe156', '#ffffff', '#c9a0ff'], 18))),
    scenery: [scene(-1, ['#ffc4e1', '#fff0f6'], (g) => {
      hills(g, ['#c4f0a8', 24, 6, 1], ['#a0e29a', 12, 4, 4]);
      drawHouse(g, 70, -14, 0.8, '#c9b3ff');
      drawHouse(g, 46, -18, 0.62, '#9fe3ff');
      drawTree(g, 22, -14, 0.8);
      drawTree(g, 84, -20, 0.55);
    })],
    pops: [
      { art: bell(COLORS.C, ringing), size: 0.62, at: [-0.47, -0.02], move: popUp(0.05, 0.13) },
      { art: bell(COLORS['high G'], { ...ringing, hat: 'top' }), size: 0.62, at: [-0.3, -0.02], move: popUp(0.3, 0.16) },
      { art: bell(COLORS.E, { ...ringing, hat: 'flower' }), size: 0.62, at: [-0.13, -0.02], move: popUp(0.6, 0.13) },
      { art: bush(), size: 0.74, at: [-0.3, 0.06], move: (card, { t, pull }) => (card.rotation.z += Math.sin(t * 9) * 0.012 * (1.2 - pull)) },
      {
        art: shy, size: 0.62, at: [-0.74, 0.21],
        move: (card, { t, pull }) => ((card.position.x += pull * 0.05), (card.rotation.z += 0.08 - pull * 0.08 + Math.sin(t * 1.6) * 0.02)), parts: [wings(flap(3, 0.3, 0.2))],
      },
    ],
    tab: { from: [-0.74, 0.45], to: [-0.26, 0.45] },
    opens: ['rustle', 'giggle'],
    pulls: [[0.2, 'C'], [0.45, 'G'], [0.75, 'E'], [0.95, 'giggle']],
  },
  // They all put on wings to be like their new friend.
  {
    floor: floor(1, '#a8e8b0', (g) => (path(g, '#fff0c2', 'M-10 22C30 12 60 34 104 24'), flowers(g, ['#ff8fb8', '#ffe156', '#ffffff', '#c9a0ff'], 18))),
    scenery: [scene(1, ['#ffc4e1', '#fff0f6'], (g) => {
      hills(g, ['#c4f0a8', 22, 5, 5], ['#a0e29a', 12, 4, 2]);
      drawTree(g, 14, -16, 0.7);
      drawHouse(g, 40, -16, 0.7, '#fff1a8');
      drawHouse(g, 66, -14, 0.82, '#ffb3d9');
    })],
    pops: [
      ...[0, 1, 2, 3].map((i) => ({
        art: heart, size: 0.5 + (i % 2) * 0.22, at: [0.18 + i * 0.17, 0.28 + (i % 2) * 0.08], on: 0, out: 0.1 + i * 0.02,
        move: (card, { t, pull }) => {
          const up = ease(i * 0.12, i * 0.12 + 0.5, pull);
          card.position.y += up * 0.22 + Math.sin(t * 2 + i * 2) * 0.015;
          card.scale.multiplyScalar(Math.max(0.01, up * (1 + Math.sin(t * 5 + i) * 0.08)));
        },
      })),
      { art: bell(COLORS.F, { ...ringing, wings: true }), size: 0.6, at: [0.16, -0.1], move: hopping(0.14, 3.4, 1) },
      { art: bell(COLORS.G, { ...ringing, wings: true, hat: 'party' }), size: 0.6, at: [0.85, -0.1], move: hopping(0.14, 3.4, 2.2) },
      { art: joyful, size: 0.76, at: [0.37, 0.12], move: hopping(0.08, 3.4), parts: [wings(flap(6, 0.9, 0.35), 1.1)] },
      { art: bell(GOLD, { ...ringing, wings: true }), size: 0.8, at: [0.76, 0.16], move: hopping(0.1, 3.4, Math.PI / 2) },
    ],
    tab: { from: [0.26, 0.45], to: [0.74, 0.45] },
    opens: ['hello', 'giggle'],
    pulls: [[0.25, 'chime'], [0.5, 'giggle'], [0.85, 'cheer']],
  },
  // A party by the great belltower, with a rainbow, and even a pony come to see.
  {
    floor: floor(-1, '#c4f0a8', (g) => {
      fill(g, '#e9dcff', oval(0, -14, 52, 30));
      fill(g, '#ffffff', oval(0, -14, 40, 22));
      for (let i = 0; i < 40; i++) placed(g, 8 + ((i * 37) % 84), -46 + ((i * 53) % 92), 1, () => fill(g, RAINBOW_CSS[i % 7], 'M-1 -0.6h2v1.2h-2Z'), i);
    }),
    scenery: [
      scene(-1, day, (g) => {
        drawCloud(g, 70, -46, 0.5);
        hills(g, ['#c4f0a8', 16, 5, 1], ['#a0e29a', 8, 3, 4]);
        for (let i = 0; i < 8; i++) fill(g, RAINBOW_CSS[i % 7], `M${i * 11} ${-52 + Math.sin((i / 7) * Math.PI) * 9}h8l-4 8Z`);
      }),
      { z: -0.17, slant: 0.2, lean: 0.12, art: art(34, 88, (g) => drawTower(g, 0.86), { pivot: [1, 0] }) },
    ],
    pops: [
      { art: rainbow, size: 0.72, at: [-0.5, 0.02], on: 0, out: 0.05, move: (card, { t, pull }) => (card.rotation.z += (1 - ease(0, 0.85, pull)) * 2.7 + Math.sin(t * 1.5) * 0.01) },
      { art: horse(PONY, { eyes: 'happy', mood: 'cheer' }), size: 0.44, at: [-0.83, -0.12], move: hopping(0.07, 4, 1) },
      { art: bell(COLORS.D, ringing), size: 0.56, at: [-0.52, -0.1], move: hopping(0.12, 4, 0.5) },
      { art: bell(COLORS.C, { ...ringing, hat: 'party' }), size: 0.6, at: [-0.82, 0.18], move: hopping(0.12, 4, 2) },
      { art: joyful, size: 0.68, at: [-0.52, 0.18], move: hopping(0.12, 4), parts: [wings(flap(8, 0.9, 0.35), 1.1)] },
      { art: bell(COLORS['high G'], { ...ringing, hat: 'top' }), size: 0.56, at: [-0.18, 0.2], move: hopping(0.12, 4, 2.6) },
    ],
    tab: { from: [-0.74, 0.45], to: [-0.26, 0.45] },
    opens: ['fanfare'],
    pulls: [[0.2, 'chime'], [0.4, 'chime'], [0.6, 'chime'], [0.82, 'cheer']],
  },
  // And then a nap, all together, just as everyone there likes it.
  {
    floor: floor(1, '#5f7fb0', (g) => {
      fill(g, '#8f8ad0', oval(0, -14, 52, 30));
      fill(g, '#a8a2e0', oval(0, -14, 40, 22));
      flowers(g, ['#a8b8ff', '#d0b8ff'], 12);
    }),
    scenery: [
      scene(1, night, (g) => {
        starry(g, 30);
        hills(g, ['#4a5f9a', 16, 5, 4], ['#40548c', 8, 3, 1]);
        drawHouse(g, 74, -8, 0.6, '#8f86dc');
      }),
      {
        z: -0.17, slant: 0.2, lean: 0.12,
        art: art(34, 88, (g) => {
          drawTower(g, 0.86);
          g.globalCompositeOperation = 'source-atop';
          fill(g, 'rgb(44 42 107 / 0.42)', 'M-60 10V-100H60V10Z');
          g.globalCompositeOperation = 'source-over';
          for (const y of [-12, -20, -28]) fill(g, '#fff1a8', oval(9, y, 1.7, 2.3));
          fill(g, '#ffe39a', 'M0 0v-9.4a3.9 3.9 0 0 1 3.9 3.9V0Z');
        }, { pivot: [0, 0] }),
      },
    ],
    pops: [
      { art: moon, size: 0.62, at: [0.66, 0.5], on: 0, out: 0.05, move: (card, { t }) => (card.rotation.z += Math.sin(t * 0.8) * 0.12) },
      ...[0.36, 0.5, 0.82].map((x, i) => ({
        art: star, size: 0.4, at: [x, 0.72], on: 0, out: 0.12,
        move: (card, { t, pull }) => ((card.position.y -= ease(i * 0.15, 0.5 + i * 0.2, pull) * (0.18 + (i % 2) * 0.1)), (card.rotation.z += Math.sin(t * 1.2 + i * 2) * 0.2)),
      })),
      { art: bell(COLORS.A, { eyes: 'shut' }), size: 0.56, at: [0.27, 0.02], move: (card, now) => (breathe(card, now), (card.rotation.z += -0.12)) },
      { art: bell(COLORS.E, { eyes: 'shut', hat: 'flower' }), size: 0.56, at: [0.86, 0.04], move: (card, now) => (breathe(card, now), (card.rotation.z += 0.14)) },
      { art: asleep, size: 0.94, at: [0.5, 0.13], move: breathe, parts: [lyingWing, { ...bubble, at: [0.35, 0.16] }] },
      { art: bell(GOLD, { eyes: 'shut' }), size: 0.52, at: [0.38, 0.2], move: (card, now) => (breathe(card, now), (card.rotation.z += -0.2)) },
      { art: blanket, size: 0.86, at: [0.53, 0.26], move: (card, { t, pull }) => (card.position.y += mix(-0.31, -0.1, ease(0, 0.9, pull)) + Math.sin(t * 1.8) * 0.004) },
    ],
    tab: { from: [0.26, 0.45], to: [0.74, 0.45] },
    opens: ['snore', 'lullaby'],
    pulls: [[0.2, 'G'], [0.4, 'E'], [0.6, 'D'], [0.8, 'C'], [0.95, 'yawn']],
  },
];

/* ---------- the covers ---------- */

export const COVER = { w: PAGE.w + 0.04, h: PAGE.h + 0.07 };
const board = (side, draw) => art(COVER.w * 100, COVER.h * 100, (g) => {
  const [w, h] = [COVER.w * 100, COVER.h * 100];
  g.translate((side * w) / 2, 0);
  fill(g, '#7a52d1', `M${-w} ${-h}h${2 * w}v${2 * h}h${-2 * w}Z`);
  fill(g, '#6741bd', `M${side * (w / 2)} ${-h}h${-side * 9}v${2 * h}h${side * 9}Z`);
  g.translate(side * 4, 0);
  g.strokeStyle = '#ffd34d';
  g.lineWidth = 1.6;
  g.stroke(new Path2D('M-36 -55H36Q42 -55 42 -49V49Q42 55 36 55H-36Q-42 55 -42 49V-49Q-42 -55 -36 -55Z'));
  for (const x of [-34, 34]) for (const y of [-46, 46]) drawStar(g, x, y, 0.6, '#ffd34d');
  draw(g);
}, { pivot: [side > 0 ? 0 : 1, 0.5], cut: false });
// A round picture framed in gold.
const porthole = (g, y, r, sky, draw) => {
  g.save();
  fill(g, sky, oval(0, y, r));
  g.clip(oval(0, y, r));
  draw();
  g.restore();
  g.strokeStyle = '#ffd34d';
  g.lineWidth = 2.6;
  g.stroke(oval(0, y, r));
  g.strokeStyle = INK;
};
export const COVERS = {
  front: board(1, (g) => {
    porthole(g, -4, 36, '#a8e0ff', () => {
      placed(g, 0, 22, [1.02, 1.02], () => rainbow.draw(g));
      fill(g, '#a0e29a', oval(0, 38, 60, 22));
      placed(g, 17, 20, 0.52, () => drawTower(g));
      drawCloud(g, -22, -22, 0.6);
    });
    placed(g, -7, 41, 0.98, () => {
      placed(g, -5, -29, 1.05, () => wing.draw(g));
      joyful.draw(g);
      placed(g, -5, -29, 1.05, () => wing.draw(g), 0.3);
    });
  }),
  back: board(-1, (g) => {
    porthole(g, 0, 26, '#4a4398', () => {
      for (let i = 0; i < 12; i++) drawStar(g, -22 + ((i * 17) % 46), -22 + ((i * 11) % 30), 0.14, '#fff1a8');
      placed(g, 12, -12, 0.42, () => moon.draw(g));
      fill(g, '#7a70cf', oval(0, 32, 40, 18));
      placed(g, -3, 18, 0.52, () => asleep.draw(g));
      placed(g, -11, 21, 0.36, () => bell(GOLD, { eyes: 'shut' }).draw(g));
    });
    drawHeart(g, 0, 40, 0.6, '#ff8fb8');
  }),
};
