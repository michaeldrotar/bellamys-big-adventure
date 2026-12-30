import * as THREE from 'three';
import { RAINBOW } from './pegasus.js';

// Paper pictures for the pop-up book, drawn by hand on canvases the first time they're needed.
// Each `art` is a picture on a sheet `w` by `h`, drawn from its `pivot` (a share of the way across
// and up it), which is where it stands or turns, with x to the right and y down, 100 to a page's
// width. Cut-out ones get a white paper edge all round.

export const INK = '#3a2147';
const CREAM = '#fffaf0';
const EDGE = 1.5;
const css = (color) => `#${color.toString(16).padStart(6, '0')}`;
export const RAINBOW_CSS = RAINBOW.map(css);

export const art = (w, h, draw, { pivot = [0.5, 0], cut = true } = {}) => ({ w, h, draw, pivot, cut });

function sheet(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width);
  canvas.height = Math.ceil(height);
  return canvas;
}

// Draw a picture at `sharp` pixels to a page's width.
function paintArt({ w, h, draw, pivot, cut }, sharp) {
  const picture = sheet((w / 100) * sharp, (h / 100) * sharp);
  const { width, height } = picture;
  const g = picture.getContext('2d');
  g.scale(width / w, height / h);
  g.translate(w * pivot[0], h * (1 - pivot[1]));
  g.lineJoin = g.lineCap = 'round';
  g.strokeStyle = INK;
  draw(g);
  if (!cut) return picture;
  // The paper edge: the picture's shape in white, a little way out in every direction, behind it.
  const shape = sheet(width, height);
  const s = shape.getContext('2d');
  s.drawImage(picture, 0, 0);
  s.globalCompositeOperation = 'source-in';
  s.fillStyle = CREAM;
  s.fillRect(0, 0, width, height);
  const cutout = sheet(width, height);
  const c = cutout.getContext('2d');
  const out = (EDGE / w) * width;
  for (let i = 0; i < 16; i++) c.drawImage(shape, Math.cos((i / 8) * Math.PI) * out, Math.sin((i / 8) * Math.PI) * out);
  c.drawImage(picture, 0, 0);
  return cutout;
}

// A texture for a picture, blank until it's painted by `paint(sharp)`, and again after a `blank()`.
// Its canvas is let go once the graphics card has it.
export function paperTexture(picture) {
  const texture = new THREE.Texture();
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.userData.paint = (sharp) => {
    const canvas = paintArt(picture, sharp);
    texture.dispose();
    texture.image = canvas;
    texture.needsUpdate = true;
    texture.onUpdate = () => (canvas.width = canvas.height = 0);
  };
  texture.userData.blank = () => {
    texture.dispose();
    texture.image = null;
    texture.version = 0;
  };
  return texture;
}

/* ---------- shapes ---------- */

export const oval = (x, y, rx, ry = rx, turn = 0) => {
  const path = new Path2D();
  path.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  return path;
};

// A line with round ends, `r` thick either side.
export const limb = (x1, y1, x2, y2, r) => {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const path = new Path2D();
  path.arc(x1, y1, r, a + Math.PI / 2, a + Math.PI * 1.5);
  path.arc(x2, y2, r, a - Math.PI / 2, a + Math.PI / 2);
  path.closePath();
  return path;
};

// A shape to draw, from a path or how it's written.
const outline = (path) => (typeof path === 'string' ? new Path2D(path) : path);
export const fill = (g, color, path) => {
  g.fillStyle = color;
  g.fill(outline(path));
};

// Shapes, each [path, colour], inked round the outside as if they were one.
export function blob(g, shapes, ink = 1.3) {
  g.lineWidth = ink * 2;
  for (const [path] of shapes) g.stroke(outline(path));
  for (const [path, color] of shapes) fill(g, color, path);
}
const allIn = (color, paths) => paths.map((path) => [path, color]);

// Draw something moved to x, y, turned, and `size` times as big, or [across, down] times.
export function placed(g, x, y, size, draw, turn = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  const [across, down = across] = [size].flat();
  g.scale(across, down);
  draw(g);
  g.restore();
}

