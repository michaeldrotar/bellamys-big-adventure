import { afterEach, expect, it, vi } from 'vitest';
import { sent, settle } from '../src/moved.js';

const KEY = 'bellamys-big-adventure:save';
const saves = { [KEY]: '{"hat":"é"}' };
const link = (o) => '#moved=' + btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o))));
const OLD = 'https://www.playbellamy.com/';

function storage(start = {}) {
  const items = new Map(Object.entries(start));
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, value) };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

it('reads saves that the old addresses send, and nobody else', () => {
  const yes = () => true;
  const no = () => false;
  expect(sent(link({ ...saves, other: 'x' }), OLD, no)).toEqual(saves);
  expect(sent(link(saves), 'https://playbellamy.vercel.app/', no)).toEqual(saves);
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

it.each(['/', '/play'])('puts them in place from a link that opens %s, and takes them out of the address', async (pathname) => {
  const here = storage();
  const replaceState = vi.fn();
  vi.stubGlobal('location', new URL(link(saves), `https://bellamy.stayputgames.com${pathname}`));
  vi.stubGlobal('document', { referrer: OLD });
  vi.stubGlobal('history', { replaceState });
  vi.stubGlobal('localStorage', here);
  vi.resetModules();

  const { arriving } = await import('../src/moved.js');

  expect(arriving).toBe(true);
  expect(here.getItem(KEY)).toBe(saves[KEY]);
  expect(replaceState).toHaveBeenCalledWith(null, '', pathname);
});
