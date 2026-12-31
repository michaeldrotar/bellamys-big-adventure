import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createController } from '../src/controller.js';
import { padPush } from '../src/controls.js';
import { next } from '../src/focus.js';

const [BOTTOM, RIGHT, LEFT, , , RIGHT_SHOULDER] = [0, 1, 2, 3, 4, 5];
const [MENU, DPAD_UP, DPAD_RIGHT] = [9, 12, 15];

describe('a stick', () => {
  it('rests in the middle, goes straight when nearly so, and reaches all the way', () => {
    expect(padPush(0.1, -0.1)).toEqual({ x: 0, y: 0 });
    expect(padPush(0.2, -0.9)).toEqual({ x: 0, y: 1 });
    expect(padPush(-0.9, 0.2)).toMatchObject({ y: 0 });
    expect(padPush(-1, 0).x).toBeCloseTo(-1);
  });

  it('keeps going at full speed while turning', () => {
    const { x, y } = padPush(0.7, -0.7);
    expect(y).toBeCloseTo(1);
    expect(x).toBeGreaterThan(0.5);
  });
});

describe('getting about a card', () => {
  // Two buttons side by side, over a row for each of two switches.
  const box = (left, top, width = 40) => ({ left, right: left + width, top, bottom: top + 30 });
  const boxes = [box(0, 0), box(100, 0), box(0, 40), box(0, 80)];

  it('goes along a row and to the nearest in the next one, and round at the ends', () => {
    expect(next(boxes, 0, 'right')).toBe(1);
    expect(next(boxes, 1, 'down')).toBe(2);
    expect(next(boxes, 2, 'down')).toBe(3);
    expect(next(boxes, 3, 'down')).toBe(0);
    expect(next(boxes, 0, 'left')).toBe(3);
  });
});

const NINTENDO = 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)';

describe('a controller', () => {
  let gamepad, page, window, place, heard, controller, focused, now, card, hints;
  const hear = (what) => (...args) => heard.push([what, ...args].join(' '));
  const poll = () => controller.poll((now += 16));
  function press(button) {
    gamepad.buttons[button] = { pressed: true, value: 1 };
    poll();
    gamepad.buttons[button] = { pressed: false, value: 0 };
    poll();
  }
  const asked = () => navigator.getGamepads.mock.calls.length;
  function plugIn() {
    navigator.getGamepads.mockReturnValue([gamepad]);
    window.dispatchEvent(new Event('gamepadconnected'));
    press(BOTTOM);
  }

  // Opens a card with one button on it, which closes it, as going back does.
  function openCard() {
    const close = (how) => () => {
      heard.push(how);
      card = null;
    };
    const button = { checkVisibility: () => true, closest: () => button, focus: () => (document.activeElement = button), scrollIntoView() {}, click: close('chosen') };
    card = { querySelectorAll: (what) => (what === '[data-back]' ? [] : [button]), close: close('closed') };
  }

  beforeEach(() => {
    now = 0;
    focused = true;
    place = 'walk';
    heard = [];
    card = null;
    hints = ['bottom', 'confirm', 'back'].map((pad) => ({ dataset: { pad }, innerHTML: '' }));
    gamepad = { id: 'xbox', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    page = new Set();
    window = new EventTarget();
    vi.stubGlobal('window', window);
    vi.stubGlobal('navigator', { getGamepads: vi.fn(() => []) });
    vi.stubGlobal('document', {
      body: { classList: { contains: (name) => page.has(name), add: (name) => page.add(name), remove: (name) => page.delete(name) } },
      hasFocus: () => focused,
      querySelector: () => card,
      querySelectorAll: (what) => (what === '[data-pad]' ? hints : []),
    });
    const on = Object.fromEntries(['jump', 'ring', 'use', 'boop', 'photo', 'album', 'bells', 'menu', 'pick', 'play', 'done', 'turn', 'poke', 'close', 'lost'].map((what) => [what, hear(what)]));
    controller = createController({ where: () => place, on: { ...on, used() {} } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("isn't asked for before there is one", () => {
    const before = asked();
    poll();
    poll();
    expect(asked()).toBe(before);
  });

  it('only shows itself with its first press, then plays', () => {
    plugIn();
    expect(page.has('pad')).toBe(true);
    expect(heard).toEqual([]);
    press(BOTTOM);
    press(LEFT);
    press(MENU);
    expect(heard).toEqual(['jump', 'ring', 'menu']);
  });

  it('moves with the stick or the d-pad, and not while another window is in use', () => {
    plugIn();
    gamepad.axes = [0, -1, 0, 0];
    poll();
    expect(controller.push).toMatchObject({ ahead: 1, turn: 0 });
    gamepad.axes = [0, 0, 0, 0];
    gamepad.buttons[DPAD_UP] = { pressed: true, value: 1 };
    poll();
    expect(controller.push.ahead).toBe(1);
    focused = false;
    poll();
    expect(controller.push.ahead).toBe(0);
  });

  it('turns the pages of the book and slides a tab with each stick', () => {
    plugIn();
    place = 'book';
    press(RIGHT_SHOULDER);
    press(BOTTOM);
    press(RIGHT);
    expect(heard).toEqual(['turn 1', 'poke', 'close']);
    gamepad.axes = [1, 0, -1, 0];
    poll();
    expect(controller.push).toMatchObject({ ahead: 0, leftTab: 1, rightTab: -1 });
  });

  it('picks bells to ring, and rings each it slides across with the button held', () => {
    plugIn();
    place = 'bells';
    press(DPAD_RIGHT);
    gamepad.buttons[BOTTOM] = { pressed: true, value: 1 };
    poll();
    press(DPAD_RIGHT);
    expect(heard).toEqual(['pick 1 false', 'play', 'pick 1 true']);
  });

  it.each([
    ['xbox', BOTTOM, RIGHT, ['A', 'A', 'B']],
    [NINTENDO, RIGHT, BOTTOM, ['B', 'A', 'B']],
  ])('chooses and goes back on a card with the buttons %s has for it, and does nothing else with that press', (id, confirm, back, printed) => {
    gamepad.id = id;
    plugIn();
    expect(hints.map(({ innerHTML }) => innerHTML.match(/aria-label="(\w+)/)[1])).toEqual(printed);
    for (const button of [confirm, back]) {
      openCard();
      gamepad.buttons[button] = { pressed: true, value: 1 };
      for (let i = 0; i < 60; i++) poll();
      gamepad.buttons[button] = { pressed: false, value: 0 };
      poll();
    }
    expect(heard).toEqual(['chosen', 'closed']);
    press(BOTTOM);
    press(RIGHT);
    expect(heard).toEqual(['chosen', 'closed', 'jump', 'boop']);
  });

  it('gives way to whatever else is used, bringing the touch controls back', () => {
    page.add('touch');
    plugIn();
    expect([...page]).toEqual(['pad']);
    window.dispatchEvent(new Event('pointerdown'));
    expect([...page]).toEqual(['touch']);
  });

  it('says when the one in use is gone, but not one that was put down', () => {
    plugIn();
    navigator.getGamepads.mockReturnValue([null]);
    poll();
    poll();
    expect(heard).toEqual(['lost']);
    expect(page.has('pad')).toBe(false);
    plugIn();
    window.dispatchEvent(new Event('keydown'));
    navigator.getGamepads.mockReturnValue([null]);
    poll();
    expect(heard).toEqual(['lost']);
  });
});