const line = (g, width, path, color = INK) => {
  g.save();
  g.lineWidth = width;
  g.strokeStyle = color;
  g.stroke(new Path2D(path));
  g.restore();
};

/* ---------- faces ---------- */

// An eye `size` big: open wide, shut and fast asleep, squeezed up happy, or sad with a tear.
function eye(g, x, y, size, look) {
  placed(g, x, y, size, () => {
    if (look === 'shut') return line(g, 1.3, 'M-2.8 0q2.8 2.8 5.6 0');
    if (look === 'happy') return line(g, 1.3, 'M-2.8 1.2q2.8 -4 5.6 0');
    fill(g, INK, oval(0, 0, 2.3, 3.2));
    fill(g, '#fff', oval(0.8, -1.2, 0.9, 1.1));
    if (look !== 'sad') return;
    line(g, 1.1, 'M-3 -4.6q2.6 -1.2 5 -2.6');
    fill(g, '#7fd4ff', oval(-1.6, 6, 1.3, 2));
  });
}

const MOUTHS = { smile: 'M-2.4 0q2.4 2.8 4.8 0', frown: 'M-2.2 1.6q2.2 -2.6 4.4 0' };
function mouth(g, x, y, size, mood) {
  placed(g, x, y, size, () => {
    if (mood === 'oh') return fill(g, '#a8436b', oval(0, 1, 1.5, 1.9));
    if (mood !== 'cheer') return line(g, 1.2, MOUTHS[mood]);
    fill(g, '#a8436b', 'M-3 -0.4h6q-0.4 4.2 -3 4.2t-3 -4.2Z');
  });
}

/* ---------- characters ---------- */

export const PEGASUS = { coat: '#ffffff', hoof: '#ffd34d', snout: '#ffe0ec', hair: RAINBOW_CSS };
export const PONY = { coat: '#c9a27e', hoof: '#7a5a48', snout: '#e2c4a6', hair: Array(5).fill('#7a5a48') };

// How a horse stands, lies down or flies: the middle of its body, its head, and its legs, the far
// ones first, each from hip to hoof.
const POSES = {
  stand: { body: [-2, -23], head: [18, -46], legs: [[-8, -16, -7, -4], [12, -16, 13, -4], [-13, -16, -14, -3], [7, -16, 6, -3]] },
  gallop: { body: [-2, -25], head: [19, -47], legs: [[-9, -19, -20, -9], [11, -19, 22, -12], [-12, -19, -25, -14], [8, -19, 18, -7]] },
  lie: { body: [-2, -12], head: [21, -19], legs: [[-10, -5, 0, -3], [10, -5, 23, -3]] },
};

