// Records public/media/demo.mp4, and the homepage's clips, public/home/*.mp4, each with its first
// frame as a .jpg beside it, by playing the game.
//   npm install --no-save playwright ffmpeg-static
//   npm run media                     every shot
//   npm run media -- moles bowling    only these again, keeping the rest from last time
// Uses the installed Chrome, and starts the game itself.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { opened } from './film.js';

const { chromium } = await import('playwright');
const { default: ffmpeg } = await import('ffmpeg-static');

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const OUT = path('../public/media/');
const HOME = path('../public/home/');
const SHOTS_DIR = path('../node_modules/.cache/media/');
const [WIDTH, HEIGHT, FPS] = [960, 540, 30];
const BYTES = 1.45e6;

// The shots, in the order they're cut together. Each starts by the game or landmark `at`, and plays
// for `warm` seconds before the camera rolls for `secs`. The homepage shows the first `home` seconds of
// it, if it's one of its clips, and a shot without `secs` is only for there. Bellamy runs along `path`, [x, z] in that
// clearing, at `speed`, a share of full speed, setting off `off` seconds from when the camera rolls,
// if not straight away, and rings `ring` seconds from then. Or Bellamy rides the Pegasus on from
// there, flying `over` each place named.
const wave = (from, to) => Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => from + i * Math.sign(to - from)).map((z) => [2.2 * Math.sin(z * 0.4), z]);
const arc = (r, from, to) => Array.from({ length: 41 }, (_, i) => from + ((to - from) * i) / 40).map((a) => [Math.cos(a) * r(a), Math.sin(a) * r(a)]);
const SHOTS = [
  { name: 'moles', at: 'moles', warm: 1.55, secs: 1.8, home: 2.4, speed: 0.55, path: [[-9, -3.75], [0, 0], [12, 4]], ring: -0.3 },
  { name: 'toadstools', at: 'fairy_ring', query: 'found', warm: 1.7, secs: 1.7, path: [[-16, -2], [0, 0], [16, 2]] },
  { name: 'dominoes', at: 'dominoes', warm: 1, secs: 2.3, speed: 0.72, path: [[5.9, -8], [5.9, -3], [5.6, -0.2], ...arc((a) => 4.5 - 0.484 * a, 0.5, 4.5)] },
  { name: 'stepping', at: 'stepping', warm: 1.3, secs: 2.2, path: [[3.5, -17], [0.1, -8], ...wave(-7, 16)] },
  { name: 'bowling', at: 'bowling', warm: 0.95, secs: 2.4, home: 4, speed: 0.6, path: [[0, -12], [0, -6.4], [2.7, -3.5], [3, 0], [2.7, 12]] },
  { name: 'race', at: 'race', warm: 4.6, secs: 2.1, off: -0.3, speed: 0.74, path: [...arc(() => 7, -0.5, 0.1), ...arc(() => 5, 0.4, 5)] },
  { name: 'pegasus', at: 'apples', warm: 5.65, secs: 2.4, home: 6, over: ['oak', 'machine'] },
  { name: 'friends', at: 'flower_arches', query: 'found', warm: 1.7, home: 4, path: [[-16, -2], [0, 0], [16, 2]] },
  { name: 'night', at: 'village', query: 'night&found', warm: 1.7, home: 5, speed: 0.7, path: [[0, 13], [3.5, 5], ...arc(() => 5, 1, 5)] },
];

