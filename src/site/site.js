import { track } from '../analytics.js';
import { createAudio, hushes } from '../audio.js';
import { arriving } from '../moved.js';
import { NOTES } from '../song.js';
import { createEcho } from './echo.js';
import { TRAIL, dayAt, placeOf, turnAt } from './walk.js';

const root = document.documentElement;
const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// Old links from playbellamy.com meant to open the game. The adventure they brought is in place now.
if (arriving) location.replace(`/play${location.search}`);
// Counted once the page has loaded, unless it's on its way to the game, and sent straight away, since
// Play may be pressed any moment.
else if (!root.hidden) {
  const count = () => track('$pageview', undefined, { beacon: true });
  if (document.readyState === 'complete') count();
  else addEventListener('load', count, { once: true });
}
// Asked not to count this visit, the game doesn't either.
for (const link of document.querySelectorAll('a[href="/play"]')) link.search = location.search;

function make(tag, style = {}, props = {}) {
  const element = Object.assign(document.createElement(tag), props);
  for (const [name, value] of Object.entries(style)) element.style.setProperty(name, value);
  return element;
}

// Show an element `ringing` for `ms`, from the start each time.
const shaking = new Map();
function shake(element, ms) {
  clearTimeout(shaking.get(element));
  element.classList.remove('ringing');
  element.getBoundingClientRect();
  element.classList.add('ringing');
  shaking.set(element, setTimeout(() => element.classList.remove('ringing'), ms));
}

/* ---------- the title ---------- */

const title = document.querySelector('.title');
let letters = 0;
for (const word of title.previousElementSibling.textContent.split(' ')) {
  const span = make('span');
  for (const letter of word) {
    const color = `#${NOTES[letters % NOTES.length].color.toString(16)}`;
    span.append(make('b', { '--note': color, '--place': letters++ }, { textContent: letter }));
  }
  title.append(span, ' ');
}

/* ---------- walking round Wibblewom ---------- */

// Where the friends hide, in degrees round from where Bellamy starts, in the order they're met.
const friends = [20, 66, 118, 152, 214, 246, 306].map((at, i) => {
  const element = make('div', { '--place': i }, { className: 'friend' });
  element.append(make('i'));
  $('friends').append(element);
  return { at, order: i + 1, element };
});
const bellamy = $('bellamy');
const planet = document.querySelector('.planet');
const sun = document.querySelector('.sun');
const moon = document.querySelector('.moon');
const stretches = [...document.querySelectorAll('[data-turn]')];
let stops = [];
let turn = 0;
// How many bells it takes to go all the way round.
let round = 1;

// Where the page has scrolled to with each stretch of the walk in the middle.
function measure() {
  const end = root.scrollHeight - innerHeight;
  stops = stretches.map((stretch, i) => ({
    scroll: i === 0 ? 0 : i === stretches.length - 1 ? end : stretch.offsetTop + (stretch.offsetHeight - innerHeight) / 2,
    turn: Number(stretch.dataset.turn),
  }));
  round = (planet.offsetWidth * 0.7788 * Math.PI) / bellamy.offsetWidth;
}

function draw(moving) {
  const { dusk, night, sunAt, moonAt } = dayAt(turn);
  root.style.setProperty('--turn', `${turn}deg`);
  root.style.setProperty('--dusk', dusk);
  root.style.setProperty('--night', night);
  sun.style.setProperty('--at', `${sunAt}deg`);
  moon.style.setProperty('--at', `${moonAt}deg`);
  // How many strides Bellamy's run, each a bit less than a bell long and eight steps in the picture.
  const strides = ((turn / 360) * round) / 0.8;
  bellamy.style.setProperty('--step', moving ? 1 + (Math.floor(strides * 8) % 8) : 0);
  const trail = (TRAIL * 360) / round;
  for (const { at, order, element } of friends) {
    const place = placeOf(at, order, turn, trail);
    const hopping = moving && place > at - turn;
    element.style.setProperty('--at', `${place}deg`);
    element.style.setProperty('--hop', `${hopping ? -9 * Math.abs(Math.sin(strides * Math.PI + order)) : 0}px`);
  }
}