// A little horse looking to the right. In a `suit`, it's just the coat and mane, for dressing up in.
export const horse = (look, { pose = 'stand', eyes = 'open', mood = 'smile', suit = false } = {}) =>
  art(84, 78, (g) => {
    const { body: [bx, by], head: [hx, hy], legs } = POSES[pose];
    const { coat, hoof, snout, hair } = look;
    if (!suit) {
      blob(g, hair.map((color, i) => [oval(bx - 18 - i * 2.4, Math.min(-3, by - 6 + i * 3.4 + Math.sin(i) * 1.5), 4.8 - i * 0.25), color]));
    }
    const half = legs.length / 2;
    const leg = ([x1, y1, x2, y2]) => limb(x1, y1, x2, y2, 3.3);
    const foot = ([, , x, y]) => oval(x, y, 3.7, 3);
    blob(g, [...allIn(coat, legs.slice(0, half).map(leg)), ...allIn(hoof, legs.slice(0, half).map(foot))]);
    if (!suit) for (const far of legs.slice(0, half)) fill(g, 'rgb(58 33 71 / 0.12)', leg(far));
    const near = legs.slice(half);
    blob(g, [
      ...allIn(coat, near.map(leg)), ...allIn(hoof, near.map(foot)),
      ...allIn(coat, [
        oval(bx, by, 17.5, 11.5), oval(bx + 11, by - 3, 9, 9.5), limb(bx + 12, by - 7, hx - 3, hy + 4, suit ? 7.6 : 6.6),
        ...(suit ? [] : [`M${hx - 8} ${hy - 7}l-0.5 -11l8 6Z`, oval(hx, hy, 11.5, 10.5)]),
      ]),
    ]);
    if (suit) {
      // Stitched together from patches.
      fill(g, '#e2c4a6', oval(bx - 6, by - 2, 5, 4.4, 0.3));
      line(g, 0.9, `M${bx - 13} ${by - 6}l3 2m-4 2l3 1m16 -8l3 2m-4 2l3 1`, '#fffaf0');
    }
    // The mane, from between its ears down its neck.
    blob(g, hair.map((color, i) => {
      const k = i / (hair.length - 1);
      return [oval(hx + 1 - k * (hx - bx - 3) - Math.sin(k * Math.PI) * 4, hy - 11 + k * (by - hy - 1), 4.7), color];
    }));
    if (suit) return;
    blob(g, [[oval(hx + 9.5, hy + 4, 7, 5.8), snout]]);
    fill(g, '#8a4f7d', oval(hx + 12.6, hy + 1.8, 0.9));
    fill(g, 'rgb(255 143 184 / 0.75)', oval(hx - 0.5, hy + 5.4, 2.8, 1.9));
    eye(g, hx + 3, hy - 1, 1.15, eyes);
    mouth(g, hx + 9, hy + 5.6, 0.95, mood);
  }, { pivot: [0.52, 0.03] });

// The Pegasus's wing, spread up and back from where it joins on.
export const wing = art(48, 46, (g) => {
  const shades = ['#c2ecff', '#d9ccff', '#ffd6ec', '#fff0f7', '#ffffff'];
  blob(g, shades.map((shade, i) => {
    const a = Math.PI + 0.12 + i * 0.27;
    const long = 25 + i * 2;
    return [limb(0, 0, Math.cos(a) * long, Math.sin(a) * long, 4.6), shade];
  }), 1.1);
}, { pivot: [0.84, 0.18] });

const BELL = 'M0 -32.5C-9 -32.5 -11 -24.5 -11 -17.5l-1 6c-2 2 -4 3 -4 5h32c0 -2 -2 -3 -4 -5l-1 -6c0 -7 -2 -15 -11 -15Z';
const HATS = {
  party(g) {
    blob(g, [['M-7 -31L1 -48L8 -31Z', '#5ec8ff'], [oval(1, -48, 2.6), '#ffe156']], 1.1);
    line(g, 1.6, 'M-3.5 -36l8 2M-1 -41l5 1.5', '#ffffff');
  },
  flower(g) {
    blob(g, [0, 1, 2, 3, 4].map((i) => [oval(6 + Math.cos(i * 1.257) * 3.4, -31 + Math.sin(i * 1.257) * 3.4, 2.7), '#ff8fb8']), 0.9);
    fill(g, '#ffe156', oval(6, -31, 2.2));
  },
  top(g) {
    blob(g, [['M-6.5 -31V-44H6.5V-31Z', '#7a5fd0'], [limb(-11, -31, 11, -31, 1.8), '#7a5fd0']], 1.1);
    line(g, 2.4, 'M-6 -35.5H6', '#ffe156');
  },
};

// A bell friend. One in `wings` has strapped on paper ones, to be like the Pegasus.
export const bell = (color, { eyes = 'open', mood = 'smile', hat = null, wings = false } = {}) =>
  art(62, 54, (g) => {
    if (wings) {
      for (const side of [-1, 1]) {
        blob(g, RAINBOW_CSS.slice(0, 5).map((shade, i) => {
          const a = -0.65 + i * 0.27;
          return [limb(side * 9, -19, side * (9 + Math.cos(a) * 13), -19 + Math.sin(a) * 13, 2.6), shade];
        }), 1);
      }
    }
    blob(g, [[oval(0, -4, 4), '#ff8fb8']]);
    if (!hat || hat === 'flower') {
      g.lineWidth = 2.6;
      g.stroke(oval(0, -36, 3.6));
    }
    blob(g, [[BELL, css(color)]]);
    line(g, 2.4, 'M-6 -18c0 -4 1 -8 4 -10', 'rgb(255 255 255 / 0.75)');
    eye(g, -4.2, -19, 0.95, eyes);
    eye(g, 4.2, -19, 0.95, eyes);
    for (const side of [-1, 1]) fill(g, 'rgb(255 100 150 / 0.6)', oval(side * 7.6, -14.4, 2, 1.4));
    mouth(g, 0, -14.6, 1, mood);
    HATS[hat]?.(g);
  });