// Runs in the page before the game: time and chance that go only as the recording says.
function holdTime() {
  const real = { now: performance.now.bind(performance), raf: requestAnimationFrame.bind(window), timeout: setTimeout.bind(window) };
  let now = null;
  let frames = [];
  let timers = [];
  let seed = 7;
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  performance.now = () => now ?? 1000;
  window.requestAnimationFrame = (run) => {
    if (now === null) real.raf(() => (window.demo ? frames.push(run) : run(performance.now())));
    else frames.push(run);
    return 1;
  };
  window.setTimeout = (run, wait = 0, ...args) => (now === null ? real.timeout(run, wait, ...args) : timers.push({ at: now + wait, run }));
  // The game hands over what the recording needs inside, and time stops.
  window.film = ({ picture, beam, start, placeBell, ...parts }) => {
    const { view, bell, player } = parts;
    const drawAll = picture.draw;
    window.demo = {
      ...parts, start,
      signs: [beam],
      draws: (yes) => (picture.draw = yes ? drawAll : () => {}),
      settle() {
        placeBell();
        view.target.copy(bell.object.position).addScaledVector(player.dir, 1.6);
      },
    };
    now = 1000;
  };
  window.tick = (dt) => {
    now += dt * 1000;
    const due = timers.filter((timer) => timer.at <= now);
    timers = timers.filter((timer) => timer.at > now);
    for (const { run } of due) run();
    const list = frames;
    frames = [];
    for (const run of list) run(now);
  };
}

// Runs in the page: plays the shot up to where the camera rolls, and gives `shoot`, which plays on
// and returns that many frames.
async function play({ shot, width, height, fps }) {
  const { layout } = await import('/src/clearing.js');
  const { arcBetween, flatten, turnToward } = await import('/src/sphere.js');
  const { groundAt } = await import('/src/terrain.js');
  const { demo } = window;
  const { player, view, world, touch } = demo;
  const site = world.sites.find(({ name }) => name === shot.at);
  const way = (shot.path ?? [[0, 0], [0, 1]]).map(([x, z]) => layout(site).dirAt(x, z));
  const [LOOK, STEP] = [2.2, 1 / 60];

  // Off the start of the path, facing along it, with the camera settled behind.
  player.dir.copy(way[0]);
  player.height = groundAt(way[0]).height;
  flatten(player.heading.subVectors(way[1], way[0]), player.dir).normalize();
  player.compass.copy(player.heading);
  view.forward.copy(player.heading);
  // Nothing that shows players the way is for the film.
  for (const sign of demo.signs) sign.object.removeFromParent();
  // Friends not in the shot have dashed off already, and no floating bells drift into it.
  for (const friend of demo.friends) if (friend.state === 'dashing') Object.assign(friend, { state: 'hiding', dir: friend.spot.dir.clone() });
  for (const prize of demo.prizes) if (arcBetween(prize.dir, site.dir) < 30) prize.gone = 20;
  demo.settle();
  demo.start();
  if (shot.over) {
    demo.saddle.was.copy(player.heading);
    const first = world.sites.find(({ name }) => name === shot.over[0]).dir;
    demo.ride.restore({
      state: 'flying', rider: true, lift: 20, awake: 1, fly: 1, time: 9, dir: site.dir.toArray(), aim: site.dir.toArray(),
      heading: flatten(first.clone().sub(site.dir), site.dir).toArray(),
      plan: [...shot.over, ...world.sites.map(({ name }) => name).filter((name) => !shot.over.includes(name))],
    });
  }

  let t = -shot.warm;
  let next = 1;
  const toward = player.heading.clone();
  function step(draw) {
    while (next < way.length && arcBetween(player.dir, way[next]) < LOOK) next++;
    if (next < way.length) {
      flatten(toward.subVectors(way[next], player.dir), player.dir).normalize();
      turnToward(player.heading, toward, player.dir, 1 - Math.exp(-7 * STEP));
    }
    touch.push.y = shot.over || t < (shot.off ?? -Infinity) ? 0 : shot.speed ?? 1;
    if (shot.ring >= t && shot.ring < t + STEP) demo.ring();
    demo.draws(draw);
    window.tick(STEP);
    t += STEP;
  }
  while (t < -STEP / 2) step(t > -0.2);

  const out = Object.assign(document.createElement('canvas'), { width, height });
  const paper = out.getContext('2d');
  paper.imageSmoothingQuality = 'high';
  // Each frame's copied as soon as it's drawn, before the browser clears it away.
  window.shoot = (count) => Array.from({ length: count }, () => {
    for (let i = 0; i < 60 / fps; i++) step(i === 60 / fps - 1);
    paper.drawImage(demo.canvas, 0, 0, width, height);
    return out.toDataURL('image/jpeg', 0.97);
  });
}

