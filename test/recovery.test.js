import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRecovery } from '../src/recovery.js';

class Element extends EventTarget {
  hidden = true;
  textContent = '';
  attributes = new Map();
  classes = new Set();
  classList = {
    add: (name) => this.classes.add(name),
    remove: (name) => this.classes.delete(name),
    contains: (name) => this.classes.has(name),
    toggle: (name, show) => show ? this.classes.add(name) : this.classes.delete(name),
  };
  style = {
    setProperty(name, value) { this[name] = value; },
    getPropertyValue(name) { return this[name]; },
  };
  setAttribute(name, value) { this.attributes.set(name, value); }
  getAttribute(name) { return this.attributes.get(name); }
  setPointerCapture() {}
}

const pointer = (element, type, values = {}) => {
  const event = new Event(type);
  Object.assign(event, { pointerId: 1, pointerType: 'touch', clientX: 200, clientY: 10, ...values });
  element.dispatchEvent(event);
};

describe('reload and recovery', () => {
  let elements, buttons, classes, reload, beforeReload, recovery;
  beforeEach(() => {
    vi.useFakeTimers();
    elements = Object.fromEntries(['recovery', 'recovery-message', 'startup-status', 'refresh-zone', 'refresh-hint', 'refresh-text', 'game-view', 'game'].map((id) => [id, new Element()]));
    buttons = [new Element()];
    classes = new Set(['loading']);
    vi.stubGlobal('document', {
      getElementById: (id) => elements[id],
      querySelectorAll: () => buttons,
      body: { classList: { remove: (name) => classes.delete(name) } },
    });
    vi.stubGlobal('window', new EventTarget());
    reload = vi.fn();
    beforeReload = vi.fn();
    recovery = createRecovery({ beforeReload, reload });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('explains a slow start, then shows Play when the game is ready', () => {
    vi.advanceTimersByTime(15000);
    expect(elements['startup-status'].hidden).toBe(false);
    recovery.ready();
    expect(elements['startup-status'].hidden).toBe(true);
    expect(classes.has('loading')).toBe(false);
    expect(elements.recovery.hidden).toBe(true);
  });

  it('offers a way to retry failed startup, even if initialization later finishes', () => {
    recovery.fail();
    recovery.ready();
    vi.runAllTimers();
    expect(elements.recovery.hidden).toBe(false);
    expect(elements['recovery-message'].textContent).toContain("couldn't finish loading");
    expect(elements['startup-status'].hidden).toBe(true);
    buttons[0].dispatchEvent(new Event('click'));
    buttons[0].dispatchEvent(new Event('click'));
    expect(reload).toHaveBeenCalledOnce();
  });

  it('shows recovery when the graphics context is lost during play', () => {
    recovery.ready();
    const event = new Event('webglcontextlost', { cancelable: true });
    elements.game.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(elements.recovery.hidden).toBe(false);
    expect(elements['recovery-message'].textContent).toContain('picture stopped');
  });

  it('shows recovery for a runtime failure', () => {
    recovery.ready();
    window.dispatchEvent(new Event('error'));
    expect(elements.recovery.hidden).toBe(false);
    expect(elements['recovery-message'].textContent).toContain('game stopped');
  });

  it('pulls the game down and holds the revealed reload prompt when released', () => {
    const zone = elements['refresh-zone'];
    pointer(zone, 'pointerdown');
    pointer(zone, 'pointermove', { clientY: 120 });
    expect(elements['refresh-text'].textContent).toBe('Pull down to reload');
    expect(elements['refresh-hint'].classList.contains('refresh-ready')).toBe(true);
    expect(elements['refresh-hint'].style.getPropertyValue('--pull-progress')).toBe('1');
    expect(Number.parseFloat(elements['game-view'].style.getPropertyValue('--pull-distance'))).toBeGreaterThanOrEqual(100);
    expect(reload).not.toHaveBeenCalled();
    pointer(zone, 'pointerup');
    expect(reload).toHaveBeenCalledOnce();
    expect(beforeReload).toHaveBeenCalledBefore(reload);
    expect(elements['refresh-text'].textContent).toBe('Reloading…');
    expect(elements['game-view'].style.getPropertyValue('--pull-distance')).toBe('100px');
    pointer(zone, 'lostpointercapture');
    expect(elements['refresh-hint'].getAttribute('aria-hidden')).toBe('false');
  });

  it('returns the game to its place when a short pull is released', () => {
    const zone = elements['refresh-zone'];
    pointer(zone, 'pointerdown');
    pointer(zone, 'pointermove', { clientY: 60 });
    expect(elements['game-view'].style.getPropertyValue('--pull-distance')).toBe('50px');
    expect(elements['refresh-text'].textContent).toBe('Pull down to reload');
    expect(elements['refresh-hint'].style.getPropertyValue('--pull-progress')).toBe('0.5');
    pointer(zone, 'pointerup');
    expect(elements['game-view'].style.getPropertyValue('--pull-distance')).toBe('0px');
    expect(reload).not.toHaveBeenCalled();
  });

  it('lets the player back out of a full pull before releasing', () => {
    const zone = elements['refresh-zone'];
    pointer(zone, 'pointerdown');
    pointer(zone, 'pointermove', { clientY: 130 });
    pointer(zone, 'pointermove', { clientY: 60 });
    expect(elements['refresh-text'].textContent).toBe('Pull down to reload');
    expect(elements['refresh-hint'].classList.contains('refresh-ready')).toBe(false);
    pointer(zone, 'pointerup');
    expect(reload).not.toHaveBeenCalled();
    expect(elements['game-view'].style.getPropertyValue('--pull-distance')).toBe('0px');
  });

  it.each([
    ['a sideways drag', { clientY: 120, clientX: 260 }, 'pointerup'],
    ['an upward drag', { clientY: 0 }, 'pointerup'],
    ['a cancelled gesture', { clientY: 120 }, 'pointercancel'],
  ])('does not reload for %s', (_, move, end) => {
    const zone = elements['refresh-zone'];
    pointer(zone, 'pointerdown');
    pointer(zone, 'pointermove', move);
    pointer(zone, end);
    expect(reload).not.toHaveBeenCalled();
    expect(elements['refresh-hint'].getAttribute('aria-hidden')).toBe('true');
    expect(elements['game-view'].style.getPropertyValue('--pull-distance')).toBe('0px');
  });

  it('cancels the pull if a second finger touches the screen', () => {
    const zone = elements['refresh-zone'];
    pointer(zone, 'pointerdown');
    pointer(zone, 'pointermove', { clientY: 120 });
    pointer(window, 'pointerdown', { pointerId: 2 });
    pointer(zone, 'pointerup');
    expect(reload).not.toHaveBeenCalled();
    expect(elements['refresh-hint'].getAttribute('aria-hidden')).toBe('true');
    expect(elements['game-view'].style.getPropertyValue('--pull-distance')).toBe('0px');
  });
});