/* ---------- scenery ---------- */

const STAR = 'M0 -10L2.9 -3.6L9.6 -3L4.6 1.6L6 8.2L0 4.8L-6 8.2L-4.6 1.6L-9.6 -3L-2.9 -3.6Z';
const HEART = 'M0 8C-12 0 -10 -9 -4.6 -9C-1.6 -9 0 -6.6 0 -5C0 -6.6 1.6 -9 4.6 -9C10 -9 12 0 0 8Z';
export const drawStar = (g, x, y, size, color = '#ffe156') => placed(g, x, y, size, () => fill(g, color, STAR));
export const drawHeart = (g, x, y, size, color = '#ff6fa5') => placed(g, x, y, size, () => fill(g, color, HEART));

export const star = art(28, 26, (g) => {
  blob(g, [[STAR, '#ffe156']]);
  for (const side of [-1, 1]) fill(g, INK, oval(side * 2.4, -0.6, 1, 1.5));
  line(g, 0.9, 'M-1.6 2.4q1.6 1.6 3.2 0');
}, { pivot: [0.5, 0.5] });
export const heart = art(28, 26, (g) => blob(g, [[HEART, '#ff6fa5']]), { pivot: [0.5, 0.5] });

const puff = (color) => allIn(color, [oval(-14, -7, 8, 7), oval(-3, -11, 11, 11), oval(10, -8, 10, 8), limb(-14, -5, 12, -5, 5)]);
export const drawCloud = (g, x, y, size, color = '#ffffff') => placed(g, x, y, size, () => puff(color).forEach(([path]) => fill(g, color, path)));
export const cloud = (color = '#ffffff', { eyes = null, mood = 'smile' } = {}) => art(54, 34, (g) => {
  g.translate(0, -3);
  blob(g, puff(color));
  if (!eyes) return;
  eye(g, -6, -10, 0.9, eyes);
  eye(g, 3, -10, 0.9, eyes);
  mouth(g, -1.5, -5.6, 0.9, mood);
});

export const rainfall = art(34, 34, (g) => {
  for (let i = 0; i < 11; i++) blob(g, [[limb(-13 + (i % 4) * 8.6, -28 + Math.floor(i / 4) * 10 + (i % 2) * 3, -14 + (i % 4) * 8.6, -24 + Math.floor(i / 4) * 10 + (i % 2) * 3, 1.1), '#7fd4ff']], 0.35);
});

export const bush = (color = '#7bd88a') => art(74, 40, (g) => {
  blob(g, allIn(color, [oval(-22, -9, 12, 12), oval(-7, -17, 14, 14), oval(10, -14, 14, 13), oval(24, -8, 11, 10), limb(-24, -5, 25, -5, 5)]));
  for (const [x, y, c] of [[-20, -10, '#ff8fb8'], [-6, -20, '#ffe156'], [7, -9, '#ffffff'], [22, -9, '#ff8fb8'], [14, -19, '#c9a0ff']]) fill(g, c, oval(x, y, 1.9));
});

export function drawTree(g, x, y, size, leaves = '#ffb3d9', light = '#ffd0e8') {
  placed(g, x, y, size, () => {
    blob(g, [
      [limb(0, 0, 0, -14, 2.6), '#c98f6b'],
      ...allIn(leaves, [oval(-8, -20, 9), oval(8, -20, 9), oval(0, -29, 10.5)]),
    ], 0.8);
    for (const [px, py] of [[-9, -23], [3, -33], [8, -23]]) fill(g, light, oval(px, py, 3.2));
  });
}
export const tree = (leaves, light) => art(44, 48, (g) => drawTree(g, 0, -2.6, 1.05, leaves, light));