// The game, letting the recording at what it needs inside.
const server = await createServer({
  root: path('..'),
  logLevel: 'error',
  server: { port: 5199, hmr: false, watch: null },
  plugins: [{
    name: 'demo',
    enforce: 'pre',
    transform(code, id) {
      return id.split('?')[0].endsWith('/src/main.js') ? opened(code) : null;
    },
  }],
});

function encode(args) {
  const run = spawn(ffmpeg, ['-y', '-loglevel', 'error', ...args], { stdio: ['pipe', 'inherit', 'inherit'] });
  return { input: run.stdin, done: once(run, 'close').then(([code]) => { if (code) throw new Error(`ffmpeg: ${code}`); }) };
}

const file = ({ name }) => `${SHOTS_DIR}${name}.mkv`;
async function shoot(page, shot) {
  await page.addInitScript(holdTime);
  await page.goto(`http://localhost:5199/play?mute&at=${shot.at}&${shot.query ?? ''}`);
  await page.waitForFunction('window.demo', null, { polling: 100, timeout: 120000 });
  await page.evaluate(play, { shot, width: WIDTH, height: HEIGHT, fps: FPS });
  const film = encode(['-f', 'image2pipe', '-framerate', `${FPS}`, '-c:v', 'mjpeg', '-i', '-', '-c', 'copy', file(shot)]);
  for (let left = Math.round(Math.max(shot.secs ?? 0, shot.home ?? 0) * FPS); left > 0; left -= 15) {
    const frames = await page.evaluate((count) => window.shoot(count), Math.min(15, left));
    for (const frame of frames) film.input.write(Buffer.from(frame.split(',')[1], 'base64'));
  }
  film.input.end();
  await film.done;
}

async function record(browser, shot) {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 2 });
  // The game plays on past a frame that goes wrong, but the film mustn't.
  const broken = new Promise((_, reject) => {
    page.on('pageerror', reject);
    page.on('console', (message) => message.type() === 'error' && reject(new Error(message.text())));
  });
  await Promise.race([broken, shoot(page, shot)]);
  await page.close();
  console.log(shot.name);
}

mkdirSync(OUT, { recursive: true });
mkdirSync(SHOTS_DIR, { recursive: true });
const wanted = process.argv.slice(2);
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
  for (const shot of SHOTS) {
    if (!wanted.length || wanted.includes(shot.name) || !existsSync(file(shot))) await record(browser, shot);
  }
} finally {
  await browser?.close();
  await server.close();
}

const FORMAT = 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p';
const COLORS = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];
const still = (shot, out) => encode(['-i', file(shot), '-frames:v', '1', '-q:v', '3', out]).done;

mkdirSync(HOME, { recursive: true });
await Promise.all(SHOTS.filter(({ home }) => home).map(async (shot) => {
  await encode(['-i', file(shot), '-t', `${shot.home}`, '-an', '-vf', FORMAT, '-c:v', 'libx264', '-preset', 'slow', '-tune', 'animation', '-crf', '27', ...COLORS, '-movflags', '+faststart', `${HOME}${shot.name}.mp4`]).done;
  await still(shot, `${HOME}${shot.name}.jpg`);
}));

// Two goes at it, to fit it all in under `BYTES`.
const cut = SHOTS.filter(({ secs }) => secs);
const list = `${SHOTS_DIR}shots.txt`;
writeFileSync(list, cut.map((shot) => `file '${shot.name}.mkv'\noutpoint ${shot.secs}\n`).join(''));
const rate = Math.floor((BYTES * 8) / cut.reduce((sum, { secs }) => sum + secs, 0));
for (const pass of [1, 2]) {
  await encode([
    '-f', 'concat', '-i', list, '-an', '-vf', FORMAT,
    '-c:v', 'libx264', '-preset', 'slow', '-tune', 'animation', '-b:v', `${rate}`, '-pass', `${pass}`, '-passlogfile', `${SHOTS_DIR}pass`, '-r', `${FPS}`,
    ...COLORS, ...(pass === 1 ? ['-f', 'null', '-'] : ['-movflags', '+faststart', `${OUT}demo.mp4`]),
  ]).done;
}
await still(cut[0], `${OUT}demo.jpg`);