let running = 0;
let last = 0;
function walk(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const goal = turnAt(stops, scrollY, calm.matches);
  const away = goal - turn;
  if (calm.matches || Math.abs(away) < 0.05) {
    turn = goal;
    running = 0;
    draw(false);
    return;
  }
  turn += away * (1 - Math.exp(-11 * dt));
  bellamy.style.setProperty('--facing', away < 0 ? -1 : 1);
  draw(true);
  running = requestAnimationFrame(walk);
}
function setOff() {
  if (running) return;
  last = performance.now();
  running = requestAnimationFrame(walk);
}
addEventListener('scroll', setOff, { passive: true });
calm.addEventListener('change', setOff);
function settle() {
  measure();
  turn = turnAt(stops, scrollY, calm.matches);
  draw(false);
}
new ResizeObserver(settle).observe(document.body);
addEventListener('resize', settle);
settle();

// Wibblewom by night isn't needed till well down the page.
addEventListener('load', () => {
  const night = planet.querySelector('.night');
  night.src = night.dataset.src;
});

/* ---------- sound ---------- */

const audio = createAudio({ previewOnly: true });
addEventListener('keydown', (event) => hushes(event) && audio.toggleMute());

// Bellamy rings, the title hops, and the nearest friend still hiding rings back.
let glad;
bellamy.addEventListener('click', () => {
  audio.start();
  audio.ring();
  shake(bellamy, 900);
  shake(title, 1000);
  bellamy.style.setProperty('--step', 9);
  clearTimeout(glad);
  glad = setTimeout(() => running || bellamy.style.setProperty('--step', 0), 900);
  const nearest = friends.findIndex(({ at }) => at > turn);
  friends.forEach(({ element }, i) => setTimeout(() => shake(element, 500), i === nearest ? 650 : 250));
  if (nearest >= 0) audio.note(NOTES[nearest].freq, 0.65, 0.16, 0.5);
});

const keys = NOTES.map(({ name }, i) => {
  const key = make('button', { '--place': i }, { type: 'button' });
  key.append(make('i'), name);
  $('choir').append(key);
  return key;
});
const hush = $('hush');
const echo = createEcho({
  ring(i) {
    audio.start();
    audio.note(NOTES[i].freq);
    shake(keys[i], 450);
    shake(friends[i].element, 500);
  },
  singing(on) {
    if (!on && document.activeElement === hush) keys[0].focus();
    hush.hidden = !on;
    $('singing').textContent = on ? "They're singing it back." : '';
  },
});
keys.forEach((key, i) => key.addEventListener('click', () => echo.play(i)));
hush.addEventListener('click', () => echo.hush());

/* ---------- clips ---------- */

// A clip looks like a picture till its card's pointed at, or in the middle of a touch screen. Its
// button plays or pauses it too, till the card's left alone again.
const touch = matchMedia('(hover: none)');
for (const card of document.querySelectorAll('article.card')) {
  const clip = card.querySelector('.clip');
  const video = clip.querySelector('video');
  const label = clip.querySelector('.hidden');
  const about = label.textContent.replace('Play ', '');
  let interest = false;
  let asked = null;
  const choose = () => {
    const on = asked ?? (interest && !calm.matches);
    if (on === clip.classList.contains('on')) return;
    clip.classList.toggle('on', on);
    label.textContent = `${on ? 'Pause' : 'Play'} ${about}`;
    if (on) video.play().catch(() => {});
    else video.pause();
  };
  const show = (interested) => {
    interest = interested;
    if (!interested) asked = null;
    choose();
  };
  card.addEventListener('pointerenter', ({ pointerType }) => pointerType !== 'touch' && show(true));
  card.addEventListener('pointerleave', ({ pointerType }) => pointerType !== 'touch' && show(false));
  clip.querySelector('button').addEventListener('click', () => {
    asked = !clip.classList.contains('on');
    choose();
  });
  new IntersectionObserver(([{ isIntersecting }]) => isIntersecting || show(false)).observe(clip);
  new IntersectionObserver(([{ isIntersecting }]) => touch.matches && show(isIntersecting), { rootMargin: '-38% 0px -61% 0px' }).observe(card);
}
