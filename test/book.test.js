import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createBook, foldAt } from '../src/book.js';
import { hasSound, readingDistance } from '../src/reader.js';
import { PAGES } from '../src/story.js';

// The book lying open at pages 1 and 2, with `heard` listing all it tells.
function open() {
  const book = createBook();
  const heard = [];
  book.begin((what, kind) => heard.push([what, kind]));
  settle(book);
  book.next();
  settle(book);
  heard.length = 0;
  return { book, heard };
}
function settle(book) {
  for (let i = 0; i < 300; i++) book.update(i / 60, 1 / 60);
  book.object.updateMatrixWorld(true);
}
// Pointing straight down at x, z on the pages.
const over = (x, z) => new THREE.Ray(new THREE.Vector3(x, 5, z), new THREE.Vector3(0, -1, 0));
function drag(book, [x, z], to) {
  const hold = book.grab(over(x, z));
  for (let i = 1; i <= 10; i++) hold.move(over(THREE.MathUtils.lerp(x, to, i / 10), z));
  hold.drop();
  settle(book);
}

describe('the pop-up book', () => {
  it('tells its story over ten pages, in sounds that can all be heard', () => {
    expect(PAGES).toHaveLength(10);
    const sounds = PAGES.flatMap(({ opens, pulls }) => [...opens, ...pulls.map(([, sound]) => sound)]);
    expect(sounds.filter((sound) => !hasSound(sound))).toEqual([]);
  });

  it('stands its scenery up as it opens and folds it flat between the pages as it shuts', () => {
    const shape = { slant: 0.2, lean: 0.12 };
    expect(foldAt(Math.PI, 0, shape).up.y).toBeGreaterThan(0.95);
    // Shut halfway over, both pages stand straight up, with the scenery flat between them.
    const shut = foldAt(Math.PI / 2, Math.PI / 2, shape);
    expect(shut.up.x).toBeCloseTo(0);
    expect(shut.outLeft.distanceTo(shut.outRight)).toBeCloseTo(0);
  });

  it('turns a page that is dragged over, either way, and lets it fall back from a short drag', () => {
    const { book } = open();
    drag(book, [0.8, 0], 0.7);
    expect(book.turned).toBe(1);
    drag(book, [0.8, 0], -0.4);
    expect(book.turned).toBe(2);
    drag(book, [-0.8, 0], 0.4);
    expect(book.turned).toBe(1);
  });

  it('slides a tab along with its sounds, without turning the page', () => {
    const { book, heard } = open();
    const { tab, pulls } = PAGES[1];
    drag(book, tab.from, tab.to[0]);
    expect(book.turned).toBe(1);
    expect(heard).toEqual(pulls.map(([, sound]) => ['say', sound]));
  });

  it('slides the tab on just one page for a controller', () => {
    const { book, heard } = open();
    for (let i = 0; i < 10; i++) book.pull(false, 0.1);
    expect(heard).toEqual(PAGES[1].pulls.map(([, sound]) => ['say', sound]));
  });

  it('opens each pair of pages in turn, then is done after the back cover', () => {
    const { book, heard } = open();
    for (let i = 0; i < 6; i++) {
      book.next();
      settle(book);
    }
    expect(heard.filter(([what]) => what === 'open')).toHaveLength(5);
    expect(heard.at(-1)[0]).toBe('done');
  });

  it('is held far enough off to see both pages on a wide or a narrow screen', () => {
    const half = Math.tan(Math.PI / 6);
    for (const aspect of [2.2, 0.46]) expect(readingDistance(aspect, half) * half * aspect).toBeGreaterThan(1.02);
  });
});