// A bell house, like the ones all over Wibblewom.
export function drawHouse(g, x, y, size, color) {
  placed(g, x, y, size, () => {
    blob(g, [[oval(0, -36, 3), '#ffcf3d'], [BELL, color]], 0.8);
    fill(g, '#8a4f7d', 'M-4 -6.5v-7a4 4 0 0 1 8 0v7Z');
    for (const side of [-1, 1]) fill(g, '#fff0b0', oval(side * 5.4, -21, 2));
  });
}

export const mountain = (color, snow = '#ffffff') => art(66, 50, (g) => {
  blob(g, [['M-29 0L-9 -34Q-5 -41 0 -34L9 -20L13 -26Q16 -30 19 -26L29 0Z', color]]);
  fill(g, snow, 'M-14 -25L-9 -34Q-5 -41 0 -34L5 -26L0 -23L-4 -27L-9 -22Z');
});

// The Jingle Tower, with its great bell mouth-up on top, spouting a rainbow. Each half stands on
// its own page.
const TIERS = ['#ffb3d9', '#ffffff', '#c9b3ff', '#ffffff', '#9fe3ff'];
export function drawTower(g, size = 1) {
  g.save();
  g.scale(size, size);
  RAINBOW_CSS.forEach((color, i) => {
    g.lineWidth = 1.9;
    g.strokeStyle = color;
    for (const side of [-1, 1]) {
      const path = new Path2D();
      path.arc(side * 17, -77, 16 - i * 1.7, side > 0 ? Math.PI : 0, side > 0 ? 0 : Math.PI, side < 0);
      g.stroke(path);
    }
  });
  g.strokeStyle = INK;
  TIERS.forEach((color, i) => {
    const wide = 21 - i * 2;
    blob(g, [[`M${-wide} ${-i * 9}L${-wide + 1.3} ${-9 - i * 9}H${wide - 1.3}L${wide} ${-i * 9}Z`, color]], 0.9);
    blob(g, [[limb(-wide + 1, -9 - i * 9, wide - 1, -9 - i * 9, 0.9), '#ffcf3d']], 0.6);
  });
  placed(g, 0, -79, [1.32, -1.02], () => blob(g, [[BELL, '#ffcf3d']], 0.9));
  for (const side of [-1, 1]) {
    eye(g, side * 5.6, -56, 1.05, 'happy');
    fill(g, 'rgb(255 110 150 / 0.7)', oval(side * 9.4, -52, 2.1, 1.5));
  }
  mouth(g, 0, -52.5, 1.1, 'smile');
  fill(g, '#8a4f7d', 'M-4.5 0v-6a4.5 4.5 0 0 1 9 0v6Z');
  g.restore();
}

// A rainbow standing on its two ends.
export const rainbow = art(96, 50, (g) => {
  g.lineWidth = 27;
  g.stroke(new Path2D('M-32 0A32 32 0 0 1 32 0'));
  RAINBOW_CSS.forEach((color, i) => {
    const r = 43 - i * 3.5;
    line(g, 3.7, `M${-r} 0A${r} ${r} 0 0 1 ${r} 0`, color);
  });
}, { pivot: [0.5, 0] });

