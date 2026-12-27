import { expect, it } from 'vitest';
import { sent, settle } from '../src/moved.js';

const KEY = 'bellamys-big-adventure:save';
const saves = { [KEY]: '{"hat":"é"}' };
const link = (o) => '#moved=' + btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o))));
const OLD = 'https://www.playbellamy.com/';

function storage(start = {}) {
  const items = new Map(Object.entries(start));
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, value) };
}

it('reads saves that the old address sends, and nobody else', () => {
  const yes = () => true;
  const no = () => false;
  expect(sent(link({ ...saves, other: 'x' }), OLD, no)).toEqual(saves);
  expect(sent(link(saves), 'https://example.com/', yes)).toBeNull();
  expect(sent('#moved=broken', OLD, yes)).toBeNull();
});

it('asks the player when the browser hides where a link came from', () => {
  expect(sent(link(saves), '', () => true)).toEqual(saves);
  expect(sent(link(saves), '', () => false)).toBeNull();
});

it('puts them in place once, and keeps an adventure already begun here', () => {
  const fresh = storage();
  settle(saves, fresh);
  expect(fresh.getItem(KEY)).toBe(saves[KEY]);
  fresh.setItem(KEY, 'played on');
  settle(saves, fresh);
  expect(fresh.getItem(KEY)).toBe('played on');

  const begun = storage({ [KEY]: 'here' });
  settle(saves, begun);
  expect(begun.getItem(KEY)).toBe('here');
});
