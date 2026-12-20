import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRecovery } from '../src/recovery.js';

class Element extends EventTarget {
  hidden = true;
  textContent = '';
  setPointerCapture() {}
}

const pointer = (element, type, values = {}) => {
  const event = new Event(type);
  Object.assign(event, { pointerId: 1, pointerType: 'touch', clientX: 200, clientY: 10, ...values });
  element.dispatchEvent(event);
};

describe('reload and recovery', () => {
  let elements, buttons, classes, reload, recovery;
  beforeEach(() => {
    vi.useFakeTimers();
    elements = Object.fromEntries(['recovery', 'recovery-message', 'startup-status', 'refresh-zone', 'refresh-hint', 'game'].map((id) => [id, new Element()]));
    buttons = [new Element(), new Element()];
    classes = new Set(['loading']);
    vi.stubGlobal('document', {
      getElementById: (id) => elements[id],
      querySelectorAll: () => buttons,
      body: { classList: { remove: (name) => classes.delete(name) } },
    });
    vi.stubGlobal('window', new EventTarget());
    reload = vi.fn();
    recovery = createRecovery({ reload });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('offers reload while loading, and avoids sending duplicate reloads', () => {
    buttons[0].dispatchEvent(new Event('click'));
    buttons[0].dispatchEvent(new Event('click'));
    expect(reload).toHaveBeenCalledTimes(1);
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
    buttons[1].dispatchEvent(new Event('click'));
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

  it('reloads only after a long downward pull is released', () => {
    const zone = elements['refresh-zone'];
    pointer(zone, 'pointerdown');
    pointer(zone, 'pointermove', { clientY: 120 });
    expect(elements['refresh-hint'].textContent).toBe('Release to reload');
    expect(reload).not.toHaveBeenCalled();
    pointer(zone, 'pointerup');
    expect(reload).toHaveBeenCalledOnce();
    expect(elements['refresh-hint'].hidden).toBe(true);
  });

  it.each([
    ['a short pull', { clientY: 60 }, 'pointerup'],
    ['a sideways drag', { clientY: 120, clientX: 260 }, 'pointerup'],
    ['an upward drag', { clientY: 0 }, 'pointerup'],
    ['a cancelled gesture', { clientY: 120 }, 'pointercancel'],
  ])('does not reload for %s', (_, move, end) => {
    const zone = elements['refresh-zone'];
    pointer(zone, 'pointerdown');
    pointer(zone, 'pointermove', move);
    pointer(zone, end);
    expect(reload).not.toHaveBeenCalled();
    expect(elements['refresh-hint'].hidden).toBe(true);
  });

  it('cancels the pull if a second finger touches the screen', () => {
    const zone = elements['refresh-zone'];
    pointer(zone, 'pointerdown');
    pointer(zone, 'pointermove', { clientY: 120 });
    pointer(window, 'pointerdown', { pointerId: 2 });
    pointer(zone, 'pointerup');
    expect(reload).not.toHaveBeenCalled();
    expect(elements['refresh-hint'].hidden).toBe(true);
  });
});