// Wibblewom from far away: a little round planet with bell houses and trees all round it, and the
// Jingle Tower standing at the top.
export const planet = art(96, 96, (g) => {
  const around = (a, draw) => {
    g.save();
    g.rotate(a);
    g.translate(0, -23.5);
    draw();
    g.restore();
  };
  around(0, () => drawTower(g, 0.2));
  [[0.75, '#ffb3d9'], [2.2, '#9fe3ff'], [3.5, '#fff1a8'], [5, '#c9b3ff']].forEach(([a, color]) => around(a, () => drawHouse(g, 0, 2, 0.36, color)));
  [[1.4, '#ffb3d9', '#ffd0e8'], [2.9, '#ff9f45', '#ffcf5a'], [4.2, '#5fc49a', '#ffffff'], [5.6, '#7bd88a', '#c4f08c']].forEach(([a, leaves, light]) => around(a, () => drawTree(g, 0, 1, 0.38, leaves, light)));
  blob(g, [[oval(0, 0, 25), '#8fe3a3']]);
  g.save();
  g.clip(oval(0, 0, 25));
  fill(g, '#ffc4e1', oval(-16, -14, 13, 9, 0.6));
  fill(g, '#ffe39a', oval(17, 12, 14, 9, -0.6));
  fill(g, '#ffffff', oval(-14, 18, 13, 8, 0.5));
  fill(g, '#9fe8ff', oval(13, -12, 6, 4, 0.5));
  g.restore();
  for (const side of [-1, 1]) {
    eye(g, side * 7, -1, 1.2, 'happy');
    fill(g, 'rgb(255 110 150 / 0.6)', oval(side * 12, 4, 2.6, 1.8));
  }
  mouth(g, 0, 4, 1.4, 'smile');
}, { pivot: [0.5, 0.5] });

export const moon = art(44, 44, (g) => {
  blob(g, [['M5 -17A17 17 0 1 0 17 5A13.5 13.5 0 0 1 5 -17Z', '#fff1a8']]);
  eye(g, -6, 2, 0.9, 'shut');
  mouth(g, -2, 7.5, 0.9, 'smile');
}, { pivot: [0.5, 0.5] });

export const sun = art(52, 52, (g) => {
  for (let i = 0; i < 12; i++) placed(g, 0, 0, 1, () => blob(g, [[limb(0, -17, 0, -20, 2.2), '#ffb31a']], 0.8), (i / 12) * Math.PI * 2);
  blob(g, [[oval(0, 0, 14.5), '#ffe156']]);
  for (const side of [-1, 1]) eye(g, side * 4.6, -2, 1, 'open');
  mouth(g, 0, 3, 1.3, 'smile');
}, { pivot: [0.5, 0.5] });

// The bubble a sleeper blows.
export const snooze = art(16, 16, (g) => {
  g.lineWidth = 1;
  g.stroke(oval(0, 0, 5.6));
  fill(g, 'rgb(190 236 255 / 0.92)', oval(0, 0, 5.6));
  fill(g, '#fff', oval(-2, -2.2, 1.5));
}, { pivot: [0.5, 0.5] });

// A patchwork blanket, its top edge soft and wavy.
export const blanket = art(94, 34, (g) => {
  const edge = new Path2D('M-43 0V-24Q-33 -31 -22 -26T0 -27T22 -26T43 -24V0Z');
  blob(g, [[edge, '#ff9fc6']]);
  g.save();
  g.clip(edge);
  const patches = ['#9fe3ff', '#ffe39a', '#c9b3ff', '#a8f0c6', '#ff9fc6'];
  for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) fill(g, patches[(i * 2 + j * 3) % 5], new Path2D(`M${-45 + i * 10} ${-32 + j * 10}h10v10h-10Z`));
  g.setLineDash([1.6, 1.6]);
  for (let i = 1; i < 9; i++) line(g, 0.7, `M${-45 + i * 10} -34V0`, '#ffffff');
  for (let j = 1; j < 4; j++) line(g, 0.7, `M-45 ${-32 + j * 10}H45`, '#ffffff');
  g.restore();
  g.lineWidth = 1.3;
  g.stroke(edge);
}, { pivot: [0.5, 0] });

// The tab to slide: a round-ended card with an arrow each way.
export const slider = art(24, 15, (g) => {
  blob(g, [[limb(-5, 0, 5, 0, 5.2), '#ff6fa5']], 0.9);
  fill(g, '#ffffff', 'M-8.4 0l4.4 -3v6ZM8.4 0l-4.4 -3v6Z');
  line(g, 1.5, 'M-3.6 0H3.6', '#ffffff');
}, { pivot: [0.5, 0.5] });
