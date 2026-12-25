import { describe, expect, it } from 'vitest';
import { preventZoom } from '../src/touch.js';

// Whether the page is kept from doing what it would for an event of `type`.
const prevented = (type, values = {}) => {
  const page = new EventTarget();
  preventZoom(page);
  return !page.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), values));
};

describe('preventZoom', () => {
  it('stops pinches on a touch screen or trackpad', () => {
    expect(prevented('gesturestart')).toBe(true);
    expect(prevented('gesturechange')).toBe(true);
    expect(prevented('wheel', { ctrlKey: true })).toBe(true);
  });

  it('leaves scrolling alone', () => {
    expect(prevented('wheel', { ctrlKey: false })).toBe(false);
  });
});
